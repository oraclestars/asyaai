/* ASYAAI — Owner Panel (BSD-SYBER) */
(function () {
  const A = (window.A = window.A || {});
  const S = function () {
    return A.store;
  };
  let tab = "summary";
  let panelExpanded = true;

  const TABS = [
    ["summary", "Ringkasan"],
    ["tiers", "Harga & Token"],
    ["models", "Model & API"],
    ["prompts", "Prompt"],
    ["skills", "Skills"],
    ["license", "License"],
    ["users", "Users"],
    ["payments", "Payments"],
    ["logs", "Logs"],
    ["settings", "Maintenance & Pay"],
  ];

  function el(id) {
    return document.getElementById(id);
  }

  function render() {
    const root = el("ownerBody");
    if (!root) return;
    if (!S().isOwner()) {
      root.innerHTML =
        '<div class="lock-screen">' +
        A.icon("shield") +
        "<h3>Panel ini milik BSD-SYBER</h3>" +
        "<p>Login dengan akun owner untuk mengatur harga, token, model, prompt, skills, license, user, dan log.</p>" +
        '<button class="btn primary" data-owner-act="login">Login Owner</button>' +
        "</div>";
      root
        .querySelector('[data-owner-act="login"]')
        .addEventListener("click", function () {
          A.account.authModal(
            "login",
            "Masuk dengan akun owner untuk membuka panel.",
          );
        });
      return;
    }

    root.innerHTML =
      '<div class="card owner-panel-head"><div><h2>Panel ASYAAI by BSD-SYBER</h2><p class="fine">Kelola layanan, akun, dan pembayaran.</p></div>' +
      '<button class="btn sm" type="button" data-owner-panel-toggle aria-expanded="' +
      (panelExpanded ? "true" : "false") +
      '">' +
      (panelExpanded ? "Sembunyikan Panel" : "Tampilkan Panel") +
      "</button></div>" +
      '<div id="ownerPanelContent"' +
      (panelExpanded ? "" : " hidden") +
      '><div class="owner-tabs">' +
      TABS.map(function (t) {
        return (
          '<button class="owner-tab ' +
          (tab === t[0] ? "is-active" : "") +
          '" data-otab="' +
          t[0] +
          '">' +
          t[1] +
          "</button>"
        );
      }).join("") +
      "</div>" +
      '<div id="ownerPane"></div></div>';

    const panelToggle = root.querySelector("[data-owner-panel-toggle]");
    panelToggle.addEventListener("click", function () {
      panelExpanded = !panelExpanded;
      const content = el("ownerPanelContent");
      content.hidden = !panelExpanded;
      panelToggle.setAttribute("aria-expanded", panelExpanded ? "true" : "false");
      panelToggle.textContent = panelExpanded ? "Sembunyikan Panel" : "Tampilkan Panel";
    });

    root.querySelectorAll("[data-otab]").forEach(function (b) {
      b.addEventListener("click", function () {
        tab = b.dataset.otab;
        render();
      });
    });

    const pane = el("ownerPane");
    pane.innerHTML = (
      {
        summary: paneSummary,
        tiers: paneTiers,
        models: paneModels,
        prompts: panePrompts,
        skills: paneSkills,
        license: paneLicense,
        users: paneUsers,
        payments: panePayments,
        logs: paneLogs,
        settings: paneSettings,
      }[tab] || paneSummary
    )();

    bind(pane);
  }

  /* ---------------- panes ---------------- */
  function paneSummary() {
    const st = S();
    const today = st.today();
    const usage = A.state.usage[today] || {};
    const main = usage.main ? usage.main.in + usage.main.out : 0;
    const deep = usage.deep ? usage.deep.in + usage.deep.out : 0;
    const pending = A.state.owner.payments.filter(function (p) {
      return p.status === "pending";
    }).length;
    const m = A.state.owner.maintenance;
    return (
      '<div class="acc-grid">' +
      '<div class="card"><h3>Statistik Hari Ini</h3>' +
      '<div class="kv"><span>Token utama terpakai</span><b>' +
      A.fmtNum(main) +
      "</b></div>" +
      '<div class="kv"><span>Token DEEP-AI</span><b>' +
      A.fmtNum(deep) +
      "</b></div>" +
      '<div class="kv"><span>User terdaftar</span><b>' +
      A.state.users.length +
      "</b></div>" +
      '<div class="kv"><span>Total chat</span><b>' +
      (A.state.chats.main.length + A.state.chats.deep.length) +
      "</b></div>" +
      '<div class="kv"><span>Payment pending</span><b style="color:' +
      (pending ? "var(--warn)" : "var(--good)") +
      '">' +
      pending +
      "</b></div>" +
      "</div>" +
      '<div class="card"><h3>Status Sistem</h3>' +
      '<div class="kv"><span>Worker API</span><b>' +
      (A.api.hasEndpoint() ? "Terhubung" : "Belum diset") +
      "</b></div>" +
      '<div class="kv"><span>Endpoint</span><b style="font-size:11px">' +
      A.esc(A.state.api.endpoint || "—") +
      "</b></div>" +
      '<div class="kv"><span>Maintenance</span><b>' +
      (m.active ? "ON" : "OFF") +
      "</b></div>" +
      '<div class="kv"><span>Model aktif (FREE)</span><b>' +
      A.esc(A.state.owner.models.FREE) +
      "</b></div>" +
      '<div class="kv"><span>Temperature</span><b>' +
      A.state.owner.temperature +
      "</b></div>" +
      '<button class="btn sm primary" style="margin-top:12px" data-owner-act="go-chat">Buka Chat</button>' +
      "</div>" +
      '<div class="card"><h3>Aksi Cepat</h3>' +
      '<div class="icon-row">' +
      '<button class="btn sm" data-otab-go="tiers">Ubah Harga</button>' +
      '<button class="btn sm" data-otab-go="license">Generate Key</button>' +
      '<button class="btn sm" data-otab-go="users">Kelola User</button>' +
      '<button class="btn sm" data-otab-go="payments">Cek Payment</button>' +
      "</div>" +
      '<p class="fine" style="margin-top:10px">Semua perubahan tersimpan di state lokal + siap dikirim ke Supabase lewat Worker. Di produksi, panel ini membaca tabel <code>memberships</code>, <code>license_keys</code>, <code>skills</code>, dan <code>payments</code>.</p>' +
      "</div></div>"
    );
  }

  function paneTiers() {
    return (
      '<div class="card"><div class="section-head"><span>Membership &amp; Limit</span><span class="badge">LIVE</span></div>' +
      '<p class="fine" style="margin-bottom:12px">Ubah angka → Simpan. Frontend langsung mengikuti tanpa deploy ulang.</p>' +
      A.TIER_ORDER.map(function (id) {
        const t = S().tierDef(id);
        return (
          '<div class="usage-box" style="margin-bottom:10px">' +
          '<div class="u-line"><strong>' +
          id +
          '</strong><span class="fine">' +
          (t.isolated ? "isolated" : "main") +
          "</span></div>" +
          '<div class="form-row">' +
          '<label>Harga (Rp)<input type="number" data-tier="' +
          id +
          '" data-field="price" value="' +
          t.price +
          '" /></label>' +
          '<label>Token / hari<input type="number" data-tier="' +
          id +
          '" data-field="daily" value="' +
          t.daily +
          '" /></label>' +
          '<label>Max / kirim<input type="number" data-tier="' +
          id +
          '" data-field="perSend" value="' +
          t.perSend +
          '" /></label>' +
          '<label>Max gambar<input type="number" data-tier="' +
          id +
          '" data-field="images" value="' +
          t.images +
          '" /></label>' +
          "</div></div>"
        );
      }).join("") +
      '<button class="btn primary" data-owner-act="save-tiers">Simpan Semua</button></div>'
    );
  }

  function paneModels() {
    const m = A.state.owner.models;
    return (
      '<div class="card"><h3>Model per Tier</h3>' +
      '<div class="form-row">' +
      A.TIER_ORDER.map(function (id) {
        return (
          "<label>" +
          id +
          '<input data-model="' +
          id +
          '" value="' +
          A.esc(m[id] || "") +
          '" /></label>'
        );
      }).join("") +
      '<label>Temperature<input type="number" step="0.1" min="0" max="2" id="ownerTemp" value="' +
      A.state.owner.temperature +
      '" /></label>' +
      "</div>" +
      '<button class="btn primary" data-owner-act="save-models">Simpan Model</button></div>' +
      '<div class="card"><h3>API Endpoint</h3>' +
      '<p class="fine" style="margin-bottom:10px">API key LLM <b>tidak boleh</b> disimpan di frontend. Isi URL Worker; key disimpan sebagai secret di Cloudflare (<code>wrangler secret put</code>).</p>' +
      '<label class="field"><span>ASYAAI API Auto / Worker URL</span><input id="ownerEndpoint" placeholder="https://asyaai-worker.username.workers.dev" value="' +
      A.esc(A.state.api.endpoint || "") +
      '" /></label>' +
      '<label class="field"><span>Image endpoint</span><input id="ownerImageEndpoint" placeholder="https://.../image" value="' +
      A.esc(A.state.api.imageEndpoint || "") +
      '" /></label>' +
      '<div class="section-head" style="margin-top:14px"><span>All Agents API • endpoint per agent (opsional)</span></div>' +
      '<p class="fine" style="margin-bottom:10px">URL di sini dipakai sebagai API custom OpenAI-compatible untuk agent terkait. Kosong = gunakan ASYAAI API Auto. Simpan token rahasia hanya di server proxy/Worker, jangan taruh di browser.</p>' +
      '<div class="form-row">' +
      (A.state.owner.agents || [])
        .map(function (agent) {
          return (
            "<label>" +
            A.esc(agent.label) +
            ' API URL<input data-agent-endpoint="' +
            A.esc(agent.id) +
            '" placeholder="https://api.example.com/v1/chat/completions" value="' +
            A.esc(agent.endpoint || "") +
            '" /></label>'
          );
        })
        .join("") +
      "</div>" +
      '<div class="icon-row"><button class="btn primary" data-owner-act="save-api">Simpan</button>' +
      '<button class="btn" data-owner-act="test-api">Tes Koneksi</button></div>' +
      '<p class="fine" id="apiTestOut" style="margin-top:8px"></p></div>'
    );
  }

  function panePrompts() {
    const p = A.state.owner.prompts;
    return (
      '<div class="card"><h3>System Prompt</h3>' +
      '<label class="field"><span>Prompt Utama</span><textarea id="promptMain" rows="6">' +
      A.esc(p.main) +
      "</textarea></label>" +
      '<label class="field"><span>Prompt DEEP-AI (isolated)</span><textarea id="promptDeep" rows="6">' +
      A.esc(p.deep) +
      "</textarea></label>" +
      '<button class="btn primary" data-owner-act="save-prompts">Simpan Prompt</button>' +
      '<p class="fine" style="margin-top:8px">Prompt ini dikirim Worker sebagai system message. Jangan pernah tampilkan ke user biasa.</p></div>'
    );
  }

  function paneSkills() {
    const skills = A.state.owner.skills || [];
    return (
      '<div class="card"><div class="section-head"><span>Skills ASYAAI</span><span class="badge">' +
      skills.length +
      "</span></div>" +
      '<p class="fine" style="margin-bottom:10px">Tambah skill baru tanpa coding — langsung muncul di daftar tool.</p>' +
      '<div class="form-row">' +
      '<label>Nama<input id="skillName" placeholder="Contoh: SEO Audit" /></label>' +
      '<label>Min. Tier<select id="skillTier"><option>FREE</option><option>PRO</option><option>VIP</option><option>DEEP-AI</option></select></label>' +
      '<label>Icon<input id="skillIcon" placeholder="wand" /></label>' +
      "</div>" +
      '<label class="field"><span>Deskripsi</span><input id="skillDesc" placeholder="Deskripsi singkat" /></label>' +
      '<label class="field"><span>Prompt template</span><textarea id="skillPrompt" rows="3" placeholder="/seo audit website ..."></textarea></label>' +
      '<button class="btn primary" data-owner-act="add-skill">Tambah Skill</button>' +
      '<div style="margin-top:14px">' +
      (skills.length
        ? skills
            .map(function (s) {
              return (
                '<div class="kv"><span><b>' +
                A.esc(s.name) +
                '</b> <span class="badge" style="font-size:9px">' +
                A.esc(s.tier) +
                "</span></span>" +
                '<span class="icon-row"><button class="mini-btn" data-skill-toggle="' +
                s.id +
                '" title="Aktif/nonaktif">' +
                (s.active ? "ON" : "OFF") +
                "</button>" +
                '<button class="mini-btn" data-skill-del="' +
                s.id +
                '" title="Hapus">' +
                A.icon("trash") +
                "</button></span></div>"
              );
            })
            .join("")
        : '<p class="fine">Belum ada skill tambahan.</p>') +
      "</div></div>"
    );
  }

  function paneLicense() {
    const list = A.state.owner.licenses || [];
    return (
      '<div class="card"><div class="section-head"><span>Generate License Key</span></div>' +
      '<div class="form-row">' +
      '<label>Paket<select id="licTier"><option>PRO</option><option>VIP</option><option>DEEP-AI</option><option>OWNER</option></select></label>' +
      '<label>Jumlah<input type="number" id="licCount" value="1" min="1" max="20" /></label>' +
      '<label>Prefix<input id="licPrefix" value="ASYAAI" /></label>' +
      "</div>" +
      '<button class="btn primary" data-owner-act="gen-license">Generate</button></div>' +
      '<div class="card"><div class="section-head"><span>Daftar Key</span><span class="badge">' +
      list.length +
      "</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Key</th><th>Paket</th><th>Status</th><th>Dipakai</th><th></th></tr></thead><tbody>' +
      list
        .map(function (l) {
          return (
            '<tr><td><code style="font-size:11px">' +
            A.esc(l.key) +
            "</code></td><td>" +
            A.esc(l.membership) +
            "</td>" +
            '<td style="color:' +
            (l.status === "aktif" ? "var(--good)" : "var(--muted)") +
            '">' +
            A.esc(l.status) +
            "</td>" +
            '<td class="fine">' +
            A.esc(l.usedBy || "—") +
            "</td>" +
            '<td><button class="mini-btn" data-lic-copy="' +
            A.esc(l.key) +
            '" title="Copy">' +
            A.icon("copy") +
            "</button>" +
            '<button class="mini-btn" data-lic-del="' +
            A.esc(l.key) +
            '" title="Hapus">' +
            A.icon("trash") +
            "</button></td></tr>"
          );
        })
        .join("") +
      "</tbody></table></div></div>"
    );
  }

  function paneUsers() {
    const users = A.state.users || [];
    return (
      '<div class="card"><div class="section-head"><span>User</span><span class="badge">' +
      users.length +
      "</span></div>" +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Nama</th><th>Email</th><th>Paket</th><th>DEEP</th><th>Expired</th><th>Aksi</th></tr></thead><tbody>' +
      users
        .map(function (u) {
          const m = u.membership || "FREE";
          return (
            "<tr><td>" +
            A.esc(u.name) +
            (u.role === "owner"
              ? ' <span class="badge danger" style="font-size:8px">OWNER</span>'
              : "") +
            "</td>" +
            '<td class="fine">' +
            A.esc(u.email) +
            "</td>" +
            '<td><span class="badge tier-' +
            (m === "PRO" ? "pro" : m === "VIP" ? "vip" : "free") +
            '" style="font-size:9px">' +
            A.esc(m) +
            "</span></td>" +
            "<td>" +
            (u.deep ? "✓" : "—") +
            "</td>" +
            '<td class="fine">' +
            A.fmtDate(u.expiredAt) +
            "</td>" +
            '<td><select data-user-set="' +
            A.esc(u.email) +
            '" style="padding:3px 6px;font-size:11px;width:auto">' +
            ["FREE", "PRO", "VIP"]
              .map(function (x) {
                return (
                  "<option " +
                  (m === x ? "selected" : "") +
                  ">" +
                  x +
                  "</option>"
                );
              })
              .join("") +
            '</select> <button class="mini-btn" data-user-deep="' +
            A.esc(u.email) +
            '" title="Toggle DEEP-AI">' +
            A.icon("bolt") +
            "</button>" +
            '<button class="mini-btn" data-user-reset="' +
            A.esc(u.email) +
            '" title="Reset usage">' +
            A.icon("refresh") +
            "</button></td></tr>"
          );
        })
        .join("") +
      "</tbody></table></div>" +
      '<p class="fine" style="margin-top:8px">Di produksi, daftar ini berasal dari Supabase (RLS: user hanya lihat dirinya).</p></div>'
    );
  }

  function panePayments() {
    const list = A.state.owner.payments || [];
    return (
      '<div class="card"><div class="section-head"><span>Pembayaran</span><span class="badge">' +
      list.length +
      "</span></div>" +
      (list.length
        ? '<div class="table-wrap"><table class="table"><thead><tr><th>Tanggal</th><th>User</th><th>Paket</th><th>Metode</th><th>Nominal</th><th>Status</th><th></th></tr></thead><tbody>' +
          list
            .map(function (p) {
              return (
                '<tr><td class="fine">' +
                A.fmtDate(p.ts) +
                '</td><td class="fine">' +
                A.esc(p.user) +
                "</td><td>" +
                A.esc(p.membership) +
                "</td>" +
                "<td>" +
                A.esc(p.method) +
                "</td><td>" +
                A.fmtIDR(p.amount) +
                "</td>" +
                '<td style="color:' +
                (p.status === "sukses"
                  ? "var(--good)"
                  : p.status === "gagal"
                    ? "var(--bad)"
                    : "var(--warn)") +
                '">' +
                A.esc(p.status) +
                "</td>" +
                "<td>" +
                (p.status === "pending"
                  ? '<button class="mini-btn" data-pay-ok="' +
                    p.id +
                    '" title="Approve">' +
                    A.icon("check") +
                    "</button>" +
                    '<button class="mini-btn" data-pay-no="' +
                    p.id +
                    '" title="Tolak">' +
                    A.icon("x") +
                    "</button>"
                  : "—") +
                "</td></tr>"
              );
            })
            .join("") +
          "</tbody></table></div>"
        : '<p class="fine">Belum ada pembayaran.</p>') +
      "</div>"
    );
  }

  function paneLogs() {
    const logs = A.state.owner.logs || [];
    const acts = A.state.activity || [];
    return (
      '<div class="card"><div class="section-head"><span>Owner Log</span><span class="badge">' +
      logs.length +
      "</span></div>" +
      '<div class="log-list">' +
      (logs.length
        ? logs
            .slice(0, 60)
            .map(function (l) {
              return (
                '<div class="log-row"><time>' +
                A.clock(l.ts) +
                '</time><span class="lt">' +
                A.esc(l.type) +
                "</span><span>" +
                A.esc(l.detail) +
                "</span></div>"
              );
            })
            .join("")
        : '<p class="fine">Belum ada log.</p>') +
      "</div></div>" +
      '<div class="card"><div class="section-head"><span>Aktivitas User</span><span class="badge">' +
      acts.length +
      "</span></div>" +
      '<div class="log-list">' +
      (acts.length
        ? acts
            .slice(0, 60)
            .map(function (l) {
              return (
                '<div class="log-row"><time>' +
                A.clock(l.ts) +
                '</time><span class="lt">' +
                A.esc(l.type) +
                "</span><span>" +
                A.esc(
                  (l.user || "") +
                    " • " +
                    l.action +
                    (l.detail ? " • " + l.detail : "") +
                    " • " +
                    (l.device || ""),
                ) +
                "</span></div>"
              );
            })
            .join("")
        : '<p class="fine">Belum ada aktivitas.</p>') +
      "</div></div>"
    );
  }

  function paneSettings() {
    const m = A.state.owner.maintenance;
    const p = A.state.owner.pay;
    return (
      '<div class="card"><h3>Maintenance</h3>' +
      '<div class="section-head" style="margin-top:4px"><span>Global</span></div>' +
      '<div class="kv"><span>Aktifkan maintenance</span><button class="switch ' +
      (m.active ? "is-on" : "") +
      '" data-maint="active"></button></div>' +
      '<label class="field" style="margin-top:10px"><span>Pesan maintenance</span><input id="maintMsg" value="' +
      A.esc(m.message) +
      '" /></label>' +
      '<div class="section-head" style="margin-top:14px"><span>Per-Mode (split ON/OFF)</span></div>' +
      '<p class="fine" style="margin-bottom:8px">Togol terpisah: main (ASYAAI utama) dan deep (DEEP-AI isolated).</p>' +
      '<div class="kv"><span>Kunci chat — ASYAAI Utama</span><button class="switch ' +
      (m.chatMain ? "is-on" : "") +
      '" data-maint="chatMain"></button></div>' +
      '<div class="kv"><span>Kunci chat — DEEP-AI</span><button class="switch ' +
      (m.chatDeep ? "is-on" : "") +
      '" data-maint="chatDeep"></button></div>' +
      '<div class="kv"><span>Kunci image — ASYAAI Utama</span><button class="switch ' +
      (m.imageMain ? "is-on" : "") +
      '" data-maint="imageMain"></button></div>' +
      '<div class="kv"><span>Kunci image — DEEP-AI</span><button class="switch ' +
      (m.imageDeep ? "is-on" : "") +
      '" data-maint="imageDeep"></button></div>' +
      '<label class="field" style="margin-top:10px"><span>Pesan maintenance DEEP-AI</span><input id="maintMsgDeep" value="' +
      A.esc(m.messageDeep || m.message) +
      '" /></label>' +
      '<button class="btn primary" data-owner-act="save-maint">Simpan</button></div>' +
      '<div class="card"><h3>Pembayaran</h3>' +
      '<div class="section-head" style="margin-top:4px"><span>Metode (split ON/OFF)</span></div>' +
      [
        ["qris", "QRIS"],
        ["transfer", "Transfer"],
        ["lynk", "Lynk.id"],
        ["admin", "Chat Admin"],
      ]
        .map(function (x) {
          return (
            '<div class="kv"><span>' +
            x[1] +
            '</span><button class="switch ' +
            (p[x[0]] ? "is-on" : "") +
            '" data-pay="' +
            x[0] +
            '"></button></div>'
          );
        })
        .join("") +
      '<div class="section-head" style="margin-top:14px"><span>Per-Tier (bisa dibeli terpisah)</span></div>' +
      '<div class="kv"><span>Beli PRO</span><button class="switch ' +
      (p.pro ? "is-on" : "") +
      '" data-pay="pro"></button></div>' +
      '<div class="kv"><span>Beli VIP</span><button class="switch ' +
      (p.vip ? "is-on" : "") +
      '" data-pay="vip"></button></div>' +
      '<div class="kv"><span>Beli DEEP-AI</span><button class="switch ' +
      (p.deep ? "is-on" : "") +
      '" data-pay="deep"></button></div>' +
      '<label class="field" style="margin-top:10px"><span>Link Lynk.id</span><input id="payLynk" value="' +
      A.esc(p.lynkUrl) +
      '" /></label>' +
      '<label class="field"><span>WhatsApp admin (62…)</span><input id="payWa" value="' +
      A.esc(p.adminWa) +
      '" /></label>' +
      '<label class="field"><span>Payload QRIS</span><input id="payQris" value="' +
      A.esc(p.qris) +
      '" /></label>' +
      '<button class="btn primary" data-owner-act="save-pay">Simpan</button></div>' +
      '<div class="card"><h3>Preview 25 Tools</h3>' +
      '<p class="fine" style="margin-bottom:10px">Upload gambar preview (maks 2MB) untuk ditampilkan di halaman 25 Tools saat maintenance.</p>' +
      (A.state.owner.toolsPreview
        ? '<img src="' +
          A.state.owner.toolsPreview +
          '" alt="Preview tools" style="border-radius:10px;border:1px solid var(--line-soft);margin-bottom:8px;max-height:180px;object-fit:cover" />'
        : "") +
      '<input type="file" id="toolsPreviewInput" accept="image/*" />' +
      '<div class="icon-row" style="margin-top:8px"><button class="btn sm danger" data-owner-act="clear-preview">Hapus Preview</button></div></div>'
    );
  }

  /* ---------------- bind ---------------- */
  function bind(pane) {
    pane.querySelectorAll("[data-otab-go]").forEach(function (b) {
      b.addEventListener("click", function () {
        tab = b.dataset.otabGo;
        render();
      });
    });
    pane.querySelectorAll("[data-maint]").forEach(function (b) {
      b.addEventListener("click", function () {
        const k = b.dataset.maint;
        A.state.owner.maintenance[k] = !A.state.owner.maintenance[k];
        S().save();
        b.classList.toggle("is-on");
        S().ownerLog("maintenance", k + " = " + A.state.owner.maintenance[k]);
      });
    });
    pane.querySelectorAll("[data-pay]").forEach(function (b) {
      b.addEventListener("click", function () {
        const k = b.dataset.pay;
        A.state.owner.pay[k] = !A.state.owner.pay[k];
        S().save();
        b.classList.toggle("is-on");
      });
    });
    pane.querySelectorAll("[data-lic-copy]").forEach(function (b) {
      b.addEventListener("click", function () {
        A.copy(b.dataset.licCopy);
      });
    });
    pane.querySelectorAll("[data-lic-del]").forEach(function (b) {
      b.addEventListener("click", function () {
        A.state.owner.licenses = A.state.owner.licenses.filter(function (l) {
          return l.key !== b.dataset.licDel;
        });
        S().save();
        render();
        A.toast("Key dihapus", "good");
      });
    });
    pane.querySelectorAll("[data-skill-toggle]").forEach(function (b) {
      b.addEventListener("click", function () {
        const s = A.state.owner.skills.find(function (x) {
          return x.id === b.dataset.skillToggle;
        });
        if (s) {
          s.active = !s.active;
          S().save();
          render();
        }
      });
    });
    pane.querySelectorAll("[data-skill-del]").forEach(function (b) {
      b.addEventListener("click", function () {
        A.state.owner.skills = A.state.owner.skills.filter(function (x) {
          return x.id !== b.dataset.skillDel;
        });
        S().save();
        render();
        A.toast("Skill dihapus", "good");
      });
    });
    pane.querySelectorAll("[data-user-set]").forEach(function (sel) {
      sel.addEventListener("change", function () {
        const u = A.state.users.find(function (x) {
          return x.email === sel.dataset.userSet;
        });
        if (!u) return;
        u.membership = sel.value;
        u.expiredAt =
          sel.value === "FREE"
            ? null
            : new Date(Date.now() + 30 * 864e5).toISOString();
        S().saveNow();
        S().ownerLog("user", "Set " + u.email + " → " + sel.value);
        if (A.state.user && A.state.user.email === u.email) {
          S().refreshUser();
          A.app.renderChrome();
        }
        A.toast("Paket " + u.email + " → " + sel.value, "good");
      });
    });
    pane.querySelectorAll("[data-user-deep]").forEach(function (b) {
      b.addEventListener("click", function () {
        const u = A.state.users.find(function (x) {
          return x.email === b.dataset.userDeep;
        });
        if (!u) return;
        u.deep = !u.deep;
        S().saveNow();
        S().ownerLog("user", "Toggle DEEP-AI " + u.email + " = " + u.deep);
        if (A.state.user && A.state.user.email === u.email) {
          S().refreshUser();
          A.app.renderChrome();
        }
        render();
      });
    });
    pane.querySelectorAll("[data-user-reset]").forEach(function (b) {
      b.addEventListener("click", function () {
        A.state.usage = {};
        A.state.images = {};
        S().saveNow();
        S().ownerLog("user", "Reset usage " + b.dataset.userReset);
        A.toast("Usage direset", "good");
        render();
      });
    });
    pane.querySelectorAll("[data-pay-ok]").forEach(function (b) {
      b.addEventListener("click", function () {
        const r = S().approvePayment(b.dataset.payOk);
        if (r.ok) {
          A.toast("Thankyou, and enjoy your day!!.", "good", 4200);
          A.app.renderChrome();
          render();
        } else {
          A.toast(r.message || "Pembayaran tidak dapat disetujui.", "bad");
        }
      });
    });
    pane.querySelectorAll("[data-pay-no]").forEach(function (b) {
      b.addEventListener("click", function () {
        const p = A.state.owner.payments.find(function (x) {
          return x.id === b.dataset.payNo;
        });
        if (p) {
          p.status = "gagal";
          S().saveNow();
          S().ownerLog("payment", "REJECTED " + p.user);
          render();
        }
      });
    });

    const previewInput = el("toolsPreviewInput");
    if (previewInput) {
      previewInput.addEventListener("change", function () {
        const f = previewInput.files && previewInput.files[0];
        if (!f) return;
        if (!/^image\//.test(f.type)) {
          A.toast("Harus file gambar", "bad");
          return;
        }
        if (f.size > 2 * 1024 * 1024) {
          A.toast("Maks 2MB", "bad");
          return;
        }
        const reader = new FileReader();
        reader.onload = function () {
          const img = new Image();
          img.onload = function () {
            const c = document.createElement("canvas");
            const scale = Math.min(1, 720 / img.width);
            c.width = Math.round(img.width * scale);
            c.height = Math.round(img.height * scale);
            c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
            A.state.owner.toolsPreview = c.toDataURL("image/jpeg", 0.8);
            S().saveNow();
            render();
            A.toast("Preview tersimpan", "good");
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(f);
      });
    }
  }

  /* ---------------- actions ---------------- */
  document.addEventListener("click", function (e) {
    const b = e.target.closest("[data-owner-act]");
    if (!b) return;
    const act = b.dataset.ownerAct;
    const st = S();
    switch (act) {
      case "go-chat":
        A.app.go("chat");
        break;
      case "save-tiers": {
        document
          .querySelectorAll("[data-tier][data-field]")
          .forEach(function (inp) {
            const id = inp.dataset.tier,
              f = inp.dataset.field;
            if (!A.state.owner.tiers[id])
              A.state.owner.tiers[id] = JSON.parse(
                JSON.stringify(A.DEFAULT_TIERS[id]),
              );
            A.state.owner.tiers[id][f] = Math.max(0, Number(inp.value) || 0);
          });
        st.saveNow();
        st.ownerLog("tiers", "Update harga & limit");
        A.app.renderChrome();
        render();
        A.toast("Harga & limit disimpan", "good");
        break;
      }
      case "save-models": {
        document.querySelectorAll("[data-model]").forEach(function (inp) {
          A.state.owner.models[inp.dataset.model] = inp.value.trim();
        });
        const t = el("ownerTemp");
        if (t)
          A.state.owner.temperature = A.clamp(Number(t.value) || 0.7, 0, 2);
        st.saveNow();
        st.ownerLog("models", "Update model & temperature");
        A.toast("Model disimpan", "good");
        break;
      }
      case "save-api": {
        A.state.api.endpoint = (el("ownerEndpoint").value || "").trim();
        A.state.api.imageEndpoint = (
          el("ownerImageEndpoint").value || ""
        ).trim();
        (A.state.owner.agents || []).forEach(function (agent) {
          const field = document.querySelector(
            '[data-agent-endpoint="' + agent.id + '"]',
          );
          if (field) agent.endpoint = field.value.trim();
        });
        st.saveNow();
        st.ownerLog("api", "Endpoint ASYAAI Auto, image, dan agent diperbarui");
        A.app.renderChrome();
        A.toast("Endpoint disimpan", "good");
        break;
      }
      case "test-api": {
        const out = el("apiTestOut");
        const ep = (A.state.api.endpoint || "").trim().replace(/\/$/, "");
        if (!ep) {
          if (out) out.textContent = "Endpoint masih kosong.";
          return;
        }
        if (out) out.textContent = "Menguji…";
        const ctrl = new AbortController();
        const to = setTimeout(function () {
          ctrl.abort();
        }, 6000);
        fetch(ep + "/health", { signal: ctrl.signal })
          .then(function (r) {
            return r.json().catch(function () {
              return {};
            });
          })
          .then(function (d) {
            if (out)
              out.textContent = "OK • " + JSON.stringify(d).slice(0, 120);
          })
          .catch(function (err) {
            if (out)
              out.textContent = "Gagal: " + err.message + " (cek CORS / URL)";
          })
          .finally(function () {
            clearTimeout(to);
          });
        break;
      }
      case "save-prompts": {
        A.state.owner.prompts.main = el("promptMain").value;
        A.state.owner.prompts.deep = el("promptDeep").value;
        st.saveNow();
        st.ownerLog("prompt", "Update system prompt");
        A.toast("Prompt disimpan", "good");
        break;
      }
      case "add-skill": {
        const name = (el("skillName").value || "").trim();
        if (!name) {
          A.toast("Nama skill wajib", "bad");
          return;
        }
        A.state.owner.skills.push({
          id: A.uid("skill"),
          name: name,
          desc: (el("skillDesc").value || "").trim(),
          prompt: (el("skillPrompt").value || "").trim(),
          icon: (el("skillIcon").value || "wand").trim(),
          tier: el("skillTier").value,
          active: true,
          createdAt: new Date().toISOString(),
        });
        st.saveNow();
        st.ownerLog("skill", "Tambah skill " + name);
        A.app.renderTools();
        render();
        A.toast("Skill ditambahkan", "good");
        break;
      }
      case "gen-license": {
        const tier = el("licTier").value;
        const count = A.clamp(Number(el("licCount").value) || 1, 1, 20);
        const prefix = (el("licPrefix").value || "ASYAAI").toUpperCase();
        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        const made = [];
        for (let i = 0; i < count; i++) {
          let rnd = "";
          for (let j = 0; j < 4; j++)
            rnd += chars[Math.floor(Math.random() * chars.length)];
          const key = prefix + "-" + tier.replace("-", "") + "-" + rnd;
          A.state.owner.licenses.unshift({
            key: key,
            membership: tier,
            status: "aktif",
            usedBy: null,
            exp: null,
            createdAt: new Date().toISOString(),
          });
          made.push(key);
        }
        st.saveNow();
        st.ownerLog("license", "Generate " + count + " key " + tier);
        render();
        A.modal({
          title: "Key dibuat",
          sub: count + " key siap dipakai.",
          body: '<pre class="mini-code">' + made.join("\n") + "</pre>",
          actions: [
            {
              label: "Copy semua",
              kind: "primary",
              close: false,
              onClick: function () {
                A.copy(made.join("\n"));
              },
            },
            { label: "Tutup", kind: "ghost" },
          ],
        });
        break;
      }
      case "save-maint": {
        A.state.owner.maintenance.message =
          el("maintMsg").value || A.state.owner.maintenance.message;
        st.saveNow();
        st.ownerLog("maintenance", "Simpan pesan");
        A.toast("Maintenance disimpan", "good");
        break;
      }
      case "save-pay": {
        const p = A.state.owner.pay;
        p.lynkUrl = el("payLynk").value;
        p.adminWa = el("payWa").value.replace(/[^\d]/g, "");
        p.qris = el("payQris").value;
        st.saveNow();
        st.ownerLog("payment", "Update setting pembayaran");
        A.toast("Setting pembayaran disimpan", "good");
        break;
      }
      case "clear-preview": {
        delete A.state.owner.toolsPreview;
        st.saveNow();
        render();
        A.toast("Preview dihapus", "good");
        break;
      }
    }
  });

  A.owner = {
    render: render,
    setTab: function (t) {
      tab = t;
      render();
    },
  };
})();
