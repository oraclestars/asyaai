/* ASYAAI — state, persistence, membership, token accounting, auth */
(function () {
  const A = (window.A = window.A || {});
  const KEY = 'asyaai.state.v1';

  const clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  const today = function () { return A.dayKey(); };
  const nowISO = function () { return new Date().toISOString(); };

  /* Local demo hash — production uses bcrypt on the worker. */
  function hashPass(pass) {
    let h1 = 0x811c9dc5, h2 = 0x1000193;
    const s = 'asyaai::' + String(pass);
    for (let i = 0; i < s.length; i++) {
      h1 ^= s.charCodeAt(i); h1 = Math.imul(h1, 16777619);
      h2 = Math.imul(h2 ^ s.charCodeAt(i), 2654435761);
    }
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  }
  A.hashPass = hashPass;

  function seed() {
    const ownerTiers = clone(A.DEFAULT_TIERS);
    return {
      v: 1,
      theme: 'light',
      mode: 'main',
      view: 'chat',
      user: null,
      users: [],
      usage: {},
      images: {},
      chats: { main: [], deep: [] },
      active: { main: null, deep: null },
      prefs: {
        mascot: true,
        mascotPos: null,
        sfx: true,
        reduceMotion: false,
        voiceAuto: false,
        lang: 'id'
      },
      gallery: [],
      plugins: {},
      activity: [],
      owner: {
        tiers: ownerTiers,
        models: {
          FREE: 'deepseek-chat',
          PRO: 'deepseek-chat',
          VIP: 'deepseek-reasoner',
          'DEEP-AI': 'deepseek-reasoner'
        },
        agents: [
          { id: 'asyaai', label: 'ASYAAI', model: 'auto', endpoint: '', active: true },
          { id: 'code', label: 'Code', model: 'auto', endpoint: '', active: true },
          { id: 'steam', label: 'STEAM', model: 'auto', endpoint: '', active: true },
          { id: 'research', label: 'Riset', model: 'auto', endpoint: '', active: true }
        ],
        temperature: 0.7,
        prompts: {
          main: 'Kamu adalah ASYAAI, AI Assistant buatan BSD-SYBER. Bahasa Indonesia santai, jelas, to the point. Selalu beri Jawaban + Alasan + Langkah Berikutnya.',
          deep: 'Kamu adalah ASYAAI DEEP-AI, mode terisolasi BSD-SYBER. Fokus cyberlab, reverse engineering, dan eksperimen terkontrol. Tolak aktivitas ilegal. Konteks tidak boleh bocor ke chat utama.'
        },
        skills: [],
        licenses: [],
        payments: [],
        logs: [],
        maintenance: { active: false, chat: false, image: false, chatMain: false, chatDeep: false, imageMain: false, imageDeep: false, message: 'ASYAAI sedang maintenance. Coba lagi sebentar.', messageDeep: 'DEEP-AI sedang maintenance. Coba lagi sebentar.' },
        pay: {
          qris: true, transfer: true, lynk: true, admin: true, pro: true, vip: true, deep: true,
          lynkUrl: 'https://lynk.id/bagasy1ahdev',
          adminWa: '6281234567890',
          qris: 'QRIS-ASYAAI-BSD-SYBER'
        },
        serverSettings: {},
        announcement: '',
        payment_bca: '',
        payment_qris: '',
        api: { endpoint: '', imageEndpoint: '' }
      },
      api: { endpoint: '', imageEndpoint: '' }
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return seed();
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.v !== 1) return seed();
      // shallow merge new defaults
      const base = seed();
      const merged = Object.assign(base, parsed);
      merged.owner = Object.assign(base.owner, parsed.owner || {});
      merged.owner.tiers = Object.assign(clone(A.DEFAULT_TIERS), (parsed.owner || {}).tiers || {});
      Object.keys(A.DEFAULT_TIERS).forEach(function (id) {
        if (merged.owner.tiers[id]) {
          merged.owner.tiers[id].daily = A.DEFAULT_TIERS[id].daily;
          merged.owner.tiers[id].tagline = A.DEFAULT_TIERS[id].tagline;
          merged.owner.tiers[id].features = clone(A.DEFAULT_TIERS[id].features);
        }
      });
      merged.users = (Array.isArray(parsed.users) ? parsed.users : []).filter(function (user) { return user.role !== 'owner'; });
      merged.owner.licenses = (Array.isArray(merged.owner.licenses) ? merged.owner.licenses : []).filter(function (license) {
        return license.membership !== 'OWNER' &&
          !/^ASYAAI-(PRO|VIP|DEEP|OWNER)-2026$/i.test(String(license.key || ''));
      });
      merged.owner.pay = Object.assign(base.owner.pay, (parsed.owner || {}).pay || {});
      if (merged.user && merged.user.role === 'owner') merged.user = null;
      merged.owner.agents = Array.isArray(merged.owner.agents) ? merged.owner.agents : clone(base.owner.agents);
      merged.prefs = Object.assign(base.prefs, parsed.prefs || {});
      merged.api = Object.assign(base.api, parsed.api || {});
      merged.owner.pay.lynkUrl = 'https://lynk.id/bagasy1ahdev';
      return merged;
    } catch (e) {
      console.warn('ASYAAI: state load failed, resetting', e);
      return seed();
    }
  }

  const state = load();
  A.state = state;
  const AUTH_KEY = 'asyaai.auth-session.v1';
  let verifiedOwnerId = null;

  function authSession() {
    try { return JSON.parse(sessionStorage.getItem(AUTH_KEY) || 'null'); }
    catch (e) { return null; }
  }
  function setAuthSession(session) {
    if (!session || !session.access_token) {
      sessionStorage.removeItem(AUTH_KEY);
      return;
    }
    const expiresAt = session.expires_at || Math.floor(Date.now() / 1000) + Number(session.expires_in || 3600);
    sessionStorage.setItem(AUTH_KEY, JSON.stringify({
      access_token: session.access_token,
      refresh_token: session.refresh_token || (authSession() || {}).refresh_token || '',
      expires_at: Number(expiresAt)
    }));
  }
  function setRemoteSession(profile, session, action) {
    if (!profile || !profile.id || !profile.email) throw new Error('Profil tidak lengkap dari server ASYAAI.');
    const user = {
      id: profile.id,
      name: profile.name || profile.email.split('@')[0],
      email: profile.email.toLowerCase(),
      role: profile.role === 'owner' ? 'owner' : 'user',
      membership: profile.membership || 'FREE',
      deep: !!profile.deep,
      expiredAt: profile.expiredAt || null,
      deepExpiredAt: profile.deepExpiredAt || null,
      createdAt: profile.createdAt || nowISO(),
      avatar: profile.avatar || null,
      authProvider: profile.authProvider || 'manual'
    };
    const index = state.users.findIndex(function (u) { return u.id === user.id; });
    if (index >= 0) state.users[index] = Object.assign(state.users[index], user);
    else state.users.push(user);
    state.user = sanitizeUser(user);
    verifiedOwnerId = user.role === 'owner' ? user.id : null;
    setAuthSession(session);
    saveNow();
    log('auth', action || 'manual-login', user.email);
    return state.user;
  }

  let saveTimer = null;
  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      // storage full → trim gallery then retry
      try {
        state.gallery = state.gallery.slice(0, 4);
        localStorage.setItem(KEY, JSON.stringify(state));
        A.toast('Storage penuh — galeri lama dibersihkan', 'warn');
      } catch (e2) {
        A.toast('Gagal menyimpan state (storage penuh)', 'bad');
      }
    }
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 120);
  }
  function saveNow() { clearTimeout(saveTimer); persist(); }

  /* ---------------- Membership ---------------- */
  function tierDef(id) {
    return state.owner.tiers[id] || A.DEFAULT_TIERS[id] || A.DEFAULT_TIERS.FREE;
  }
  function isOwner() {
    return !!(state.user && state.user.role === 'owner' && verifiedOwnerId === state.user.id);
  }
  function hasActiveMainTier(user) {
    return !!(user && (user.membership === 'PRO' || user.membership === 'VIP') &&
      (!user.expiredAt || new Date(user.expiredAt).getTime() >= Date.now()));
  }
  function membershipId() {
    if (!state.user) return 'FREE';
    if (isOwner()) return 'OWNER';
    let m = state.user.membership || 'FREE';
    if (m === 'DEEP-AI') {
      if ((state.user.expiredAt && new Date(state.user.expiredAt).getTime() < Date.now()) || deepExpired()) return 'FREE';
      return m;
    }
    if (state.user.expiredAt && new Date(state.user.expiredAt).getTime() < Date.now()) m = 'FREE';
    return A.TIER_RANK[m] == null ? 'FREE' : m;
  }
  function canDeep() {
    if (!state.user) return false;
    if (isOwner()) return true;
    if (deepExpired()) return false;
    if (state.user.membership === 'DEEP-AI' && state.user.expiredAt && new Date(state.user.expiredAt).getTime() < Date.now()) return false;
    return !!state.user.deep || state.user.membership === 'DEEP-AI';
  }
  function deepExpired() {
    return !!(state.user && state.user.deepExpiredAt && new Date(state.user.deepExpiredAt).getTime() < Date.now());
  }
  function modeTierId(mode) {
    if (mode === 'deep') return 'DEEP-AI';
    return membershipId() === 'OWNER' ? 'VIP' : membershipId();
  }
  function tierFor(mode) {
    return tierDef(modeTierId(mode));
  }
  function isUnlimited() { return isOwner(); }

  function usageFor(mode, day) {
    const d = day || today();
    state.usage[d] = state.usage[d] || {};
    state.usage[d][mode] = state.usage[d][mode] || { in: 0, out: 0 };
    return state.usage[d][mode];
  }
  function usedToday(mode) {
    const u = usageFor(mode);
    return u.in + u.out;
  }
  function dailyLimit(mode) {
    return isUnlimited() ? Infinity : Number(tierFor(mode).daily || 100000);
  }
  function usagePct(mode) {
    const lim = dailyLimit(mode);
    if (!isFinite(lim)) return 0;
    return A.clamp((usedToday(mode) / lim) * 100, 0, 100);
  }
  function remaining(mode) {
    const lim = dailyLimit(mode);
    if (!isFinite(lim)) return Infinity;
    return Math.max(0, lim - usedToday(mode));
  }
  function addUsage(mode, tin, tout) {
    const u = usageFor(mode);
    u.in += Math.max(0, Math.round(tin || 0));
    u.out += Math.max(0, Math.round(tout || 0));
    save();
  }
  function imageUsed(mode) {
    const d = today();
    state.images[d] = state.images[d] || {};
    return state.images[d][mode] || 0;
  }
  function imageLimit(mode) {
    if (isUnlimited()) return Infinity;
    return Number(tierFor(mode).images || 0);
  }
  function bumpImage(mode) {
    const d = today();
    state.images[d] = state.images[d] || {};
    state.images[d][mode] = (state.images[d][mode] || 0) + 1;
    save();
  }

  function resetAt() {
    // next 00:00 Asia/Jakarta
    const now = new Date();
    const jakarta = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }));
    const next = new Date(jakarta);
    next.setHours(24, 0, 0, 0);
    const diff = next - jakarta;
    return new Date(now.getTime() + diff);
  }

  /* ---------------- Guard ---------------- */
  function guard(mode, estimated) {
    if (isUnlimited()) return { ok: true };
    if (mode !== 'deep' && membershipId() === 'DEEP-AI' && canDeep()) {
      return { ok: false, code: 'main-chat-locked', message: 'Paket DEEP-AI hanya dapat memakai sesi/lab/agent terisolasi.' };
    }
    if (state.owner.maintenance.active && (mode === 'deep' ? false : state.owner.maintenance.chat)) {
      return { ok: false, code: 'maintenance', message: state.owner.maintenance.message };
    }
    if (mode === 'deep' && !canDeep()) {
      return { ok: false, code: 'deep-locked', message: 'DEEP-AI belum aktif di akun kamu.' };
    }
    const rem = remaining(mode);
    if (rem <= 0) {
      return { ok: false, code: 'limit', message: 'Ups, limit anda habis, silahkan login/melakukan pembayaran' };
    }
    const cap = Number(tierFor(mode).perSend || 3000);
    if (estimated && estimated > cap) {
      return { ok: false, code: 'cap', message: 'Prompt terlalu panjang untuk paket kamu. Ringkas dulu atau upgrade paket.' };
    }
    return { ok: true };
  }

  /* ---------------- Auth ---------------- */
  function sanitizeUser(u) {
    if (!u) return null;
    return {
      id: u.id, name: u.name, email: u.email, role: u.role,
      membership: u.membership, deep: !!u.deep, expiredAt: u.expiredAt,
      deepExpiredAt: u.deepExpiredAt, createdAt: u.createdAt, avatar: u.avatar || null
    };
  }
  function setSession(u) {
    verifiedOwnerId = null;
    state.user = sanitizeUser(u);
    saveNow();
  }
  function register(name, email, pass) {
    name = (name || '').trim();
    email = (email || '').trim().toLowerCase();
    if (name.length < 2) return { ok: false, message: 'Nama minimal 2 karakter.' };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, message: 'Email tidak valid.' };
    if ((pass || '').length < 8) return { ok: false, message: 'Password minimal 8 karakter.' };
    if (!/[A-Za-z]/.test(pass) || !/\d/.test(pass)) return { ok: false, message: 'Password harus kombinasi huruf dan angka.' };
    if (state.users.some(function (u) { return u.email === email; })) return { ok: false, message: 'Email sudah terdaftar. Silakan login.' };
    const u = {
      id: A.uid('usr'), name: name, email: email, passHash: hashPass(pass),
      role: 'user', membership: 'FREE', deep: false,
      expiredAt: null, createdAt: nowISO()
    };
    state.users.push(u);
    setSession(u);
    log('auth', 'manual-register', name + ' (' + email + ')');
    return { ok: true, user: sanitizeUser(u) };
  }
  /* Auto-sync: paket otomatis aktif jika pembayaran sudah terkonfirmasi */
  function syncPayments() {
    if (!state.user) return;
    let changed = false;
    state.owner.payments.forEach(function (p) {
      if (p.status === 'sukses' && !p.applied && (p.user === state.user.email || p.userId === state.user.id)) {
        const u = state.users.find(function (x) { return x.id === p.userId || x.email === p.user; });
        if (u) {
          if (p.membership === 'DEEP-AI') {
            u.deep = true;
            u.deepExpiredAt = new Date(Date.now() + 30 * 864e5).toISOString();
            if (!hasActiveMainTier(u)) {
              u.membership = 'DEEP-AI';
              u.expiredAt = u.deepExpiredAt;
            }
          } else {
            u.membership = p.membership;
            u.expiredAt = new Date(Date.now() + 30 * 864e5).toISOString();
          }
          p.applied = true;
          changed = true;
          log('membership', 'auto-activate', p.membership + ' otomatis aktif (pembayaran terkonfirmasi)');
          ownerLog('payment', 'AUTO-ACTIVE ' + p.membership + ' — ' + p.user);
        }
      }
    });
    if (changed) {
      const u = state.users.find(function (x) { return x.id === state.user.id; });
      if (u) state.user = sanitizeUser(u);
      saveNow();
    }
    return changed;
  }

  function login(email, pass) {
    email = (email || '').trim().toLowerCase();
    if ((pass || '').length < 8) return { ok: false, message: 'Password minimal 8 karakter.' };
    const u = state.users.find(function (x) { return x.email === email; });
    if (!u) return { ok: false, message: 'Akun tidak ditemukan. Daftar dulu.' };
    if (u.passHash !== hashPass(pass)) return { ok: false, message: 'Password salah.' };
    setSession(u);
    syncPayments();
    log('auth', 'manual-login', u.email);
    return { ok: true, user: sanitizeUser(u) };
  }
  function logout() {
    if (state.user) log('auth', 'logout', state.user.email);
    state.user = null;
    verifiedOwnerId = null;
    setAuthSession(null);
    saveNow();
  }
  function refreshUser() {
    if (!state.user) return;
    const u = state.users.find(function (x) { return x.id === state.user.id; });
    if (u) state.user = sanitizeUser(u);
  }
  function updateUser(patch) {
    if (!state.user) return;
    const u = state.users.find(function (x) { return x.id === state.user.id; });
    if (!u) return;
    Object.assign(u, patch);
    state.user = sanitizeUser(u);
    saveNow();
  }

  /* ---------------- License ---------------- */
  function activateLicense(rawKey) {
    const key = (rawKey || '').trim().toUpperCase();
    if (!key) return { ok: false, message: 'Masukkan license key.' };
    if (!state.user) return { ok: false, message: 'Login atau daftar dulu untuk memakai license key.', needAuth: true };
    const lic = state.owner.licenses.find(function (l) { return l.key.toUpperCase() === key; });
    if (!lic) return { ok: false, message: 'License key tidak ditemukan.' };
    if (lic.status === 'expired' || (lic.exp && new Date(lic.exp).getTime() < Date.now())) {
      return { ok: false, message: 'License key sudah expired.' };
    }
    if (lic.status === 'terpakai' && lic.usedBy && lic.usedBy !== state.user.email) {
      return { ok: false, message: 'License key sudah dipakai akun lain.' };
    }
    const u = state.users.find(function (x) { return x.id === state.user.id; });
    if (!u) return { ok: false, message: 'Akun tidak ditemukan.' };

    if (lic.membership === 'OWNER') {
      return { ok: false, message: 'Aktivasi OWNER hanya dapat dilakukan melalui Worker dengan akun BSD-SYBER terverifikasi.' };
    } else if (lic.membership === 'DEEP-AI') {
      u.deep = true;
      u.deepExpiredAt = new Date(Date.now() + 30 * 864e5).toISOString();
      if (!hasActiveMainTier(u)) {
        u.membership = 'DEEP-AI';
        u.expiredAt = u.deepExpiredAt;
      }
    } else {
      u.membership = lic.membership;
      u.expiredAt = new Date(Date.now() + 30 * 864e5).toISOString();
    }
    lic.status = 'terpakai';
    lic.usedBy = u.email;
    lic.usedAt = nowISO();
    setSession(u);
    log('membership', 'activate-license', lic.membership + ' via ' + key);
    ownerLog('license', 'Aktivasi ' + key + ' → ' + u.email);
    saveNow();
    return { ok: true, membership: lic.membership, user: sanitizeUser(u) };
  }

  /* ---------------- Payments ---------------- */
  function createPayment(membership, method) {
    if (!state.user) return { ok: false, message: 'Login dulu untuk melakukan pembayaran.', needAuth: true };
    const t = tierDef(membership);
    if (!t || !t.price) return { ok: false, message: 'Paket tidak valid.' };
    const p = {
      id: A.uid('pay'),
      userId: state.user.id,
      user: state.user.email,
      membership: membership,
      method: method,
      amount: t.price,
      status: 'pending',
      ts: nowISO()
    };
    state.owner.payments.unshift(p);
    saveNow();
    ownerLog('payment', 'Pending ' + membership + ' — ' + state.user.email + ' (' + A.fmtIDR(t.price) + ')');
    return { ok: true, payment: p };
  }
  function approvePayment(id) {
    const p = state.owner.payments.find(function (x) { return x.id === id; });
    if (!p || p.status !== 'pending') return { ok: false, message: 'Pembayaran tidak ditemukan atau sudah diproses.' };
    const u = state.users.find(function (x) { return x.id === p.userId || x.email === p.user; });
    if (!u) return { ok: false, message: 'Akun penerima pembayaran tidak ditemukan.' };
    p.status = 'sukses';
    p.approvedAt = nowISO();
    if (p.membership === 'DEEP-AI') {
      u.deep = true;
      u.deepExpiredAt = new Date(Date.now() + 30 * 864e5).toISOString();
      if (!hasActiveMainTier(u)) {
        u.membership = 'DEEP-AI';
        u.expiredAt = u.deepExpiredAt;
      }
    } else {
      u.membership = p.membership;
      u.expiredAt = new Date(Date.now() + 30 * 864e5).toISOString();
    }
    if (state.user && state.user.id === u.id) setSession(u);
    ownerLog('payment', 'APPROVED ' + p.membership + ' — ' + p.user);
    p.applied = true;
    p.autoStatus = 'aktif'; // status paket otomatis aktif setelah bayar
    log('membership', 'payment-confirmed', p.membership + ' otomatis aktif untuk ' + p.user);
    saveNow();
    return { ok: true, user: u };
  }

  /* ---------------- Logs ---------------- */
  function device() {
    const ua = navigator.userAgent || '';
    const m = ua.match(/(Chrome|Firefox|Edg|Safari|Opera)\/[\d.]+/);
    const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown';
    return (m ? m[0].split('/')[0] : 'Browser') + ' · ' + os;
  }
  function log(type, action, detail) {
    const entry = {
      ts: nowISO(),
      type: type,
      action: action,
      detail: detail || '',
      user: state.user ? state.user.email : 'guest',
      device: device()
    };
    state.activity.unshift(entry);
    state.activity = state.activity.slice(0, 300);
    save();
  }
  function ownerLog(type, detail) {
    state.owner.logs.unshift({ ts: nowISO(), type: type, detail: detail, by: state.user ? state.user.email : 'system' });
    state.owner.logs = state.owner.logs.slice(0, 500);
    save();
  }
  function userActivity() {
    if (!state.user) return [];
    if (isOwner()) return state.activity;
    return state.activity.filter(function (a) { return a.user === state.user.email; });
  }

  /* ---------------- Plugins / prefs ---------------- */
  function togglePlugin(id) {
    state.plugins[id] = !state.plugins[id];
    log('plugin', state.plugins[id] ? 'connect' : 'disconnect', id);
    save();
    return state.plugins[id];
  }
  function setPref(k, v) { state.prefs[k] = v; save(); }

  function resetAll() {
    localStorage.removeItem(KEY);
    location.reload();
  }

  A.store = {
    state: state,
    save: save,
    /* Fingerprint browser per lapisan kuota: disimpan di localStorage, jadi
       mode incognito/profil baru dapat identitas kuota tersendiri. */
    fingerprint: function () {
      let fp = null;
      try { fp = localStorage.getItem('asyaai.fp.v1'); } catch (e) { /* private mode */ }
      if (!fp) {
        const raw = [
          navigator.userAgent, navigator.language,
          (screen.width || 0) + 'x' + (screen.height || 0) + 'x' + (screen.colorDepth || 0),
          new Date().getTimezoneOffset(),
          String(Date.now()) + String(Math.random())
        ].join('|');
        fp = hashPass(raw).slice(0, 32);
        try { localStorage.setItem('asyaai.fp.v1', fp); } catch (e) { /* private mode */ }
      }
      return fp;
    },
    saveNow: saveNow,
    seed: seed,
    resetAll: resetAll,
    tierDef: tierDef,
    membershipId: membershipId,
    isOwner: isOwner,
    canDeep: canDeep,
    modeTierId: modeTierId,
    tierFor: tierFor,
    isUnlimited: isUnlimited,
    usageFor: usageFor,
    usedToday: usedToday,
    dailyLimit: dailyLimit,
    usagePct: usagePct,
    remaining: remaining,
    addUsage: addUsage,
    imageUsed: imageUsed,
    imageLimit: imageLimit,
    bumpImage: bumpImage,
    resetAt: resetAt,
    guard: guard,
    register: register,
    login: login,
    logout: logout,
    refreshUser: refreshUser,
    updateUser: updateUser,
    activateLicense: activateLicense,
    createPayment: createPayment,
    approvePayment: approvePayment,
    syncPayments: syncPayments,
    log: log,
    ownerLog: ownerLog,
    userActivity: userActivity,
    togglePlugin: togglePlugin,
    setPref: setPref,
    authSession: authSession,
    authToken: function () { const session = authSession(); return session && session.access_token || ''; },
    setAuthSession: setAuthSession,
    setRemoteSession: setRemoteSession,
    device: device,
    today: today
  };
})();