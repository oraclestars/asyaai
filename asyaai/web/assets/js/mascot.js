/* ASYAAI — Robot CAT PET: draggable, clickable, hideable */
(function () {
  const A = (window.A = window.A || {});

  const TIPS = [
    '<b>Tips:</b> ketik <code>/code</code> untuk jawaban full code + tes + deploy.',
    '<b>Tips:</b> <code>/steam</code> pakai format Masalah → Reason → Hitung → Result.',
    '<b>Intel:</b> DEEP-AI punya konteks terpisah. Tekan WIPE untuk hapus jejak sesi.',
    '<b>Tips:</b> drag saya ke mana saja. Klik dua kali untuk buka panel Intel.',
    '<b>Intel:</b> usage token cuma kelihatan di Akun → Usage. Halaman chat bebas angka.',
    '<b>Tips:</b> <code>/plan</code> bikin roadmap + risiko + gate per fase.',
    '<b>Tips:</b> file teks/source maks 5MB untuk FREE, 45MB untuk PRO/VIP/DEEP-AI. PDF/gambar belum diekstrak.',
    '<b>Intel:</b> tema bisa diganti lewat ikon matahari/bulan di kanan atas.',
    '<b>Tips:</b> <code>/bug</code> + stack trace = diagnosis lebih cepat.',
    '<b>Tips:</b> <code>/lanjut</code> kasih 3 arah chat berikutnya.',
    '<b>Intel:</b> owner panel mengubah harga & limit tanpa deploy ulang.',
    '<b>Tips:</b> plugin Figma/Canva/Gmail bisa di-connect dari menu Plugins.'
  ];

  let el = null, bubble = null, pos = null, drag = null, hideTimer = null, tipIndex = 0;

  function svg() {
    return '' +
      '<svg viewBox="0 0 92 112" role="img" aria-label="Robot CAT PET ASYAAI">' +
      '  <path class="cat-tail" d="M26 88 C10 92 4 76 10 64" />' +
      '  <rect class="cat-body" x="25" y="56" width="42" height="42" rx="17" />' +
      '  <ellipse class="cat-paw" cx="34" cy="99" rx="9" ry="6" />' +
      '  <ellipse class="cat-paw" cx="58" cy="99" rx="9" ry="6" />' +
      '  <rect x="38" y="68" width="16" height="16" rx="5" fill="#0b1220" opacity=".85" />' +
      '  <text x="46" y="80" text-anchor="middle" font-size="10" font-weight="900" fill="#ffd166" font-family="Segoe UI, sans-serif">A</text>' +
      '  <polygon class="cat-body" points="18,30 14,8 36,20" />' +
      '  <polygon class="cat-ear-in" points="20,26 18,14 30,21" />' +
      '  <polygon class="cat-body" points="74,30 78,8 56,20" />' +
      '  <polygon class="cat-ear-in" points="72,26 74,14 62,21" />' +
      '  <rect class="cat-body" x="14" y="16" width="64" height="52" rx="18" />' +
      '  <line class="cat-antenna" x1="46" y1="16" x2="46" y2="6" />' +
      '  <circle class="cat-bulb" cx="46" cy="4" r="3.4" />' +
      '  <rect class="cat-panel" x="21" y="30" width="50" height="26" rx="11" />' +
      '  <circle class="cat-eye" cx="37" cy="43" r="3.4" />' +
      '  <circle class="cat-eye" cx="55" cy="43" r="3.4" />' +
      '  <path d="M40 50 Q46 54 52 50" fill="none" stroke="#0b1220" stroke-width="2" stroke-linecap="round" />' +
      '  <circle cx="46" cy="33" r="1.8" fill="#ff5c8a" />' +
      '</svg>' +
      '<button class="mascot-hide" type="button" aria-label="Sembunyikan CAT">' + A.icon('x') + '</button>';
  }

  function clampPos(x, y) {
    const w = el ? el.offsetWidth : 92, h = el ? el.offsetHeight : 110;
    return {
      x: A.clamp(x, 6, Math.max(6, window.innerWidth - w - 6)),
      y: A.clamp(y, 6, Math.max(6, window.innerHeight - h - 6))
    };
  }

  function place() {
    if (!el) return;
    const p = clampPos(pos.x, pos.y);
    pos = p;
    el.style.left = p.x + 'px';
    el.style.top = p.y + 'px';
    if (bubble) placeBubble();
  }

  function defaultPos() {
    const mobile = window.innerWidth <= 640;
    const w = mobile ? 74 : 92;
    const h = mobile ? 90 : 110;
    return {
      x: window.innerWidth - w - (mobile ? 12 : 18),
      y: window.innerHeight - h - (mobile ? 96 : 108)
    };
  }

  function placeBubble() {
    if (!bubble || !el) return;
    const r = el.getBoundingClientRect();
    const bw = bubble.offsetWidth || 210, bh = bubble.offsetHeight || 60;
    let left = A.clamp(r.left + 10, 8, window.innerWidth - bw - 8);
    let top = r.top - bh - 12;
    let below = false;
    if (top < 8) { top = r.bottom + 12; below = true; }
    bubble.style.left = left + 'px';
    bubble.style.top = top + 'px';
    bubble.dataset.below = below ? '1' : '0';
    const arrow = bubble.querySelector('style');
    if (arrow) arrow.textContent = below
      ? '.mascot-bubble::after{top:-8px;bottom:auto;border:0;border-left:2px solid var(--line);border-top:2px solid var(--line);}'
      : '';
  }

  function say(html, ms) {
    if (!el) return;
    hideBubble();
    bubble = document.createElement('div');
    bubble.className = 'mascot-bubble';
    bubble.innerHTML = '<style></style>' + html;
    bubble.addEventListener('click', hideBubble);
    document.getElementById('mascotLayer').appendChild(bubble);
    placeBubble();
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hideBubble, ms || 6500);
  }

  function hideBubble() {
    if (bubble) { bubble.remove(); bubble = null; }
    clearTimeout(hideTimer);
  }

  function nextTip() {
    tipIndex = (tipIndex + 1) % TIPS.length;
    return TIPS[tipIndex];
  }

  function intelModal() {
    const st = A.store;
    const tier = st.modeTierId(A.state.mode);
    const pct = Math.round(st.usagePct(A.state.mode));
    const html =
      '<div class="kv"><span>Status</span><b>' + A.esc(st.isOwner() ? 'OWNER • Unlimited' : tier + ' • ' + (A.state.user ? 'Aktif' : 'No Login')) + '</b></div>' +
      '<div class="kv"><span>Mode</span><b>' + (A.state.mode === 'deep' ? 'DEEP-AI • ISOLATED' : 'ASYAAI • Utama') + '</b></div>' +
      '<div class="kv"><span>Server</span><b>' + (A.api.hasEndpoint() ? 'Worker terhubung' : 'Demo lokal') + '</b></div>' +
      '<div class="kv"><span>Maintenance</span><b>' + (A.state.owner.maintenance.active ? 'Aktif' : 'Normal') + '</b></div>' +
      '<p class="fine" style="margin-top:10px">Usage lengkap ada di <b>Akun → Usage</b>. Halaman chat sengaja tidak menampilkan angka token.</p>' +
      (pct >= 100 ? '<p class="fine" style="color:var(--bad);margin-top:6px">Limit kamu sudah habis. Reset 00.00 WIB atau upgrade paket.</p>' : '');
    A.modal({ title: 'CAT Intel', sub: 'Ringkasan cepat dari robot pendampingmu.', body: html, actions: [{ label: 'Tutup', kind: 'primary' }] });
  }

  function react(kind, ms) {
    if (!el) return;
    el.classList.remove('is-thinking', 'is-happy', 'is-sleep');
    if (kind) el.classList.add('is-' + kind);
    if (ms) setTimeout(function () { el && el.classList.remove('is-' + kind); }, ms);
  }

  function mount() {
    if (el) return;
    const layer = document.getElementById('mascotLayer');
    if (!layer) return;
    el = document.createElement('div');
    el.className = 'mascot';
    el.setAttribute('title', 'CAT PET ASYAAI — klik untuk tips, drag untuk pindah');
    el.innerHTML = svg();

    const saved = A.state.prefs.mascotPos;
    pos = saved && typeof saved.x === 'number' ? clampPos(saved.x, saved.y) : defaultPos();
    el.style.left = pos.x + 'px';
    el.style.top = pos.y + 'px';
    layer.appendChild(el);

    el.querySelector('.mascot-hide').addEventListener('click', function (e) {
      e.stopPropagation();
      A.mascot.hide();
    });

    el.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.mascot-hide')) return;
      const r = el.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false, sx: e.clientX, sy: e.clientY };
      el.setPointerCapture(e.pointerId);
      el.style.transition = 'none';
    });
    el.addEventListener('pointermove', function (e) {
      if (!drag) return;
      if (Math.abs(e.clientX - drag.sx) > 3 || Math.abs(e.clientY - drag.sy) > 3) drag.moved = true;
      pos = clampPos(e.clientX - drag.dx, e.clientY - drag.dy);
      el.style.left = pos.x + 'px';
      el.style.top = pos.y + 'px';
      hideBubble();
    });
    el.addEventListener('pointerup', function (e) {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      el.style.transition = '';
      try { el.releasePointerCapture(e.pointerId); } catch (err) {}
      if (moved) {
        A.state.prefs.mascotPos = pos;
        A.store.save();
      } else {
        if (Date.now() - (el._lastClick || 0) < 350) {
          el._lastClick = 0;
          intelModal();
        } else {
          el._lastClick = Date.now();
          say(nextTip());
        }
      }
    });
    el.addEventListener('pointercancel', function () { drag = null; el.style.transition = ''; });

    window.addEventListener('resize', A.debounce(function () {
      if (!el) return;
      // Kalau user belum pernah drag, tetap tempel di kanan-bawah saat layar berubah.
      pos = A.state.prefs.mascotPos ? clampPos(pos.x, pos.y) : defaultPos();
      place();
    }, 120));
  }

  function unmount() {
    hideBubble();
    if (el) { el.remove(); el = null; }
  }

  A.mascot = {
    mount: mount,
    unmount: unmount,
    say: say,
    react: react,
    hide: function () {
      A.store.setPref('mascot', false);
      unmount();
      A.toast('CAT disembunyikan. Nyalakan lagi dari ikon CAT.', 'warn');
      document.dispatchEvent(new CustomEvent('asyaai:mascot'));
    },
    show: function () {
      A.store.setPref('mascot', true);
      mount();
      document.dispatchEvent(new CustomEvent('asyaai:mascot'));
    },
    toggle: function () {
      if (A.state.prefs.mascot) this.hide(); else this.show();
    },
    intel: intelModal
  };
})();
