/* ASYAAI — Owner Panel (BSD-SYBER) */
(function () {
  const A = (window.A = window.A || {});
  const S = function () {
    return A.store;
  };
  let tab = "summary";
  let panelExpanded = true;
  const gatewayState = { providers: [], models: [], users: [], keys: [], byok: [], logs: [], error: "", onceKey: "", logFilter: {} };
  /* Cache hasil Worker (null = belum pernah dimuat). */
  let licenseCache = null;
  let paymentsCache = null;
  let skillsFetchedAt = 0;
  let paymentsFetchedAt = 0;
  let licensesFetchedAt = 0;
  let settingsFetchedAt = 0;

  const TABS = [
    ["summary", "Ringkasan"],
    ["tiers", "Harga & Token"],
    ["models", "Model & API"],
    ["gateway", "API Gateway"],
    ["prompts", "Prompt"],
    ["routing", "Routing & Limits"],
    ["skills", "Skills"],
    ["license", "License"],
    ["users", "Users"],
    ["payments", "Payments"],
    ["byok", "BYOK User"],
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
        summary: paneMonitor,
        tiers: paneTiers,
        models: paneModels,
        gateway: paneGateway,
        prompts: panePrompts,
        routing: paneRouting,
        skills: paneSkills,
        license: paneLicense,
        users: paneUsers,
        payments: panePayments,
        byok: paneByok,
        logs: paneLogs,
        settings: paneSettings,
      }[tab] || paneMonitor
    )();

    bind(pane);
    if (tab === "summary") {
      bindMonitor(pane);
      kickMonitor();
    }
    if (tab === "gateway") loadGateway(pane);
    if (tab === "skills") loadSkillsPane(false);
    if (tab === "payments") loadPaymentsPane(false);
    if (tab === "license") loadLicensesPane(false);
    if (tab === "byok") loadByokPane();
    pullServerSettings();
  }

  /* ================= Sinkronisasi Worker (skills/settings/payments/licenses) ================= */

  /* GET /settings (publik) → terapkan ke state lokal (cache localStorage). */
  function pullServerSettings() {
    if (!A.state.api.endpoint || !A.api.getSettings) return;
    if (Date.now() - settingsFetchedAt < 60000) return;
    settingsFetchedAt = Date.now();
    A.api.getSettings()
      .then(function (settings) {
        A.state.owner.serverSettings = settings || {};
        const applied = A.app.applySettingsToState ? A.app.applySettingsToState(settings) : false;
        S().saveNow();
        if (applied && (tab === "tiers" || tab === "settings" || tab === "summary")) render();
      })
      .catch(function (error) {
        console.warn("ASYAAI owner settings unavailable:", error.message);
      });
  }

  /* PUT /settings (owner) — fire-and-forget dengan notifikasi hasil. */
  function pushServerSettings(patch) {
    if (!A.state.api.endpoint || !A.api.saveSettings) return Promise.resolve();
    return A.api.saveSettings(patch)
      .then(function () {
        A.state.owner.serverSettings = Object.assign({}, A.state.owner.serverSettings || {}, patch);
        S().saveNow();
        A.toast("Tersimpan & tersinkron ke server", "good", 2600);
      })
      .catch(function (error) {
        A.toast("Tersimpan lokal, sinkron server gagal: " + (error.message || "error"), "warn", 5000);
      });
  }

  /* GET /skills → cache + merge ke tools. */
  function loadSkillsPane(force) {
    if (!A.state.api.endpoint || !A.api.listSkills) return;
    if (!force && Date.now() - skillsFetchedAt < 15000) return;
    skillsFetchedAt = Date.now();
    A.api.listSkills()
      .then(function (skills) {
        if (!Array.isArray(skills)) return;
        A.state.owner.skills = skills;
        S().saveNow();
        if (A.app.renderTools) A.app.renderTools();
        if (tab === "skills") render();
      })
      .catch(function (error) {
        A.toast("Daftar skill gagal dimuat: " + (error.message || "error"), "warn", 4800);
      });
  }

  /* GET /payments (owner) → normalisasi ke bentuk tampilan panel. */
  function paymentFromServer(row) {
    return {
      id: row.id,
      user: row.user_id || row.user || "—",
      membership: row.membership || "—",
      method: row.method || "—",
      amount: Number(row.jumlah) || 0,
      status: row.status === "approved" ? "sukses" : row.status === "rejected" ? "gagal" : (row.status || "pending"),
      ts: row.dibuat_at || row.ts || ""
    };
  }
  function loadPaymentsPane(force) {
    if (!A.state.api.endpoint || !A.api.listPayments) return;
    if (!force && Date.now() - paymentsFetchedAt < 15000) return;
    paymentsFetchedAt = Date.now();
    A.api.listPayments()
      .then(function (rows) {
        if (!Array.isArray(rows)) return;
        paymentsCache = rows.map(paymentFromServer);
        if (tab === "payments") render();
      })
      .catch(function (error) {
        A.toast("Daftar pembayaran gagal dimuat: " + (error.message || "error"), "warn", 4800);
      });
  }

  /* GET /admin/licenses (owner) — key di-mask oleh Worker. */
  function licenseRowsForDisplay() {
    if (Array.isArray(licenseCache) && licenseCache.length) {
      return licenseCache.map(function (l) {
        return {
          key: l.key || l.key_masked || l.key_mask || "—",
          membership: l.membership || l.tier || "—",
          status: l.status || "—",
          usedBy: l.used_by || l.usedBy || "—"
        };
      });
    }
    return A.state.owner.licenses || [];
  }
  function loadLicensesPane(force) {
    if (!A.state.api.endpoint || !A.api.listLicenses) return;
    if (!force && Date.now() - licensesFetchedAt < 15000) return;
    licensesFetchedAt = Date.now();
    A.api.listLicenses()
      .then(function (data) {
        const rows = Array.isArray(data)
          ? data
          : data && (data.keys || data.licenses || data.rows);
        if (!Array.isArray(rows)) return;
        licenseCache = rows;
        if (tab === "license") render();
      })
      .catch(function (error) {
        A.toast("Daftar license gagal dimuat: " + (error.message || "error"), "warn", 4800);
      });
  }

  /* POST /payments/review (owner) → update status di server + cache lokal. */
  function reviewPaymentServer(id, approve) {
    const applyLocal = function () {
      const source = paymentsCache || A.state.owner.payments || [];
      const p = source.find(function (x) { return x.id === id; });
      if (p) p.status = approve ? "sukses" : "gagal";
      S().saveNow();
      S().ownerLog("payment", (approve ? "APPROVED " : "REJECTED ") + (p ? (p.user || id) : id));
      render();
      if (approve) A.toast("Thankyou, and enjoy your day!!.", "good", 4200);
      else A.toast("Pembayaran ditolak", "warn");
    };
    if (A.state.api.endpoint && A.api.reviewPayment) {
      A.api.reviewPayment(id, approve)
        .then(applyLocal)
        .catch(function (error) {
          A.toast(error.message || "Review pembayaran gagal.", "bad", 5000);
        });
      return;
    }
    if (approve) {
      const r = S().approvePayment(id);
      if (r.ok) {
        A.toast("Thankyou, and enjoy your day!!.", "good", 4200);
        A.app.renderChrome();
        render();
      } else {
        A.toast(r.message || "Pembayaran tidak dapat disetujui.", "bad");
      }
      return;
    }
    applyLocal();
  }

  /* ---------------- owner console: monitoring + tier test ---------------- */
  const MON_RANGES = [
    [1, "1 jam terakhir"],
    [6, "6 jam terakhir"],
    [24, "24 jam terakhir"],
    [72, "3 hari terakhir"],
  ];
  const mon = {
    hours: 24,
    includeTest: false,
    tier: "VIP",
    mode: "main",
    thread: [],
    busy: false,
    overview: null,
    at: 0,
    loading: false,
    error: "",
  };

  function monPad(n) {
    return (n < 10 ? "0" : "") + n;
  }
  function monClock(iso) {
    const d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) return "—";
    return monPad(d.getHours()) + "." + monPad(d.getMinutes());
  }
  function monNumber(n) {
    return typeof n === "number" && isFinite(n) ? A.fmtNum(Math.round(n)) : "—";
  }
  function monLocalToday() {
    const usage = A.state.usage[S().today()] || {};
    const sum = function (m) {
      return m ? (Number(m.in) || 0) + (Number(m.out) || 0) : 0;
    };
    return { main: sum(usage.main), deep: sum(usage.deep) };
  }

  function monLocalSeries() {
    const span = mon.hours * 3600 * 1000;
    const steps = 8;
    const step = span / steps;
    const now = Date.now();
    const tok = new Array(steps).fill(0);
    const req = new Array(steps).fill(0);
    [A.state.chats.main || [], A.state.chats.deep || []].forEach(function (list) {
      list.forEach(function (chat) {
        (chat.messages || []).forEach(function (m) {
          const raw = m.ts || m.at || m.time || chat.ts || chat.updatedAt || chat.createdAt;
          const t = Date.parse(raw || "");
          if (!t || isNaN(t) || t > now || now - t > span) return;
          const i = Math.min(steps - 1, Math.max(0, Math.floor((t - (now - span)) / step)));
          if (m.role === "user") req[i] += 1;
          tok[i] += Math.round(String(m.content || "").length / 4);
        });
      });
    });
    return { tok: tok, req: req, source: "lokal" };
  }

  function monSeries() {
    const o = mon.overview;
    if (o && Array.isArray(o.buckets) && o.buckets.length) {
      return {
        tok: o.buckets.map(function (b) { return Number(b.tokens) || 0; }),
        req: o.buckets.map(function (b) { return Number(b.requests) || 0; }),
        source: "usage_logs",
      };
    }
    return monLocalSeries();
  }

  function monPoints(values, w, h) {
    const max = Math.max.apply(null, values.concat([1]));
    const n = values.length;
    return values
      .map(function (v, i) {
        const x = n <= 1 ? 0 : Math.round((i * w) / (n - 1));
        const y = Math.round(h - 3 - (v / max) * (h - 6));
        return x + "," + y;
      })
      .join(" ");
  }

  function monRates(series) {
    const last = function (arr) {
      return arr.length ? arr[arr.length - 1] : 0;
    };
    const total = function (arr) {
      return arr.reduce(function (a, b) { return a + b; }, 0);
    };
    const stepMinutes = (mon.hours * 60) / Math.max(1, series.tok.length);
    return {
      tokRate: last(series.tok) / stepMinutes,
      reqRate: last(series.req) / (stepMinutes / 60),
      tokTotal: total(series.tok),
      reqTotal: total(series.req),
      source: series.source,
    };
  }

  function monTierRows() {
    const o = mon.overview;
    if (o && Array.isArray(o.tiers) && o.tiers.length) {
      return o.tiers.map(function (t) {
        return { id: t.id, tokens: Number(t.tokens) || 0, requests: Number(t.requests) || 0 };
      });
    }
    const local = monLocalToday();
    const mine = S().membershipId();
    return A.TIER_ORDER.map(function (id) {
      if (id === "DEEP-AI") return { id: id, tokens: local.deep, requests: null };
      if (id === mine) return { id: id, tokens: local.main, requests: null };
      return { id: id, tokens: null, requests: null };
    });
  }

  function monModelRows() {
    const o = mon.overview;
    if (o && Array.isArray(o.models) && o.models.length) {
      return o.models.slice(0, 5).map(function (m) {
        return {
          model: m.model || "—",
          provider: m.provider || "",
          caps: Array.isArray(m.caps) ? m.caps : [],
          tokens: Number(m.tokens) || 0,
        };
      });
    }
    const configured = A.state.owner.models || {};
    return A.TIER_ORDER.slice(0, 3).map(function (id) {
      return { model: configured[id] || "—", provider: id, caps: [], tokens: null };
    });
  }

  function monPayments() {
    const o = mon.overview;
    if (o && o.payments && Array.isArray(o.payments.rows)) {
      return o.payments.rows.map(function (p) {
        return {
          user: p.email || p.user || "—",
          membership: p.membership || "—",
          amount: p.amount || 0,
          ts: p.tanggal,
        };
      });
    }
    return (A.state.owner.payments || [])
      .filter(function (p) { return p.status === "pending"; })
      .sort(function (a, b) { return String(b.ts || "").localeCompare(String(a.ts || "")); });
  }

  function monLicenses() {
    if (mon.overview && mon.overview.licenses) {
      return {
        tersedia: mon.overview.licenses.available || 0,
        terpakai: mon.overview.licenses.used || 0,
        expired: mon.overview.licenses.expired || 0,
      };
    }
    const list = A.state.owner.licenses || [];
    const now = Date.now();
    const count = { tersedia: 0, terpakai: 0, expired: 0 };
    list.forEach(function (lic) {
      const dead = lic.status === "expired" || (lic.exp && new Date(lic.exp).getTime() < now);
      if (dead) count.expired += 1;
      else if (lic.status === "terpakai") count.terpakai += 1;
      else count.tersedia += 1;
    });
    return count;
  }

  function monActivity() {
    const o = mon.overview;
    if (o && Array.isArray(o.activity) && o.activity.length) {
      return o.activity.slice(0, 3).map(function (a) {
        return { time: monClock(a.waktu), who: a.email || a.user_id || "—", what: a.aktivitas || "—" };
      });
    }
    return (A.state.activity || []).slice(0, 3).map(function (a) {
      return {
        time: monClock(a.ts || a.time || a.createdAt),
        who: a.actor || a.email || (a.type ? String(a.type) : "—"),
        what: a.action || a.detail || "—",
      };
    });
  }

  function monMsgsHTML() {
    if (!mon.thread.length) {
      return (
        '<div class="oc-msg-empty">Sesi uji baru untuk paket ' +
        A.esc(mon.tier) +
        ". Kirim satu prompt untuk melihat perilaku limit, model, dan konteksnya.</div>"
      );
    }
    return mon.thread
      .map(function (m) {
        if (m.role === "user") {
          return '<div class="oc-msg is-user">' + A.esc(m.content) + "</div>";
        }
        const body =
          m.pending && !m.content
            ? '<span class="oc-typing">…</span>'
            : typeof A.md === "function"
              ? A.md(m.content)
              : A.esc(m.content).replace(/\n/g, "<br>");
        return (
          '<div class="oc-msg is-bot' +
          (m.error ? " is-error" : "") +
          '"><div class="oc-mh">ASYAAI · ' +
          A.esc(mon.mode === "deep" ? "DEEP-AI" : "UTAMA") +
          "</div>" +
          body +
          "</div>"
        );
      })
      .join("");
  }

  function paneMonitor() {
    const series = monSeries();
    const rates = monRates(series);
    const tiers = monTierRows();
    const models = monModelRows();
    const payments = monPayments();
    const licenses = monLicenses();
    const activity = monActivity();
    const maxTokens = Math.max.apply(
      null,
      tiers.map(function (t) { return t.tokens || 0; }).concat([1])
    );
    const hasSeries = rates.tokTotal > 0 || rates.reqTotal > 0;
    const connected = A.api.hasEndpoint && A.api.hasEndpoint();
    const stateCls = mon.error ? "" : connected ? "is-live" : "is-local";
    const stateText = mon.error
      ? "gagal memuat · data lokal"
      : connected
        ? "terhubung · asyaai-worker"
        : "lokal · worker belum terhubung";
    const account = A.state.user ? A.state.user.email : "guest";
    const limit = S().tierDef(mon.tier).daily;
    const modelName = (A.state.owner.models || {})[mon.tier] || "auto";
    const rangeLabel =
      (MON_RANGES.filter(function (r) { return r[0] === mon.hours; })[0] || MON_RANGES[2])[1];

    const chart = function (title, values, cls) {
      const max = Math.max.apply(null, values.concat([1]));
      const body = hasSeries
        ? '<div class="oc-yax"><span>' + monNumber(max) + '</span><span>' + monNumber(max / 2) + '</span><span>0</span></div>' +
          '<svg class="oc-spark" viewBox="0 0 480 58" preserveAspectRatio="none">' +
          '<line class="oc-grid-l" x1="0" y1="3" x2="480" y2="3"></line>' +
          '<line class="oc-grid-l" x1="0" y1="29" x2="480" y2="29"></line>' +
          '<line class="oc-grid-l" x1="0" y1="55" x2="480" y2="55"></line>' +
          '<polyline class="' + cls + '" points="' + monPoints(values, 480, 58) + '"></polyline>' +
          "</svg>"
        : '<div class="oc-empty">Belum ada telemetri pada rentang ini</div>';
      return (
        '<div class="oc-plot"><div class="oc-plot-h">' + title +
        "<em>bucket " + Math.round(mon.hours / 8) + " jam · " + A.esc(rates.source) + "</em></div>" +
        '<div class="oc-plot-body">' + body + "</div></div>"
      );
    };

    const tierRows = tiers
      .map(function (t) {
        const share = t.tokens ? Math.round((t.tokens / maxTokens) * 100) : 0;
        return (
          '<div class="oc-trow">' +
          '<span class="nm' + (t.id === "DEEP-AI" ? " is-deep" : "") + '">' + A.esc(t.id) + "</span>" +
          '<span class="oc-trbar"><i style="width:' + share + '%"></i></span>' +
          '<span class="num">' + monNumber(t.tokens) + "</span>" +
          '<span class="num">' + monNumber(t.requests) + "</span>" +
          "</div>"
        );
      })
      .join("");

    const modelRows = models
      .map(function (m) {
        const caps = (m.caps || []).filter(function (c) { return c !== "text"; });
        return (
          '<div class="oc-mrow"><span class="mid">' + A.esc(m.model) +
          (caps.length ? '<em class="oc-caps">' + A.esc(caps.join(" ")) + "</em>" : "") +
          "</span>" +
          '<span class="num">' + monNumber(m.tokens) + "</span></div>"
        );
      })
      .join("");

    const payRows = payments.length
      ? payments
          .slice(0, 3)
          .map(function (p) {
            return (
              '<div class="oc-pay"><span class="em">' + A.esc(p.user || "—") + "</span>" +
              '<span class="tier">' + A.esc(p.membership || "—") + "</span>" +
              '<span class="amt">' + A.fmtIDR(p.amount || 0) + "</span></div>"
            );
          })
          .join("")
      : '<div class="oc-ev"><span class="em">Tidak ada pembayaran menunggu</span></div>';

    const actRows = activity.length
      ? activity
          .map(function (a) {
            return (
              '<div class="oc-ev"><time>' + A.esc(String(a.waktu || "").replace("T", " ").slice(11, 19)) + "</time>" +
              "<b>" + A.esc(a.email || "—") + "</b><span>" +
              A.esc(a.aktivitas + (a.detail ? " · " + a.detail : "")) + "</span></div>"
            );
          })
          .join("")
      : '<div class="oc-ev"><span class="em">Belum ada aktivitas tercatat</span></div>';

    const overview = mon.overview || {};
    const topUsers = Array.isArray(overview.byUser) ? overview.byUser.slice(0, 5) : [];
    const byokInfo = overview.byok || { configured: 0, main: 0, deep: 0, providers: [] };
    const pluginsInfo = overview.plugins || { connected: 0, users: 0, list: [] };
    const skillsInfo = overview.skills || { total: 0, active: 0, byTier: [] };

    const userRows = topUsers.length
      ? topUsers
          .map(function (u) {
            return (
              '<div class="oc-ev"><time>' + A.esc(u.tier || "—") + "</time>" +
              "<b>" + A.esc(u.email) + "</b><span>" + monNumber(u.tokens) + "</span></div>"
            );
          })
          .join("")
      : '<div class="oc-ev"><span class="em">Belum ada pemakaian per akun</span></div>';

    const byokRows = byokInfo.providers.length
      ? byokInfo.providers
          .slice(0, 3)
          .map(function (p) {
            return (
              '<div class="oc-ev"><b>' + A.esc(p.provider) + "</b>" +
              "<span>" + p.count + "</span></div>"
            );
          })
          .join("")
      : '<div class="oc-ev"><span class="em">Belum ada BYOK tersimpan</span></div>';

    const skillChips = skillsInfo.byTier.length
      ? skillsInfo.byTier
          .map(function (s) {
            return (
              '<span class="oc-chip">' + A.esc(s.tier) + " " + s.count + "</span>"
            );
          })
          .join("")
      : '<span class="oc-chip">belum ada skill</span>';

    const options = MON_RANGES.map(function (r) {
      return (
        '<option value="' + r[0] + '"' + (r[0] === mon.hours ? " selected" : "") + ">" + r[1] + "</option>"
      );
    }).join("");

    return (
      '<div class="oc-wrap">' +
      '<div class="oc-head"><div>' +
      '<p class="oc-under"><span>diperbarui ' + monClock() + " WIB</span>" +
      '<span class="sep"></span><span>sesi uji ' + A.esc(mon.tier) + "</span></p></div>" +
      '<div class="oc-spacer"></div>' +
      '<button class="oc-btn" type="button" data-oc="settings">' + A.icon("settings") + "Pengaturan</button>" +
      '<button class="oc-btn" type="button" data-oc="refresh">Segarkan</button></div>' +

      '<div class="oc-toolbar">' +
      '<label class="oc-sel">Rentang <select data-oc="hours">' + options + "</select></label>" +
      '<label class="oc-chk"><input type="checkbox" data-oc="includeTest"' +
      (mon.includeTest ? " checked" : "") + " />sertakan traffic uji</label>" +
      '<div class="oc-spacer"></div>' +
      '<span class="oc-state ' + stateCls + '"><i class="dot"></i>' + A.esc(stateText) + "</span>" +
      "</div>" +

      '<div class="oc-split">' +
      '<section class="oc-mon">' +
      '<div class="oc-rates">' +
      '<div class="oc-rate"><div class="v">' + monNumber(rates.tokRate) + '</div><div class="l">token / menit</div></div>' +
      '<div class="oc-rate"><div class="v">' + monNumber(rates.reqRate) + '</div><div class="l">req selesai / jam</div></div>' +
      '<div class="oc-rate-sub">' + monNumber(rates.tokTotal) + " token<br>" +
      monNumber(rates.reqTotal) + " request<br>" +
      '<span class="oc-est">' + A.esc(rangeLabel) + "</span></div>" +
      "</div>" +
      chart("Token / menit", series.tok, "oc-ln-tok") +
      chart("Request selesai / bucket", series.req, "oc-ln-req") +
      '<div class="oc-bd"><div class="oc-bd-h">Per paket<button type="button" data-oc="goto" data-tab="tiers">Ubah limit</button></div>' +
      '<div class="oc-trow is-head"><span class="nm">paket</span><span>porsi</span><span class="num">token</span><span class="num">req</span></div>' +
      tierRows +
      "</div>" +
      '<div class="oc-bd"><div class="oc-bd-h">Model teratas<button type="button" data-oc="goto" data-tab="models">Atur model</button></div>' +
      modelRows +
      "</div>" +
      "</section>" +

      '<section class="oc-session">' +
      '<div class="oc-ctx-h"><b>Uji sebagai</b>' +
      '<div class="oc-seg" data-oc="tierseg">' +
      A.TIER_ORDER.map(function (id) {
        return (
          '<button type="button" data-tier="' + id + '" class="' +
          (id === mon.tier ? "is-on" : "") + '">' +
          (id === "DEEP-AI" ? "DEEP" : id) +
          "</button>"
        );
      }).join("") +
      "</div>" +
      '<div class="oc-seg is-mode" data-oc="modeseg">' +
      '<button type="button" data-mode="main" class="' + (mon.mode === "main" ? "is-on" : "") + '">main</button>' +
      '<button type="button" data-mode="deep" class="' + (mon.mode === "deep" ? "is-on" : "") + '">deep</button>' +
      "</div></div>" +
      '<div class="oc-band">' +
      '<span class="kv">akun <b>' + A.esc(account) + "</b></span>" +
      '<span class="kv">efektif <b>' + A.esc(mon.tier) + "</b></span>" +
      '<span class="kv"><b>' + A.fmtNum(limit) + "/hari</b></span>" +
      '<button class="oc-end" type="button" data-oc="end">' + A.icon("x") + "akhiri</button>" +
      "</div>" +
      '<div class="oc-msgs" id="ocMsgs">' + monMsgsHTML() + "</div>" +
      '<form class="oc-composer" data-oc="form">' +
      '<div class="oc-cbox">' +
      '<textarea id="ocInput" rows="1" placeholder="Tanya apa saja… ketik / untuk command"></textarea>' +
      '<button class="oc-send" type="submit" aria-label="Kirim">' + A.icon("send") + "</button>" +
      "</div>" +
      '<div class="oc-cmeta"><span>' + A.esc(mon.tier) +
      " · " + (mon.mode === "deep" ? "Mode DEEP-AI" : "Mode Utama") + "</span>" +
      '<span class="rv">auto · ' + A.esc(modelName) + "</span></div>" +
      "</form>" +
      "</section>" +
      "</div>" +

      '<section class="oc-ops">' +
      '<div><div class="oc-ops-h">Pembayaran' +
      '<span class="cnt">' + payments.length + "</span></div>" +
      payRows +
      "</div>" +
      '<div><div class="oc-ops-h">License<span class="cnt">' +
      licenses.expired + "</span></div>" +
      '<div class="oc-lic">' +
      "<div><b>" + licenses.tersedia + "</b><span>tersedia</span></div>" +
      "<div><b>" + licenses.terpakai + "</b><span>terpakai</span></div>" +
      "<div><b>" + licenses.expired + "</b><span>expired</span></div>" +
      "</div></div>" +
      '<div><div class="oc-ops-h">Aktivitas</div>' +
      actRows +
      "</div>" +
      "</section>" +

      '<section class="oc-ops is-secondary">' +
      '<div><div class="oc-ops-h">Pengguna teratas<span class="cnt">' + topUsers.length + "</span></div>" +
      userRows +
      "</div>" +
      '<div><div class="oc-ops-h">BYOK</div>' +
      '<div class="oc-lic">' +
      "<div><b>" + byokInfo.configured + "</b><span>tersimpan</span></div>" +
      "<div><b>" + byokInfo.main + "</b><span>main</span></div>" +
      "<div><b>" + byokInfo.deep + "</b><span>deep</span></div>" +
      "</div>" +
      byokRows +
      "</div>" +
      '<div><div class="oc-ops-h">Skill &amp; plugin</div>' +
      '<div class="oc-lic">' +
      "<div><b>" + skillsInfo.active + "</b><span>skill aktif</span></div>" +
      "<div><b>" + skillsInfo.total + "</b><span>total skill</span></div>" +
      "<div><b>" + pluginsInfo.connected + "</b><span>plugin</span></div>" +
      "</div>" +
      '<div class="oc-chips">' + skillChips + "</div>" +
      "</div>" +
      "</section>" +
      "</div>"
    );
  }

  function kickMonitor() {
    if (!A.api.hasEndpoint || !A.api.hasEndpoint()) return;
    if (mon.loading) return;
    if (mon.overview && Date.now() - mon.at < 20000) return;
    mon.loading = true;
    A.api
      .ownerOverview(mon.hours)
      .then(function (data) {
        mon.overview = data;
        mon.at = Date.now();
        mon.error = "";
      })
      .catch(function (err) {
        mon.error = (err && (err.userMessage || err.message)) || "Gagal memuat telemetri";
      })
      .then(function () {
        mon.loading = false;
        if (tab === "summary") monRender();
      });
  }

  function monRender() {
    const pane = el("ownerPane");
    if (!pane) return;
    pane.innerHTML = paneMonitor();
    bindMonitor(pane);
  }

  function monRenderMsgs() {
    const box = el("ocMsgs");
    if (!box) return;
    box.innerHTML = monMsgsHTML();
    box.scrollTop = box.scrollHeight;
  }

  async function monSend() {
    const input = el("ocInput");
    if (!input || mon.busy) return;
    const text = (input.value || "").trim();
    if (!text) return;
    if ((mon.tier === "DEEP-AI" || mon.mode === "deep") && !S().canDeep()) {
      A.toast("Paket DEEP-AI belum aktif di akun ini.", "warn");
      return;
    }
    input.value = "";
    mon.thread.push({ role: "user", content: text });
    const reply = { role: "assistant", content: "", pending: true };
    mon.thread.push(reply);
    mon.busy = true;
    monRenderMsgs();
    try {
      await A.api.chat({
        mode: mon.mode,
        tier: mon.tier,
        messages: mon.thread
          .filter(function (m) { return !m.pending; })
          .map(function (m) { return { role: m.role, content: m.content }; }),
        onDelta: function (delta) {
          reply.content += delta;
          reply.pending = false;
          monRenderMsgs();
        },
        onDone: function (full) {
          if (full) reply.content = full;
          reply.pending = false;
        },
      });
    } catch (err) {
      reply.pending = false;
      reply.error = true;
      reply.content = (err && (err.userMessage || err.message)) || "Permintaan gagal.";
      A.toast(reply.content, "bad");
    } finally {
      mon.busy = false;
      mon.thread = mon.thread.filter(function (m) { return m.content || m.pending; });
      monRenderMsgs();
    }
  }

  function bindMonitor(pane) {
    const on = function (sel, event, fn) {
      pane.querySelectorAll(sel).forEach(function (node) {
        node.addEventListener(event, fn);
      });
    };
    on('[data-oc="hours"]', "change", function (e) {
      mon.hours = Number(e.target.value) || 24;
      mon.overview = null;
      monRender();
      kickMonitor();
    });
    on('[data-oc="includeTest"]', "change", function (e) {
      mon.includeTest = !!e.target.checked;
      mon.overview = null;
      kickMonitor();
    });
    on('[data-oc="refresh"]', "click", function () {
      mon.overview = null;
      mon.at = 0;
      kickMonitor();
      A.toast("Memuat telemetri", "info");
    });
    on('[data-oc="settings"]', "click", function () {
      tab = "tiers";
      render();
    });
    on('[data-oc="goto"]', "click", function (e) {
      tab = e.currentTarget.dataset.tab;
      render();
    });
    on('[data-tier]', "click", function (e) {
      mon.tier = e.currentTarget.dataset.tier;
      if (mon.tier === "DEEP-AI") mon.mode = "deep";
      mon.thread = [];
      monRender();
    });
    on('[data-mode]', "click", function (e) {
      mon.mode = e.currentTarget.dataset.mode;
      if (mon.mode === "deep" && mon.tier !== "DEEP-AI") mon.tier = "DEEP-AI";
      mon.thread = [];
      monRender();
    });
    on('[data-oc="end"]', "click", function () {
      mon.thread = [];
      mon.busy = false;
      monRender();
      A.toast("Sesi uji diakhiri", "good");
    });
    const form = pane.querySelector('[data-oc="form"]');
    if (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        monSend();
      });
    }
    const input = el("ocInput");
    if (input) {
      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          monSend();
        }
      });
      input.addEventListener("input", function () {
        input.style.height = "auto";
        input.style.height = Math.min(input.scrollHeight, 96) + "px";
      });
    }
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
      '<p class="fine" style="margin-top:10px">Semua perubahan tersimpan di state lokal + siap dikirim ke database lewat Worker. Di produksi, panel ini membaca tabel <code>memberships</code>, <code>license_keys</code>, <code>skills</code>, dan <code>payments</code>.</p>' +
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
      '<p class="fine" style="margin-bottom:10px">ASYAAI Auto membaca route provider dari <code>LLM_ROUTES_MAIN</code>; DEEP-AI punya route terpisah lewat <code>LLM_ROUTES_DEEP</code>. Worker mencoba provider sesuai urutan. API key server <b>hanya</b> disimpan sebagai Cloudflare secret; BYOK user hanya ada di memori sesi.</p>' +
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

  function gatewayProviderName(id) {
    const p = gatewayState.providers.find(function (row) { return row.id === id; });
    return p ? p.name : "Unknown provider";
  }

  function paneGateway() {
    const g = gatewayState;
    const providerRows = g.providers.map(function (p) {
      return '<tr><td><b>' + A.esc(p.name) + '</b><small class="fine">' + A.esc(p.base_url || "Worker provider route") + '</small></td>' +
        '<td><input class="gw-inline" type="number" min="1" max="10000" data-gw-priority="' + A.esc(p.id) + '" value="' + A.esc(p.priority) + '"></td>' +
        '<td>' + A.esc(p.rate_limit_rpm) + ' rpm</td><td><span class="badge ' + (p.is_enabled ? 'good' : '') + '">' + (p.is_enabled ? 'ACTIVE' : 'OFF') + '</span></td>' +
        '<td><button class="btn sm" data-owner-act="gateway-provider-toggle" data-id="' + A.esc(p.id) + '" data-enabled="' + (!p.is_enabled) + '">' + (p.is_enabled ? 'Disable' : 'Enable') + '</button> ' +
        '<button class="btn sm" data-owner-act="gateway-provider-save" data-id="' + A.esc(p.id) + '">Save</button></td></tr>';
    }).join("");
    const modelRows = g.models.map(function (m) {
      return '<tr><td><b>' + A.esc(m.display_name) + '</b><small class="fine">' + A.esc(m.model_id) + '</small></td><td>' + A.esc(gatewayProviderName(m.provider_id)) + '</td>' +
        '<td>' + A.esc(m.context_window) + '</td><td>' + (m.is_free_tier ? 'Free tier' : 'Paid') + '</td>' +
        '<td><span class="badge ' + (m.is_enabled ? 'good' : '') + '">' + (m.is_enabled ? 'ACTIVE' : 'OFF') + '</span></td>' +
        '<td><button class="btn sm" data-owner-act="gateway-model-toggle" data-id="' + A.esc(m.id) + '" data-enabled="' + (!m.is_enabled) + '">' + (m.is_enabled ? 'Disable' : 'Enable') + '</button></td></tr>';
    }).join("");
    const userOptions = g.users.map(function (u) { return '<option value="' + A.esc(u.id) + '">' + A.esc(u.email) + '</option>'; }).join("");
    const keyRows = g.keys.map(function (k) {
      return '<tr><td><code>' + A.esc(k.key_prefix) + '…</code></td><td>' + A.esc(k.label) + '</td><td>' + A.esc(k.user_id) + '</td>' +
        '<td>' + A.esc(k.quota_daily_requests) + ' req · ' + A.esc(k.quota_daily_tokens) + ' tokens</td><td><span class="badge ' + (k.is_active ? 'good' : '') + '">' + (k.is_active ? 'ACTIVE' : 'REVOKED') + '</span></td>' +
        (k.is_active ? '<td><button class="btn sm danger" data-owner-act="gateway-key-revoke" data-id="' + A.esc(k.id) + '">Revoke</button></td>' : '<td>—</td>') + '</tr>';
    }).join("");
    const byokRows = g.byok.map(function (b) {
      return '<tr><td>' + A.esc(gatewayProviderName(b.provider_id)) + '</td><td><code>' + A.esc(b.key_mask) + '</code></td><td>' + A.esc(b.user_id) + '</td><td>' +
        (b.is_active ? 'Active' : 'Off') + '</td><td><button class="btn sm" data-owner-act="gateway-byok-toggle" data-id="' + A.esc(b.id) + '" data-enabled="' + (!b.is_active) + '">' + (b.is_active ? 'Disable' : 'Enable') + '</button></td></tr>';
    }).join("");
    const logRows = g.logs.map(function (l) {
      return '<tr><td>' + A.esc(new Date(l.created_at).toLocaleString()) + '</td><td>' + A.esc(gatewayProviderName(l.provider_id)) + '</td><td><code>' + A.esc(l.model_id || '—') + '</code></td>' +
        '<td>' + A.esc(l.status_code) + '</td><td>' + A.esc(l.latency_ms) + ' ms</td><td>' + A.esc((Number(l.prompt_tokens) || 0) + (Number(l.completion_tokens) || 0)) + '</td></tr>';
    }).join("");
    const stats = '<div class="gw-stats"><div class="card"><b>' + g.providers.length + '</b><span>Providers</span></div><div class="card"><b>' + g.models.length + '</b><span>Models</span></div><div class="card"><b>' + g.keys.length + '</b><span>Gateway keys</span></div><div class="card"><b>' + g.logs.length + '</b><span>Recent logs</span></div></div>';
    return '<div class="gw-head"><div><h3>API Gateway</h3><p class="fine">Remote control plane · Cloudflare Worker + database ASYAAI</p></div><button class="btn" data-owner-act="gateway-refresh">↻ Refresh</button></div>' +
      (g.error ? '<div class="card bad">' + A.esc(g.error) + '</div>' : '') + stats +
      (g.onceKey ? '<div class="card gw-key-reveal"><b>Copy this key now. It will not be shown again.</b><input readonly id="gatewayNewKey" value="' + A.esc(g.onceKey) + '"><button class="btn primary" data-owner-act="gateway-copy-key">Copy key</button></div>' : '') +
      '<div class="card"><div class="section-head"><h3>LLM providers</h3></div><div class="form-row"><label>Provider ID<input id="gwProviderName" placeholder="openrouter"></label><label>Base URL<input id="gwProviderBase" placeholder="https://api.provider.com/v1"></label><label>Priority<input id="gwProviderPriority" type="number" min="1" value="50"></label><label>RPM<input id="gwProviderRpm" type="number" min="1" value="60"></label><label>Auth type<select id="gwProviderAuth"><option value="bearer">Bearer</option><option value="api-key">API key</option><option value="none">None</option></select></label><button class="btn primary" data-owner-act="gateway-provider-add">Add provider</button></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Provider</th><th>Priority</th><th>Rate limit</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + (providerRows || '<tr><td colspan="5">No providers found.</td></tr>') + '</tbody></table></div></div>' +
      '<div class="card"><div class="section-head"><h3>Model catalog</h3></div><div class="form-row"><label>Provider<select id="gwModelProvider">' + g.providers.map(function (p) { return '<option value="' + A.esc(p.id) + '">' + A.esc(p.name) + '</option>'; }).join("") + '</select></label><label>Model ID<input id="gwModelId" placeholder="provider/model-id"></label><label>Display name<input id="gwModelLabel" placeholder="Model name"></label><label>Context window<input id="gwModelContext" type="number" value="8192"></label><label><span>Tier</span><select id="gwModelFree"><option value="true">Free allowlist</option><option value="false">Paid</option></select></label><button class="btn primary" data-owner-act="gateway-model-add">Add model</button></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Model</th><th>Provider</th><th>Context</th><th>Tier</th><th>Status</th><th>Action</th></tr></thead><tbody>' + (modelRows || '<tr><td colspan="6">No models found.</td></tr>') + '</tbody></table></div></div>' +
      '<div class="card"><div class="section-head"><h3>Gateway keys</h3></div><div class="form-row"><label>User<select id="gwKeyUser">' + userOptions + '</select></label><label>Label<input id="gwKeyLabel" placeholder="Production app"></label><label>Requests / day<input id="gwKeyRequests" type="number" min="1" value="1000"></label><label>Tokens / day<input id="gwKeyTokens" type="number" min="1" value="100000"></label><label>RPM<input id="gwKeyRpm" type="number" min="1" value="60"></label><button class="btn primary" data-owner-act="gateway-key-add">Issue key</button></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Key prefix</th><th>Label</th><th>User</th><th>Quota</th><th>Status</th><th>Action</th></tr></thead><tbody>' + (keyRows || '<tr><td colspan="6">No keys found.</td></tr>') + '</tbody></table></div></div>' +
      '<div class="card"><div class="section-head"><h3>BYOK registry</h3><span class="fine">Mask only · raw keys never returned</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Provider</th><th>Key mask</th><th>User</th><th>Status</th><th>Action</th></tr></thead><tbody>' + (byokRows || '<tr><td colspan="5">No BYOK connections found.</td></tr>') + '</tbody></table></div></div>' +
      '<div class="card"><div class="section-head"><h3>Traffic logs</h3><span class="fine">Append-only · payloads are not stored</span></div><div class="form-row"><label>Status<input id="gwLogStatus" placeholder="2xx / 429 / 5xx" value="' + A.esc(g.logFilter.status_code || '') + '"></label><label>Provider<select id="gwLogProvider"><option value="">All providers</option>' + g.providers.map(function (p) { return '<option value="' + A.esc(p.id) + '" ' + (g.logFilter.provider_id === p.id ? 'selected' : '') + '>' + A.esc(p.name) + '</option>'; }).join("") + '</select></label><button class="btn" data-owner-act="gateway-log-filter">Apply filters</button></div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Time</th><th>Provider</th><th>Model</th><th>Status</th><th>Latency</th><th>Tokens</th></tr></thead><tbody>' + (logRows || '<tr><td colspan="6">No traffic records match.</td></tr>') + '</tbody></table></div></div>' +
      '<div class="card"><div class="section-head"><h3>Members</h3></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Access</th></tr></thead><tbody>' + g.users.map(function (u) { return '<tr><td>' + A.esc(u.email) + '</td><td>' + A.esc(u.role) + '</td><td>' + A.esc(u.status) + '</td><td><button class="btn sm" data-owner-act="gateway-user-status" data-id="' + A.esc(u.id) + '" data-status="' + (u.status === 'active' ? 'suspended' : 'active') + '">' + (u.status === 'active' ? 'Suspend' : 'Activate') + '</button></td></tr>'; }).join("") + '</tbody></table></div></div>';
  }

  function loadGateway(pane) {
    const target = pane || el("ownerPane");
    if (!target || !A.api.gatewayAdmin) return;
    target.innerHTML = '<div class="card"><p class="fine">Loading live gateway data dari server ASYAAI…</p></div>';
    const q = Object.assign({ page: 1, limit: 100 }, gatewayState.logFilter);
    Promise.all([
      A.api.gatewayAdmin("llm_providers", { query: { page: 1, limit: 100 } }),
      A.api.gatewayAdmin("llm_models", { query: { page: 1, limit: 200 } }),
      A.api.gatewayAdmin("users", { query: { page: 1, limit: 100 } }),
      A.api.gatewayAdmin("gateway_keys", { query: { page: 1, limit: 100 } }),
      A.api.gatewayAdmin("byok_keys", { query: { page: 1, limit: 100 } }),
      A.api.gatewayAdmin("traffic_logs", { query: q })
    ]).then(function (result) {
      gatewayState.providers=result[0].data||[];gatewayState.models=result[1].data||[];gatewayState.users=result[2].data||[];
      gatewayState.keys=result[3].data||[];gatewayState.byok=result[4].data||[];gatewayState.logs=result[5].data||[];gatewayState.error="";
      target.innerHTML=paneGateway();bind(target);
    }).catch(function (error) {
      gatewayState.error=error.message||"Gateway data could not be loaded.";
      target.innerHTML=paneGateway();
    });
  }

  async function gatewayAction(action, button) {
    const field=function(id){return el(id);};
    const value=function(id){const node=field(id);return node?node.value.trim():"";};
    const run=async function(resource,opts){return A.api.gatewayAdmin(resource,opts);};
    try {
      if(action==="gateway-refresh") { loadGateway();return; }
      if(action==="gateway-provider-add") {
        await run("llm_providers",{method:"POST",body:{name:value("gwProviderName"),base_url:value("gwProviderBase")||null,priority:Number(value("gwProviderPriority")),rate_limit_rpm:Number(value("gwProviderRpm")),auth_type:value("gwProviderAuth"),is_enabled:true}});
      } else if(action==="gateway-provider-toggle") {
        await run("llm_providers",{method:"PATCH",id:button.dataset.id,body:{is_enabled:button.dataset.enabled==="true"}});
      } else if(action==="gateway-provider-save") {
        await run("llm_providers",{method:"PATCH",id:button.dataset.id,body:{priority:Number(document.querySelector('[data-gw-priority="'+button.dataset.id+'"]')?.value)}});
      } else if(action==="gateway-model-add") {
        await run("llm_models",{method:"POST",body:{provider_id:value("gwModelProvider"),model_id:value("gwModelId"),display_name:value("gwModelLabel"),context_window:Number(value("gwModelContext")),is_free_tier:value("gwModelFree")==="true",is_enabled:true}});
      } else if(action==="gateway-model-toggle") {
        await run("llm_models",{method:"PATCH",id:button.dataset.id,body:{is_enabled:button.dataset.enabled==="true"}});
      } else if(action==="gateway-key-add") {
        const created=await run("gateway_keys",{method:"POST",body:{user_id:value("gwKeyUser"),label:value("gwKeyLabel"),quota_daily_requests:Number(value("gwKeyRequests")),quota_daily_tokens:Number(value("gwKeyTokens")),rpm_limit:Number(value("gwKeyRpm")),is_active:true}});
        gatewayState.onceKey=created.api_key||"";
      } else if(action==="gateway-key-revoke") {
        await run("gateway_keys",{method:"PATCH",id:button.dataset.id,body:{is_active:false}});
      } else if(action==="gateway-byok-toggle") {
        await run("byok_keys",{method:"PATCH",id:button.dataset.id,body:{is_active:button.dataset.enabled==="true"}});
      } else if(action==="gateway-user-status") {
        await run("users",{method:"PATCH",id:button.dataset.id,body:{status:button.dataset.status}});
      } else if(action==="gateway-log-filter") {
        gatewayState.logFilter={status_code:value("gwLogStatus"),provider_id:value("gwLogProvider")};
      } else if(action==="gateway-copy-key") {
        await navigator.clipboard.writeText(value("gatewayNewKey"));gatewayState.onceKey="";A.toast("Gateway key disalin. Simpan di secret manager.","good");
      }
      if(action!=="gateway-copy-key") loadGateway();
    } catch(error) { A.toast(error.message||"Gateway update failed.","bad"); }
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

  /* Default rantai autoroute — dipakai bila app_settings.routing kosong. */
  const DEFAULT_ROUTES = {
    main: [
      { provider: "groq", model: "llama-3.3-70b-versatile" },
      { provider: "gemini", model: "gemini-2.0-flash" },
      { provider: "openrouter", model: "meta-llama/llama-3.3-70b-instruct:free" },
      { provider: "zai", model: "glm-4.5" },
      { provider: "novita", model: "meta-llama/llama-3.1-70b-instruct" },
      { provider: "sambanova", model: "Meta-Llama-3.1-70B-Instruct" },
      { provider: "cohere", model: "command-a-plus-05-2026" },
      { provider: "anthropic", model: "claude-3-5-haiku-latest" },
      { provider: "cloudflare_workers_ai", model: "@cf/meta/llama-3.1-8b-instruct" },
      { provider: "deepseek", model: "deepseek-chat" },
      { provider: "pollinations", model: "openai" },
    ],
    code: [
      { provider: "groq", model: "llama-3.3-70b-versatile" },
      { provider: "gemini", model: "gemini-2.0-flash" },
      { provider: "openrouter", model: "qwen/qwen-2.5-coder-32b-instruct:free" },
      { provider: "novita", model: "meta-llama/llama-3.1-70b-instruct" },
      { provider: "zai", model: "glm-4.5" },
      { provider: "cloudflare_workers_ai", model: "@cf/qwen/qwen2.5-coder-32b-instruct" },
      { provider: "deepseek", model: "deepseek-chat" },
      { provider: "pollinations", model: "qwen-coder" },
    ],
    deep: [
      { provider: "groq", model: "deepseek-r1-distill-llama-70b" },
      { provider: "gemini", model: "gemini-2.0-flash" },
      { provider: "openrouter", model: "deepseek/deepseek-r1:free" },
      { provider: "zai", model: "glm-4.5" },
      { provider: "anthropic", model: "claude-3-5-haiku-latest" },
      { provider: "sambanova", model: "Meta-Llama-3.1-70B-Instruct" },
      { provider: "pollinations", model: "deepseek-r1" },
    ],
  };

  const DEFAULT_LIMITS = {
    chatRpm: 20,
    authRpm: 10,
    guestRpm: 5,
    guestRpd: 100,
    imageRpm: 12,
    voiceRpm: 15,
    gatewayRpm: 120,
    gatewayRpd: 5000,
    timeoutMs: 60000,
  };

  function routingLimitsSource() {
    const srv = (A.state.owner.serverSettings || {});
    return {
      routing: srv.routing && typeof srv.routing === "object" ? srv.routing : DEFAULT_ROUTES,
      limits: srv.limits && typeof srv.limits === "object" ? srv.limits : DEFAULT_LIMITS,
    };
  }

  function paneRouting() {
    const src = routingLimitsSource();
    const limitFields = [
      ["chatRpm", "Chat / menit per IP", "CHAT_IP_RPM"],
      ["authRpm", "Login/register / menit", "AUTH_IP_RPM"],
      ["guestRpm", "Anonim (guest) / menit — spam guard", "GUEST_IP_RPM"],
      ["guestRpd", "Anonim (guest) / hari", "GUEST_IP_RPD"],
      ["imageRpm", "Render gambar / menit", "IMAGE_IP_RPM"],
      ["voiceRpm", "Voice / menit", "VOICE_IP_RPM"],
      ["gatewayRpm", "API Gateway / menit per key", "GATEWAY_IP_RPM"],
      ["gatewayRpd", "API Gateway / hari per key", "GATEWAY_IP_RPD"],
      ["timeoutMs", "Timeout provider (ms)", "GATEWAY_TIMEOUT_MS"],
    ];
    return (
      '<div class="card"><h3>Autoroute LLM (fallback berurutan)</h3>' +
      '<p class="fine" style="margin-bottom:8px">Provider dicoba dari atas; kalau gagal (429/402/500) otomatis turun ke berikutnya. Format: JSON array <code>[{"provider":"groq","model":"..."}]</code>. Nama provider harus ada di provider-config Worker; key provider diatur sebagai secret, bukan di sini.</p>' +
      ["main", "code", "deep"].map(function (profile) {
        const label = profile === "main" ? "Chat Utama" : profile === "code" ? "Coding (/code)" : "DEEP-AI";
        return (
          '<label class="field"><span>Route ' + label + '</span>' +
          '<textarea id="route' + profile + '" rows="6" spellcheck="false">' +
          A.esc(JSON.stringify(src.routing[profile] || DEFAULT_ROUTES[profile], null, 1)) +
          "</textarea></label>"
        );
      }).join("") +
      '<button class="btn primary" data-owner-act="save-routing">Simpan Routing &amp; Limits</button>' +
      '<p class="fine" style="margin-top:6px">Tersimpan ke tabel app_settings — Worker memakainya realtime (cache 60 detik), tanpa deploy ulang.</p></div>' +
      '<div class="card"><h3>Rate Limit (RPM/RPD/Timeout)</h3>' +
      '<div class="form-row">' +
      limitFields.map(function (f) {
        return (
          '<label>' + f[1] + '<input id="limit_' + f[0] + '" type="number" min="1" value="' +
          A.esc(String((src.limits[f[0]] !== undefined ? src.limits[f[0]] : DEFAULT_LIMITS[f[0]]))) +
          '" title="env fallback: ' + f[2] + '" /></label>'
        );
      }).join("") +
      "</div>" +
      '<p class="fine" style="margin-top:8px">Kuota token harian & per-kirim per member tetap dikelola di tab "Harga & Token" (tabel memberships). Owner selalu unlimited.</p></div>'
    );
  }

  function paneSkills() {
    const skills = A.state.owner.skills || [];
    return (
      '<div class="card"><div class="section-head"><span>Skills ASYAAI</span><span class="badge">' +
      skills.length +
      '</span><button class="mini-btn" data-owner-act="skills-refresh" title="Segarkan">' +
      A.icon("refresh") +
      "</button></div>" +
      '<p class="fine" style="margin-bottom:10px">Tambah skill baru tanpa coding — tersimpan di Worker (tabel skills) dan langsung muncul di daftar tool.</p>' +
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
    const list = licenseRowsForDisplay();
    return (
      '<div class="card"><div class="section-head"><span>Generate License Key</span></div>' +
      '<div class="form-row">' +
      '<label>Paket<select id="licTier"><option>PRO</option><option>VIP</option><option>DEEP-AI</option></select></label>' +
      '<label>Jumlah<input type="number" id="licCount" value="1" min="1" max="20" /></label>' +
      '<label>Prefix<input id="licPrefix" value="ASYAAI" /></label>' +
      "</div>" +
      '<p class="fine" style="margin-bottom:8px">Key OWNER tidak dapat dibuat lewat license key — role owner hanya lewat akun terverifikasi di Worker.</p>' +
      '<button class="btn primary" data-owner-act="gen-license">Generate</button></div>' +
      '<div class="card"><div class="section-head"><span>Daftar Key (server, termask)</span><span class="badge">' +
      list.length +
      '</span><button class="mini-btn" data-owner-act="license-refresh" title="Segarkan">' +
      A.icon("refresh") +
      "</button></div>" +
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
      '<p class="fine" style="margin-top:8px">Di produksi, daftar ini berasal dari database ASYAAI (RLS: user hanya lihat dirinya).</p></div>'
    );
  }

  function panePayments() {
    const list = paymentsCache || A.state.owner.payments || [];
    return (
      '<div class="card"><div class="section-head"><span>Pembayaran</span><span class="badge">' +
      list.length +
      '</span><button class="mini-btn" data-owner-act="payments-refresh" title="Segarkan">' +
      A.icon("refresh") +
      "</button></div>" +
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

  function paneByok() {
    return (
      '<div class="card"><div class="section-head"><span>BYOK User (metadata & log aktif)</span></div>' +
      '<p class="fine" style="margin-bottom:8px">Owner melihat siapa memakai provider/model apa. Plaintext key tidak pernah tersimpan di server — hanya blob tersegel milik user masing-masing.</p>' +
      '<div id="byokOverview" class="log-list"><p class="fine">Memuat…</p></div></div>'
    );
  }

  async function loadByokPane() {
    const box = el("byokOverview");
    if (!box) return;
    try {
      const data = await A.api.adminByok();
      const creds = data.credentials || [];
      const recent = data.recent || [];
      box.innerHTML =
        (creds.length
          ? creds
              .map(function (c) {
                return (
                  '<div class="log-row"><span class="lt">' + A.esc(c.mode || "") + '</span><span>' +
                  A.esc((c.nama || "-") + " • " + (c.email || "-") + " • " + c.provider + " → " + c.model) +
                  "</span><time>" + A.clock(c.updatedAt) + "</time></div>"
                );
              })
              .join("")
          : '<p class="fine">Belum ada user yang menyimpan BYOK.</p>') +
        '<div class="section-head" style="margin-top:10px"><span>Log pemakaian terakhir</span><span class="badge">' +
        recent.length + "</span></div>" +
        (recent.length
          ? recent
              .slice(0, 30)
              .map(function (r) {
                return (
                  '<div class="log-row"><time>' + A.clock(r.created_at) + '</time><span class="lt">' +
                  A.esc((r.provider || "-") + " • " + (r.status || "ok")) + "</span><span>" +
                  A.esc(r.model_yang_dipakai || "-") + " • " + A.esc(r.fitur_yang_dipakai || "-") +
                  "</span></div>"
                );
              })
              .join("")
          : '<p class="fine">Belum ada pemakaian.</p>');
    } catch (error) {
      box.innerHTML = '<p class="fine">Gagal memuat: ' + A.esc(error.message || "kesalahan") + "</p>";
    }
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
        ["admin", "Situs BSD-SYBER"],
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
      '<label class="field"><span>Payload QRIS</span><input id="payQris" value="' +
      A.esc(p.qris) +
      '" /></label>' +
      '<label class="field"><span>Rekening transfer — payment_bca</span><input id="payBca" placeholder="BCA 1234567890" value="' +
      A.esc(A.state.owner.payment_bca || "") +
      '" /></label>' +
      '<label class="field"><span>Payload QRIS akun — payment_qris</span><input id="payQrisSetting" placeholder="QRIS-ASYAAI-..." value="' +
      A.esc(A.state.owner.payment_qris || "") +
      '" /></label>' +
      '<p class="fine" style="margin-bottom:8px">payment_bca &amp; payment_qris dibaca modal pembayaran user dari GET /settings (fallback nilai lama bila kosong).</p>' +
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
        if (!s) return;
        s.active = !s.active;
        S().save();
        if (A.state.api.endpoint && A.api.saveSkill) {
          A.api.saveSkill(s)
            .then(function () {
              A.toast("Skill " + (s.active ? "diaktifkan" : "dinonaktifkan") + " di server", "good", 2600);
            })
            .catch(function (error) {
              A.toast("Sinkron skill gagal: " + (error.message || "error"), "warn", 5000);
            });
        }
        render();
        if (A.app.renderTools) A.app.renderTools();
      });
    });
    pane.querySelectorAll("[data-skill-del]").forEach(function (b) {
      b.addEventListener("click", function () {
        const s = A.state.owner.skills.find(function (x) {
          return x.id === b.dataset.skillDel;
        });
        const nama = s ? s.name || s.id : b.dataset.skillDel;
        const applyLocal = function () {
          A.state.owner.skills = A.state.owner.skills.filter(function (x) {
            return x.id !== b.dataset.skillDel;
          });
          S().save();
          render();
          if (A.app.renderTools) A.app.renderTools();
          A.toast("Skill dihapus", "good");
        };
        if (A.state.api.endpoint && A.api.deleteSkill) {
          A.api.deleteSkill(nama)
            .then(applyLocal)
            .catch(function (error) {
              A.toast("Hapus skill di server gagal: " + (error.message || "error"), "bad", 5000);
            });
        } else applyLocal();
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
        reviewPaymentServer(b.dataset.payOk, true);
      });
    });
    pane.querySelectorAll("[data-pay-no]").forEach(function (b) {
      b.addEventListener("click", function () {
        reviewPaymentServer(b.dataset.payNo, false);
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
      case "gateway-refresh":
      case "gateway-provider-add":
      case "gateway-provider-toggle":
      case "gateway-provider-save":
      case "gateway-model-add":
      case "gateway-model-toggle":
      case "gateway-key-add":
      case "gateway-key-revoke":
      case "gateway-byok-toggle":
      case "gateway-user-status":
      case "gateway-log-filter":
      case "gateway-copy-key":
        gatewayAction(act, b);
        break;
      case "go-chat":
        A.app.go("chat");
        break;
      case "skills-refresh":
        loadSkillsPane(true);
        A.toast("Memuat skill dari server", "info", 2000);
        break;
      case "payments-refresh":
        loadPaymentsPane(true);
        A.toast("Memuat pembayaran dari server", "info", 2000);
        break;
      case "license-refresh":
        loadLicensesPane(true);
        A.toast("Memuat license dari server", "info", 2000);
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
        const tiersPayload = {};
        A.TIER_ORDER.forEach(function (id) {
          const t = A.state.owner.tiers[id];
          if (t) tiersPayload[id] = { price: t.price, daily: t.daily, perSend: t.perSend, images: t.images };
        });
        pushServerSettings({ tiers: tiersPayload });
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
        pushServerSettings({ models: Object.assign({}, A.state.owner.models), temperature: A.state.owner.temperature });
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
        fetch(ep + "/config", { signal: ctrl.signal })
          .then(function (r) {
            return r.json().catch(function () {
              return {};
            }).then(function (data) {
              if (!r.ok) throw new Error(data.message || data.error || ("HTTP " + r.status));
              return data;
            });
          })
          .then(function (d) {
            const list = function (routes) {
              return (routes || []).map(function (route) { return route.provider + "/" + route.model; }).join(", ") || "tidak ada";
            };
            if (out) out.textContent = "OK • ASYAAI: " + list(d.routing && d.routing.main) + " • DEEP-AI: " + list(d.routing && d.routing.deep);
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
        pushServerSettings({ prompts: Object.assign({}, A.state.owner.prompts) });
        A.toast("Prompt disimpan", "good");
        break;
      }
      case "save-routing": {
        const patch = { routing: {}, limits: {} };
        let bad = "";
        for (const profile of ["main", "code", "deep"]) {
          try {
            const parsed = JSON.parse(el("route" + profile).value);
            if (!Array.isArray(parsed) || !parsed.length) throw new Error("kosong");
            for (const r of parsed) {
              if (!r || typeof r.provider !== "string" || typeof r.model !== "string" || !r.provider.trim() || !r.model.trim()) {
                throw new Error("entri {provider, model}");
              }
            }
            patch.routing[profile] = parsed;
          } catch (error) {
            bad = "Route " + profile + ": " + (error.message || "JSON tidak valid");
            break;
          }
        }
        if (bad) { A.toast(bad, "bad", 5000); break; }
        for (const key of ["chatRpm", "authRpm", "guestRpm", "guestRpd", "imageRpm", "voiceRpm", "gatewayRpm", "gatewayRpd", "timeoutMs"]) {
          const n = Number(el("limit_" + key).value);
          patch.limits[key] = Number.isFinite(n) && n > 0 ? n : DEFAULT_LIMITS[key];
        }
        st.ownerLog("routing", "Update autoroute & rate limit");
        pushServerSettings(patch);
        A.toast("Routing & limits disimpan", "good");
        break;
      }
      case "add-skill": {
        const name = (el("skillName").value || "").trim();
        if (!name) {
          A.toast("Nama skill wajib", "bad");
          return;
        }
        const skill = {
          id: A.uid("skill"),
          name: name,
          desc: (el("skillDesc").value || "").trim(),
          prompt: (el("skillPrompt").value || "").trim(),
          icon: (el("skillIcon").value || "wand").trim(),
          tier: el("skillTier").value,
          active: true,
          createdAt: new Date().toISOString(),
        };
        if (A.state.api.endpoint && A.api.saveSkill) {
          A.api.saveSkill(skill)
            .then(function () {
              st.ownerLog("skill", "Tambah skill " + name + " (server)");
              loadSkillsPane(true);
              if (A.app.renderTools) A.app.renderTools();
              A.toast("Skill ditambahkan di server", "good");
            })
            .catch(function (error) {
              A.toast("Simpan skill gagal: " + (error.message || "error"), "bad", 6000);
            });
          break;
        }
        A.state.owner.skills.push(skill);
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
        // Persist ke license_keys lewat Worker. Key lokal tidak pernah bisa
        // diaktivasi karena /license/activate membaca tabel, bukan state browser.
        if (A.state.api.endpoint && A.state.api.ownerToken && A.api.generateLicenses) {
          A.api.generateLicenses({ tier: tier, count: count, prefix: prefix })
            .then(function (data) {
              st.ownerLog("license", "Generate " + count + " key " + tier + " (server)");
              loadLicensesPane(true);
              render();
              A.modal({
                title: "Key dibuat di server",
                sub: (data.keys || []).length + " key tersimpan di tabel license_keys.",
                body: '<pre class="mini-code">' + (data.keys || []).join("\n") + "</pre>",
                actions: [{ label: "Tutup", kind: "primary" }],
              });
            })
            .catch(function (error) {
              A.toast(error.message || "Generate key di server gagal.", "bad", 6000);
            });
          break;
        }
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
        const deepMsg = el("maintMsgDeep");
        if (deepMsg)
          A.state.owner.maintenance.messageDeep =
            deepMsg.value || A.state.owner.maintenance.messageDeep;
        st.saveNow();
        st.ownerLog("maintenance", "Simpan maintenance");
        pushServerSettings({ maintenance: Object.assign({}, A.state.owner.maintenance) });
        A.toast("Maintenance disimpan", "good");
        break;
      }
      case "save-pay": {
        const p = A.state.owner.pay;
        p.lynkUrl = el("payLynk").value;
        p.qris = el("payQris").value;
        const bcaInput = el("payBca");
        const qrisInput = el("payQrisSetting");
        if (bcaInput) A.state.owner.payment_bca = bcaInput.value.trim();
        if (qrisInput) A.state.owner.payment_qris = qrisInput.value.trim();
        st.saveNow();
        st.ownerLog("payment", "Update setting pembayaran");
        const payPatch = { pay: Object.assign({}, p) };
        if (bcaInput) payPatch.payment_bca = A.state.owner.payment_bca;
        if (qrisInput) payPatch.payment_qris = A.state.owner.payment_qris;
        pushServerSettings(payPatch);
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
