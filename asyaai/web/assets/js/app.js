/* ASYAAI — app shell, routing, themes, panels */
(function () {
  const A = (window.A = window.A || {});
  const S = function () { return A.store; };
  const $ = function (id) { return document.getElementById(id); };

  let currentView = 'chat';
  let audioCtx = null;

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
    if (navOwner) navOwner.hidden = !st.isOwner();

    const mb = $('mascotBtn');
    if (mb) mb.classList.toggle('is-on', !!A.state.prefs.mascot);

    A.account.applyWelcome();
    A.chat.updateHints();
  }

  /* ---------------- View routing ---------------- */
  function go(view, opts) {
    opts = opts || {};
    if (view === 'deep') { setMode('deep'); view = 'chat'; }
    else if (view === 'chat' && !opts.keepMode) { setMode('main'); }

    if (view === 'owner' && !S().isOwner()) {
      // still show the locked owner view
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
    if (view === 'owner') A.owner.render();
    if (view === 'tools') renderTools();
    if (view === 'plugins') renderPlugins();
    if (view === 'pricing') renderPricing();
    if (view === 'image') A.image.render();
    if (view === 'chat') { A.chat.renderMessages(); A.chat.renderHistory(); }

    const activeView = document.querySelector('.view.is-active');
    if (activeView) activeView.scrollTop = 0;

    if (!opts.skipHash) {
      try { history.replaceState(null, '', '#' + (A.state.mode === 'deep' && view === 'chat' ? 'deep' : view)); } catch (e) {}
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
    if (deepOnly) all = all.filter(function (tool) { return tool.tier === 'DEEP-AI'; });

    const preview = A.state.owner.toolsPreview
      ? '<div class="card" style="margin-bottom:14px;padding:0;overflow:hidden"><img src="' + A.state.owner.toolsPreview + '" alt="Preview tools" style="width:100%;max-height:240px;object-fit:cover" /></div>'
      : '';
    const maint = A.state.owner.maintenance.active
      ? '<div class="card note-card" style="margin-bottom:14px"><span class="ico">' + A.icon('alert') + '</span><div><b>Maintenance</b><p>' + A.esc(A.state.owner.maintenance.message) + '</p></div></div>'
      : '';

    const html = preview + maint + all.map(function (t) {
      const tr = A.TIER_RANK[t.tier] == null ? 0 : A.TIER_RANK[t.tier];
      const locked = rank < tr;
      const tierCls = t.tier === 'PRO' ? 'pro' : t.tier === 'VIP' ? 'vip' : t.tier === 'DEEP-AI' ? 'deep' : '';
      return '<button class="tool-card" data-tool="' + A.esc(t.id) + '" data-locked="' + (locked ? '1' : '0') + '">' +
        '<div class="t-top"><span class="t-ico">' + A.icon(t.icon || 'tool') + '</span>' +
        '<span class="tier-tag ' + tierCls + '">' + (t.tier === 'FREE' ? 'FREE' : t.tier) + (locked ? ' • LOCK' : '') + '</span></div>' +
        '<h4>' + A.esc(t.name) + '</h4><p>' + A.esc(t.desc || '') + '</p></button>';
    }).join('');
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
      b.addEventListener('click', function () {
        const on = S().togglePlugin(b.dataset.plugin);
        A.toast(on ? 'Plugin terhubung (demo lokal)' : 'Plugin diputus', on ? 'good' : 'warn');
        renderPlugins();
      });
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
        p.lynk ? 'Lynk.id' : '', p.admin ? 'Chat Admin' : ''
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
        ['Draw 2D Rendering', false, false, true, true],
        ['Cyberlab & Prompt Lab', false, false, false, true],
        ['DEEP-AI isolated session', false, false, false, true],
        ['Generate image / hari', '2', '10', '30', '30'],
        ['Import file', 'IMG', '≤45MB', '≤45MB', '≤45MB'],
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
      lf.addEventListener('submit', function (e) {
        e.preventDefault();
        const key = $('licenseInput').value.trim();
        if (!key) { A.toast('Masukkan license key', 'bad'); return; }
        if (!A.state.user) {
          A.account.authModal('login', 'Login dulu, lalu aktivasi key ' + key + '.');
          return;
        }
        const res = S().activateLicense(key);
        if (!res.ok) { A.toast(res.message, 'bad'); return; }
        $('licenseInput').value = '';
        A.toast('Thankyou, and enjoy your day!!.', 'good', 4200);
        renderChrome(); renderPricing();
        if (A.state.view === 'account') A.account.render();
        A.mascot.say('<b>Membership aktif:</b> ' + res.membership + '. Selamat menikmati!');
      });
    }

    document.addEventListener('asyaai:auth', function () { renderChrome(); if (currentView === 'account') A.account.render(); if (currentView === 'owner') A.owner.render(); });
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
    window.addEventListener('resize', function () {
      if (!isMobileSidebar()) closeSidebar();
      else updateSidebarToggle();
    });

    // restore mode safely
    if (A.state.mode === 'deep' && !S().canDeep()) A.state.mode = 'main';
    if (S().membershipId() === 'DEEP-AI' && S().canDeep()) A.state.mode = 'deep';
    setMode(A.state.mode);

    const hash = (location.hash || '').replace('#', '');
    const allowed = ['chat', 'deep', 'image', 'tools', 'plugins', 'pricing', 'account', 'owner', 'about'];
    let start = allowed.includes(hash) ? hash : 'chat';
    if (start === 'owner' && !S().isOwner()) start = 'account';
    go(start, { skipHash: true });

    renderChrome();
    A.account.restoreSupabaseSession();

    const stamp = $('buildStamp');
    if (stamp) stamp.textContent = 'build ' + A.VERSION + ' • ' + new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });

    // PWA
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }

    window.addEventListener('hashchange', function () {
      const h = (location.hash || '').replace('#', '');
      if (h && h !== currentView) go(h, { skipHash: true });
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
    sfx: sfx,
    closeSidebar: closeSidebar
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();