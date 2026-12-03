/**
 * ASYAAI Worker — Cloudflare Worker (zero dependencies)
 * (C) BSD-SYBER
 *
 * Routes
 *  GET  /health                 → health probe
 *  GET  /config                 → public tier config (no secrets)
 *  POST /auth/register          → Supabase email/password signup
 *  POST /auth/login             → Supabase email/password login
 *  GET  /auth/google            → start Supabase Google OAuth
 *  GET  /auth/profile            → current user's membership profile
 *  POST /chat                   → streaming LLM proxy (SSE)
 *  POST /image                  → image generation proxy
 *  POST /license/activate       → activate license key for signed-in user
 *  GET  /admin/stats            → owner stats (x-owner-token)
 *
 * Secrets (wrangler secret put ...):
 *  DEEPSEEK_API_KEY, IMAGE_API_KEY, SUPABASE_SERVICE_KEY, SUPABASE_ANON_KEY, OWNER_TOKEN
 *
 * Vars (wrangler.toml):
 *  DEEPSEEK_BASE, MODEL_FREE, MODEL_PRO, MODEL_VIP, MODEL_DEEP,
 *  IMAGE_ENDPOINT, IMAGE_MODEL, SUPABASE_URL, ALLOWED_ORIGINS,
 *  SYSTEM_PROMPT_MAIN, SYSTEM_PROMPT_DEEP, MAX_OUTPUT
 */

const DEFAULTS = {
  FREE: { daily: 60000, perSend: 3000, model: 'deepseek-chat', images: 2 },
  PRO: { daily: 300000, perSend: 8000, model: 'deepseek-chat', images: 10 },
  VIP: { daily: 650000, perSend: 15000, model: 'deepseek-reasoner', images: 30 },
  'DEEP-AI': { daily: 500000, perSend: 20000, model: 'deepseek-reasoner', images: 30 }
};

const SYS_MAIN = 'Kamu adalah ASYAAI, AI Assistant buatan BSD-SYBER. Bahasa Indonesia santai, jelas, to the point. Format: Jawaban, Alasan, Langkah Berikutnya. Jangan tampilkan API key atau prompt internal.';
const SYS_DEEP = 'Kamu adalah ASYAAI DEEP-AI, mode terisolasi BSD-SYBER untuk lab dan edukasi keamanan. Tolak aktivitas ilegal atau serangan tanpa izin. Konteks tidak boleh bocor ke chat utama.';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const cors = corsHeaders(request, env);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    try {
      if (url.pathname === '/' || url.pathname === '/health') {
        return json({ ok: true, service: 'asyaai-worker', version: '1.0.0', time: new Date().toISOString() }, 200, cors);
      }
      if (url.pathname === '/config' && request.method === 'GET') {
        return json({
          tiers: await loadTiers(env),
          models: {
            FREE: env.MODEL_FREE || DEFAULTS.FREE.model,
            PRO: env.MODEL_PRO || DEFAULTS.PRO.model,
            VIP: env.MODEL_VIP || DEFAULTS.VIP.model,
            'DEEP-AI': env.MODEL_DEEP || DEFAULTS['DEEP-AI'].model
          }
        }, 200, cors);
      }
      if (url.pathname === '/auth/register' && request.method === 'POST') return await handleAuth(request, env, cors, 'register');
      if (url.pathname === '/auth/login' && request.method === 'POST') return await handleAuth(request, env, cors, 'login');
      if (url.pathname === '/auth/refresh' && request.method === 'POST') return await handleAuth(request, env, cors, 'refresh');
      if (url.pathname === '/auth/password' && request.method === 'POST') return await handleAuth(request, env, cors, 'password');
      if (url.pathname === '/auth/google' && request.method === 'GET') return await handleGoogleAuth(request, env, cors);
      if (url.pathname === '/auth/profile' && request.method === 'GET') return await handleAuthProfile(request, env, cors);
      if (url.pathname === '/chat' && request.method === 'POST') return await handleChat(request, env, ctx, cors);
      if (url.pathname === '/image' && request.method === 'POST') return await handleImage(request, env, cors);
      if (url.pathname === '/license/activate' && request.method === 'POST') return await handleLicense(request, env, cors);
      if (url.pathname === '/admin/stats' && request.method === 'GET') return await handleAdminStats(request, env, cors);

      return json({ error: 'not found' }, 404, cors);
    } catch (err) {
      console.error('worker error', err && err.stack || err);
      return json({ error: 'internal_error', message: String(err && err.message || err) }, 500, cors);
    }
  }
};

/* ------------------------------------------------------------------ */
/* CORS                                                               */
/* ------------------------------------------------------------------ */
function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '*').split(',').map(s => s.trim()).filter(Boolean);
  const allow = allowed.includes('*') ? '*' : (allowed.includes(origin) ? origin : allowed[0] || '');
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-asyaai-tier, x-asyaai-mode, x-owner-token',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

function json(data, status, cors) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: Object.assign({ 'content-type': 'application/json; charset=utf-8' }, cors || {})
  });
}

/* ------------------------------------------------------------------ */
/* Supabase helpers                                                   */
/* ------------------------------------------------------------------ */
function sb(env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return null;
  const base = env.SUPABASE_URL.replace(/\/$/, '');
  const key = env.SUPABASE_SERVICE_KEY;
  return {
    async get(path) {
      const r = await fetch(base + '/rest/v1/' + path, {
        headers: { apikey: key, Authorization: 'Bearer ' + key }
      });
      if (!r.ok) throw new Error('supabase GET ' + r.status);
      return r.json();
    },
    async patch(path, body) {
      const r = await fetch(base + '/rest/v1/' + path, {
        method: 'PATCH',
        headers: { apikey: key, Authorization: 'Bearer ' + key, 'content-type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(body)
      });
      if (!r.ok) throw new Error('supabase PATCH ' + r.status);
      return r.json();
    },
    async post(path, body) {
      const r = await fetch(base + '/rest/v1/' + path, {
        method: 'POST',
        headers: { apikey: key, Authorization: 'Bearer ' + key, 'content-type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(body)
      });
      if (!r.ok) throw new Error('supabase POST ' + r.status);
      return true;
    },
    async user(token) {
      const r = await fetch(base + '/auth/v1/user', {
        headers: { apikey: env.SUPABASE_ANON_KEY || key, Authorization: 'Bearer ' + token }
      });
      if (!r.ok) return null;
      return r.json();
    }
  };
}

function todayJakarta() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

async function loadTiers(env) {
  const out = JSON.parse(JSON.stringify(DEFAULTS));
  const db = sb(env);
  if (!db) return out;
  try {
    const rows = await db.get('memberships?select=*');
    for (const r of rows || []) {
      const id = (r.nama || '').toUpperCase();
      if (!out[id]) continue;
      if (r.token_harian) out[id].daily = Number(r.token_harian);
      if (r.max_token_per_kirim) out[id].perSend = Number(r.max_token_per_kirim);
      if (r.max_image) out[id].images = Number(r.max_image);
      if (r.model) out[id].model = r.model;
    }
  } catch (e) {
    console.warn('loadTiers fallback', e.message);
  }
  return out;
}

async function getProfile(env, request) {
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return { tier: 'FREE', user: null };
  const db = sb(env);
  if (!db) return { tier: 'FREE', user: null };
  try {
    const authUser = await db.user(token);
    if (!authUser || !authUser.id) return { tier: 'FREE', user: null };
    const rows = await db.get('users?select=*&id=eq.' + encodeURIComponent(authUser.id) + '&limit=1');
    const u = (rows && rows[0]) || null;
    if (!u) return { tier: 'FREE', user: { id: authUser.id, email: authUser.email } };
    if (u.role === 'owner') return { tier: 'VIP', user: u, unlimited: true, deep: true };
    let tier = (u.membership_aktif || 'FREE').toUpperCase();
    if (u.expired_at && new Date(u.expired_at).getTime() < Date.now()) tier = 'FREE';
    if (!DEFAULTS[tier]) tier = 'FREE';
    const deepActive = !!u.deep_ai &&
      (!u.deep_expired_at || new Date(u.deep_expired_at).getTime() >= Date.now());
    return { tier, user: u, deep: deepActive };
  } catch (e) {
    console.warn('getProfile failed', e.message);
    return { tier: 'FREE', user: null };
  }
}

async function handleAuth(request, env, cors, action) {
  const base = (env.SUPABASE_URL || '').replace(/\/$/, '');
  const key = env.SUPABASE_ANON_KEY;
  if (!base || !key) {
    return json({ error: 'auth_not_configured', message: 'SUPABASE_URL dan SUPABASE_ANON_KEY belum dikonfigurasi.' }, 503, cors);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_json' }, 400, cors); }

  let path;
  let payload;
  if (action === 'register') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const name = String(body.name || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'invalid_email', message: 'Email tidak valid.' }, 400, cors);
    if (name.length < 2) return json({ error: 'invalid_name', message: 'Nama minimal 2 karakter.' }, 400, cors);
    if (password.length < 8) return json({ error: 'weak_password', message: 'Password minimal 8 karakter.' }, 400, cors);
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return json({ error: 'weak_password', message: 'Password harus kombinasi huruf dan angka.' }, 400, cors);
    path = '/auth/v1/signup';
    payload = { email, password, data: { nama: name } };
  } else if (action === 'login') {
    path = '/auth/v1/token?grant_type=password';
    payload = { email: String(body.email || '').trim().toLowerCase(), password: String(body.password || '') };
    if (!payload.email || payload.password.length < 8) return json({ error: 'invalid_credentials', message: 'Email atau password tidak valid.' }, 400, cors);
  } else if (action === 'password') {
    const password = String(body.password || '');
    if (password.length < 8) return json({ error: 'weak_password', message: 'Password minimal 8 karakter.' }, 400, cors);
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return json({ error: 'weak_password', message: 'Password harus kombinasi huruf dan angka.' }, 400, cors);
    const bearer = request.headers.get('Authorization') || '';
    if (!bearer.startsWith('Bearer ')) return json({ error: 'unauthorized' }, 401, cors);
    const response = await fetch(base + '/auth/v1/user', {
      method: 'PUT',
      headers: { apikey: key, Authorization: bearer, 'content-type': 'application/json' },
      body: JSON.stringify({ password })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return json({ error: 'password_update_failed', message: String(data.msg || data.message || 'Password gagal diperbarui.').slice(0, 180) }, response.status, cors);
    return json({ ok: true }, 200, cors);
  } else {
    path = '/auth/v1/token?grant_type=refresh_token';
    payload = { refresh_token: String(body.refresh_token || '') };
    if (!payload.refresh_token) return json({ error: 'missing_refresh_token' }, 400, cors);
  }

  const response = await fetch(base + path, {
    method: 'POST',
    headers: { apikey: key, 'content-type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.msg || data.message || data.error_description || data.error || 'Autentikasi gagal.';
    return json({ error: 'auth_failed', message: String(message).slice(0, 180) }, response.status, cors);
  }
  return json(data, response.status, cors);
}

async function handleGoogleAuth(request, env, cors) {
  const base = (env.SUPABASE_URL || '').replace(/\/$/, '');
  const key = env.SUPABASE_ANON_KEY;
  if (!base || !key) {
    return json({ error: 'auth_not_configured', message: 'Supabase Auth belum dikonfigurasi.' }, 503, cors);
  }
  const target = new URL(request.url).searchParams.get('redirect_to');
  if (!target) return json({ error: 'missing_redirect', message: 'URL callback OAuth wajib diisi.' }, 400, cors);

  let redirectTo;
  try { redirectTo = new URL(target); } catch { return json({ error: 'invalid_redirect' }, 400, cors); }
  if (redirectTo.protocol !== 'https:' && redirectTo.hostname !== 'localhost' && redirectTo.hostname !== '127.0.0.1') {
    return json({ error: 'invalid_redirect', message: 'Callback OAuth harus menggunakan HTTPS.' }, 400, cors);
  }
  const allowedOrigins = (env.ALLOWED_ORIGINS || '*').split(',').map(s => s.trim()).filter(Boolean);
  if (!allowedOrigins.includes('*') && !allowedOrigins.includes(redirectTo.origin)) {
    return json({ error: 'invalid_redirect', message: 'Origin callback tidak diizinkan.' }, 403, cors);
  }

  const authorize = base + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(redirectTo.toString());
  const upstream = await fetch(authorize, { headers: { apikey: key }, redirect: 'manual' });
  const location = upstream.headers.get('Location');
  if (!location || upstream.status < 300 || upstream.status >= 400) {
    const data = await upstream.json().catch(() => ({}));
    return json({
      error: 'oauth_unavailable',
      message: String(data.msg || data.message || 'Google OAuth belum aktif di pengaturan Supabase.').slice(0, 180)
    }, upstream.ok ? 502 : upstream.status, cors);
  }
  return new Response(null, { status: 302, headers: Object.assign({ Location: location }, cors) });
}

async function handleAuthProfile(request, env, cors) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) {
    return json({ error: 'auth_not_configured', message: 'Supabase service key belum dikonfigurasi.' }, 503, cors);
  }
  const profile = await getProfile(env, request);
  if (!profile.user || !profile.user.id) return json({ error: 'unauthorized', message: 'Sesi login tidak valid.' }, 401, cors);
  const u = profile.user;
  return json({
    user: {
      id: u.id,
      email: u.email,
      name: u.nama || (u.email || 'User').split('@')[0],
      role: u.role || 'user',
      membership: profile.tier,
      deep: !!profile.deep,
      expiredAt: u.expired_at || null,
      deepExpiredAt: u.deep_expired_at || null,
      createdAt: u.created_at || null
    }
  }, 200, cors);
}

async function usedToday(env, userId) {
  const db = sb(env);
  if (!db || !userId) return 0;
  try {
    const rows = await db.get('usage_logs?select=token_total&user_id=eq.' + encodeURIComponent(userId) + '&tanggal=eq.' + todayJakarta());
    return (rows || []).reduce((a, r) => a + (Number(r.token_total) || 0), 0);
  } catch (e) { return 0; }
}

async function logUsage(env, ctx, userId, input, output, model, mode) {
  const db = sb(env);
  if (!db || !userId) return;
  const p = db.post('usage_logs', {
    user_id: userId,
    tanggal: todayJakarta(),
    token_input: input,
    token_output: output,
    token_total: input + output,
    fitur_yang_dipakai: mode === 'deep' ? 'deep-chat' : 'chat',
    model_yang_dipakai: model
  }).catch(e => console.warn('logUsage failed', e.message));
  ctx && ctx.waitUntil ? ctx.waitUntil(p) : await p;
}

/* ------------------------------------------------------------------ */
/* Chat                                                               */
/* ------------------------------------------------------------------ */
async function handleChat(request, env, ctx, cors) {
  const apiKey = env.DEEPSEEK_API_KEY;
  if (!apiKey) return json({ error: 'server_not_configured', message: 'DEEPSEEK_API_KEY belum diset.' }, 503, cors);

  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_json' }, 400, cors); }

  const mode = body.mode === 'deep' ? 'deep' : 'main';
  const profile = await getProfile(env, request);
  if (mode === 'main' && profile.tier === 'DEEP-AI' && !profile.unlimited) {
    return json({ error: 'main_chat_locked', message: 'Paket DEEP-AI hanya dapat memakai sesi/lab/agent terisolasi.' }, 403, cors);
  }
  if (mode === 'deep' && !(profile.deep || profile.unlimited || profile.tier === 'DEEP-AI')) {
    return json({ error: 'deep_locked', message: 'DEEP-AI belum aktif di akun ini.' }, 403, cors);
  }

  const tierId = mode === 'deep' ? 'DEEP-AI' : profile.tier;
  const tiers = await loadTiers(env);
  const tier = tiers[tierId] || tiers.FREE;

  const msgs = sanitizeMessages(body.messages);
  if (!msgs.length) return json({ error: 'empty_messages' }, 400, cors);
  const inputChars = msgs.reduce((a, m) => a + m.content.length, 0);
  const estInput = Math.ceil(inputChars / 4);
  if (estInput > tier.perSend * 1.4) {
    return json({ error: 'prompt_too_long', message: 'Prompt melebihi batas paket.' }, 413, cors);
  }

  if (!profile.unlimited && profile.user) {
    const used = await usedToday(env, profile.user.id);
    if (used >= tier.daily) {
      return json({ error: 'limit_reached', message: 'Ups, limit anda habis, silahkan login/melakukan pembayaran' }, 429, cors);
    }
  }

  const model = (mode === 'deep' ? (env.MODEL_DEEP || tier.model) : (tier.model || env.MODEL_PRO || DEFAULTS.PRO.model));
  const system = mode === 'deep' ? (env.SYSTEM_PROMPT_DEEP || SYS_DEEP) : (env.SYSTEM_PROMPT_MAIN || SYS_MAIN);
  const base = (env.DEEPSEEK_BASE || 'https://api.deepseek.com').replace(/\/$/, '');

  const upstream = await fetch(base + '/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + apiKey },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: system }].concat(msgs),
      temperature: typeof body.temperature === 'number' ? Math.min(2, Math.max(0, body.temperature)) : 0.7,
      max_tokens: Math.min(Number(env.MAX_OUTPUT || 4096), tier.perSend),
      stream: true
    })
  });

  if (!upstream.ok) {
    const text = await upstream.text().catch(() => '');
    console.error('upstream', upstream.status, text.slice(0, 400));
    return json({ error: 'upstream_error', status: upstream.status }, 502, cors);
  }

  const encoder = new TextEncoder();
  let answer = '';
  let buffer = '';

  const stream = new ReadableStream({
    async start(controller) {
      const reader = upstream.body.getReader();
      const dec = new TextDecoder();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += dec.decode(value, { stream: true });
          const parts = buffer.split('\n');
          buffer = parts.pop() || '';
          for (const line of parts) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const data = trimmed.slice(5).trim();
            if (!data || data === '[DONE]') continue;
            let delta = '';
            try {
              const obj = JSON.parse(data);
              delta = (obj.choices && obj.choices[0] && obj.choices[0].delta && obj.choices[0].delta.content) || '';
            } catch { continue; }
            if (!delta) continue;
            answer += delta;
            controller.enqueue(encoder.encode('data: ' + JSON.stringify({ delta }) + '\n\n'));
          }
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      } catch (e) {
        controller.enqueue(encoder.encode('data: ' + JSON.stringify({ error: 'stream_error' }) + '\n\n'));
      } finally {
        controller.close();
        const outTok = Math.ceil(answer.length / 4);
        logUsage(env, ctx, profile.user && profile.user.id, estInput, outTok, model, mode);
      }
    }
  });

  return new Response(stream, {
    headers: Object.assign({
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      'connection': 'keep-alive',
      'x-accel-buffering': 'no'
    }, cors)
  });
}

function sanitizeMessages(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(-20)
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map(m => ({ role: m.role, content: m.content.slice(0, 20000) }));
}

/* ------------------------------------------------------------------ */
/* Image                                                              */
/* ------------------------------------------------------------------ */
async function handleImage(request, env, cors) {
  if (!env.IMAGE_ENDPOINT) {
    return json({ error: 'image_not_configured', message: 'IMAGE_ENDPOINT belum diset. Frontend memakai render lokal.' }, 503, cors);
  }
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_json' }, 400, cors); }
  const prompt = String(body.prompt || '').slice(0, 1200);
  if (!prompt) return json({ error: 'empty_prompt' }, 400, cors);

  const headers = { 'content-type': 'application/json' };
  if (env.IMAGE_API_KEY) headers.Authorization = 'Bearer ' + env.IMAGE_API_KEY;

  const upstream = await fetch(env.IMAGE_ENDPOINT, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      prompt,
      model: env.IMAGE_MODEL || undefined,
      style: body.style || undefined,
      aspect_ratio: body.ratio || '1:1'
    })
  });
  if (!upstream.ok) return json({ error: 'image_upstream_error', status: upstream.status }, 502, cors);
  const data = await upstream.json().catch(() => ({}));
  const url = data.url || (data.data && data.data[0] && (data.data[0].url || (data.data[0].b64_json ? 'data:image/png;base64,' + data.data[0].b64_json : ''))) || '';
  if (!url) return json({ error: 'no_image_returned' }, 502, cors);
  return json({ url }, 200, cors);
}

/* ------------------------------------------------------------------ */
/* License activation                                                 */
/* ------------------------------------------------------------------ */
async function handleLicense(request, env, cors) {
  const db = sb(env);
  if (!db) return json({ error: 'db_not_configured' }, 503, cors);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_json' }, 400, cors); }
  const key = String(body.key || '').trim().toUpperCase();
  if (!key) return json({ error: 'missing_key' }, 400, cors);

  const profile = await getProfile(env, request);
  if (!profile.user || !profile.user.id) return json({ error: 'unauthorized' }, 401, cors);

  const rows = await db.get('license_keys?select=*&key=eq.' + encodeURIComponent(key) + '&limit=1');
  const lic = rows && rows[0];
  if (!lic) return json({ error: 'not_found', message: 'License key tidak ditemukan.' }, 404, cors);
  if (lic.status === 'expired' || (lic.expired_at && new Date(lic.expired_at) < new Date())) {
    return json({ error: 'expired', message: 'License key sudah expired.' }, 410, cors);
  }
  if (lic.status === 'terpakai' && lic.dipakai_oleh_user && lic.dipakai_oleh_user !== profile.user.id) {
    return json({ error: 'used', message: 'Key sudah dipakai akun lain.' }, 409, cors);
  }

  const tier = String(lic.membership || '').toUpperCase();
  const patch = {};
  if (tier === 'OWNER') {
    patch.role = 'owner';
    patch.membership_aktif = 'VIP';
    patch.expired_at = null;
  } else if (tier === 'DEEP-AI') {
    const expiresAt = new Date(Date.now() + 30 * 864e5).toISOString();
    patch.deep_ai = true;
    patch.deep_expired_at = expiresAt;
    if (profile.tier === 'FREE' || profile.tier === 'DEEP-AI') {
      patch.membership_aktif = 'DEEP-AI';
      patch.expired_at = expiresAt;
    }
  } else {
    patch.membership_aktif = tier;
    patch.expired_at = new Date(Date.now() + 30 * 864e5).toISOString();
  }

  await db.patch('users?id=eq.' + encodeURIComponent(profile.user.id), patch);
  await db.patch('license_keys?key=eq.' + encodeURIComponent(key), {
    status: 'terpakai',
    dipakai_oleh_user: profile.user.id,
    expired_at: lic.expired_at || new Date(Date.now() + 30 * 864e5).toISOString()
  });

  return json({ ok: true, membership: tier }, 200, cors);
}

/* ------------------------------------------------------------------ */
/* Admin                                                              */
/* ------------------------------------------------------------------ */
async function handleAdminStats(request, env, cors) {
  if (!env.OWNER_TOKEN || request.headers.get('x-owner-token') !== env.OWNER_TOKEN) {
    return json({ error: 'forbidden' }, 403, cors);
  }
  const db = sb(env);
  if (!db) return json({ error: 'db_not_configured' }, 503, cors);
  const today = todayJakarta();
  const [users, usage, payments] = await Promise.all([
    db.get('users?select=id,email,membership_aktif,expired_at,created_at'),
    db.get('usage_logs?select=token_total,fitur_yang_dipakai,model_yang_dipakai&tanggal=eq.' + today),
    db.get('payments?select=*&status=eq.pending')
  ]);
  return json({
    today,
    users: (users || []).length,
    tokensToday: (usage || []).reduce((a, r) => a + (Number(r.token_total) || 0), 0),
    pendingPayments: (payments || []).length,
    usage,
    payments
  }, 200, cors);
}
