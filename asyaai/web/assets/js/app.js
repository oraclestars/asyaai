/* ASYAAI — app shell, routing, themes, panels */
(function () {
  const A = (window.A = window.A || {});
  const S = function () { return A.store; };
  const $ = function (id) { return document.getElementById(id); };
  const DEFAULT_WORKER_ENDPOINT = 'https://asyaai-worker.sy1ah.workers.dev';

  let currentView = 'chat';
  let audioCtx = null;
  let gatewayConfig = null;
  let gatewayConfigLoading = false;

  /* ---------------- Theme / prefs ---------------- */
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', A.state.theme === 'dark' ? 'dark' : 'light');
    const btn = $('themeBtn');
    if (btn) {
      btn.innerHTML = A.icon(A.state.theme === 'dark' ? 'sun' : 'moon');
      btn.setAttribute('aria-label', A.state.theme === 'dark' ? 'Mode terang' : 'Mode gelap');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', A.state.theme === 'dark' ? '#070a12' : '#4d6bfe');
  }

  function applyPrefs() {
    document.body.classList.toggle('reduce-motion', !!A.state.prefs.reduceMotion);
    if (A.state.prefs.mascot) A.mascot.mount(); else A.mascot.unmount();
    const mb = $('mascotBtn');
    if (mb) {
      mb.classList.toggle('is-on', !!A.state.prefs.mascot);
      mb.innerHTML = A.icon('cat');
      mb.setAttribute('aria-label', A.state.prefs.mascot ? 'Sembunyikan CAT' : 'Tampilkan CAT');
    }
  }

  function toggleTheme() {
    if (A.state.mode === 'deep') {
      A.toast('DEEP-AI memakai red canvas (isolated). Keluar ke mode ASYAAI untuk ganti tema.', 'warn', 3600);
      return;
    }
    A.state.theme = A.state.theme === 'dark' ? 'light' : 'dark';
    S().saveNow();
    applyTheme();
    sfx('tap');
    A.toast(A.state.theme === 'dark' ? 'Dark Neon aktif' : 'Light Neobrutalism aktif', 'good');
  }

  /* ---------------- SFX ---------------- */
  function sfx(kind) {
    if (!A.state.prefs.sfx) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const t = audioCtx.currentTime;
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.connect(g); g.connect(audioCtx.destination);
      const freq = kind === 'done' ? 660 : kind === 'send' ? 520 : 440;
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (kind === 'done') o.frequency.exponentialRampToValueAtTime(880, t + 0.12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.start(t); o.stop(t + 0.18);
    } catch (e) { /* audio not allowed yet */ }
  }

  /* ---------------- Chrome ---------------- */
  function renderChrome() {
    const st = S();
    const badge = $('statusBadge');
    if (badge) {
      let txt = 'FREE', cls = 'badge status-badge tier-free';
      if (!A.state.user) { txt = 'FREE'; cls = 'badge status-badge tier-free'; }
      else if (st.isOwner()) { txt = 'OWNER'; cls = 'badge status-badge tier-deep'; }
      else {
        const m = st.membershipId();
        txt = m === 'FREE' ? 'FREE' : m + (m === 'DEEP-AI' ? ' • Isolated' : ' • Aktif');
        cls = 'badge status-badge ' + (m === 'PRO' ? 'tier-pro' : m === 'VIP' ? 'tier-vip' : m === 'DEEP-AI' ? 'tier-deep' : 'tier-free');
        if (st.canDeep() && m !== 'DEEP-AI') txt += ' + DEEP';
      }
      badge.textContent = txt;
      badge.className = cls;
      badge.title = st.isOwner() ? 'Owner unlimited' : (A.state.user ? 'Membership aktif' : 'Tanpa login');
    }

    const initial = A.state.user ? (A.state.user.name || 'U')[0].toUpperCase() : 'G';
    ['avatarBtn', 'sideAvatar'].forEach(function (id) {
      const el = $(id); if (el) el.textContent = initial;
    });
    const sn = $('sideName');
    const sp = $('sidePlan');
    if (sn) sn.textContent = A.state.user ? A.state.user.name : 'Guest';
    if (sp) sp.textContent = A.account.planLabel();

    const deepBtn = $('deepModeBtn');
    if (deepBtn) {
      const lock = $('deepLockBadge');
      if (lock) lock.style.display = st.canDeep() ? 'none' : 'inline-flex';
    }
    const navOwner = document.querySelector('.nav-owner');
    if (navOwner) navOwner.hidden = !ownerAccess();

    // Deployment config is platform plumbing, not a customer feature.
    const navDeploy = document.querySelector('.nav-deploy');
    if (navDeploy) navDeploy.hidden = !ownerAccess();

    const mb = $('mascotBtn');
    if (mb) mb.classList.toggle('is-on', !!A.state.prefs.mascot);

    A.account.applyWelcome();
    A.chat.updateHints();
  }

  /* ---------------- Owner host ----------------
   * The owner console ships on its own Pages project (wrangler.owner.toml) and
   * only that build sets <body data-owner-host>. On the public host there is no
   * nav entry and no reachable view, so a customer holding an owner session
   * still cannot open the panel from asyaai.pages.dev.
   */
  function isOwnerHost() {
    return document.body.hasAttribute('data-owner-host');
  }

  function ownerAccess() {
    return isOwnerHost() && S().isOwner() && A.api.ownerPanelEnabled();
  }

  /* ---------------- Sinkronisasi Worker (plugins, settings, skills) ---------------- */

  /* Terapkan object settings dari Worker (app_settings) ke state lokal. */
  function applySettingsToState(settings) {
    if (!settings || typeof settings !== 'object') return false;
    let applied = false;
    if (settings.tiers && typeof settings.tiers === 'object') {
      Object.keys(settings.tiers).forEach(function (id) {
        const patch = settings.tiers[id];
        if (!patch || typeof patch !== 'object') return;
        if (!A.state.owner.tiers[id]) {
          A.state.owner.tiers[id] = JSON.parse(JSON.stringify(A.DEFAULT_TIERS[id] || { id: id, name: id }));
        }
        ['price', 'daily', 'perSend', 'images'].forEach(function (field) {
          if (patch[field] != null && isFinite(Number(patch[field]))) {
            A.state.owner.tiers[id][field] = Number(patch[field]);
            applied = true;
          }
        });
      });
    }
    if (settings.maintenance && typeof settings.maintenance === 'object') {
      A.state.owner.maintenance = Object.assign({}, A.state.owner.maintenance, settings.maintenance);
      applied = true;
    }
    if (settings.pengumuman != null) { A.state.owner.announcement = settings.pengumuman; applied = true; }
    if (settings.payment_bca != null) { A.state.owner.payment_bca = settings.payment_bca; applied = true; }
    if (settings.payment_qris != null) { A.state.owner.payment_qris = settings.payment_qris; applied = true; }
    if (settings.models && typeof settings.models === 'object') {
      A.state.owner.models = Object.assign({}, A.state.owner.models, settings.models);
      applied = true;
    }
    if (settings.temperature != null && isFinite(Number(settings.temperature))) {
      A.state.owner.temperature = Number(settings.temperature);
      applied = true;
    }
    if (settings.prompts && typeof settings.prompts === 'object') {
      A.state.owner.prompts = Object.assign({}, A.state.owner.prompts, settings.prompts);
      applied = true;
    }
    return applied;
  }

  /* GET /settings (publik) → cache di state + localStorage, lalu terapkan. */
  async function syncServerSettings() {
    if (!A.state.api.endpoint || !A.api.getSettings) return null;
    try {
      const settings = await A.api.getSettings();
      A.state.owner.serverSettings = settings || {};
      const applied = applySettingsToState(settings);
      S().saveNow();
      if (applied) {
        renderChrome();
        renderTools();
        renderPricing();
      }
      return settings;
    } catch (error) {
      console.warn('ASYAAI settings unavailable:', error.message);
      return null;
    }
  }

  /* GET /plugins user login → set state koneksi plugin. Toggle tetap POST /plugins. */
  async function restorePluginsFromServer() {
    if (!A.state.user || !A.state.api.endpoint || !A.api.restorePlugins) return;
    try {
      const plugins = await A.api.restorePlugins();
      (plugins || []).forEach(function (row) {
        if (row && row.plugin) A.state.plugins[row.plugin] = !!row.connected;
      });
      S().saveNow();
      renderPlugins();
    } catch (error) {
      console.warn('ASYAAI plugin restore skipped:', error.message);
    }
  }

  /* GET /skills worker → sumber skill aktif (fallback: daftar lokal di state). */
  async function loadSkillsFromWorker() {
    if (!A.state.api.endpoint || !A.api.listSkills) return;
    try {
      const skills = await A.api.listSkills();
      if (Array.isArray(skills)) {
        A.state.owner.skills = skills;
        S().saveNow();
        renderTools();
      }
    } catch (error) {
      console.warn('ASYAAI skills fetch gagal, memakai daftar lokal:', error.message);
    }
  }

  function syncAccountData() {
    restorePluginsFromServer();
    syncServerSettings();
    loadSkillsFromWorker();
  }

  /* ---------------- View routing ---------------- */
  function go(view, opts) {
    opts = opts || {};
    if (view === 'deep') { setMode('deep'); view = 'chat'; }
    else if (view === 'chat' && !opts.keepMode) { setMode('main'); }

    if (view === 'owner' && !ownerAccess()) {
      A.toast('Owner Panel hanya terbuka di host owner dengan sesi owner.', 'warn', 4000);
      view = 'account';
    }

    if (view === 'deploy' && !ownerAccess()) {
      A.toast('Halaman Deployment hanya untuk owner.', 'warn', 3000);
      view = 'gateway';
    }

    currentView = view;
    A.state.view = view;
    S().save();

    document.querySelectorAll('.view').forEach(function (v) {
      v.classList.toggle('is-active', v.dataset.view === view);
    });
    document.querySelectorAll('.nav-item').forEach(function (n) {
      const target = n.dataset.view;
      const active = view === 'chat'
        ? target === (A.state.mode === 'deep' ? 'deep' : 'chat')
        : target === view;
      n.classList.toggle('is-active', active);
    });

    if (view === 'account') A.account.render();
    if (view === 'gateway') renderGateway();
    if (view === 'owner') A.owner.render();
    if (view === 'tools') renderTools();
    if (view === 'plugins') renderPlugins();
    if (view === 'pricing') renderPricing();
    if (view === 'deploy') renderDeployment();
    if (view === 'image') A.image.render();
    if (view === 'chat') { A.chat.renderMessages(); A.chat.renderHistory(); }

    const activeView = document.querySelector('.view.is-active');
    if (activeView) activeView.scrollTop = 0;

    if (!opts.skipHash) {
      // Path-based URL tanpa pagar: /chat, /deep, /account, ...
      try { history.replaceState(null, '', '/' + (A.state.mode === 'deep' && view === 'chat' ? 'deep' : view)); } catch (e) {}
    }
    closeSidebar();
    if (view !== 'chat' && A.chat && A.chat.togglePanel) A.chat.togglePanel(false);
    const stage = $('stage');
    if (stage) stage.scrollTop = 0;
  }

  function setMode(m) {
    // DEEP-AI-only: hanya boleh mode lab/agent (deep), fitur chat utama ASYAAI terkunci
    const deepOnly = A.state.user && !S().isOwner() &&
      S().membershipId() === 'DEEP-AI' && S().canDeep();
    if (m === 'main' && deepOnly) {
      A.modal({
        title: 'DEEP-AI • Isolated',
        sub: 'Paket DEEP-AI kamu hanya bisa memakai mode session / lab / agent.',
        body: '<ul class="clean"><li>Fitur chat ASYAAI utama tidak tersedia di paket ini</li>' +
          '<li>Konteks, counter, dan tool terpisah (isolated)</li>' +
          '<li>Upgrade ke PRO/VIP untuk membuka chat utama</li></ul>',
        actions: [
          { label: 'Lihat Paket', kind: 'primary', onClick: function () { go('pricing'); } },
          { label: 'Tetap di DEEP-AI', kind: 'ghost' }
        ]
      });
      return false;
    }
    if (m === 'deep' && !S().canDeep()) {
      A.modal({
        title: 'DEEP-AI terisolasi',
        sub: 'Mode ini punya sesi, konteks, dan counter sendiri. Bisa dibeli terpisah dari VIP.',
        body: '<ul class="clean"><li>Cyberlab utility & prompt lab</li><li>Konteks terpisah dari chat utama</li><li>Tombol WIPE untuk hapus sesi</li><li>Tampilan terminal merah</li></ul>',
        actions: [
          { label: 'Lihat Paket', kind: 'primary', onClick: function () { go('pricing'); } },
          { label: 'Aktivasi Key', kind: 'ghost', onClick: function () { A.account.licenseModal(); } },
          { label: 'Tutup', kind: 'ghost' }
        ]
      });
      return false;
    }
    A.state.mode = m;
    S().save();
    document.body.classList.toggle('is-deep', m === 'deep');
    // DEEP-AI terisolasi: pemilik paket DEEP-AI (tanpa paket lain) hanya bisa mode lab/agent
    if (A.state.user && !S().isOwner() &&
        S().membershipId() === 'DEEP-AI' && !A.state.user.deep) {
      A.state.user.deep = true; // legacy fix
      S().save();
    }
    const banner = $('deepBanner');
    if (banner) banner.hidden = m !== 'deep';

    document.querySelectorAll('.mode-btn').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.mode === m);
    });
    const input = $('chatInput');
    if (input) input.placeholder = m === 'deep' ? 'DEEP-AI isolated… konteks tidak masuk chat utama' : 'Tanya apa saja… ketik / untuk command';

    const navChat = document.querySelector('[data-view="chat"]');
    const navDeep = document.querySelector('[data-view="deep"]');
    if (navChat) navChat.classList.toggle('is-active', m !== 'deep' && currentView === 'chat');
    if (navDeep) navDeep.classList.toggle('is-active', m === 'deep' && currentView === 'chat');

    applyModeCopy();
    document.dispatchEvent(new CustomEvent('asyaai:mode'));
    if (currentView === 'chat') {
      A.chat.renderMessages();
      A.chat.renderHistory();
      A.chat.updateHints();
    }
    if (m === 'deep') {
      S().log('mode', 'enter-deep', 'ISOLATED session');
      A.toast('DEEP-AI aktif • sesi terisolasi', 'warn', 2600);
    }
    return true;
  }

  function applyModeCopy() {
    const eyebrow = $('welcomeLine');
    const title = $('heroTitle');
    const sub = $('heroSub');
    if (!eyebrow || !title || !sub) return;
    if (A.state.mode === 'deep') {
      eyebrow.hidden = true;
      eyebrow.textContent = 'ISOLATED SESSION';
      title.innerHTML = 'DEEP-AI <span class="hl">isolated</span>.';
      sub.textContent = 'Sesi merah, konteks terpisah. Apa pun di sini tidak nyambung ke chat utama. Gunakan WIPE untuk menghapus konteks.';
    } else {
      eyebrow.hidden = false;
      A.account.applyWelcome();
    }
  }

  /* ---------------- Tools ---------------- */
  function renderTools() {
    const grid = $('toolGrid');
    if (!grid) return;
    const st = S();
    const rank = st.isOwner() ? 9 : (st.canDeep() ? 3 : A.TIER_RANK[st.membershipId()] || 0);
    const deepOnly = st.membershipId() === 'DEEP-AI' && st.canDeep();
    const skills = (A.state.owner.skills || []).filter(function (s) { return s.active; });
    let all = A.TOOLS.concat(skills.map(function (s) {
      return { id: s.id, name: s.name, icon: s.icon || 'wand', tier: s.tier, desc: s.desc, prompt: s.prompt };
    }));
    // DEEP-AI boleh memakai skill utama + skill DEEP-AI. Chat utama tidak
    // boleh menyentuh skill DEEP-AI — disembunyikan, bukan sekadar dikunci.
    if (deepOnly) {
      all = all.filter(function (tool) { return tool.tier !== 'OWNER'; });
    } else {
      all = all.filter(function (tool) { return tool.tier !== 'DEEP-AI' && tool.tier !== 'OWNER'; });
    }

    // Filter pencarian (400+ skill dari prompt library — wajib bisa dicari).
    const search = $('toolSearch');
    const filter = (search && search.value ? search.value : '').trim().toLowerCase();
    if (search && !search._bound) {
      search._bound = true;
      search.addEventListener('input', function () { renderTools(); });
    }
    if (filter) {
      all = all.filter(function (tool) {
        return (tool.name || '').toLowerCase().indexOf(filter) > -1 ||
          (tool.desc || '').toLowerCase().indexOf(filter) > -1;
      });
    }

    const preview = A.state.owner.toolsPreview
      ? '<div class="card" style="margin-bottom:14px;padding:0;overflow:hidden"><img src="' + A.state.owner.toolsPreview + '" alt="Preview tools" style="width:100%;max-height:240px;object-fit:cover" /></div>'
      : '';
    const maint = A.state.owner.maintenance.active
      ? '<div class="card note-card" style="margin-bottom:14px"><span class="ico">' + A.icon('alert') + '</span><div><b>Maintenance</b><p>' + A.esc(A.state.owner.maintenance.message) + '</p></div></div>'
      : '';

    const html = preview + maint + (all.length
      ? all.map(function (t) {
      const tr = A.TIER_RANK[t.tier] == null ? 0 : A.TIER_RANK[t.tier];
      const locked = rank < tr;
      const tierCls = t.tier === 'PRO' ? 'pro' : t.tier === 'VIP' ? 'vip' : t.tier === 'DEEP-AI' ? 'deep' : '';
      return '<button class="tool-card" data-tool="' + A.esc(t.id) + '" data-locked="' + (locked ? '1' : '0') + '">' +
        '<div class="t-top"><span class="t-ico">' + A.icon(t.icon || 'tool') + '</span>' +
        '<span class="tier-tag ' + tierCls + '">' + (t.tier === 'FREE' ? 'FREE' : t.tier) + (locked ? ' • LOCK' : '') + '</span></div>' +
        '<h4>' + A.esc(t.name) + '</h4><p>' + A.esc(t.desc || '') + '</p></button>';
    }).join('')
      : '<div class="card note-card" style="grid-column:1/-1"><div><b>Tidak ada skill yang cocok.</b><p>Coba kata kunci lain, mis. "terminal", "writer", "developer".</p></div></div>');
    grid.innerHTML = html;

    grid.querySelectorAll('[data-tool]').forEach(function (b) {
      b.addEventListener('click', function () {
        const t = all.find(function (x) { return String(x.id) === b.dataset.tool; });
        if (!t) return;
        if (b.dataset.locked === '1') {
          A.modal({
            title: t.name + ' terkunci',
            sub: 'Tool ini butuh paket ' + t.tier + '.',
            actions: [
              { label: 'Lihat Paket', kind: 'primary', onClick: function () { go('pricing'); } },
              { label: 'Tutup', kind: 'ghost' }
            ]
          });
          return;
        }
        const input = $('chatInput');
        if (t.id === 'image') { go('image'); return; }
        if (t.id === 'deep' || t.tier === 'DEEP-AI') {
          if (!setMode('deep')) return;
          go('chat', { keepMode: true });
        } else {
          go('chat');
        }
        if (input) {
          input.value = t.prompt || '';
          input.focus();
          input.dispatchEvent(new Event('input'));
        }
      });
    });
  }

  /* ---------------- Plugins ---------------- */
  function renderPlugins() {
    const grid = $('pluginGrid');
    if (!grid) return;
    const count = A.PLUGINS.filter(function (p) { return A.state.plugins[p.id]; }).length;
    const badge = $('pluginCount');
    if (badge) badge.textContent = count + ' aktif';

    grid.innerHTML = A.PLUGINS.map(function (p) {
      const on = !!A.state.plugins[p.id];
      return '<div class="plugin-card ' + (on ? 'is-on' : '') + '">' +
        '<span class="plugin-logo" style="background:' + p.color + '">' + A.icon(p.icon) + '</span>' +
        '<div class="plugin-info"><b>' + A.esc(p.name) + '</b><small>' + A.esc(p.desc) + '</small></div>' +
        '<a class="mini-btn" href="' + p.url + '" target="_blank" rel="noopener" title="Buka ' + A.esc(p.name) + '">' + A.icon('external') + '</a>' +
        '<button class="switch ' + (on ? 'is-on' : '') + '" data-plugin="' + p.id + '" role="switch" aria-checked="' + on + '" aria-label="Connect ' + A.esc(p.name) + '"></button>' +
        '</div>';
    }).join('');

    grid.querySelectorAll('[data-plugin]').forEach(function (b) {
      b.addEventListener('click', async function () {
        const pluginId = b.dataset.plugin;
        const on = S().togglePlugin(pluginId);
        renderPlugins();
        if (!A.state.user || !A.state.api.endpoint) {
          A.toast(on ? 'Plugin aktif di perangkat ini' : 'Plugin diputus', on ? 'good' : 'warn');
          return;
        }
        try {
          await A.api.setPlugin(pluginId, on);
          A.toast(on ? 'Plugin terhubung & tercatat di akun' : 'Plugin diputus', on ? 'good' : 'warn');
        } catch (error) {
          A.toast('Tersimpan lokal. Sinkron akun gagal: ' + (error.message || 'error'), 'warn', 5000);
        }
      });
    });
  }

  function renderGateway() {
    const root = $('gatewayBody');
    if (!root) return;
    const mode = A.state.mode === 'deep' ? 'deep' : 'main';
    const current = A.api.byokStatus(mode);
    const providers = A.api.byokProviders;
    // FREE users are locked to ASYAAI auto-route; BYOK is a membership perk.
    const isFreeUser = !S().isOwner() && S().membershipId() === 'FREE';
    const canManageByok = !!A.state.user && !isFreeUser && !!A.state.api.endpoint;
    const badge = $('gatewayModeBadge');
    if (badge) badge.textContent = mode === 'deep' ? 'DEEP-AI • ISOLATED' : 'ASYAAI • UTAMA';
    const routes = gatewayConfig && gatewayConfig.routing && gatewayConfig.routing[mode] || [];
    const llmSources = gatewayConfig && Array.isArray(gatewayConfig.llm_sources) ? gatewayConfig.llm_sources : [];
    const allSources = gatewayConfig && Array.isArray(gatewayConfig.sources) ? gatewayConfig.sources : llmSources;
    root.innerHTML =
      '<div class="gateway-layout">' +
      '<div class="card"><div class="section-head"><span>Auto-route ' + (mode === 'deep' ? 'DEEP-AI • ISOLATED' : 'ASYAAI') + '</span><span class="badge">SERVER GATEWAY</span></div>' +
      '<p class="fine">Model otomatis mengikuti daftar route di Worker. Provider dicoba sesuai urutan; kunci provider tidak pernah dikirim ke browser.</p>' +
      '<div class="gateway-routes">' + (routes.length ? routes.map(function (route, index) {
        return '<div class="kv"><span>' + (index + 1) + '. ' + A.esc(route.provider) + '</span><b>' + A.esc(route.model) + '</b></div>';
      }).join('') : '<p class="fine">' + (A.state.api.endpoint ? 'Route belum disetel di Worker.' : 'Worker belum dihubungkan.') + '</p>') + '</div>' +
      '<button class="btn sm" type="button" data-gateway-refresh>Refresh route</button></div>' +
      '<div class="card"><div class="section-head"><span>BYOK • Bring Your Own Key</span>' +
      (current ? '<span class="badge tier-vip">Gateway aktif</span>' : '<span class="badge">Tidak aktif</span>') + '</div>' +
      '<p class="fine">Key disegel di browser dengan passphrase kamu (PBKDF2 + AES-GCM). Server hanya menyimpan blob tersegel dan tidak memegang kunci untuk membukanya. Saat chat, key dikirim per permintaan lewat HTTPS dan tidak disimpan. Jika provider BYOK-mu gagal, chat otomatis fallback ke auto-route ASYAAI.</p>' +
      (!A.state.user ? '<p class="fine">Login + membership diperlukan untuk memakai BYOK. Tanpa login, hanya auto-route server gateway yang aktif.</p>' : '') +
      (isFreeUser ? '<div class="kv"><span>BYOK terkunci</span><b>Paket FREE — auto-route ASYAAI</b></div>' +
        '<p class="fine">Paket FREE memakai auto-route ASYAAI dan tampilan LLM/Provider terkunci. Upgrade ke PRO/VIP/DEEP-AI untuk membuka BYOK dan pemilihan provider.</p>' : '') +
      (current ? '<div class="kv"><span>BYOK aktif</span><b>' + A.esc(current.provider + ' · ' + current.model) + '</b></div>' : '') +
      (current ? '<div class="kv"><span>Status kunci</span><b>' + (A.api.byokUnlocked(mode) ? 'terbuka di sesi ini' : 'terkunci — buka untuk memakai') + '</b></div>' : '') +
      (A.api.byokStatusError() ? '<p class="fine" role="status">Status BYOK belum tersedia. Cek koneksi Worker lalu muat ulang.</p>' : '') +
      (A.state.user && !isFreeUser ? '<form id="byokForm">' +
      '<label class="field"><span>Provider</span><select id="byokProvider">' + providers.map(function (provider) {
        return '<option value="' + A.esc(provider.id) + '">' + A.esc(provider.label) + '</option>';
      }).join('') + '</select></label>' +
      '<p class="fine" id="byokEndpoint" style="margin-top:-6px"></p>' +
      '<label class="field"><span>Model ID dari provider</span><input id="byokModel" required placeholder="' + A.esc(providers[0].hint) + '" autocomplete="off" /></label>' +
      '<label class="field"><span>API key (disegel di browser)</span><input id="byokKey" type="password" required autocomplete="new-password" spellcheck="false" placeholder="Tempel key provider sekali" /></label>' +
      '<label class="field"><span>Passphrase BYOK (minimal 8 karakter)</span><input id="byokPass" type="password" required minlength="8" autocomplete="new-password" spellcheck="false" placeholder="Hanya kamu yang tahu" /></label>' +
      '<div class="icon-row"><button class="btn primary" type="submit" ' + (!canManageByok ? 'disabled' : '') + '>Tes &amp; segel untuk mode ini</button>' +
      (current ? '<button class="btn danger" type="button" data-byok-clear ' + (!canManageByok ? 'disabled' : '') + '>Hapus dari backend</button>' : '') + '</div>' +
      '<p class="fine" id="byokStatus" aria-live="polite"></p></form>' : '') +
      (A.state.user && current && !A.api.byokUnlocked(mode)
        ? '<form id="byokUnlockForm" style="margin-top:10px"><label class="field"><span>Passphrase untuk membuka kunci</span><input id="byokUnlockPass" type="password" required autocomplete="current-password" spellcheck="false" placeholder="Passphrase BYOK" /></label>' +
          '<div class="icon-row"><button class="btn" type="submit">Buka kunci</button></div></form>'
        : '') +
      '</div>' +
      '<div class="card"><div class="section-head"><span>Katalog Sumber AI Server (DB)</span><span class="badge">' + (allSources.length ? allSources.length + ' sumber' : 'KOSONG') + '</span></div>' +
      '<p class="fine">Seluruh sumber AI dari database (app_settings) via API Worker: LLM, image, speech, vision, data, infrastruktur. Tanda ASYAAI = sudah terhubung ke gateway; tanda LLM = API chat-completions yang bisa dipakai BYOK.</p>' +
      (allSources.length ? '<div class="gateway-routes" style="max-height:260px;overflow:auto">' + allSources.map(function (s) {
        return '<div class="kv"><span>' + A.esc(s.name) + (s.asyaai ? ' <span class="badge tier-free">ASYAAI</span>' : '') + (s.llm && !s.asyaai ? ' <span class="badge">LLM</span>' : '') + '</span><b>' + A.esc(s.kategori || '') + '</b></div>';
      }).join('') : '<p class="fine">Katalog belum tersedia — hubungkan Worker lalu refresh.</p>') + '</div>' +
      '<div class="card"><h3>Mode terpisah</h3><p class="fine">ASYAAI dan DEEP-AI menggunakan riwayat, konteks, route model, pemilihan BYOK, dan kuota yang terpisah. BYOK yang diatur di sini hanya berlaku untuk mode terpilih.</p>' +
      '<button class="btn sm" type="button" data-gateway-mode="' + (mode === 'deep' ? 'main' : 'deep') + '">Buka pengaturan ' + (mode === 'deep' ? 'ASYAAI' : 'DEEP-AI') + '</button></div>' +
      '</div>';

    const providerSelect = $('byokProvider');
    const modelField = $('byokModel');
    const endpointNote = $('byokEndpoint');
    const endpoints = gatewayConfig && gatewayConfig.provider_endpoints || {};
    const keyEnvs = {};
    providers.forEach(function (provider) { keyEnvs[provider.id] = provider.apiKeySecret || (provider.requiresApiKey ? '(server secret)' : 'keyless'); });
    function showEndpoint(id) {
      if (!endpointNote) return;
      const base = endpoints[id];
      const envName = keyEnvs[id];
      endpointNote.textContent = 'Endpoint: ' + (base || 'mengikuti konfigurasi server') + '  •  Key server: ' + envName;
    }
    if (providerSelect && modelField) {
      showEndpoint(providerSelect.value);
      providerSelect.addEventListener('change', function () {
        const selected = providers.find(function (provider) { return provider.id === providerSelect.value; });
        if (selected) modelField.placeholder = selected.hint;
        showEndpoint(providerSelect.value);
      });
    }

    const form = $('byokForm');
    if (form) form.addEventListener('submit', async function (event) {
      event.preventDefault();
      const submit = form.querySelector('[type="submit"]');
      const status = $('byokStatus');
      const provider = $('byokProvider').value;
      const model = $('byokModel').value.trim();
      const keyInput = $('byokKey');
      const passInput = $('byokPass');
      const apiKey = keyInput.value.trim();
      const passphrase = passInput ? passInput.value : '';
      if (!apiKey || !model) { A.toast('Isi provider, model, dan API key.', 'warn'); return; }
      if (!passphrase || passphrase.length < 8) {
        A.toast('Passphrase BYOK minimal 8 karakter.', 'warn');
        return;
      }
      if (submit) submit.disabled = true;
      if (status) status.textContent = 'Menguji key lalu menyegelnya di browser…';
      try {
        await A.api.saveByok(mode, provider, apiKey, model, passphrase);
        if (status) status.textContent = 'Key valid. Blob tersegel tersimpan di backend; kunci tetap di perangkat ini.';
        A.toast('BYOK tersegel dan terbuka untuk sesi ini.', 'good', 4000);
        renderGateway();
        A.chat.renderModelPicker();
      } catch (error) {
        if (status) status.textContent = error.message || 'Pemeriksaan key gagal.';
        A.toast(error.message || 'Pemeriksaan BYOK gagal.', 'bad', 5000);
      } finally {
        keyInput.value = '';
        if (submit) submit.disabled = false;
      }
    });

    const clear = root.querySelector('[data-byok-clear]');
    if (clear) clear.addEventListener('click', async function () {
      clear.disabled = true;
      try {
        await A.api.deleteByok(mode);
        renderGateway();
        A.chat.renderModelPicker();
        A.toast('BYOK dihapus dari backend.', 'good');
      } catch (error) {
        clear.disabled = false;
        A.toast(error.message || 'BYOK tidak dapat dihapus.', 'bad');
      }
    });
    const unlockForm = $('byokUnlockForm');
    if (unlockForm) unlockForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      const button = unlockForm.querySelector('[type="submit"]');
      const passInput = $('byokUnlockPass');
      const passphrase = passInput ? passInput.value : '';
      if (!passphrase) { A.toast('Masukkan passphrase BYOK.', 'warn'); return; }
      if (button) button.disabled = true;
      try {
        const unlocked = await A.api.unlockByok(mode, passphrase);
        A.toast('Kunci terbuka untuk ' + unlocked.provider + ' · ' + unlocked.model, 'good', 4000);
        renderGateway();
        if (A.chat && A.chat.renderModelPicker) A.chat.renderModelPicker();
      } catch (error) {
        A.toast(error.message || 'Kunci tidak dapat dibuka.', 'bad', 5000);
      } finally {
        if (button) button.disabled = false;
      }
    });

    const refresh = root.querySelector('[data-gateway-refresh]');
    if (refresh) refresh.addEventListener('click', function () { loadGatewayConfig(true); });
    const modeButton = root.querySelector('[data-gateway-mode]');
    if (modeButton) modeButton.addEventListener('click', function () {
      if (modeButton.dataset.gatewayMode === 'deep' && !setMode('deep')) return;
      if (modeButton.dataset.gatewayMode === 'main' && !setMode('main')) return;
      renderGateway();
    });
    loadGatewayConfig(false);
    if (A.state.api.endpoint && A.state.user && !A.api.byokStatusLoaded()) {
      A.api.loadByokStatus().then(function () {
        if (currentView === 'gateway' && A.state.mode === mode) renderGateway();
        A.chat.renderModelPicker();
      }).catch(function (error) {
        console.warn('ASYAAI BYOK status unavailable:', error.message);
      });
    }
  }

  function renderDeployment() {
    const root = $('deploymentBody');
    if (!root) return;
    if (!ownerAccess()) {
      root.innerHTML =
        '<div class="gateway-layout">' +
        '<div class="card"><div class="section-head"><span>Deployment</span><span class="badge">KUNCI OWNER</span></div>' +
        '<p class="fine">Endpoint Worker sudah tertanam otomatis di aplikasi. Pengaturan deployment hanya bisa dibuka dari Owner host dengan sesi Owner terverifikasi.</p></div>' +
        '<div class="card"><div class="section-head"><span>Status LLM Gateway</span><span class="badge">' + (gatewayConfig ? 'TERHUBUNG' : A.state.api.endpoint ? 'MEMERIKSA' : 'OFFLINE') + '</span></div>' +
        '<p class="fine">Daftar model dan auto-route berada di halaman Gateway. Owner Panel tetap terpisah dan memerlukan sesi Owner.</p>' +
        '<a class="btn sm" href="#gateway" data-view="gateway">Buka LLM Gateway</a></div>' +
        '</div>';
      loadGatewayConfig(false);
      return;
    }
    root.innerHTML =
      '<div class="gateway-layout">' +
      '<div class="card"><div class="section-head"><span>Worker endpoint</span><span class="badge">' + (A.state.api.endpoint ? 'TERSIMPAN' : 'BELUM SET') + '</span></div>' +
      '<p class="fine">Atur alamat gateway publik yang dipakai UI. API keys provider tidak dimasukkan di sini; simpan hanya sebagai Cloudflare Worker secrets.</p>' +
      '<form id="gatewayEndpointForm"><label class="field"><span>HTTPS Worker URL</span><input id="gatewayEndpoint" type="url" required placeholder="https://asyaai-worker.example.workers.dev" value="' + A.esc(A.state.api.endpoint || '') + '" autocomplete="url" /></label>' +
      '<button class="btn sm primary" type="submit">Simpan &amp; tes koneksi</button><p class="fine" id="gatewayEndpointStatus" aria-live="polite"></p></form></div>' +
      '<div class="card"><div class="section-head"><span>Status LLM Gateway</span><span class="badge">' + (gatewayConfig ? 'TERHUBUNG' : A.state.api.endpoint ? 'MEMERIKSA' : 'OFFLINE') + '</span></div>' +
      '<p class="fine">Daftar model dan auto-route berada di halaman Gateway. Owner Panel tetap terpisah dan memerlukan sesi Owner terverifikasi serta flag Worker.</p>' +
      '<a class="btn sm" href="#gateway" data-view="gateway">Buka LLM Gateway</a></div>' +
      '<div class="card"><h3>Deploy Worker</h3><p class="fine">Deployment dilakukan dari folder <code>worker</code> menggunakan Wrangler. Jangan menaruh API key di kode frontend atau file publik.</p>' +
      '<p class="fine"><code>npx wrangler secret put BYOK_ENCRYPTION_KEY</code> dan provider secrets disetel di Worker sebelum deploy.</p>' +
      '<a class="btn sm" href="https://developers.cloudflare.com/workers/wrangler/commands/#deploy" target="_blank" rel="noopener noreferrer">Panduan Wrangler</a></div>' +
      '</div>';

    const endpointForm = $('gatewayEndpointForm');
    if (endpointForm) endpointForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      const input = $('gatewayEndpoint');
      const status = $('gatewayEndpointStatus');
      const value = input.value.trim().replace(/\/$/, '');
      let parsed;
      try { parsed = new URL(value); } catch (error) {
        if (status) status.textContent = 'Worker URL tidak valid.';
        return;
      }
      if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
        if (status) status.textContent = 'Worker harus menggunakan HTTPS.';
        return;
      }
      const previous = A.state.api.endpoint;
      A.state.api.endpoint = value;
      A.api.invalidateByokStatus();
      gatewayConfig = null;
      if (status) status.textContent = 'Menguji Worker…';
      try {
        gatewayConfig = await A.api.config(true);
        A.store.saveNow();
        if (status) status.textContent = 'Terhubung. Route dan model Worker berhasil dimuat.';
        A.chat.refreshRoutes();
        renderChrome();
        if (A.state.user) A.api.loadByokStatus(true).catch(function (error) {
          console.warn('ASYAAI BYOK status unavailable:', error.message);
        });
        if (currentView === 'deploy') renderDeployment();
        if (currentView === 'gateway') renderGateway();
      } catch (error) {
        A.state.api.endpoint = previous;
        A.store.saveNow();
        gatewayConfig = null;
        if (status) status.textContent = 'Gagal menghubungkan: ' + error.message;
      }
    });
    loadGatewayConfig(false);
  }

  function loadGatewayConfig(force) {
    const endpoint = (A.state.api.endpoint || '').trim();
    if (!endpoint || gatewayConfigLoading) return;
    if (gatewayConfig && !force) return;
    gatewayConfigLoading = true;
    A.api.config(!!force).then(function (config) {
      if (endpoint !== (A.state.api.endpoint || '').trim()) return;
      gatewayConfig = config;
      renderChrome();
      if (force) A.chat.refreshRoutes();
      if (currentView === 'gateway') renderGateway();
      if (currentView === 'deploy') renderDeployment();
    }).catch(function (error) {
      console.warn('ASYAAI gateway config unavailable:', error.message);
    }).finally(function () {
      gatewayConfigLoading = false;
    });
  }

  /* ---------------- Pricing ---------------- */
  function renderPricing() {
    const grid = $('priceGrid');
    if (!grid) return;
    const st = S();
    const my = st.membershipId();
    grid.innerHTML = A.TIER_ORDER.map(function (id) {
      const t = st.tierDef(id);
      const active = (id === 'DEEP-AI') ? st.canDeep() : (my === id);
      const deep = id === 'DEEP-AI';
      const cta = active ? 'Paket Aktif' : deep ? 'Beli DEEP-AI' : id === 'FREE' ? 'Mulai Gratis' : 'Pilih ' + id;
      return '<div class="price-card ' + (deep ? 'deep' : '') + ' ' + (t.featured ? 'featured' : '') + '">' +
        (t.featured ? '<span class="ribbon">POPULER</span>' : '') +
        (deep ? '<span class="ribbon" style="background:var(--accent-3);color:#fff">ISOLATED</span>' : '') +
        '<div class="p-head"><h3>' + id + '</h3><span class="badge">' + (deep ? 'ISOLATED PLAN' : '1 BULAN') + '</span></div>' +
        '<div class="amount">' + (t.price ? A.fmtIDR(t.price) : 'Gratis') + (t.price ? '<small> /bln</small>' : '') + '</div>' +
        '<span class="p-tag">' + A.esc(t.tagline || '') + '</span>' +
        '<p class="fine">Layanan tersedia • ' + (deep ? 'konteks terisolasi' : 'kuota diperbarui setiap hari') + '</p>' +
        '<ul>' + (t.features || []).map(function (f) { return '<li>' + A.esc(f) + '</li>'; }).join('') + '</ul>' +
        '<button class="btn ' + (t.featured ? 'primary' : '') + ' block" data-buy="' + id + '" ' + (active ? 'disabled' : '') + '>' + cta + '</button>' +
        '</div>';
    }).join('');

    grid.querySelectorAll('[data-buy]').forEach(function (b) {
      b.addEventListener('click', function () {
        const id = b.dataset.buy;
        if (id === 'FREE') {
          if (!A.state.user) A.account.authModal('register', 'Daftar gratis untuk menyimpan chat & usage.');
          else go('chat');
          return;
        }
        A.account.paymentModal(id);
      });
    });

    const pm = $('payMethods');
    if (pm) {
      const p = A.state.owner.pay;
      pm.innerHTML = [
        p.qris ? 'QRIS' : '', p.transfer ? 'Transfer Bank' : '',
        p.lynk ? 'Lynk.id' : '', p.admin ? 'Situs BSD-SYBER' : ''
      ].filter(Boolean).map(function (x) { return '<span class="chip">' + x + '</span>'; }).join('') || '<span class="fine">Semua metode nonaktif. Hubungi owner.</span>';
    }
    const pn = $('payNote');
    if (pn) pn.textContent = 'Pembayaran diverifikasi Owner. Aktivasi instan tersedia lewat license key.';

    const table = $('compareTable');
    if (table) {
      const rows = [
        ['Chat ASYAAI utama', true, true, true, false],
        ['Sesi / lab / agent DEEP-AI', false, false, false, true],
        ['Chat & Context', true, true, true, false],
        ['Coding full + tes', true, true, true, true],
        ['DeepLearn / MachineLearn', false, true, true, true],
        ['Context Multiple', false, true, true, true],
        ['Draw 2D Rendering', true, true, true, true],
        ['3D Rendering', false, false, true, false],
        ['Cyberlab & Prompt Lab', false, false, false, true],
        ['DEEP-AI isolated session', false, false, false, true],
        ['Generate image / hari', '2', '10', '30', '30'],
        ['Import file', '≤5MB', '≤45MB', '≤45MB', '≤45MB'],
        ['Upload video', false, false, false, false]
      ];
      table.innerHTML = '<thead><tr><th>Fitur</th>' + A.TIER_ORDER.map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td>' + r[0] + '</td>' + r.slice(1).map(function (v) {
            if (v === true) return '<td class="yes">✓</td>';
            if (v === false) return '<td class="no">—</td>';
            return '<td>' + v + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody>';
    }
  }

  /* ---------------- Sidebar ---------------- */
  function isMobileSidebar() {
    return window.matchMedia ? window.matchMedia('(max-width: 900px)').matches : window.innerWidth <= 900;
  }
  function updateSidebarToggle() {
    const mobile = isMobileSidebar();
    const expanded = mobile
      ? document.body.classList.contains('sidebar-open')
      : !document.body.classList.contains('sidebar-collapsed');
    const label = expanded ? 'Tutup panel utama' : 'Buka panel utama';
    document.querySelectorAll('.sidebar-toggle, .sidebar-close').forEach(function (button) {
      button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
    });
  }
  function openSidebar() {
    document.body.classList.add('sidebar-open');
    const s = document.querySelector('.scrim');
    if (s) s.hidden = false;
    updateSidebarToggle();
  }
  function closeSidebar() {
    document.body.classList.remove('sidebar-open');
    const s = document.querySelector('.scrim');
    if (s) s.hidden = true;
    updateSidebarToggle();
  }
  function toggleSidebar() {
    if (isMobileSidebar()) {
      if (document.body.classList.contains('sidebar-open')) closeSidebar(); else openSidebar();
      return;
    }
    closeSidebar();
    document.body.classList.toggle('sidebar-collapsed');
    updateSidebarToggle();
  }

  /* ---------------- Global actions ---------------- */
  function bindGlobal() {
    document.addEventListener('click', function (e) {
      const nav = e.target.closest('[data-view]');
      if (nav && nav.classList.contains('nav-item')) {
        e.preventDefault();
        go(nav.dataset.view);
        return;
      }
      const modeBtn = e.target.closest('[data-mode]');
      if (modeBtn) { setMode(modeBtn.dataset.mode); if (currentView !== 'chat') go('chat', { keepMode: true }); return; }

      const act = e.target.closest('[data-act]');
      if (!act) return;
      if (act.dataset.act === 'toggle-chat-panel') { A.chat.togglePanel(); return; }
      switch (act.dataset.act) {
        case 'toggle-sidebar': toggleSidebar(); break;
        case 'new-chat': go('chat', { keepMode: true }); A.chat.newChat(); A.chat.togglePanel(false); break;
        case 'clear-history':
          A.confirm('Hapus riwayat mode ini?', 'Chat di mode ' + (A.state.mode === 'deep' ? 'DEEP-AI' : 'Utama') + ' akan dihapus.', function () {
            A.state.chats[A.state.mode] = [];
            A.state.active[A.state.mode] = null;
            S().saveNow();
            A.chat.renderHistory(); A.chat.renderMessages();
            A.toast('Riwayat dihapus', 'good');
          }, 'Hapus', true);
          break;
        case 'toggle-theme': toggleTheme(); break;
        case 'toggle-mascot': A.mascot.toggle(); renderChrome(); break;
        case 'open-account': go('account'); break;
        case 'open-tools': go('tools'); break;
        case 'dismiss-deep-banner': { const banner = $('deepBanner'); if (banner) banner.hidden = true; break; }
        case 'attach': { const fi = $('fileInput'); if (fi) fi.click(); break; }
        case 'mic': startMic(act); break;
        case 'clear-gallery': A.image.clear(); break;
        case 'burn-session':
          A.confirm('WIPE / BURN sesi DEEP-AI?', 'Semua chat & konteks DEEP-AI dihapus permanen dari perangkat ini. Counter usage tetap tercatat untuk audit.', function () {
            A.state.chats.deep = [];
            A.state.active.deep = null;
            S().saveNow();
            S().log('mode', 'wipe-session', 'DEEP-AI context burned');
            A.chat.renderMessages(); A.chat.renderHistory();
            A.mascot.say('<b>Session burned.</b> Konteks DEEP-AI bersih. Counter token tidak di-reset.');
            A.toast('Sesi DEEP-AI dihapus', 'good');
          }, 'BURN', true);
          break;
      }
    });

    const lf = $('licenseForm');
    if (lf) {
      lf.addEventListener('submit', async function (e) {
        e.preventDefault();
        const key = $('licenseInput').value.trim();
        if (!key) { A.toast('Masukkan license key', 'bad'); return; }
        if (!A.state.user) {
          A.account.authModal('login', 'Login dulu, lalu aktivasi key ' + key + '.');
          return;
        }
        let res;
        try { res = await A.account.activateLicense(key); }
        catch (error) { A.toast(error.message || 'Aktivasi license gagal.', 'bad', 5000); return; }
        if (!res.ok) { A.toast(res.message, 'bad'); return; }
        $('licenseInput').value = '';
        A.toast('Thankyou, and enjoy your day!!.', 'good', 4200);
        renderChrome(); renderPricing();
        if (A.state.view === 'account') A.account.render();
        A.mascot.say('<b>Membership aktif:</b> ' + res.membership + '. Selamat menikmati!');
      });
    }

    document.addEventListener('asyaai:auth', function () {
      A.api.invalidateByokStatus();
      if (A.state.api.endpoint && A.state.user) A.api.loadByokStatus().catch(function (error) {
        console.warn('ASYAAI BYOK status unavailable:', error.message);
      });
      if (A.state.user) syncAccountData();
      renderChrome();
      if (currentView === 'account') A.account.render();
      if (currentView === 'gateway') renderGateway();
      if (currentView === 'owner') A.owner.render();
      A.chat.renderModelPicker();
    });
    document.addEventListener('asyaai:config', function () {
      renderChrome();
      if (currentView === 'gateway') renderGateway();
      if (currentView === 'image') A.image.render();
    });
    document.addEventListener('asyaai:mascot', function () { renderChrome(); });
    document.addEventListener('keydown', function (e) {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); go('chat'); A.chat.newChat(); }
      if (mod && e.key === '/') { e.preventDefault(); const i = $('chatInput'); if (i) { go('chat'); i.focus(); } }
      if (e.key === 'Escape') closeSidebar();
    });
    const scrim = document.querySelector('.scrim');
    if (scrim) scrim.addEventListener('click', closeSidebar);
  }

  function startMic(btn) {
    if (btn._rec) { try { btn._rec.stop(); } catch (e) {} btn._rec = null; btn.classList.remove('is-on'); return; }
    const rec = A.voiceInput(function (text) {
      const input = $('chatInput');
      if (input) {
        input.value = (input.value ? input.value + ' ' : '') + text;
        input.dispatchEvent(new Event('input'));
        input.focus();
      }
    }, function () { btn._rec = null; btn.classList.remove('is-on'); });
    if (rec) { btn._rec = rec; btn.classList.add('is-on'); A.toast('Mendengarkan…', 'good', 1800); }
  }

  /* ---------------- Init ---------------- */
  function init() {
    // Endpoint is baked into the app; a stored override (Owner panel) still wins.
    if (!A.state.api.endpoint) {
      A.state.api.endpoint = DEFAULT_WORKER_ENDPOINT;
      S().saveNow();
    }

    A.hydrateIcons();
    applyTheme();
    applyPrefs();

    A.chat.init();
    A.image.init();
    A.account.render();
    A.owner.render();
    renderTools();
    renderPlugins();
    renderPricing();

    bindGlobal();
    updateSidebarToggle();

    // Profile refresh loop: when the owner approves a manual payment in the
    // panel, the new membership lands here without a re-login.
    const refreshMembership = async function () {
      if (!A.state.user || !A.state.api.endpoint) return;
      const session = S().authSession();
      if (!session || !session.access_token) return;
      try {
        const before = A.state.user.membership || 'FREE';
        const profile = await A.api.authProfile(session.access_token);
        S().setRemoteSession(profile, session, 'profile-refresh');
        const after = A.state.user.membership || 'FREE';
        if (after !== before) {
          A.toast('Paket aktifmu kini ' + after + '. Limit baru langsung berlaku.', 'good', 5000);
          renderChrome();
          A.account.render();
          A.chat.updateHints();
        }
      } catch (error) { /* offline or token expired — retry on next tick */ }
    };
    setInterval(refreshMembership, 5 * 60 * 1000);
    setTimeout(refreshMembership, 3 * 1000);
    window.addEventListener('resize', function () {
      if (!isMobileSidebar()) closeSidebar();
      else updateSidebarToggle();
    });

    // restore mode safely
    if (A.state.mode === 'deep' && !S().canDeep()) A.state.mode = 'main';
    if (S().membershipId() === 'DEEP-AI' && S().canDeep()) A.state.mode = 'deep';
    setMode(A.state.mode);

    const allowed = ['chat', 'deep', 'image', 'tools', 'plugins', 'pricing', 'deploy', 'gateway', 'account', 'owner', 'about'];
    // View awal dari path (/chat, /account, ...) — hash lama (#chat) tetap diterima.
    const seg = (location.pathname || '/').replace(/^\/+|\/+$/g, '');
    const legacy = (location.hash || '').replace('#', '');
    let start = allowed.includes(seg) ? seg
      : (allowed.includes(legacy) ? legacy
      : (isOwnerHost() ? 'owner' : 'chat'));
    if (start === 'owner' && !ownerAccess()) start = 'account';
    go(start);

    renderChrome();
    A.account.restoreSupabaseSession();
    loadGatewayConfig(false);
    if (A.state.user) syncAccountData();
    else syncServerSettings();

    const stamp = $('buildStamp');
    if (stamp) stamp.textContent = 'build ' + A.VERSION + ' • ' + new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });

    // PWA
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }

    window.addEventListener('popstate', function () {
      const seg = (location.pathname || '/').replace(/^\/+|\/+$/g, '');
      if (allowed.includes(seg) && seg !== currentView) go(seg, { skipHash: true });
    });

    // first-visit nudge
    if (!A.state.user && !A.state.chats.main.length) {
      setTimeout(function () {
        if (A.state.prefs.mascot) A.mascot.say('<b>Hai!</b> Saya CAT PET ASYAAI. Klik saya untuk tips, drag untuk pindah. Mulai dari <code>/code</code> atau <code>/steam</code>.');
      }, 1200);
    }
  }

  A.app = {
    init: init,
    go: go,
    setMode: setMode,
    toggleTheme: toggleTheme,
    renderChrome: renderChrome,
    renderTools: renderTools,
    renderPlugins: renderPlugins,
    renderPricing: renderPricing,
    applyPrefs: applyPrefs,
    applySettingsToState: applySettingsToState,
    syncServerSettings: syncServerSettings,
    restorePluginsFromServer: restorePluginsFromServer,
    loadSkillsFromWorker: loadSkillsFromWorker,
    sfx: sfx,
    closeSidebar: closeSidebar
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();