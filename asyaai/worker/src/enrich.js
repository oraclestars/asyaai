/**
 * ASYAAI Worker — chat enrichment (skill, websearch, MCP, plugin).
 * Semua builder best-effort: gagal apa pun TIDAK boleh menggagalkan chat,
 * cukup context-nya yang dilewati. Setiap fetch dibatasi timeout.
 */

const FETCH_TIMEOUT_MS = 7000;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ASYAAI/1.0';

async function fetchWithTimeout(url, options) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, Object.assign({ signal: ctrl.signal, headers: { 'User-Agent': UA } }, options || {}));
  } finally {
    clearTimeout(timer);
  }
}

function textOfContent(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join(' ');
  }
  return '';
}

function tokenize(text) {
  return new Set(String(text || '').toLowerCase().match(/[a-z0-9\u00c0-\u024f]{3,}/g) || []);
}

/* ------------------------------------------------------------------ */
/* Skill: pilih maksimal 3 skill aktif yang relevan dengan pesan user  */
/* ------------------------------------------------------------------ */
export async function buildSkillContext(db, mode, userText) {
  if (!db || !userText) return '';
  try {
    const rows = await db.get('skills?select=nama_skill,deskripsi,prompt_skill,min_tier&aktif=eq.true');
    const skills = (rows || []).filter((s) => !(mode === 'main' && s && s.min_tier === 'DEEP-AI'));
    if (!skills.length) return '';
    const query = tokenize(userText);
    if (!query.size) return '';
    const scored = [];
    for (const s of skills) {
      if (!s || !s.prompt_skill) continue;
      const bag = tokenize((s.nama_skill || '') + ' ' + (s.deskripsi || ''));
      let score = 0;
      for (const w of bag) if (query.has(w)) score++;
      if (score > 0) scored.push({ score, s });
    }
    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, 3).map((x) => x.s);
    if (!top.length) return '';
    const lines = top.map((s) =>
      '- ' + (s.nama_skill || 'skill') + ': ' + (s.prompt_skill || '').slice(0, 900)
    );
    return 'SKILL AKTIF (ikuti instruksi berikut bila relevan dengan permintaan user):\n' + lines.join('\n');
  } catch (error) {
    console.error('skill context failed', error.message);
    return '';
  }
}

/* ------------------------------------------------------------------ */
/* Plugin: daftar plugin yang user hubungkan + arahan pemanfaatannya    */
/* ------------------------------------------------------------------ */
const PLUGIN_HINTS = {
  figma: 'bantu siapkan design token, struktur frame, atau spesifikasi yang bisa diimpor ke Figma',
  canva: 'bantu susun konten template/brand kit siap tempel di Canva',
  cad: 'bantu hitung material/BOM dan deskripsikan layer DWG',
  capcut: 'bantu buat storyboard dan subtitle berformat siap impor CapCut',
  gmail: 'bantu tulis draft email lengkap (subjek + isi) yang tinggal ditempel',
  gcal: 'bantu susun judul, waktu, dan deskripsi event kalender yang tinggal dibuat',
  gdrive: 'bantu strukturkan dokumen/ringkasan siap simpan ke Drive',
  github: 'bantu tulis commit message, issue, PR description, atau langkah git yang presisi',
  gmaps: 'bantu siapkan alamat, rute, dan detail lokasi yang tinggal dicari atau dibuka di Google Maps'
};

export async function buildPluginContext(db, userId) {
  if (!db || !userId) return '';
  try {
    const rows = await db.get('user_plugins?select=plugin&user_id=eq.' + encodeURIComponent(userId));
    const names = (rows || []).map((r) => r && r.plugin).filter(Boolean);
    if (!names.length) return '';
    const lines = names.map((n) =>
      '- ' + n + ': ' + (PLUGIN_HINTS[n] || 'bantu siapkan konten dan format yang dapat langsung dipakai di ' + n)
    );
    return 'PLUGIN USER TERHUBUNG (mode asisten: persiapkan output siap pakai untuk plugin ini, jangan mengaku bisa mengakses akun user): ' + (names.join(', ')) + '.\n' + lines.join('\n');
  } catch (error) {
    console.error('plugin context failed', error.message);
    return '';
  }
}

/* ------------------------------------------------------------------ */
/* Websearch keyless (DuckDuckGo HTML) + pembaca halaman (r.jina.ai)   */
/* ------------------------------------------------------------------ */
const SEARCH_INTENT = /(^|\s)\/(search|websearch|cari)\b|websearch|cari di (web|internet|google)|googling|berita (terbaru|hari ini|terkini)|harga .{0,40}(terkini|sekarang|hari ini)|kabar (terbaru|terkini)|cuaca .{0,30}(hari ini|sekarang)|skor .{0,30}(hari ini|tadi)|latest (news|update)|search (the )?web|current(ly)? (price|weather|news)|tepat hari ini/i;

export function wantsWebSearch(text) {
  return SEARCH_INTENT.test(String(text || ''));
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, ' ');
}

function stripTags(s) {
  return decodeEntities(String(s || '').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
}

function unwrapDdgUrl(href) {
  let url = String(href || '');
  const m = url.match(/[?&]uddg=([^&]+)/);
  if (m) url = decodeURIComponent(m[1]);
  if (url.startsWith('//')) url = 'https:' + url;
  return url.startsWith('http') ? url : '';
}

function b64urlDecode(s) {
  try {
    let t = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (t.length % 4) t += '=';
    const bytes = Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch (error) {
    return '';
  }
}

function unwrapBingUrl(href) {
  // href Bing berbentuk ...?...&amp;u=a1<base64url>&amp;ntb=1 — 'u=a1' bisa
  // didahului ';' dari entitas &amp;, jadi jangan bergantung pada [?&].
  const m = String(href || '').match(/u=a1([A-Za-z0-9_-]+)/);
  if (m) {
    const decoded = b64urlDecode(m[1]);
    if (decoded.startsWith('http')) return decoded;
  }
  const direct = String(href || '');
  return direct.startsWith('http') && !/bing\.com\/ck/.test(direct) ? direct : '';
}

export function parseBingResults(html, max) {
  const results = [];
  const chunks = String(html || '').split('class="b_algo"').slice(1);
  for (const chunk of chunks) {
    if (results.length >= max) break;
    const link = chunk.match(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!link) continue;
    const url = unwrapBingUrl(link[1]);
    const title = stripTags(link[2]);
    if (!url || !title) continue;
    const cap = chunk.match(/class="b_caption"[^>]*>\s*<p[^>]*>([\s\S]*?)<\/p>/);
    results.push({ title, url, snippet: cap ? stripTags(cap[1]) : '' });
  }
  return results;
}

export async function webSearchResults(query, limit) {
  const max = Math.min(Math.max(limit || 5, 1), 8);
  const headers = {
    'Accept': 'text/html,application/xhtml+xml',
    'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8'
  };
  // Primer: Bing (markup b_algo, stabil & dapat diakses dari worker).
  try {
    const res = await fetchWithTimeout(
      'https://www.bing.com/search?q=' + encodeURIComponent(query) + '&count=' + (max + 3) + '&mkt=id-ID',
      { headers }
    );
    if (res.ok) {
      const results = parseBingResults(await res.text(), max);
      if (results.length) return results;
    }
  } catch (error) {
    console.error('bing search failed', error.message);
  }
  // Cadangan: DuckDuckGo HTML.
  const res = await fetchWithTimeout('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query), {
    headers: Object.assign({ 'Accept': 'text/html' }, headers)
  });
  if (!res.ok) throw new Error('search_status_' + res.status);
  const html = await res.text();
  const results = [];
  const blockRe = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  const snippetRe = /class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
  const snippets = [];
  let sm;
  while ((sm = snippetRe.exec(html)) && snippets.length < max * 2) snippets.push(stripTags(sm[1]));
  let m;
  while ((m = blockRe.exec(html)) && results.length < max) {
    const url = unwrapDdgUrl(m[1]);
    const title = stripTags(m[2]);
    if (!url || !title) continue;
    results.push({ title, url, snippet: snippets[results.length] || '' });
  }
  return results;
}

export function formatWebSearchContext(query, results) {
  if (!results || !results.length) return '';
  const lines = results.map((r, i) =>
    (i + 1) + '. ' + r.title + '\n   URL: ' + r.url + (r.snippet ? '\n   ' + r.snippet.slice(0, 260) : '')
  );
  return 'HASIL WEB SEARCH (DuckDuckGo, diambil saat ini) untuk "' + query + '". Gunakan sebagai referensi faktual, sebutkan sumbernya bila mengutip:\n' + lines.join('\n');
}

export async function readPageContent(url) {
  const clean = String(url || '').trim();
  if (!/^https:\/\/[^\s]+$/i.test(clean)) return '';
  try {
    const res = await fetchWithTimeout('https://r.jina.ai/' + clean, { headers: { 'Accept': 'text/plain' } });
    if (!res.ok) return '';
    const text = await res.text();
    return String(text || '').slice(0, 4000);
  } catch (error) {
    console.error('readPageContent failed', error.message);
    return '';
  }
}

export function extractFirstUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>"')\]]+/);
  return m ? m[0] : '';
}

/* ------------------------------------------------------------------ */
/* MCP bridge: registry server (env/app_settings) + tools/list         */
/* ------------------------------------------------------------------ */
export function parseMcpServers(raw) {
  if (!raw) return [];
  let list = raw;
  if (typeof raw === 'string') {
    try { list = JSON.parse(raw); } catch { return []; }
  }
  if (!Array.isArray(list)) return [];
  return list
    .map((s) => {
      if (!s || typeof s !== 'object') return null;
      const url = String(s.url || '').trim();
      const name = String(s.name || '').trim().slice(0, 40);
      if (!/^https:\/\/[^\s]+$/i.test(url) || !/^[a-z0-9_-]+$/i.test(name)) return null;
      const headers = {};
      if (s.headers && typeof s.headers === 'object') {
        for (const [k, v] of Object.entries(s.headers)) {
          if (/^[a-z0-9-]+$/i.test(k) && typeof v === 'string' && v.length < 600) headers[k] = v;
        }
      }
      return { name, url, headers };
    })
    .filter(Boolean)
    .slice(0, 5);
}

async function mcpRpc(server, method, params, id) {
  const res = await fetchWithTimeout(server.url, {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream' }, server.headers || {}),
    body: JSON.stringify({ jsonrpc: '2.0', id: id || 1, method, params: params || {} })
  });
  if (!res.ok) throw new Error('mcp_status_' + res.status);
  const text = await res.text();
  // MCP HTTP transport boleh balas SSE; ambil payload JSON pertama.
  const jsonLine = text.split('\n').reverse().find((l) => l.trim().startsWith('{'));
  const data = JSON.parse(jsonLine || text);
  if (data.error) throw new Error('mcp_error: ' + (data.error.message || 'unknown'));
  return data.result;
}

export async function mcpToolsList(server) {
  const result = await mcpRpc(server, 'tools/list', {}, 1);
  const tools = Array.isArray(result && result.tools) ? result.tools : [];
  return tools.slice(0, 12).map((t) => ({
    name: String(t.name || '').slice(0, 80),
    description: String(t.description || '').slice(0, 200),
    schema: t.inputSchema && typeof t.inputSchema === 'object' ? t.inputSchema : { type: 'object' }
  }));
}

export function formatMcpContext(serverTools) {
  const entries = serverTools.filter((s) => s.tools && s.tools.length);
  if (!entries.length) return '';
  const lines = [];
  for (const s of entries) {
    lines.push('Server "' + s.name + '":');
    for (const t of s.tools) lines.push('  - ' + t.name + ': ' + t.description);
  }
  return [
    'MCP TOOLS TERSEDIA (panggil HANYA bila user benar-benar butuh aksi eksternal ini):',
    lines.join('\n'),
    'Cara memanggil: akhiri balasanmu dengan satu blok kode berformat ```mcp berisi JSON:',
    '```mcp',
    '{"server":"<nama-server>","tool":"<nama-tool>","arguments":{...}}',
    '```',
    'Sistem akan menjalankan tool itu dan mengirim hasilnya sebagai pesan berikutnya, lalu kamu melanjutkan jawaban. Jangan mengarang hasil tool.'
  ].join('\n');
}

export async function buildMcpContext(servers) {
  if (!Array.isArray(servers) || !servers.length) return [];
  const out = [];
  for (const server of servers) {
    try {
      out.push({ name: server.name, tools: await mcpToolsList(server) });
    } catch (error) {
      console.error('mcp tools/list gagal untuk ' + server.name + ':', error.message);
      out.push({ name: server.name, tools: [] });
    }
  }
  return out;
}

export async function mcpToolCall(servers, serverName, toolName, args) {
  const server = (servers || []).find((s) => s.name === serverName);
  if (!server) throw new Error('server_tidak_ditemukan');
  const result = await mcpRpc(server, 'tools/call', {
    name: String(toolName || '').slice(0, 80),
    arguments: args && typeof args === 'object' ? args : {}
  }, 2);
  return result;
}
