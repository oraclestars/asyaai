/* ASYAAI — utilities: icons, markdown, toast, modal, misc */
(function () {
  const A = (window.A = window.A || {});

  /* ---------------- Icons (24×24 stroke, lucide-like) ---------------- */
  const P = {
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 8.6 8.6 0 0 1-3.9-.9L3 21l1.9-5.6a8.4 8.4 0 0 1-.9-3.9A8.5 8.5 0 0 1 12.5 3 8.4 8.4 0 0 1 21 11.5z"/>',
    terminal: '<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.8"/><path d="m21 15-5-5L5 21"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    plug: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8H6v4a6 6 0 0 0 12 0z"/>',
    crown: '<path d="M3 18h18l-1.6-9-4.9 4L12 5 9.5 13 4.6 9z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    menu: '<path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8z"/>',
    cat: '<path d="M4 10 3 4l5 3h8l5-3-1 6v5a5 5 0 0 1-5 5h-6a5 5 0 0 1-5-5z"/><path d="M9 13h.01M15 13h.01"/><path d="M10 17c1.2 1 2.8 1 4 0"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 19v3"/>',
    clip: '<path d="m21.4 11.6-8.5 8.5a5.6 5.6 0 0 1-8-8l8.6-8.5a3.7 3.7 0 0 1 5.3 5.3l-8.5 8.5a1.9 1.9 0 0 1-2.7-2.7l7.8-7.8"/>',
    sparkle: '<path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><path d="m5 5 2.5 2.5M16.5 16.5 19 19M19 5l-2.5 2.5M7.5 16.5 5 19"/>',
    map: '<path d="m9 3-6 3v15l6-3 6 3 6-3V3l-6 3z"/><path d="M9 3v15M15 6v15"/>',
    bug: '<rect x="7" y="7" width="10" height="13" rx="5"/><path d="M12 2v5M4 10h3M17 10h3M4 16h3M17 16h3M6 4l2 2M18 4l-2 2"/>',
    book: '<path d="M4 4h7a3 3 0 0 1 3 3v13a2.5 2.5 0 0 0-2.5-2.5H4z"/><path d="M20 4h-4a2 2 0 0 0-2 2v14a2.5 2.5 0 0 1 2.5-2.5H20z"/>',
    code: '<path d="m8 6-6 6 6 6M16 6l6 6-6 6"/>',
    flask: '<path d="M9 3h6M10 3v6L4.5 18A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-3L14 9V3"/><path d="M7 15h10"/>',
    flame: '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-2 4-2 6-1-1-2-3-2-5-2 2-6 5-6 9 0 4 3 7 7 7z"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    restore: '<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>',
    minimize: '<path d="M6 9l6 6 6-6"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6"/><path d="M10 11v6M14 11v6"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 21h16"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    key: '<circle cx="8" cy="12" r="4"/><path d="m12 12 9 0M18 12v4M15 12v3"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    external: '<path d="M15 3h6v6"/><path d="m10 14 11-11"/><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.2A9.8 9.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3 4"/><path d="M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.4-1"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
    volume: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/>',
    palette: '<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="9" r="1.2"/><circle cx="15.5" cy="9" r="1.2"/><circle cx="9" cy="15" r="1.2"/>',
    tool: '<path d="M14.7 6.3a4 4 0 0 0 5 5L21 21H3L12.7 11.3a4 4 0 0 1 2-5z"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    network: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5v4M6.5 17l4-3.5M17.5 17l-4-3.5"/>',
    robot: '<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 3v4M8 12h.01M16 12h.01M9 16h6"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M3 11h18"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="m2 7 10 7 10-7"/>',
    drive: '<path d="m8 3 8 0 5 9-8 0z"/><path d="M8 3 3 12l5 9 4-9z"/><path d="m16 12 4 9H8l-1-2"/>',
    figma: '<path d="M8 3h4v6H8a3 3 0 0 1 0-6z"/><path d="M12 3h4a3 3 0 0 1 0 6h-4z"/><path d="M8 9h4v6H8a3 3 0 0 1 0-6z"/><circle cx="16" cy="12" r="3"/><path d="M8 15h4v3a3 3 0 1 1-4-3z"/>',
    canva: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5c-3-1.5-6 .5-6 3.5s3 5 6 3.5"/>',
    cad: '<path d="M3 21 12 3l9 18z"/><path d="M7 15h10"/>',
    capcut: '<rect x="3" y="4" width="18" height="16" rx="4"/><path d="M10 9v6l5-3z"/>',
    wand: '<path d="m3 21 12-12M14 4l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14 0 18M12 3c-3 3.5-3 14 0 18"/>',
    layers: '<path d="m12 2 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
    brain: '<path d="M9 3a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3h1V3z"/><path d="M15 3a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3h-1V3z"/>',
    bot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M8 22v-3M16 22v-3"/>',
    wrench: '<path d="M14.7 6.3a4 4 0 0 0 5 5l-9.4 9.4a3 3 0 0 1-4.3-4.3z"/>',
    cloud: '<path d="M17.5 19a4.5 4.5 0 0 0 .5-9 6 6 0 0 0-11.6 1.6A3.5 3.5 0 0 0 7 19z"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5"/><path d="M4 3h16"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
    alert: '<path d="M12 3 2 21h20z"/><path d="M12 9v5M12 17h.01"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
    play: '<path d="M6 3l14 9-14 9z"/>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
    monitor: '<rect x="2" y="4" width="20" height="13" rx="2.5"/><path d="M8 21h8M12 17v4"/>',
    tablet: '<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M11 18h2"/>',
    accessibility: '<circle cx="12" cy="4" r="2"/><path d="M4 8h16M12 8v6M12 14l-4 7M12 14l4 7"/>',
    chevronleft: '<path d="m15 18-6-6 6-6"/>',
    chevronright: '<path d="m9 18 6-6-6-6"/>',
    panelright: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/>'
  };

  A.icon = function (name, cls) {
    const p = P[name] || P.info;
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  };

  /* Brand mark ASYAAI (sama dengan logo sidebar/hero) — dipakai avatar chat
   * dan logo composer agar identitas visual konsisten di semua theme. */
  A.brandMark = function () {
    return '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 50 32 10l22 40H44l-4-8H24l-4 8z" fill="currentColor"/><circle cx="32" cy="46" r="3" fill="currentColor"/></svg>';
  };

  A.hydrateIcons = function (root) {
    (root || document).querySelectorAll('[data-icon]').forEach(function (el) {
      if (el.dataset.iconDone === '1') return;
      const name = el.dataset.icon;
      const hasContent = el.children.length > 0 || el.textContent.trim().length > 0;
      if (hasContent) {
        const span = document.createElement('span');
        span.className = 'ico';
        span.innerHTML = A.icon(name);
        el.insertBefore(span, el.firstChild);
      } else {
        el.innerHTML = A.icon(name);
        el.classList.add('ico');
      }
      el.dataset.iconDone = '1';
    });
  };

  /* ---------------- Basic helpers ---------------- */
  A.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  A.uid = function (p) {
    return (p || 'id') + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  };
  A.clamp = function (n, a, b) { return Math.min(b, Math.max(a, n)); };
  A.debounce = function (fn, ms) {
    let t; return function () { const a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); };
  };
  A.copy = function (text) {
    const done = function () { A.toast('Tersalin ke clipboard', 'good'); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(function () { A.copyFallback(text, done); });
    } else A.copyFallback(text, done);
  };
  A.copyFallback = function (text, done) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try {
      if (document.execCommand('copy')) done && done();
      else A.toast('Gagal menyalin', 'bad');
    } catch (e) { A.toast('Gagal menyalin', 'bad'); }
    ta.remove();
  };
  A.fmtIDR = function (n) {
    return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
  };
  A.fmtNum = function (n) { return Number(n || 0).toLocaleString('id-ID'); };
  A.fmtDate = function (iso) {
    if (!iso) return '—';
    try { return new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }); }
    catch (e) { return iso; }
  };
  A.clock = function (ts) {
    try {
      return new Date(ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
    } catch (e) { return ''; }
  };
  A.dayKey = function (d) {
    const date = d || new Date();
    try {
      return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    } catch (e) { return date.toISOString().slice(0, 10); }
  };
  A.estimateTokens = function (text) {
    const s = String(text || '');
    if (!s) return 0;
    // ~4 chars per token for latin, ~2 for CJK
    const cjk = (s.match(/[\u3000-\u9fff\uac00-\ud7af]/g) || []).length;
    return Math.max(1, Math.ceil((s.length - cjk) / 4 + cjk / 1.7));
  };
  A.escapeRe = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };

  /* ---------------- Markdown renderer ---------------- */
  const KEYWORDS = {
    js: 'const let var function return if else for while class new async await import from export default try catch throw typeof instanceof this null undefined true false switch case break continue of in delete void yield static get set extends super do',
    ts: 'const let var function return if else for while class new async await import from export default try catch throw typeof instanceof this null undefined true false interface type enum implements private public readonly as extends abstract',
    py: 'def class return if elif else for while import from as try except finally with lambda pass raise yield global nonlocal assert del in is not and or None True False async await self',
    html: '', css: '', json: '', sql: 'SELECT FROM WHERE INSERT INTO VALUES UPDATE SET DELETE JOIN LEFT RIGHT INNER OUTER ON GROUP BY ORDER LIMIT OFFSET CREATE TABLE PRIMARY KEY FOREIGN REFERENCES ALTER DROP INDEX AND OR NOT NULL DEFAULT AS DISTINCT COUNT SUM AVG MAX MIN',
    bash: 'cd ls mkdir rm cp mv echo export sudo apt npm npx node git curl wget cat grep sed awk chmod chown docker compose run build if then fi for do done',
    sh: 'cd ls mkdir rm cp mv echo export sudo apt npm npx node git curl wget cat grep sed awk chmod chown docker compose run build if then fi for do done'
  };

  function highlight(code, lang) {
    lang = (lang || '').toLowerCase();
    const map = { javascript: 'js', typescript: 'ts', python: 'py', shell: 'bash', zsh: 'bash' };
    lang = map[lang] || lang;
    let s = A.esc(code);
    const store = [];
    const put = function (html) {
      store.push(html);
      return String.fromCharCode(0xE000 + store.length - 1);
    };

    // strings first (so comment markers inside strings are safe)
    s = s.replace(/("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)/g, function (m) {
      return put('<span class="tok-s">' + m + '</span>');
    });

    // comments per language family
    let comRe;
    if (lang === 'sql') comRe = /(--[^\n]*|\/\*[\s\S]*?\*\/)/g;
    else if (lang === 'css') comRe = /(\/\*[\s\S]*?\*\/)/g;
    else if (lang === 'html' || lang === 'xml') comRe = /(<!--[\s\S]*?-->)/g;
    else comRe = /(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)/g;
    s = s.replace(comRe, function (m) { return put('<span class="tok-c">' + m + '</span>'); });

    const kw = (KEYWORDS[lang] || KEYWORDS.js).split(/\s+/).filter(Boolean);
    if (kw.length) {
      const re = new RegExp('\\b(' + kw.join('|') + ')\\b', 'g');
      s = s.replace(re, '<span class="tok-k">$1</span>');
    }
    s = s.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-n">$1</span>');
    s = s.replace(/[\uE000-\uF8FF]/g, function (ch) {
      return store[ch.charCodeAt(0) - 0xE000] || ch;
    });
    return s;
  }

  function inlineMd(text) {
    let s = text;
    // protect inline code
    const codes = [];
    s = s.replace(/`([^`\n]+)`/g, function (_, c) {
      codes.push('<code>' + c + '</code>'); return '\u0002' + (codes.length - 1) + '\u0002';
    });
    // links
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (_, label, url) {
      return '<a href="' + url.replace(/"/g, '&quot;') + '" target="_blank" rel="noopener noreferrer">' + label + '</a>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~]+)~~/g, '<s>$1</s>');
    s = s.replace(/\u0002(\d+)\u0002/g, function (_, i) { return codes[+i]; });
    return s;
  }

  A.md = function (src) {
    if (!src) return '';
    let text = String(src).replace(/\r\n?/g, '\n');

    // fenced code blocks → placeholders
    const blocks = [];
    text = text.replace(/```([\w+-]*)\n?([\s\S]*?)(?:```|$)/g, function (_, lang, code) {
      const l = (lang || '').trim();
      const body = code.replace(/\n$/, '');
      const previewAction = /^(html?|xhtml)$/i.test(l)
        ? '<button type="button" data-live-canvas aria-label="Live Canvas">' + A.icon('wand') + '<span>Live Canvas</span></button>'
        : '';
      blocks.push(
        '<div class="code-block"><div class="code-head"><span>' + A.esc(l || 'code') +
        '</span><div class="code-actions"><button type="button" data-copy-code aria-label="Copy code">' + A.icon('copy') + '<span>copy</span></button>' +
        previewAction +
        '<button type="button" data-share-code aria-label="Share code">' + A.icon('external') + '<span>share</span></button></div></div>' +
        '<pre><code>' + highlight(body, l) + '</code></pre></div>'
      );
      return '\n\u0000BLOCK' + (blocks.length - 1) + '\u0000\n';
    });

    const lines = A.esc(text).split('\n');
    const out = [];
    let i = 0;
    let listType = null;

    const closeList = function () { if (listType) { out.push('</' + listType + '>'); listType = null; } };

    while (i < lines.length) {
      let line = lines[i];

      // code placeholder
      const ph = line.match(/^\u0000BLOCK(\d+)\u0000$/);
      if (ph) { closeList(); out.push(blocks[+ph[1]]); i++; continue; }

      // blank
      if (!line.trim()) { closeList(); i++; continue; }

      // heading
      let m = line.match(/^(#{1,4})\s+(.*)$/);
      if (m) {
        closeList();
        const lv = m[1].length;
        out.push('<h' + lv + '>' + inlineMd(m[2]) + '</h' + lv + '>');
        i++; continue;
      }

      // hr
      if (/^\s*([-*_])\1{2,}\s*$/.test(line)) { closeList(); out.push('<hr>'); i++; continue; }

      // table
      if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1]) && /-/.test(lines[i + 1])) {
        closeList();
        const cells = function (row) {
          return row.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(function (c) { return inlineMd(c.trim()); });
        };
        let html = '<div class="table-wrap markdown-table-wrap"><div class="table-actions">' +
          '<button type="button" data-copy-table aria-label="Copy table">' + A.icon('copy') + '<span>Copy table</span></button>' +
          '<button type="button" data-share-table aria-label="Share table">' + A.icon('external') + '<span>Share table</span></button>' +
          '</div><table><thead><tr>';
        cells(line).forEach(function (c) { html += '<th>' + c + '</th>'; });
        html += '</tr></thead><tbody>';
        i += 2;
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
          html += '<tr>';
          cells(lines[i]).forEach(function (c) { html += '<td>' + c + '</td>'; });
          html += '</tr>'; i++;
        }
        html += '</tbody></table></div>';
        out.push(html); continue;
      }

      // blockquote
      if (/^\s*&gt;\s?/.test(line)) {
        closeList();
        let buf = [];
        while (i < lines.length && /^\s*&gt;\s?/.test(lines[i])) {
          buf.push(lines[i].replace(/^\s*&gt;\s?/, '')); i++;
        }
        out.push('<blockquote>' + inlineMd(buf.join('<br>')) + '</blockquote>');
        continue;
      }

      // ordered list
      m = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
      if (m) {
        if (listType !== 'ol') { closeList(); out.push('<ol>'); listType = 'ol'; }
        out.push('<li>' + inlineMd(m[2]) + '</li>'); i++;
        continue;
      }
      // unordered list
      m = line.match(/^\s*[-*+]\s+(.*)$/);
      if (m) {
        if (listType !== 'ul') { closeList(); out.push('<ul>'); listType = 'ul'; }
        out.push('<li>' + inlineMd(m[1]) + '</li>'); i++;
        continue;
      }

      // paragraph
      closeList();
      let para = [line];
      i++;
      while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*[-*+]\s|\s*\d+[.)]\s|\s*&gt;|\u0000BLOCK)/.test(lines[i])) {
        para.push(lines[i]); i++;
      }
      out.push('<p>' + inlineMd(para.join('<br>')) + '</p>');
    }
    closeList();
    return out.join('\n');
  };

  /* ---------------- Toast ---------------- */
  A.toast = function (msg, kind, ms) {
    const root = document.getElementById('toastRoot');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    const ic = kind === 'good' ? 'check' : kind === 'bad' ? 'x' : kind === 'warn' ? 'alert' : 'info';
    el.innerHTML = A.icon(ic) + '<span>' + A.esc(msg) + '</span>';
    root.appendChild(el);
    const ttl = ms || (kind === 'bad' ? 5200 : 3200);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { el.remove(); }, 220);
    }, ttl);
  };

  /* ---------------- Modal ---------------- */
  A.modal = function (opts) {
    const root = document.getElementById('modalRoot');
    const back = document.createElement('div');
    back.className = 'modal-back';
    const box = document.createElement('div');
    box.className = 'modal';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.innerHTML =
      '<button class="icon-btn modal-close" aria-label="Tutup" data-x>' + A.icon('x') + '</button>' +
      (opts.title ? '<h3>' + A.esc(opts.title) + '</h3>' : '') +
      (opts.sub ? '<p class="m-sub">' + A.esc(opts.sub) + '</p>' : '') +
      '<div class="modal-body"></div>' +
      '<div class="modal-actions"></div>';
    back.appendChild(box);

    const body = box.querySelector('.modal-body');
    if (typeof opts.body === 'string') body.innerHTML = opts.body;
    else if (opts.body) body.appendChild(opts.body);

    const actions = box.querySelector('.modal-actions');
    const close = function () {
      back.remove();
      document.removeEventListener('keydown', onKey);
      opts.onClose && opts.onClose();
    };
    (opts.actions || []).forEach(function (a) {
      const b = document.createElement('button');
      b.className = 'btn ' + (a.kind || '');
      b.textContent = a.label;
      b.addEventListener('click', function () {
        const r = a.onClick ? a.onClick(box, close) : undefined;
        if (a.close !== false && r !== false) close();
      });
      actions.appendChild(b);
    });
    if (!(opts.actions || []).length) actions.remove();

    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    box.querySelector('[data-x]').addEventListener('click', close);
    const onKey = function (e) { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);

    root.appendChild(back);
    if (opts.autofocus) {
      const f = box.querySelector(opts.autofocus);
      f && setTimeout(function () { f.focus(); }, 40);
    }
    return close;
  };

  A.confirm = function (title, message, onYes, yesLabel, danger) {
    A.modal({
      title: title,
      sub: message,
      actions: [
        { label: 'Batal', kind: 'ghost' },
        { label: yesLabel || 'Lanjut', kind: danger ? 'danger' : 'primary', onClick: function () { onYes && onYes(); } }
      ]
    });
  };

  /* ---------------- Stylized QR (demo, not scannable) ---------------- */
  A.qrCanvas = function (text, size) {
    const canvas = document.createElement('canvas');
    const n = 25; size = size || 168;
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#0b1220';
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    const cell = size / n;
    const rnd = function (x, y) {
      let v = h ^ (x * 374761393) ^ (y * 668265263);
      v = Math.imul(v ^ (v >>> 13), 1274126177);
      return ((v ^ (v >>> 16)) >>> 0) / 4294967295;
    };
    const finder = function (ox, oy) {
      ctx.fillRect(ox * cell, oy * cell, 7 * cell, 7 * cell);
      ctx.fillStyle = '#fff'; ctx.fillRect((ox + 1) * cell, (oy + 1) * cell, 5 * cell, 5 * cell);
      ctx.fillStyle = '#0b1220'; ctx.fillRect((ox + 2) * cell, (oy + 2) * cell, 3 * cell, 3 * cell);
    };
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const inFinder = (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
        if (inFinder) continue;
        if (rnd(x, y) > 0.52) ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
    return canvas;
  };

  /* ---------------- Speech ----------------
   * TTS: coba TTS server (POST /voice → audioBase64) dulu; gagal/tidak ada
   * endpoint → fallback speechSynthesis browser.
   * A.stopSpeaking() menghentikan keduanya; A.speaking() true saat masih
   * memutar audio, dipakai tombol speaker untuk toggle play/stop.
   */
  let currentAudio = null;
  let currentAudioStopped = false;

  A.stopSpeaking = function () {
    currentAudioStopped = true;
    if (currentAudio) {
      try { currentAudio.pause(); currentAudio.currentTime = 0; } catch (e) {}
      currentAudio = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  };

  A.speaking = function () {
    if (currentAudio && !currentAudio.paused) return true;
    return !!(('speechSynthesis' in window) && window.speechSynthesis.speaking);
  };

  A.speak = function (text, onEnded) {
    const clean = String(text).replace(/```[\s\S]*?```/g, ' kode ').replace(/[#*_>`|]/g, ' ').slice(0, 700);
    const finish = function () { if (typeof onEnded === 'function') onEnded(); };
    const speakBrowser = function () {
      if (currentAudioStopped) return;
      if (!('speechSynthesis' in window)) { A.toast('TTS tidak didukung browser ini', 'warn'); finish(); return; }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = 'id-ID'; u.rate = 1.02;
      u.onend = finish;
      u.onerror = finish;
      window.speechSynthesis.speak(u);
    };
    A.stopSpeaking();
    currentAudioStopped = false;
    if (A.api && A.api.speakServer && (A.state.api && A.state.api.endpoint)) {
      A.api.speakServer(clean).then(function (data) {
        if (!data || !data.audioBase64) throw new Error('TTS server tidak mengembalikan audio.');
        if (currentAudioStopped) return;
        currentAudio = new Audio('data:' + (data.mime || 'audio/mpeg') + ';base64,' + data.audioBase64);
        currentAudio.onended = function () { currentAudio = null; finish(); };
        return currentAudio.play();
      }).catch(function (error) {
        // Stop manual bukan kegagalan — jangan fallback ke browser TTS.
        if (currentAudioStopped) return;
        console.warn('TTS server gagal, fallback browser:', error && error.message);
        speakBrowser();
      });
      return;
    }
    speakBrowser();
  };

  /* Voice input: rekam MediaRecorder (audio/webm, maks ~30 detik) lalu kirim
   * ke Worker (POST /voice multipart). Jika gagal / 503 voice_not_configured,
   * fallback ke SpeechRecognition browser. API callback tetap sama:
   * A.voiceInput(onText, onEnd) → objek dengan .stop().
   */
  A.voiceInput = function (onText, onEnd) {
    let finished = false;
    const done = function () { if (!finished) { finished = true; onEnd && onEnd(); } };

    const startBrowserRecognition = function () {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        const hint = (A.state.user && A.state.api.endpoint)
          ? 'Voice input tidak didukung browser ini. Pakai Chrome/Edge.'
          : 'Voice input butuh login (transkripsi server) atau browser Chrome/Edge.';
        A.toast(hint, 'warn', 4200);
        done();
        return null;
      }
      const rec = new SR();
      rec.lang = 'id-ID'; rec.interimResults = false; rec.continuous = false;
      rec.onresult = function (e) {
        const t = Array.from(e.results).map(function (r) { return r[0].transcript; }).join(' ');
        onText && onText(t);
      };
      rec.onerror = function () { A.toast('Voice input gagal. Cek izin mikrofon.', 'bad'); done(); };
      rec.onend = function () { done(); };
      try { rec.start(); } catch (e) { done(); }
      return rec;
    };

    const recordAndTranscribe = async function () {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
        return startBrowserRecognition();
      }
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (e) {
        A.toast('Izin mikrofon ditolak.', 'bad');
        done();
        return null;
      }
      let recorder;
      try {
        recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      } catch (e) {
        recorder = new MediaRecorder(stream);
      }
      const chunks = [];
      recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      recorder.onstop = async function () {
        stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (!blob.size) { done(); return; }
        try {
          const data = await A.api.transcribeVoice(blob, (A.state.prefs && A.state.prefs.lang) || 'id');
          const text = String((data && data.text) || '').trim();
          if (text) onText && onText(text);
          else A.toast('Suara tidak terdeteksi.', 'warn');
          done();
        } catch (err) {
          // Gagal server (termasuk 503 voice_not_configured) → fallback browser.
          startBrowserRecognition();
        }
      };
      recorder.start();
      // Hard cap 30 detik agar rekaman tidak menggantung.
      setTimeout(function () {
        try { if (recorder.state === 'recording') recorder.stop(); } catch (e) {}
      }, 30000);
      return {
        stop: function () {
          try { if (recorder.state !== 'inactive') recorder.stop(); } catch (e) {}
        }
      };
    };

    // Guest: server transcription needs a login (401) — skip straight to the
    // browser recogniser so the mic button never produces a dead-end error.
    if (A.state.api && A.state.api.endpoint && A.state.user) return recordAndTranscribe();
    return startBrowserRecognition();
  };

  /* ---------------- Misc ---------------- */
  A.safeParse = function (str, fallback) {
    try { return JSON.parse(str); } catch (e) { return fallback; }
  };
  A.download = function (name, text, type) {
    const blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  };
  /* ---------- Web Crypto (BYOK sealing) ----------
   * The passphrase never leaves the device: it derives an AES-GCM key with
   * PBKDF2, seals the provider key locally, and only the sealed blob is sent.
   */
  function bytesToB64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }
  function b64ToBytes(value) {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  A.crypto = {
    available: function () {
      return !!(window.crypto && crypto.subtle && crypto.subtle.deriveKey);
    },
    randomSalt: function () {
      return bytesToB64(crypto.getRandomValues(new Uint8Array(16)));
    },
    deriveKey: async function (passphrase, salt, iterations) {
      const base = await crypto.subtle.importKey(
        'raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']
      );
      return crypto.subtle.deriveKey(
        {
          name: 'PBKDF2',
          salt: b64ToBytes(salt),
          iterations: Number(iterations) || 210000,
          hash: 'SHA-256',
        },
        base,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
    },
    seal: async function (key, text) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const sealed = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(text)
      );
      return { ciphertext: bytesToB64(new Uint8Array(sealed)), iv: bytesToB64(iv) };
    },
    open: async function (key, ciphertext, iv) {
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: b64ToBytes(iv) }, key, b64ToBytes(ciphertext)
      );
      return new TextDecoder().decode(plain);
    },
  };

  A.sha256 = async function (text) {
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    }
    // fallback (non-crypto environments)
    let h = 0;
    for (let i = 0; i < text.length; i++) { h = (h * 31 + text.charCodeAt(i)) | 0; }
    return 'fb' + Math.abs(h).toString(16) + text.length.toString(16);
  };
})();
