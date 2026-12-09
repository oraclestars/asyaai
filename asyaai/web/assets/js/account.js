/* ASYAAI — account view, auth modal, usage, payments */
(function () {
  const A = (window.A = window.A || {});
  const S = function () { return A.store; };
  const PAYMENT_RUNTIME_KEY = 'asyaai.payment.runtime.v1';
  const PAYMENT_SENT_KEY = 'asyaai.payment.sent.v1';
  let revealed = false;

  function paymentRuntimeId() {
    let id = localStorage.getItem(PAYMENT_RUNTIME_KEY) || '';
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return id.toLowerCase();
    if (!window.crypto || !window.crypto.getRandomValues) throw new Error('Perangkat ini tidak mendukung identitas runtime yang aman.');
    const bytes = window.crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    id = Array.from(bytes, function (byte) { return byte.toString(16).padStart(2, '0'); }).join('');
    id = id.slice(0, 8) + '-' + id.slice(8, 12) + '-' + id.slice(12, 16) + '-' + id.slice(16, 20) + '-' + id.slice(20);
    localStorage.setItem(PAYMENT_RUNTIME_KEY, id);
    return id;
  }

  function paymentSubmissionNotice(success) {
    A.modal({
      title: success ? 'Terimakasih' : 'Maaf, server sibuk',
      sub: success ? 'Terimakasih, tunggu/chat layanan di BSD' : 'Maaf, server sibuk',
      body: success ? '<p class="fine">Bukti transaksi sudah diterima dan menunggu verifikasi.</p>' : '',
      actions: [{ label: 'Tutup', kind: 'primary' }]
    });
  }

  function badgeClass(id) {
    if (id === 'PRO') return 'tier-pro';
    if (id === 'VIP') return 'tier-vip';
    if (id === 'DEEP-AI' || id === 'OWNER') return 'tier-deep';
    return 'tier-free';
  }
  function planLabel() {
    if (!A.state.user) return 'FREE • No Login';
    if (S().isOwner()) return 'OWNER • Unlimited';
    const m = S().membershipId();
    let s = m + ' • ' + (A.state.user.expiredAt ? 'Aktif s/d ' + A.fmtDate(A.state.user.expiredAt) : 'Aktif');
    if (S().canDeep() && m !== 'DEEP-AI') s += ' + DEEP-AI';
    return s;
  }
  A.planLabel = planLabel;

  /* ---------------- Auth modal ---------------- */
  function authModal(tab, message) {
    let mode = tab || 'login';
    let forgotStep = 1;
    let forgotEmail = '';
    const body = document.createElement('div');
    const render = function () {
      const isLogin = mode === 'login';
      const isForgot = mode === 'forgot';
      body.innerHTML =
        (message ? '<p class="fine" style="margin-bottom:10px;color:var(--warn)">' + A.esc(message) + '</p>' : '') +
        (isForgot ? '' :
        '<div class="tabs">' +
        '<button type="button" class="tab ' + (isLogin ? 'is-active' : '') + '" data-tab="login">Masuk</button>' +
        '<button type="button" class="tab ' + (!isLogin ? 'is-active' : '') + '" data-tab="register">Daftar</button>' +
        '</div>') +
        '<form id="authForm">' +
        (isForgot
          ? (forgotStep === 1
            ? '<p class="fine" style="margin-bottom:10px">Masukkan email akun kamu. Kami kirim kode OTP 6 digit untuk verifikasi.</p>' +
              '<label class="field"><span>Email</span><input name="email" type="email" placeholder="kamu@email.com" autocomplete="email" required /></label>' +
              '<button class="btn primary block" type="submit">Kirim kode OTP</button>' +
              '</form>' +
              '<p class="fine" style="margin-top:10px"><a href="#" data-tab="login">&larr; Kembali ke masuk</a></p>'
            : '<p class="fine" style="margin-bottom:10px">Kode OTP dikirim ke <b>' + A.esc(forgotEmail) + '</b>. Berlaku beberapa menit — cek juga folder spam.</p>' +
              '<label class="field"><span>Kode OTP</span><input name="token" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="6 digit" required /></label>' +
              '<label class="field"><span>Password baru</span><input name="pass" type="password" placeholder="Minimal 8 karakter (huruf + angka)" required minlength="8" /></label>' +
              '<button class="btn primary block" type="submit">Simpan Password Baru</button>' +
              '</form>' +
              '<p class="fine" style="margin-top:10px"><a href="#" data-act="resend-otp">Kirim ulang kode</a> &middot; <a href="#" data-tab="login">Kembali ke masuk</a></p>')
          :
        (!isLogin ? '<label class="field"><span>Nama</span><input name="name" placeholder="Nama kamu" autocomplete="name" /></label>' : '') +
        '<label class="field"><span>Email</span><input name="email" type="email" placeholder="kamu@email.com" autocomplete="email" required /></label>' +
        '<label class="field"><span>Password</span><input name="pass" type="password" placeholder="Minimal 8 karakter (huruf + angka)" autocomplete="' + (isLogin ? 'current-password' : 'new-password') + '" required minlength="8" /></label>' +
        (!isLogin ? '<p class="fine" style="margin-top:-6px">Password minimal <b>8 karakter</b>, kombinasi huruf dan angka.</p>' : '') +
        '<button class="btn primary block" type="submit">' + (isLogin ? 'Masuk Manual' : 'Buat Akun FREE') + '</button>' +
        '</form>' +
        '<div class="section-head" style="margin-top:14px"><span>atau lanjut dengan</span></div>' +
          '<button class="btn block oauth-google' + (GOOGLE_OAUTH_LIVE ? '' : ' is-disabled') + '" data-oauth="google" style="margin-top:8px"' + (GOOGLE_OAUTH_LIVE ? '' : ' title="Segera hadir — pakai email/password dulu"') + '>' +
          '<svg width="16" height="16" viewBox="0 0 48 48" style="vertical-align:-3px;margin-right:6px"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.8-6.8C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.2C12.4 13.5 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.2-.4-4.7H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.5z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.5-.8-3-.8-4.6s.3-3.1.8-4.6l-7.9-6.2C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.2 0 11.5-2 15.4-5.5l-7.7-6c-2.1 1.4-4.8 2.3-7.7 2.3-6.3 0-11.6-4-13.5-9.5l-7.9 6.2C6.5 42.6 14.6 48 24 48z"/></svg>' +
          'Masuk dengan Google (OAUTH)</button>' +
        '<p class="fine" style="margin-top:10px">' +
        (isLogin
          ? 'Belum punya akun? <a href="#" data-tab="register">Daftar gratis</a>. <a href="#" data-tab="forgot">Lupa password?</a>'
          : 'Dengan daftar kamu setuju data disimpan sesuai kebijakan BSD-SYBER.') +
        '</p>') +
        (!A.state.api.endpoint ? '<p class="fine" style="margin-top:8px;opacity:.75">Layanan akun belum terhubung. Muat ulang halaman, lalu coba lagi.</p>' : '');

      body.querySelectorAll('[data-tab]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.preventDefault();
          mode = b.dataset.tab;
          render();
        });
      });
      const oauthBtn = body.querySelector('[data-oauth="google"]');
      if (oauthBtn) oauthBtn.addEventListener('click', function () {
        // Tombol tetap tampil untuk visibilitas, fungsinya null sampai
        // provider Google diaktifkan. Tidak ada redirect yang dijalankan.
        if (!GOOGLE_OAUTH_LIVE) {
          A.toast('Login Google segera hadir. Gunakan email/password dulu.', 'warn', 4200);
          return;
        }
        oauthGoogle();
      });
      const resend = body.querySelector('[data-act="resend-otp"]');
      if (resend) resend.addEventListener('click', function (e) {
        e.preventDefault();
        A.api.authForgot(forgotEmail).then(function () {
          A.toast('Kode OTP dikirim ulang.', 'good');
        }).catch(function (error) {
          A.toast(error.message || 'Gagal mengirim ulang kode.', 'bad');
        });
      });
      body.querySelector('#authForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        const f = e.target;
        const email = f.elements.namedItem('email').value;
        const submit = f.querySelector('[type="submit"]');
        submit.disabled = true;
        if (mode === 'forgot') {
          try {
            if (!A.state.api.endpoint) throw new Error('Layanan akun sedang tidak terhubung. Muat ulang halaman, lalu coba lagi.');
            if (forgotStep === 1) {
              await A.api.authForgot(email);
              forgotEmail = email;
              forgotStep = 2;
              render();
              A.toast('Kode OTP dikirim. Cek email kamu.', 'good', 5200);
            } else {
              const token = f.elements.namedItem('token').value.trim();
              const newPass = f.elements.namedItem('pass').value;
              const result = await A.api.authVerifyOtp(forgotEmail, token);
              if (!result.user || !result.session) throw new Error('Kode OTP tidak mengembalikan sesi. Coba lagi.');
              S().setRemoteSession(result.user, result.session, 'password-reset');
              await A.api.authUpdatePassword(newPass);
              closeModal();
              A.toast('Password baru aktif. Gunakan untuk login berikutnya.', 'good', 5200);
              afterAuth();
            }
          } catch (error) {
            A.toast(error.message || 'Permintaan reset gagal.', 'bad', 5000);
          } finally {
            submit.disabled = false;
          }
          return;
        }
        const password = f.elements.namedItem('pass').value;
        const nameInput = f.elements.namedItem('name');
        try {
          if (A.state.api.endpoint) {
            const result = mode === 'login'
              ? await A.api.authLogin(email, password)
              : await A.api.authRegister(nameInput ? nameInput.value : '', email, password);
            if (result.confirmationRequired) {
              A.toast('Cek email untuk menyelesaikan konfirmasi akun, lalu masuk.', 'warn', 5000);
              return;
            }
            S().setRemoteSession(result.user, result.session, mode === 'login' ? 'manual-login' : 'manual-register');
            S().syncPayments();
          } else if (A.api.canUseLocalDemo()) {
            const res = mode === 'login'
              ? S().login(email, password)
              : S().register(nameInput ? nameInput.value : '', email, password);
            if (!res.ok) { A.toast(res.message, 'bad'); return; }
          } else {
            throw new Error('Layanan akun sedang tidak terhubung. Muat ulang halaman, lalu coba lagi.');
          }
        } catch (error) {
          A.toast(error.message || 'Login gagal. Periksa koneksi server ASYAAI.', 'bad', 5000);
          return;
        } finally {
          submit.disabled = false;
        }
        closeModal();
        A.toast(mode === 'login' ? 'Selamat datang kembali!' : 'Akun FREE aktif. Layanan tersedia.', 'good');
        afterAuth();
      });
    };
    render();
    const closeModal = A.modal({
      title: 'Akun ASYAAI',
      sub: 'Login untuk menyimpan chat, membership, dan usage pribadi.',
      body: body
    });
  }

  /* Google OAuth flow lewat Worker auth terkonfigurasi. */
  // Matikan sementara: provider Google belum diaktifkan di dashboard.
  // Set true setelah aktivasi untuk menghidupkan fungsinya.
  const GOOGLE_OAUTH_LIVE = false;
  function oauthGoogle() {
    try {
      S().log('auth', 'oauth-start', 'google');
      const attempt = A.api.startGoogleAuth();
      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch(function (error) {
          A.toast(error.message || 'Google OAuth belum aktif. Pakai login email/password dulu.', 'warn', 6000);
        });
      }
    } catch (error) {
      A.toast(error.message || 'Google OAuth belum dikonfigurasi.', 'bad', 5000);
    }
  }

  /* Modal buat password baru setelah tautan reset diverifikasi. */
  function resetPasswordModal() {
    A.modal({
      title: 'Buat Password Baru',
      sub: 'Sesi reset kamu aktif beberapa menit. Pilih password baru sekarang.',
      body: '<label class="field"><span>Password baru</span><input id="resetPass" type="password" placeholder="Minimal 8 karakter (huruf + angka)" /></label>',
      actions: [{ label: 'Batal', kind: 'ghost' }, {
        label: 'Simpan', kind: 'primary', onClick: async function (box) {
          const v = box.querySelector('#resetPass').value;
          if (v.length < 8) { A.toast('Password minimal 8 karakter', 'bad'); return false; }
          if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) { A.toast('Kombinasikan huruf dan angka', 'bad'); return false; }
          try {
            await A.api.authUpdatePassword(v);
          } catch (error) {
            A.toast(error.message || 'Password gagal diperbarui.', 'bad');
            return false;
          }
          A.toast('Password baru aktif. Gunakan untuk login berikutnya.', 'good', 5200);
        }
      }]
    }, true);
  }

  async function restoreSupabaseSession() {
    const rawHash = window.location.hash.replace(/^#/, '');
    const hashParams = new URLSearchParams(rawHash);
    const queryParams = new URLSearchParams(window.location.search);
    const params = hashParams.has('access_token') ? hashParams : queryParams;
    const oauthCallback = params.has('access_token') || queryParams.has('error_description') || hashParams.has('error_description');
    if (oauthCallback) {
      const errorMessage = params.get('error_description') || queryParams.get('error_description') || hashParams.get('error_description');
      const session = {
        access_token: params.get('access_token'),
        refresh_token: params.get('refresh_token'),
        expires_in: params.get('expires_in'),
        expires_at: params.get('expires_at')
      };
      const cleanSearch = errorMessage || params === queryParams ? '' : window.location.search;
      history.replaceState(null, '', window.location.pathname + cleanSearch);
      if (errorMessage) {
        A.toast('Google OAuth gagal: ' + errorMessage, 'bad', 6000);
        return;
      }
      if (!session.access_token) {
        A.toast('Google OAuth tidak mengembalikan sesi login.', 'bad');
        return;
      }
      try {
        const recoveryType = params.get('type') === 'recovery';
        const profile = await A.api.authProfile(session.access_token);
        profile.authProvider = recoveryType ? 'manual' : 'google';
        S().setRemoteSession(profile, session, recoveryType ? 'password-reset' : 'oauth-login');
        S().syncPayments();
        afterAuth();
        if (recoveryType) {
          resetPasswordModal();
          A.toast('Tautan reset valid. Buat password baru kamu.', 'good', 5200);
        } else {
          A.toast('Login Google berhasil. Selamat datang!', 'good');
        }
      } catch (error) {
        S().setAuthSession(null);
        A.toast(error.message || 'Sesi Google tidak dapat diverifikasi.', 'bad', 5000);
      }
      return;
    }

    const stored = S().authSession();
    if (!stored || !stored.access_token || !A.state.api.endpoint) return;
    try {
      const headers = await A.api.authHeaders();
      const profile = await A.api.authProfile(headers.Authorization.slice(7));
      profile.authProvider = A.state.user && A.state.user.authProvider || 'manual';
      S().setRemoteSession(profile, S().authSession(), 'session-restored');
      if (S().membershipId() === 'DEEP-AI' && S().canDeep()) A.app.setMode('deep');
      else if (!S().canDeep() && A.state.mode === 'deep') A.app.setMode('main');
      A.app.renderChrome();
      if (A.state.view === 'account') render();
    } catch (error) {
      if (error.code === 'unauthorized') {
        S().logout();
        A.app.renderChrome();
      }
      A.toast(error.message || 'Sesi tidak dapat diperbarui. Silakan masuk kembali.', 'warn', 5000);
    }
  }

  function afterAuth() {
    // One trail entry per browser session, so the owner console shows real
    // logins rather than every page refresh.
    try {
      if (A.state.user && A.state.user.id && !sessionStorage.getItem('asyaai.activity.login')) {
        sessionStorage.setItem('asyaai.activity.login', '1');
        A.api.activity('login', A.state.user.authProvider || 'manual');
      }
    } catch (error) {
      console.warn('activity login skipped:', error.message);
    }
    document.dispatchEvent(new CustomEvent('asyaai:auth'));
    if (S().membershipId() === 'DEEP-AI' && S().canDeep()) A.app.setMode('deep');
    applyWelcome();
    membershipNotify();
    if (A.state.view === 'account') render();
  }

  /* Notifikasi membership + tombol kontak E-Commerce BSD-SYBER */
  function membershipNotify() {
    const st = S();
    if (!A.state.user) return;
    const u = A.state.user;
    const active = st.isOwner() || st.membershipId() !== 'FREE' || st.canDeep();
    const contact = A.CONTACT_URL || 'https://sy1ah.pages.dev';
    A.modal({
      title: active ? 'Membership Aktif 🎉' : 'Selamat Datang di ASYAAI',
      sub: active
        ? 'Thankyou, and enjoy your day!! — Paket ' + st.membershipId() + (st.canDeep() && st.membershipId() !== 'DEEP-AI' ? ' + DEEP-AI' : '') + ' sudah aktif.'
        : 'Akun FREE kamu siap dipakai. Upgrade kapan saja untuk limit lebih besar.',
      body: '<p class="fine">Butuh paket lain, tools premium, atau produk BSD-SYBER?</p>' +
        '<a class="btn primary block" href="' + A.esc(contact) + '" target="_blank" rel="noopener noreferrer">Kunjungi E-Commerce BSD-SYBER →</a>',
      actions: [{ label: 'Lanjut', kind: 'primary' }]
    });
  }

  function requireAuth(message, cb) {
    if (A.state.user) { cb && cb(); return true; }
    authModal('login', message || 'Login dulu untuk melanjutkan.');
    return false;
  }

  /* ---------------- Welcome portal ---------------- */
  function applyWelcome() {
    const line = document.getElementById('welcomeLine');
    const title = document.getElementById('heroTitle');
    const sub = document.getElementById('heroSub');
    if (!line || !title || !sub) return;
    const paid = A.state.user && (S().membershipId() !== 'FREE' || S().canDeep() || S().isOwner());
    if (paid) {
      line.textContent = 'SELAMAT DATANG, ' + (A.state.user.name || 'KAMU').toUpperCase();
      title.innerHTML = 'Halo, <span class="hl">' + A.esc(A.state.user.name.split(' ')[0]) + '</span>.';
      sub.textContent = A.dailyCaption() + ' — ' + (S().canDeep() ? 'DEEP-AI siap.' : 'Semua tools siap.');
    } else if (A.state.user) {
      line.textContent = 'SELAMAT DATANG';
      title.innerHTML = 'Halo, <span class="hl">' + A.esc(A.state.user.name.split(' ')[0]) + '</span>.';
      sub.textContent = 'Akun FREE aktif. Coding, STEAM, riset, image, dan 25 tools — dalam satu portal.';
    } else {
      line.textContent = 'SELAMAT DATANG';
      title.innerHTML = 'Halo, saya <span class="hl">ASYAAI</span>.';
      sub.textContent = 'AI Assistant buatan BSD-SYBER. Coding, STEAM, riset, image, dan 25 tools — dalam satu portal.';
    }
  }

  /* ---------------- Payment modal ---------------- */
  function confirmExternalPaymentRedirect(rawUrl, purpose) {
    let url;
    try { url = new URL(rawUrl); } catch (error) {
      A.toast('Tautan pembayaran tidak valid.', 'bad');
      return;
    }
    const host = url.hostname.toLowerCase();
    const allowed = url.protocol === 'https:' &&
      (host === 'lynk.id' || host.endsWith('.lynk.id') || host === 'sy1ah.pages.dev');
    if (!allowed) {
      A.toast('Tautan eksternal ditolak karena domain tidak tepercaya.', 'bad');
      return;
    }
    A.confirm(
      'Lanjut ke situs eksternal?',
      'Kamu akan diarahkan ke ' + host + ' untuk ' + purpose + '. Pastikan halaman tujuan sesuai sebelum memasukkan data.',
      function () { window.location.assign(url.href); },
      'Lanjutkan',
      false
    );
  }

  function paymentModal(tierId) {
    const tier = S().tierDef(tierId);
    if (!tier || !tier.price) { A.toast('Paket ini gratis. Kamu sudah bisa memakainya.', 'good'); return; }
    if (!A.state.user) {
      requireAuth('Login dulu untuk melakukan pembayaran.', function () { paymentModal(tierId); });
      return;
    }

    const pay = A.state.owner.pay;
    const methods = [];
    if (pay.qris) methods.push({ id: 'QRIS', label: 'QRIS' });
    if (pay.transfer) methods.push({ id: 'Transfer', label: 'Transfer Bank' });
    if (pay.lynk) methods.push({ id: 'Lynk.id', label: 'Lynk.id' });
    if (pay.admin) methods.push({ id: 'Situs BSD-SYBER', label: 'Situs BSD-SYBER' });
    if (!methods.length) { A.toast('Metode pembayaran sedang nonaktif. Hubungi admin.', 'bad'); return; }

    let runtimeId;
    let sentFromRuntime = false;
    try {
      runtimeId = paymentRuntimeId();
      sentFromRuntime = localStorage.getItem(PAYMENT_SENT_KEY) === runtimeId;
    } catch (error) {
      console.error('Payment runtime storage unavailable:', error.message);
      paymentSubmissionNotice(false);
      return;
    }

    let method = methods.some(function (item) { return item.id === 'Lynk.id'; }) ? 'Lynk.id' : methods[0].id;
    let selectedProof = null;
    let sendingProof = false;
    const body = document.createElement('div');
    const render = function () {
      body.innerHTML =
        '<div class="membership-guide"><b>Panduan aktivasi paket &amp; key</b><ol><li>Pilih metode pembayaran lalu kirim konfirmasi.</li><li>Tunggu owner memverifikasi pembayaran, atau daftar/login lalu masukkan license key pada <b>Akun → Membership</b> untuk aktivasi cepat.</li><li>Jangan kirim key atau data pembayaran di chat publik.</li></ol><button type="button" class="btn sm" data-pay-external="' + A.esc(A.CONTACT_URL || 'https://sy1ah.pages.dev') + '" data-pay-purpose="membuka info BSD-SYBER">Kembali / Info BSD-SYBER</button></div>' +
        '<div class="kv"><span>Paket</span><b>' + A.esc(tier.name) + '</b></div>' +
        '<div class="kv"><span>Durasi</span><b>1 bulan</b></div>' +
        '<div class="kv" style="border-bottom:0"><span>Total</span><b class="pay-amount">' + A.fmtIDR(tier.price) + '</b></div>' +
        '<div class="pay-methods" style="margin:12px 0">' +
        methods.map(function (m) {
          return '<button type="button" class="chip" data-m="' + m.id + '" style="' + (m.id === method ? 'border-color:var(--accent);color:var(--accent)' : '') + '">' + m.label + '</button>';
        }).join('') +
        '</div>' +
        '<div id="payBody"></div>' +
        '<label class="field" style="margin-top:12px"><span>Foto bukti transaksi (JPEG, PNG, atau WebP, maks. 5 MB)</span><input id="paymentProofFile" type="file" accept="image/jpeg,image/png,image/webp" ' + (sentFromRuntime || sendingProof ? 'disabled' : '') + ' /></label>' +
        '<p class="fine" data-payment-proof-name>' + A.esc(selectedProof ? selectedProof.name : sentFromRuntime ? 'Bukti dari perangkat ini sudah pernah dikirim.' : 'Bukti akan dikirim satu kali dari perangkat ini.') + '</p>' +
        '<button type="button" class="btn primary block" data-submit-payment ' + (sentFromRuntime || sendingProof ? 'disabled' : '') + '>' + (sendingProof ? 'Mengirim bukti…' : sentFromRuntime ? 'Bukti sudah dikirim' : 'Kirim bukti transaksi') + '</button>' +
        '<p class="fine" style="margin-top:10px">Pengiriman berhasil akan tercatat sebagai pending sampai diverifikasi Owner.</p>';

      const pb = body.querySelector('#payBody');
      const serverSettings = (A.state.owner.serverSettings || {});
      const payBca = A.state.owner.payment_bca || serverSettings.payment_bca || 'BCA 1234567890';
      const qrisPayload = A.state.owner.payment_qris || serverSettings.payment_qris || pay.qris;
      if (method === 'QRIS') {
        pb.innerHTML = '<div class="qr-box"></div><ol class="pay-steps"><li>Scan QR (demo) dengan aplikasi pembayaran.</li><li>Bayar sesuai nominal.</li><li>Tekan konfirmasi di bawah.</li></ol>';
        pb.querySelector('.qr-box').appendChild(A.qrCanvas(qrisPayload + '|' + tier.name + '|' + tier.price));
      } else if (method === 'Transfer') {
        pb.innerHTML = '<div class="usage-box"><div class="kv"><span>Rekening</span><b>' + A.esc(payBca) + '</b></div><div class="kv"><span>Atas Nama</span><b>BSD-SYBER</b></div></div><ol class="pay-steps"><li>Transfer sesuai nominal.</li><li>Simpan bukti transfer.</li><li>Konfirmasi, lalu gunakan situs BSD-SYBER di atas jika perlu menghubungi kami.</li></ol>';
      } else if (method === 'Lynk.id') {
        pb.innerHTML = '<p class="fine">Halaman pembayaran resmi: <b>Lynk.id · bagasy1ahdev</b></p><button type="button" class="btn primary block" data-pay-external="' + A.esc(pay.lynkUrl) + '" data-pay-purpose="melakukan pembayaran via Lynk.id">Bayar melalui Lynk.id</button><p class="fine" style="margin-top:8px">Setelah selesai, kamu dapat kembali ke ASYAAI atau membuka situs utama.</p>';
      } else {
        pb.innerHTML = '<p class="fine">Info kontak, e-commerce, dan blog author tersedia di situs BSD-SYBER.</p><button type="button" class="btn block" data-pay-external="' + A.esc(A.CONTACT_URL || 'https://sy1ah.pages.dev') + '" data-pay-purpose="membuka info kontak, e-commerce, dan blog">Buka situs BSD-SYBER</button>';
      }

      body.querySelectorAll('[data-m]').forEach(function (b) {
        b.addEventListener('click', function () { method = b.dataset.m; render(); });
      });
      const proofInput = body.querySelector('#paymentProofFile');
      if (proofInput) {
        proofInput.addEventListener('change', function () {
          const file = proofInput.files && proofInput.files[0];
          if (file && file.size > 5 * 1024 * 1024) {
            selectedProof = null;
            proofInput.value = '';
            A.toast('Ukuran foto bukti maksimal 5 MB.', 'bad');
          } else {
            selectedProof = file || null;
          }
          const name = body.querySelector('[data-payment-proof-name]');
          if (name) name.textContent = selectedProof ? selectedProof.name : 'Pilih foto bukti transaksi.';
        });
      }
      body.querySelectorAll('[data-pay-external]').forEach(function (button) {
        button.addEventListener('click', function () {
          confirmExternalPaymentRedirect(button.dataset.payExternal, button.dataset.payPurpose || 'melanjutkan');
        });
      });
      const submit = body.querySelector('[data-submit-payment]');
      if (submit) {
        submit.addEventListener('click', async function () {
          if (sendingProof || sentFromRuntime) return;
          if (!selectedProof) { A.toast('Pilih foto bukti transaksi terlebih dahulu.', 'warn'); return; }
          if (!A.api.hasEndpoint() || !S().authSession() || !S().authSession().access_token) {
            paymentSubmissionNotice(false);
            return;
          }
          try {
            localStorage.setItem(PAYMENT_SENT_KEY, runtimeId);
          } catch (error) {
            console.error('Payment submission lock could not be saved:', error.message);
            paymentSubmissionNotice(false);
            return;
          }
          sentFromRuntime = true;
          sendingProof = true;
          render();
          try {
            const result = await A.api.submitPaymentProof(tierId, method, runtimeId, selectedProof);
            if (!result || result.ok !== true) throw new Error('Payment submission was not accepted.');
            paymentSubmissionNotice(true);
          } catch (error) {
            console.warn('Payment proof submission failed:', error.message);
            // Rollback lock agar user bisa mengirim ulang bukti dari perangkat ini.
            try { localStorage.removeItem(PAYMENT_SENT_KEY); } catch (rollbackError) {}
            sentFromRuntime = false;
            paymentSubmissionNotice(false);
            render();
          } finally {
            sendingProof = false;
          }
        });
      }
    };
    render();

    A.modal({
      title: 'Pembayaran ' + tier.name,
      sub: 'Ikuti panduan pembelian dan aktivasi key sebelum melanjutkan.',
      body: body,
      actions: [{ label: 'Nanti', kind: 'ghost' }]
    });
  }

  /* ---------------- Usage block ---------------- */
  function usageBlock(mode, label) {
    const tier = S().tierFor(mode);
    const used = S().usedToday(mode);
    const lim = S().dailyLimit(mode);
    const pct = S().usagePct(mode);
    const unlimited = !isFinite(lim);
    const imgUsed = S().imageUsed(mode);
    const imgLim = S().imageLimit(mode);
    const reset = S().resetAt();
    const pctTxt = unlimited ? 'UNLIMITED' : pct.toFixed(1) + '%';
    return '<div class="usage-box">' +
      '<div class="u-line"><strong>' + A.esc(label) + '</strong><span class="fine">' + A.esc(tier.name) + '</span></div>' +
      '<div class="meter ' + (pct >= 80 ? 'is-hot' : '') + '"><i style="width:' + (unlimited ? 100 : pct) + '%"></i></div>' +
      '<div class="u-line" style="margin-top:7px"><span class="fine">USAGE = ' + pctTxt + '</span><span class="fine">Reset ' + A.clock(reset) + ' WIB</span></div>' +
      (revealed
        ? '<code>Token Terpakai: ' + (unlimited ? '∞' : A.fmtNum(used)) + ' | Layanan: tersedia</code>'
        : '<div class="hidden-reveal">Token Terpakai: •••••••• <button class="mini-btn" data-act="reveal-usage" title="Tampilkan">' + A.icon('eye') + '</button></div>') +
      '<div class="u-line" style="margin-top:8px"><span class="fine">Gambar hari ini</span><span class="fine">' + (isFinite(imgLim) ? imgUsed + ' / ' + imgLim : 'Unlimited') + '</span></div>' +
      '</div>';
  }

  /* ---------------- Main render ---------------- */
  function render() {
    const root = document.getElementById('accountBody');
    if (!root) return;
    const st = S();
    const u = A.state.user;

    if (!u) {
      root.innerHTML =
        '<div class="acc-grid">' +
        '<div class="card">' +
        '<h3>Masuk atau daftar</h3>' +
        '<p>Chat tersimpan, membership, license key, dan usage pribadi butuh akun. Tanpa login kamu tetap bisa memakai ASYAAI sebagai <b>FREE</b>.</p>' +
        '<div class="icon-row" style="margin-top:12px">' +
        '<button class="btn primary" data-act="login">Masuk</button>' +
        '<button class="btn" data-act="register">Daftar FREE</button>' +
        '</div></div>' +
        '<div class="card"><h3>Yang kamu dapat dengan akun</h3><ul class="clean">' +
        '<li>Riwayat chat terpisah per mode</li><li>License key & membership</li>' +
        '<li>Usage pribadi (hanya kamu yang lihat)</li><li>Preferensi tema, suara, dan CAT</li>' +
        '</ul></div>' +
        '<div class="card"><h3>Riwayat Chat</h3><p class="fine" style="margin-bottom:10px">Pilih obrolan untuk membukanya kembali dan lanjutkan dari konteks sebelumnya.</p>' +
        ['main'].concat(S().canDeep() ? ['deep'] : []).map(function (listMode) {
          const list = A.state.chats[listMode] || [];
          return '<section class="account-history-section"><div class="section-head"><span>' + (listMode === 'deep' ? 'DEEP-AI • ISOLATED' : 'ASYAAI • UTAMA') + '</span><span class="badge">' + list.length + '</span></div>' +
            (list.length ? '<div class="account-history-list">' + list.map(function (chat) {
              return '<button type="button" class="account-history-item" data-open-chat="' + listMode + '|' + A.esc(chat.id) + '"><span class="account-history-copy"><b>' + A.esc(chat.title || 'Chat baru') + '</b><small>' + (chat.messages || []).length + ' pesan</small></span><span class="fine">Buka →</span></button>';
            }).join('') + '</div>' : '<p class="fine">Belum ada riwayat di mode ini.</p>') + '</section>';
        }).join('') +
        '<div class="icon-row" style="margin-top:10px"><button class="btn sm" data-act="export-chats">Export Chat (.txt)</button><button class="btn sm danger" data-act="clear-chats">Hapus Semua Chat</button></div></div>' +
        '<div class="card"><h3>LLM Gateway &amp; BYOK</h3><p>Hubungkan Worker, pilih auto-route provider, atau gunakan API key sendiri hanya selama sesi browser.</p>' +
        '<button class="btn sm" style="margin-top:10px" data-go="gateway">Buka LLM Gateway</button></div>' +
        '</div>';
      bind(root);
      return;
    }

    const tierId = st.membershipId();
    const expiry = u.expiredAt ? A.fmtDate(u.expiredAt) : (st.isOwner() ? 'Tidak terbatas' : '—');
    const myPayments = A.state.owner.payments.filter(function (p) { return p.user === u.email; });
    const acts = st.userActivity().slice(0, 12);
    const chats = A.state.chats.main.concat(A.state.chats.deep);
    const historyHTML = function (listMode) {
      const list = A.state.chats[listMode] || [];
      return '<section class="account-history-section"><div class="section-head"><span>' + (listMode === 'deep' ? 'DEEP-AI • ISOLATED' : 'ASYAAI • UTAMA') + '</span><span class="badge">' + list.length + '</span></div>' +
        (list.length ? '<div class="account-history-list">' + list.map(function (chat) {
          const preview = (chat.messages || []).find(function (msg) { return msg.role === 'user'; });
          return '<button type="button" class="account-history-item" data-open-chat="' + listMode + '|' + A.esc(chat.id) + '"><span class="ico">' + A.icon(listMode === 'deep' ? 'terminal' : 'chat') + '</span><span class="account-history-copy"><b>' + A.esc(chat.title || 'Chat baru') + '</b><small>' + A.esc(preview ? (preview.display || preview.content).slice(0, 90) : 'Belum ada pesan') + '</small></span><span class="fine">' + (chat.messages || []).length + ' pesan</span></button>';
        }).join('') + '</div>' : '<p class="fine">Belum ada riwayat di mode ini.</p>') + '</section>';
    };

    root.innerHTML =
      '<div class="acc-grid">' +

      /* profile */
      '<div class="card">' +
      '<div style="display:flex;gap:12px;align-items:center;margin-bottom:12px">' +
      '<span class="avatar" style="width:52px;height:52px;font-size:20px;border-radius:14px">' + A.esc((u.name || 'U')[0].toUpperCase()) + '</span>' +
      '<div><h3 style="margin:0">' + A.esc(u.name) + '</h3><p class="fine">' + A.esc(u.email) + '</p>' +
      '<span class="badge ' + badgeClass(tierId) + '" style="margin-top:6px">' + A.esc(planLabel()) + '</span></div></div>' +
      '<div class="kv"><span>Member sejak</span><b>' + A.fmtDate(u.createdAt) + '</b></div>' +
      '<div class="kv"><span>Expired</span><b>' + expiry + '</b></div>' +
      '<div class="kv"><span>DEEP-AI</span><b>' + (st.canDeep() ? 'Aktif (isolated)' : 'Belum aktif') + '</b></div>' +
      '<div class="icon-row" style="margin-top:12px">' +
      '<button class="btn sm" data-act="edit-name">Edit Nama</button>' +
      '<button class="btn sm" data-go="pricing">Upgrade</button>' +
      '<a class="btn sm" href="' + A.esc(A.CONTACT_URL || 'https://sy1ah.pages.dev') + '" target="_blank" rel="noopener noreferrer">Kontak</a>' +
      '<button class="btn sm danger" data-act="logout">Logout</button>' +
      '</div></div>' +

      /* usage */
      '<div class="card"><div class="section-head"><span>Usage Pribadi</span><span class="badge">PRIVATE</span></div>' +
      '<p class="fine" style="margin-bottom:8px">Hanya tampil di sini. Halaman chat tidak menampilkan angka token.</p>' +
      usageBlock('main', 'ASYAAI Utama') +
      (st.canDeep() ? usageBlock('deep', 'DEEP-AI (isolated)') : '') +
      '<div class="kv" style="margin-top:10px"><span>Token Key</span><b>••••••••</b></div>' +
      '</div>' +

      /* membership */
      '<div class="card"><h3>Membership</h3>' +
      '<div class="kv"><span>Paket</span><b>' + A.esc(tierId === 'OWNER' ? 'OWNER' : tierId) + '</b></div>' +
      '<div class="kv"><span>Harga</span><b>' + (tierId === 'OWNER' ? '—' : A.fmtIDR(st.tierDef(tierId).price)) + '</b></div>' +
      '<div class="kv"><span>Layanan</span><b>' + (st.isUnlimited() ? 'Unlimited' : 'Tersedia') + '</b></div>' +
      '<div class="kv"><span>Max gambar</span><b>' + (st.isUnlimited() ? 'Unlimited' : st.tierDef(tierId).images + '× / hari') + '</b></div>' +
      '<h4 style="margin:14px 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)">Riwayat Pembayaran</h4>' +
      (myPayments.length
        ? myPayments.slice(0, 5).map(function (p) {
          return '<div class="kv"><span>' + A.fmtDate(p.ts) + ' • ' + A.esc(p.method) + '</span><b style="color:' + (p.status === 'sukses' || p.status === 'approved' ? 'var(--good)' : p.status === 'gagal' || p.status === 'rejected' ? 'var(--bad)' : 'var(--warn)') + '">' + A.esc(p.membership) + ' • ' + A.esc(p.status) + '</b></div>';
        }).join('')
        : '<p class="fine">Belum ada pembayaran.</p>') +
      '<div class="icon-row" style="margin-top:12px"><button class="btn sm primary" data-go="pricing">Lihat Paket</button>' +
      '<button class="btn sm" data-act="license">Aktivasi License</button>' +
      '<a class="btn sm" href="' + A.esc(A.CONTACT_URL || 'https://sy1ah.pages.dev') + '" target="_blank" rel="noopener noreferrer">Kontak BSD-SYBER</a></div></div>' +

      /* preferences */
      '<div class="card"><h3>Preferensi</h3>' +
      '<div class="kv"><span>Tema</span><b>' + (A.state.theme === 'dark' ? 'Dark Neon' : 'Light Neobrutalism') + '</b></div>' +
      prefToggle('Tema gelap', 'theme', A.state.theme === 'dark') +
      prefToggle('Kurangi animasi', 'reduceMotion', A.state.prefs.reduceMotion) +
      prefToggle('Suara UI (SFX)', 'sfx', A.state.prefs.sfx) +
      prefToggle('Voice auto (baca jawaban)', 'voiceAuto', A.state.prefs.voiceAuto) +
      prefToggle('Tampilkan CAT', 'mascot', A.state.prefs.mascot) +
      '<div class="icon-row" style="margin-top:12px">' +
      '<button class="btn sm" data-act="reset-mascot">Reset Posisi CAT</button>' +
      '<button class="btn sm" data-act="theme">Ganti Tema</button>' +
      '</div></div>' +

      /* security */
      '<div class="card"><h3>Keamanan</h3>' +
      '<div class="kv"><span>Password</span><b>••••••••</b></div>' +
      '<div class="kv"><span>License Key</span><b>••••••••</b></div>' +
      '<div class="kv"><span>Device ini</span><b>' + A.esc(st.device()) + '</b></div>' +
      '<div class="icon-row" style="margin-top:12px">' +
      '<button class="btn sm" data-act="change-pass">Ganti Password</button>' +
      '<button class="btn sm" data-act="logout-all">Logout Semua Device</button>' +
      '<button class="btn sm" data-act="export-data">Export Data</button>' +
      '</div>' +
      '<p class="fine" style="margin-top:8px">Produksi: autentikasi & password diverifikasi di server ASYAAI, bukan di frontend.</p></div>' +

      /* history */
      '<div class="card"><h3>Riwayat & Aktivitas</h3>' +
      '<div class="kv"><span>Total chat</span><b>' + chats.length + '</b></div>' +
      '<div class="kv"><span>Chat utama</span><b>' + A.state.chats.main.length + '</b></div>' +
      '<div class="kv"><span>Chat DEEP-AI</span><b>' + A.state.chats.deep.length + '</b></div>' +
      '<div class="icon-row" style="margin-top:12px">' +
      '<button class="btn sm" data-act="export-chats">Export Chat (.txt)</button>' +
      '<button class="btn sm danger" data-act="clear-chats">Hapus Semua Chat</button>' +
      '</div>' +
      '<div class="account-chat-history">' + historyHTML('main') + (st.canDeep() ? historyHTML('deep') : '<p class="fine">Riwayat DEEP-AI terpisah dan akan tampil setelah paket DEEP-AI aktif.</p>') + '</div>' +
      '<h4 style="margin:14px 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)">Aktivitas Terakhir</h4>' +
      '<div class="log-list">' +
      (acts.length ? acts.map(function (a) {
        return '<div class="log-row"><time>' + A.clock(a.ts) + '</time><span class="lt">' + A.esc(a.type) + '</span><span>' + A.esc(a.action + (a.detail ? ' • ' + a.detail : '')) + '</span></div>';
      }).join('') : '<p class="fine">Belum ada aktivitas.</p>') +
      '</div></div>' +

      /* danger */
      '<div class="card"><h3>Zona Berbahaya</h3>' +
      '<p class="fine">Reset lokal menghapus semua state di perangkat ini: akun demo, chat, usage, galeri, dan setting owner. Tidak bisa dibatalkan.</p>' +
      '<button class="btn sm danger" style="margin-top:10px" data-act="reset-all">Reset Semua Data Lokal</button>' +
      (st.isOwner() ? '<button class="btn sm" style="margin-top:10px" data-go="owner">Buka Owner Panel</button>' : '') +
      '</div>' +
      '</div>';

    bind(root);
    if (st.isOwner()) {
      const nav = document.querySelector('.nav-owner');
      if (nav) nav.hidden = false;
    }
  }

  function prefToggle(label, key, on) {
    return '<div class="kv"><span>' + A.esc(label) + '</span>' +
      '<button type="button" class="switch ' + (on ? 'is-on' : '') + '" data-pref="' + key + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + A.esc(label) + '"></button></div>';
  }

  function bind(root) {
    root.querySelectorAll('[data-act]').forEach(function (b) {
      b.addEventListener('click', function () { act(b.dataset.act); });
    });
    root.querySelectorAll('[data-go]').forEach(function (b) {
      b.addEventListener('click', function () { A.app.go(b.dataset.go); });
    });
    root.querySelectorAll('[data-open-chat]').forEach(function (b) {
      b.addEventListener('click', function () {
        const parts = b.dataset.openChat.split('|');
        const targetChat = (A.state.chats[parts[0]] || []).find(function (chat) { return chat.id === parts[1]; });
        if (!targetChat) { A.toast('Chat tidak ditemukan.', 'warn'); return; }
        if (A.chat && A.chat.openChat) A.chat.openChat(parts[0], parts[1]);
      });
    });
    root.querySelectorAll('[data-pref]').forEach(function (b) {
      b.addEventListener('click', function () {
        const k = b.dataset.pref;
        if (k === 'theme') { A.app.toggleTheme(); render(); return; }
        const v = !A.state.prefs[k];
        S().setPref(k, v);
        if (k === 'mascot') { v ? A.mascot.show() : A.mascot.hide(); }
        if (k === 'reduceMotion') A.app.applyPrefs();
        if (k === 'sfx') A.app.sfx('tap');
        render();
      });
    });
  }

  function act(name) {
    const st = S();
    switch (name) {
      case 'login': authModal('login'); break;
      case 'register': authModal('register'); break;
      case 'logout':
        A.confirm('Logout?', 'Chat tetap tersimpan di perangkat ini, tapi sesi akun berakhir.', function () {
          A.api.clearAllByok(); st.logout(); A.toast('Kamu sudah logout', 'good'); render(); afterAuth();
        }, 'Logout', true);
        break;
      case 'logout-all':
        A.toast('Semua sesi lain dicabut (demo: token lokal dihapus).', 'good');
        st.log('security', 'logout-all', 'Semua device');
        break;
      case 'edit-name':
        A.modal({
          title: 'Edit Nama', body: '<label class="field"><span>Nama tampilan</span><input id="editName" value="' + A.esc(A.state.user.name) + '" /></label>',
          actions: [{ label: 'Batal', kind: 'ghost' }, {
            label: 'Simpan', kind: 'primary', onClick: function (box) {
              const v = box.querySelector('#editName').value.trim();
              if (v.length < 2) { A.toast('Nama minimal 2 karakter', 'bad'); return false; }
              st.updateUser({ name: v }); A.toast('Nama diperbarui', 'good'); render(); applyWelcome();
            }
          }]
        }, true);
        break;
      case 'change-pass':
        A.modal({
          title: 'Ganti Password',
          body: (S().authToken() ? '' : '<label class="field"><span>Password lama</span><input id="oldPass" type="password" minlength="8" /></label>') +
            '<label class="field"><span>Password baru</span><input id="newPass" type="password" /></label>',
          actions: [{ label: 'Batal', kind: 'ghost' }, {
            label: 'Simpan', kind: 'primary', onClick: async function (box) {
              const newV = box.querySelector('#newPass').value;
              if (newV.length < 8) { A.toast('Password baru minimal 8 karakter', 'bad'); return false; }
              if (!/[A-Za-z]/.test(newV) || !/\d/.test(newV)) { A.toast('Password harus kombinasi huruf dan angka', 'bad'); return false; }
              if (S().authToken()) {
                try {
                  await A.api.authUpdatePassword(newV);
                } catch (error) {
                  A.toast(error.message || 'Password gagal diperbarui.', 'bad');
                  return false;
                }
              } else {
                const oldField = box.querySelector('#oldPass');
                const u = A.state.users.find(function (x) { return x.id === A.state.user.id; });
                if (!u || u.passHash !== A.hashPass(oldField ? oldField.value : '')) { A.toast('Password lama salah', 'bad'); return false; }
                u.passHash = A.hashPass(newV);
                st.saveNow();
              }
              st.log('security', 'change-password', 'OK');
              A.toast('Password diganti', 'good');
            }
          }]
        }, true);
        break;
      case 'license':
        licenseModal();
        break;
      case 'reveal-usage':
        revealed = true; render(); A.toast('Usage ditampilkan. Jangan screenshot di tempat umum.', 'warn');
        break;
      case 'reset-mascot':
        A.state.prefs.mascotPos = null; st.save();
        A.mascot.unmount(); A.mascot.mount();
        A.toast('Posisi CAT direset', 'good');
        break;
      case 'theme': A.app.toggleTheme(); render(); break;
      case 'export-chats': exportChats(); break;
      case 'export-data': exportData(); break;
      case 'clear-chats':
        A.confirm('Hapus semua chat?', 'Chat utama dan DEEP-AI akan dihapus. Usage tetap tercatat.', function () {
          A.state.chats = { main: [], deep: [] };
          A.state.active = { main: null, deep: null };
          st.saveNow(); st.log('history', 'clear-all', 'Semua chat');
          document.dispatchEvent(new CustomEvent('asyaai:chats'));
          render();
          A.toast('Semua chat dihapus', 'good');
        }, 'Hapus', true);
        break;
      case 'reset-all':
        A.confirm('Reset semua data lokal?', 'Akun demo, chat, usage, galeri, dan setting owner akan hilang permanen.', function () {
          st.resetAll();
        }, 'Reset', true);
        break;
    }
  }

  function licenseModal(prefill) {
    const body = document.createElement('div');
    body.innerHTML =
      '<label class="field"><span>License Key</span><input id="licKey" placeholder="License key dari Owner" value="' + A.esc(prefill || '') + '" autocomplete="off" /></label>' +
      '<p class="fine">Satu key untuk satu akun. Key PRO/VIP berlaku 30 hari; DEEP-AI menambah mode terisolasi; OWNER membuka panel penuh.</p>';
    A.modal({
      title: 'Aktivasi License Key',
      sub: 'Aktivasi instan tanpa menunggu verifikasi pembayaran.',
      body: body,
      autofocus: '#licKey',
      actions: [
        { label: 'Batal', kind: 'ghost' },
        {
          label: 'Aktifkan', kind: 'primary', onClick: async function (box) {
            const key = box.querySelector('#licKey').value;
            let res;
            try { res = await activateLicense(key); }
            catch (error) {
              A.toast(error.message || 'Aktivasi license gagal.', 'bad', 5000);
              return false;
            }
            if (!res.ok) {
              A.toast(res.message, 'bad');
              if (res.needAuth) { authModal('register', 'Daftar dulu, lalu masukkan key yang sama.'); return true; }
              return false;
            }
            A.toast('Thankyou, and enjoy your day!!.', 'good', 4200);
            afterAuth(); render();
            if (A.state.view === 'pricing') A.app.go('chat');
            return true;
          }
        }
      ]
    });
  }

  async function activateLicense(key) {
    if (A.state.api.endpoint) {
      const result = await A.api.activateLicense(key);
      const headers = await A.api.authHeaders();
      const profile = await A.api.authProfile(headers.Authorization.slice(7));
      S().setRemoteSession(profile, S().authSession(), 'license-activation');
      S().syncPayments();
      return { ok: true, membership: result.membership };
    }
    if (!A.api.canUseLocalDemo()) {
      return { ok: false, message: 'Aktivasi license produksi memerlukan Worker URL.' };
    }
    return S().activateLicense(key);
  }

  function exportChats() {
    if (!A.state.user) { requireAuth('Login untuk export chat.'); return; }
    const lines = [];
    ['main', 'deep'].forEach(function (mode) {
      lines.push('===== ' + (mode === 'deep' ? 'DEEP-AI (ISOLATED)' : 'ASYAAI UTAMA') + ' =====');
      (A.state.chats[mode] || []).forEach(function (c) {
        lines.push('\n# ' + c.title + '  (' + new Date(c.createdAt).toLocaleString('id-ID') + ')');
        (c.messages || []).forEach(function (m) {
          lines.push('\n[' + m.role.toUpperCase() + ' • ' + A.clock(m.ts) + ']\n' + m.content);
        });
      });
      lines.push('');
    });
    A.download('asyaai-chats-' + A.dayKey() + '.txt', lines.join('\n'));
    S().log('history', 'export-chats', 'txt');
    A.toast('Chat diexport', 'good');
  }

  function exportData() {
    const data = {
      exportedAt: new Date().toISOString(),
      user: A.state.user,
      membership: S().membershipId(),
      usage: A.state.usage,
      chats: A.state.chats,
      activity: S().userActivity()
    };
    A.download('asyaai-account-' + A.dayKey() + '.json', JSON.stringify(data, null, 2), 'application/json');
    A.toast('Data akun diexport', 'good');
  }

  A.account = {
    render: render,
    authModal: authModal,
    requireAuth: requireAuth,
    paymentModal: paymentModal,
    licenseModal: licenseModal,
    activateLicense: activateLicense,
    applyWelcome: applyWelcome,
    afterAuth: afterAuth,
    restoreSupabaseSession: restoreSupabaseSession,
    planLabel: planLabel
  };

  /* Status tier auto-detect: begitu tab kembali aktif (atau koneksi balik),
   * profil diambil ulang dari server — membership/DEEP-AI yang baru aktif
   * langsung tampil di badge tanpa logout/login. */
  let tierSyncBusy = false;
  async function syncTier() {
    if (tierSyncBusy || !A.state.api || !A.state.api.endpoint) return;
    const stored = S().authSession();
    if (!stored || !stored.access_token) return;
    tierSyncBusy = true;
    try {
      const headers = await A.api.authHeaders();
      const profile = await A.api.authProfile(headers.Authorization.slice(7));
      profile.authProvider = A.state.user && A.state.user.authProvider || 'manual';
      S().setRemoteSession(profile, stored, 'tier-sync');
      A.app.renderChrome();
    } catch (error) {
      if (error && error.code === 'unauthorized') { S().logout(); A.app.renderChrome(); }
    } finally {
      tierSyncBusy = false;
    }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') syncTier();
  });
  window.addEventListener('online', syncTier);
})();