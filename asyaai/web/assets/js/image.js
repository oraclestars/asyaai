/* ASYAAI — Image Studio */
(function () {
  const A = (window.A = window.A || {});
  const S = function () { return A.store; };
  let busy = false;

  function safeImageUrl(source) {
    const raw = String(source || '').trim();
    if (/^(?:data:image\/(?:png|jpe?g|gif|webp|avif|svg\+xml)(?:;[^,]*)?,|blob:)/i.test(raw)) return raw;
    try {
      const url = new URL(raw, location.href);
      if (url.protocol === 'https:' || (url.protocol === 'http:' && url.origin === location.origin)) return url.href;
    } catch (e) {}
    return '';
  }

  function preview(url, alt) {
    const safeUrl = safeImageUrl(url);
    if (!safeUrl) { A.toast('URL gambar tidak valid.', 'bad'); return; }
    A.modal({
      title: 'Pratinjau gambar',
      body: '<div class="image-preview-wrap"><img class="image-preview-large" src="' + A.esc(safeUrl) + '" alt="' + A.esc(alt || 'Hasil gambar') + '" /></div>',
      actions: [{ label: 'Tutup', kind: 'primary' }]
    });
  }

  async function download(url, name) {
    const safeUrl = safeImageUrl(url);
    if (!safeUrl) { A.toast('URL gambar tidak valid.', 'bad'); return; }
    try {
      const response = await fetch(safeUrl);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const blob = await response.blob();
      if (blob.type && !/^image\//i.test(blob.type)) throw new Error('The response is not an image.');
      const subtype = (blob.type.split('/')[1] || 'png').split(';')[0].toLowerCase();
      const extension = subtype === 'jpeg' ? 'jpg' : subtype === 'svg+xml' ? 'svg' : subtype.replace(/[^a-z0-9]/g, '') || 'png';
      const base = String(name || 'asyaai-image').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || 'asyaai-image';
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = base + '.' + extension;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 2000);
      S().log('image', 'download', base);
      A.toast('Gambar berhasil diunduh.', 'good');
    } catch (error) {
      console.error('Image download failed:', error);
      A.toast('Gagal mengunduh gambar. Periksa akses CORS pada endpoint image.', 'bad');
    }
  }

  function quotaState(mode) {
    const lim = S().imageLimit(mode);
    const used = S().imageUsed(mode);
    return { unlimited: !isFinite(lim), left: isFinite(lim) ? Math.max(0, lim - used) : Infinity, used: used, lim: lim };
  }

  function render() {
    const grid = document.getElementById('gallery');
    if (!grid) return;
    const badge = document.getElementById('imageQuotaBadge');
    const q = quotaState(A.state.mode);
    if (badge) {
      badge.textContent = q.unlimited ? 'Unlimited (Owner)' : q.left > 0 ? 'Kuota gambar tersedia' : 'Kuota gambar habis';
      badge.className = 'badge ' + (q.unlimited ? 'tier-vip' : q.left > 0 ? 'good' : 'danger');
    }
    const items = A.state.gallery || [];
    if (!items.length) {
      grid.innerHTML = '<div class="gallery-empty">' + A.icon('image') + '<p>Belum ada gambar. Tulis prompt lalu Generate.</p></div>';
      return;
    }
    grid.innerHTML = items.map(function (g, i) {
      return '<div class="gallery-item">' +
        '<button type="button" class="gallery-preview" data-g-preview="' + i + '" aria-label="Perbesar gambar: ' + A.esc(g.prompt.slice(0, 80)) + '">' +
        '<img src="' + A.esc(safeImageUrl(g.url)) + '" alt="' + A.esc(g.prompt.slice(0, 90)) + '" loading="lazy" /></button>' +
        '<div class="acts">' +
        '<button type="button" data-g-dl="' + i + '" aria-label="Unduh gambar" title="Unduh gambar">' + A.icon('download') + '</button>' +
        '<button type="button" data-g-reuse="' + i + '" aria-label="Pakai prompt" title="Pakai prompt">' + A.icon('refresh') + '</button>' +
        '<button type="button" data-g-del="' + i + '" aria-label="Hapus gambar" title="Hapus gambar">' + A.icon('trash') + '</button>' +
        '</div>' +
        '<div class="meta"><span>' + A.esc(g.prompt) + '</span><span>' + A.esc(g.ratio || '1:1') + '</span></div>' +
        '</div>';
    }).join('');
    grid.querySelectorAll('[data-g-preview]').forEach(function (b) {
      b.addEventListener('click', function () {
        const g = A.state.gallery[+b.dataset.gPreview];
        if (g) preview(g.url, g.prompt);
      });
    });
    grid.querySelectorAll('[data-g-dl]').forEach(function (b) {
      b.addEventListener('click', function () {
        const g = A.state.gallery[+b.dataset.gDl];
        if (g) download(g.url, 'asyaai-' + (g.id || Date.now()));
      });
    });
    grid.querySelectorAll('[data-g-reuse]').forEach(function (b) {
      b.addEventListener('click', function () {
        const g = A.state.gallery[+b.dataset.gReuse];
        const p = document.getElementById('imagePrompt');
        if (p) { p.value = g.prompt; p.focus(); }
      });
    });
    grid.querySelectorAll('[data-g-del]').forEach(function (b) {
      b.addEventListener('click', function () {
        A.state.gallery.splice(+b.dataset.gDel, 1);
        S().save(); render();
      });
    });
  }

  function addToGallery(entry) {
    A.state.gallery.unshift(entry);
    A.state.gallery = A.state.gallery.slice(0, 10);
    S().saveNow();
    render();
  }

  async function generate(prompt, style, ratio, opts) {
    opts = opts || {};
    if (busy) { A.toast('Tunggu render sebelumnya selesai.', 'warn'); return null; }
    const p = (prompt || '').trim();
    if (!p) { A.toast('Prompt masih kosong.', 'bad'); return null; }
    if (A.state.owner.maintenance.active && A.state.owner.maintenance.image) {
      A.toast(A.state.owner.maintenance.message, 'warn', 4500);
      return null;
    }
    const mode = A.state.mode;
    const q = quotaState(mode);
    if (!q.unlimited && q.left <= 0) {
      A.toast('Kuota gambar kamu habis. Chat tetap jalan. Upgrade untuk menambah kuota.', 'bad', 5200);
      return null;
    }
    if (p.length > 1200) { A.toast('Prompt maksimal 1200 karakter.', 'bad'); return null; }

    busy = true;
    const btn = document.getElementById('generateBtn');
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Merender…'; }

    try {
      const res = await A.api.generateImage({ prompt: p, style: style, ratio: ratio });
      const entry = {
        id: A.uid('img'), prompt: p, style: style, ratio: ratio,
        url: res.url, demo: res.demo, ts: new Date().toISOString()
      };
      addToGallery(entry);
      S().bumpImage(mode);
      S().log('image', 'generate', p.slice(0, 70) + ' • ' + style + ' • ' + ratio);
      A.toast(res.demo ? 'Render lokal selesai (demo).' : 'Gambar berhasil dibuat.', 'good');
      render();
      return entry;
    } catch (err) {
      console.error(err);
      A.toast('Gagal generate image. Coba lagi.', 'bad');
      return null;
    } finally {
      busy = false;
      if (btn) { btn.disabled = false; btn.innerHTML = A.icon('sparkle') + ' Generate'; }
    }
  }

  function init() {
    const form = document.getElementById('imageForm');
    if (!form || form._bound) return;
    form._bound = true;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      const prompt = document.getElementById('imagePrompt').value;
      const style = document.getElementById('imageStyle').value;
      const ratio = document.getElementById('imageRatio').value;
      generate(prompt, style, ratio);
    });
    const note = document.getElementById('imageNote');
    if (note) note.textContent = A.api.hasEndpoint() && A.state.api.imageEndpoint
      ? 'Endpoint image terhubung. Hasil mengikuti model yang dipilih Owner.'
      : 'Render lokal (demo) aktif. Hubungkan endpoint image di Owner Panel untuk model produksi.';
    render();
  }

  function clear() {
    A.confirm('Hapus semua gambar?', 'Galeri lokal akan dikosongkan.', function () {
      A.state.gallery = [];
      S().saveNow(); render(); A.toast('Galeri dibersihkan', 'good');
    }, 'Hapus', true);
  }

  A.image = { init: init, render: render, generate: generate, clear: clear, quotaState: quotaState, preview: preview, download: download };
})();
