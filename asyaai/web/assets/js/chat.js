/* ASYAAI — chat engine, composer, slash commands, streaming */
(function () {
  const A = (window.A = window.A || {});
  const S = function () { return A.store; };

  let pending = [];           // attachments
  let streaming = null;       // { ctrl, chat, msg, el }
  let slashSel = 0;
  let slashOpen = false;
  let selectedAgent = 'asyaai';
  let selectedModel = 'auto';

  const $ = function (id) { return document.getElementById(id); };

  function mode() { return A.state.mode === 'deep' ? 'deep' : 'main'; }
  function chats() { return A.state.chats[mode()]; }

  function activeChat() {
    const id = A.state.active[mode()];
    return chats().find(function (c) { return c.id === id; }) || null;
  }

  function newChat(silent) {
    if (streaming) stopStream();
    const c = { id: A.uid('chat'), title: 'Chat baru', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), messages: [] };
    chats().unshift(c);
    A.state.active[mode()] = c.id;
    S().save();
    renderHistory();
    renderMessages();
    if (A.account && A.account.applyWelcome) A.account.applyWelcome();
    if (A.account && A.account.render) A.account.render();
    if (!silent) $('chatInput') && $('chatInput').focus();
    return c;
  }

  function ensureChat() {
    return activeChat() || newChat(true);
  }

  /* ---------------- Rendering ---------------- */
  function renderHistory() {
    renderHistoryList($('historyList'), mode());
    renderHistoryList($('chatPanelHistory'), mode());
  }

  function renderHistoryList(wrap, listMode) {
    if (!wrap) return;
    const list = A.state.chats[listMode] || [];
    const activeId = A.state.active[listMode];
    if (!list.length) {
      wrap.innerHTML = '<p class="history-empty">Belum ada chat di mode ini.</p>';
      return;
    }
    wrap.innerHTML = list.map(function (c) {
      return '<button type="button" class="history-item ' + (c.id === activeId ? 'is-active' : '') + '" data-chat="' + A.esc(c.id) + '" data-chat-mode="' + listMode + '">' +
        '<span class="ico">' + A.icon(listMode === 'deep' ? 'terminal' : 'chat') + '</span>' +
        '<span class="t">' + A.esc(c.title) + '</span>' +
        '<span class="del mini-btn" data-chat-del="' + A.esc(c.id) + '" data-chat-mode="' + listMode + '" aria-label="Hapus chat">' + A.icon('trash') + '</span>' +
        '</button>';
    }).join('');
    wrap.querySelectorAll('[data-chat]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        if (e.target.closest('[data-chat-del]')) return;
        openChat(b.dataset.chatMode, b.dataset.chat);
      });
    });
    wrap.querySelectorAll('[data-chat-del]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        const chatMode = b.dataset.chatMode;
        const id = b.dataset.chatDel;
        if (streaming && streaming.chat.id === id) stopStream();
        A.state.chats[chatMode] = (A.state.chats[chatMode] || []).filter(function (c) { return c.id !== id; });
        if (A.state.active[chatMode] === id) A.state.active[chatMode] = (A.state.chats[chatMode][0] || {}).id || null;
        S().save(); renderHistory(); renderMessages();
        if (A.account && A.account.render) A.account.render();
      });
    });
  }

  function openChat(chatMode, id) {
    const nextMode = chatMode === 'deep' ? 'deep' : 'main';
    if (nextMode === 'deep' && !S().canDeep()) {
      A.toast('DEEP-AI terkunci. Aktifkan paket untuk membuka riwayat ini.', 'warn');
      return;
    }
    if (streaming && streaming.chat.id !== id) stopStream();
    if (A.app && A.app.setMode && !A.app.setMode(nextMode)) return;
    A.state.active[nextMode] = id;
    S().save();
    if (A.app && A.app.go) A.app.go('chat', { keepMode: true });
    else { renderHistory(); renderMessages(); }
    renderHistory();
    renderMessages();
  }

  function renderMessages() {
    const box = $('messages');
    const empty = $('emptyState');
    if (!box) return;
    const chat = activeChat();
    const msgs = chat ? chat.messages : [];
    if (empty) empty.hidden = msgs.length > 0;
    if (msgs.length === 0 && A.account && A.account.applyWelcome) A.account.applyWelcome();
    box.innerHTML = msgs.map(function (m) { return msgHTML(m, chat); }).join('');
    bindMessageActions(box, chat);
    scrollBottom(true);
    updateHints();
  }

  function msgHTML(m, chat) {
    const isUser = m.role === 'user';
    const isDeep = m.mode === 'deep';
    const av = isUser ? (A.state.user ? (A.state.user.name || 'U')[0].toUpperCase() : 'G') : (isDeep ? 'D' : 'A');
    const name = isUser ? (A.state.user ? A.state.user.name : 'Guest') : (isDeep ? 'ASYAAI DEEP-AI' : 'ASYAAI');
    const shown = isUser ? (m.display || m.content) : m.content;
    const text = isUser
      ? (m.editing
        ? '<div class="msg-edit-box"><textarea data-edit-input="' + A.esc(m.id) + '" rows="3">' + A.esc(shown) + '</textarea><div class="msg-edit-actions"><button type="button" class="btn sm primary" data-edit-save="' + A.esc(m.id) + '">Simpan & kirim ulang</button><button type="button" class="btn sm" data-edit-cancel="' + A.esc(m.id) + '">Batal</button></div></div>'
        : '<div class="msg-text">' + A.esc(shown) + '</div>')
      : '<div class="msg-text md">' + A.md(m.content) + '</div>'; 
    const follow = (!isUser && m.followups && m.followups.length)
      ? '<div class="followups">' + m.followups.map(function (t) {
        return '<button type="button" data-followup="' + A.esc(t) + '">' + A.esc(t) + ' →</button>';
      }).join('') + '</div>' : '';
    const atts = (m.attachments && m.attachments.length)
      ? '<div class="tag-line" style="margin-top:6px">' + m.attachments.map(function (a) {
        return '<span class="attach-pill">' + A.icon('file') + A.esc(a.name) + '</span>';
      }).join('') + '</div>' : '';
    const img = m.image
      ? '<div class="media-result">' +
        '<button type="button" class="media-preview-button" data-msg-preview="' + A.esc(m.id) + '" aria-label="Perbesar hasil gambar">' +
        '<img src="' + A.esc(m.image) + '" alt="Hasil gambar ASYAAI" loading="lazy" /></button>' +
        '<div class="media-result-actions"><button type="button" data-msg-download="' + A.esc(m.id) + '">' + A.icon('download') + '<span>Unduh gambar</span></button></div>' +
        '</div>'
      : '';
    return '<div class="msg ' + (isUser ? 'user' : 'assistant') + (isDeep ? ' deepep' : '') + '" data-mid="' + m.id + '">' +
      '<div class="msg-avatar">' + A.esc(av) + '</div>' +
      '<div class="msg-body">' +
      '<div class="msg-head"><strong>' + A.esc(name) + '</strong>' +
      (isDeep ? '<span class="tag">ISOLATED</span>' : '') +
      '<time>' + A.clock(m.ts) + '</time>' +
      (m.demo ? '<span class="tag" style="background:color-mix(in srgb,var(--warn) 16%,transparent);color:var(--warn)">DEMO</span>' : '') +
      '</div>' +
      text + img + atts + follow +
      (isUser
        ? (!m.editing ? '<div class="msg-actions"><button type="button" data-edit="' + A.esc(m.id) + '">' + A.icon('edit') + 'Edit</button></div>' : '')
        : '<div class="msg-actions">' +
          '<button data-copy-msg="' + A.esc(m.id) + '">' + A.icon('copy') + 'Copy</button>' +
          '<button data-speak-msg="' + A.esc(m.id) + '">' + A.icon('volume') + 'Baca</button>' +
          (m.role === 'assistant' ? '<button data-regen="' + A.esc(m.id) + '">' + A.icon('refresh') + 'Ulangi</button>' : '') +
          '</div>') + 
      '</div></div>';
  }

  async function shareContent(text, title) {
    if (!navigator.share) {
      A.copy(text);
      return;
    }
    try {
      await navigator.share({ title: title, text: text });
      A.toast('Konten dibagikan', 'good');
    } catch (error) {
      if (error.name !== 'AbortError') A.toast('Konten tidak dapat dibagikan.', 'bad');
    }
  }

  function tableText(table) {
    return Array.from(table.rows).map(function (row) {
      return Array.from(row.cells).map(function (cell) {
        return cell.textContent.trim().replace(/\s+/g, ' ');
      }).join('\t');
    }).join('\n');
  }

  function makeStaticHtmlPreview(source) {
    const parsed = new DOMParser().parseFromString(source, 'text/html');
    parsed.querySelectorAll('script, iframe, object, embed, link, base, meta[http-equiv]').forEach(function (node) {
      node.remove();
    });
    parsed.querySelectorAll('*').forEach(function (node) {
      Array.from(node.attributes).forEach(function (attr) {
        if (/^on/i.test(attr.name) || /^(?:href|src|action|formaction|xlink:href)$/i.test(attr.name) && /^\s*javascript:/i.test(attr.value)) {
          node.removeAttribute(attr.name);
        }
      });
    });
    const policy = parsed.createElement('meta');
    policy.httpEquiv = 'Content-Security-Policy';
    policy.content = "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; media-src data: blob:; script-src 'none'; connect-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'";
    parsed.head.insertBefore(policy, parsed.head.firstChild);
    return '<!doctype html>' + parsed.documentElement.outerHTML;
  }

  function bindMessageActions(box, chat) {
    if (!chat) return;
    const find = function (id) { return chat.messages.find(function (m) { return m.id === id; }); };
    box.querySelectorAll('[data-edit]').forEach(function (b) {
      b.addEventListener('click', function () {
        const m = find(b.dataset.edit);
        if (!m) return;
        m.editing = true; renderMessages();
        const input = box.querySelector('[data-edit-input="' + m.id + '"]');
        if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
      });
    });
    box.querySelectorAll('[data-edit-cancel]').forEach(function (b) {
      b.addEventListener('click', function () {
        const m = find(b.dataset.editCancel);
        if (m) { delete m.editing; renderMessages(); }
      });
    });
    box.querySelectorAll('[data-edit-save]').forEach(function (b) {
      b.addEventListener('click', function () {
        const m = find(b.dataset.editSave);
        const input = box.querySelector('[data-edit-input="' + b.dataset.editSave + '"]');
        const updated = input ? input.value.trim() : '';
        if (!m || !updated) { A.toast('Pesan tidak boleh kosong.', 'warn'); return; }
        const idx = chat.messages.findIndex(function (item) { return item.id === m.id; });
        chat.messages.splice(idx);
        m.content = updated; m.display = updated; m.ts = new Date().toISOString(); delete m.editing;
        chat.messages.push(m);
        S().saveNow(); renderMessages(); renderHistory();
        runCompletion(updated, chat, m.attachments || []);
      });
    });
    box.querySelectorAll('[data-copy-msg]').forEach(function (b) {
      b.addEventListener('click', function () {
        const m = find(b.dataset.copyMsg);
        if (m) A.copy(m.content);
      });
    });
    box.querySelectorAll('[data-copy-code]').forEach(function (b) {
      b.addEventListener('click', function () {
        const code = b.closest('.code-block').querySelector('pre code');
        if (code) A.copy(code.textContent);
      });
    });
    box.querySelectorAll('[data-share-code]').forEach(function (b) {
      b.addEventListener('click', function () {
        const code = b.closest('.code-block').querySelector('pre code');
        if (code) shareContent(code.textContent, 'Kode ASYAAI');
      });
    });
    box.querySelectorAll('[data-preview-html]').forEach(function (b) {
      b.addEventListener('click', function () {
        const block = b.closest('.code-block');
        const code = block && block.querySelector('pre code');
        if (!block || !code) return;
        let frame = block.querySelector('.html-preview-frame');
        if (frame) {
          frame.hidden = !frame.hidden;
        } else {
          frame = document.createElement('iframe');
          frame.className = 'html-preview-frame';
          frame.setAttribute('sandbox', '');
          frame.setAttribute('referrerpolicy', 'no-referrer');
          frame.title = 'Pratinjau HTML statis (JavaScript dinonaktifkan)';
          frame.srcdoc = makeStaticHtmlPreview(code.textContent);
          block.appendChild(frame);
        }
        b.setAttribute('aria-expanded', frame.hidden ? 'false' : 'true');
        const label = b.querySelector('span');
        if (label) label.textContent = frame.hidden ? 'Preview' : 'Tutup preview';
      });
    });
    box.querySelectorAll('[data-msg-preview]').forEach(function (b) {
      b.addEventListener('click', function () {
        const m = find(b.dataset.msgPreview);
        if (m && A.image) A.image.preview(m.image, 'Hasil gambar ASYAAI');
      });
    });
    box.querySelectorAll('[data-msg-download]').forEach(function (b) {
      b.addEventListener('click', function () {
        const m = find(b.dataset.msgDownload);
        if (m && A.image) A.image.download(m.image, 'asyaai-hasil');
      });
    });
    box.querySelectorAll('[data-copy-table]').forEach(function (b) {
      b.addEventListener('click', function () {
        const table = b.closest('.markdown-table-wrap').querySelector('table');
        if (table) A.copy(tableText(table));
      });
    });
    box.querySelectorAll('[data-share-table]').forEach(function (b) {
      b.addEventListener('click', function () {
        const table = b.closest('.markdown-table-wrap').querySelector('table');
        if (table) shareContent(tableText(table), 'Tabel ASYAAI');
      });
    });
    box.querySelectorAll('[data-speak-msg]').forEach(function (b) {
      b.addEventListener('click', function () {
        const m = find(b.dataset.speakMsg);
        if (m) A.speak(m.content);
      });
    });
    box.querySelectorAll('[data-regen]').forEach(function (b) {
      b.addEventListener('click', function () {
        const idx = chat.messages.findIndex(function (m) { return m.id === b.dataset.regen; });
        if (idx < 0) return;
        const prevUser = chat.messages.slice(0, idx).reverse().find(function (m) { return m.role === 'user'; });
        chat.messages.splice(idx, 1);
        S().save();
        renderMessages();
        if (prevUser) runCompletion(prevUser.content, chat, prevUser.attachments);
      });
    });
    box.querySelectorAll('[data-followup]').forEach(function (b) {
      b.addEventListener('click', function () {
        const inp = $('chatInput');
        if (inp) { inp.value = b.dataset.followup; autoGrow(); inp.focus(); }
      });
    });
  }

  function renderAgents() {
    const wrap = $('agentList');
    const select = $('modelSelect');
    if (wrap) {
      const deepOnly = S().membershipId() === 'DEEP-AI' && S().canDeep();
      const agents = deepOnly
        ? [{ id: 'deep', label: 'DEEP-AI', description: 'Sesi / lab terisolasi' }]
        : (A.state.owner.agents || A.AGENTS || []).filter(function (agent) { return agent.active !== false; });
      if (!deepOnly && S().canDeep()) agents.push({ id: 'deep', label: 'DEEP-AI', description: 'Mode terisolasi' });
      if (deepOnly) selectedAgent = 'deep';
      wrap.innerHTML = agents.map(function (agent) {
        return '<button type="button" class="agent-chip ' + (selectedAgent === agent.id ? 'is-active' : '') + '" data-agent="' + agent.id + '" aria-pressed="' + (selectedAgent === agent.id) + '" title="' + A.esc(agent.description) + '">' + A.esc(agent.label) + '</button>';
      }).join('');
      wrap.querySelectorAll('[data-agent]').forEach(function (button) {
        button.addEventListener('click', function () {
          const agentId = button.dataset.agent;
          if (agentId === 'deep') {
            if (!A.app.setMode('deep')) return;
            selectedAgent = 'deep';
          } else {
            selectedAgent = agentId;
            if (mode() === 'deep') A.app.setMode('main');
          }
          renderAgents();
        });
      });
    }
    if (select) {
      const modelMap = A.state.owner.models || {};
      const tierKey = mode() === 'deep' ? 'DEEP-AI' : S().modeTierId('main');
      const current = modelMap[tierKey] || '';
      if (selectedModel !== 'auto' && selectedModel !== current) selectedModel = 'auto';
      const choices = [['auto', 'ASYAAI Auto (tier)']];
      if (current) choices.push([current, current]);
      select.innerHTML = choices.map(function (item) {
        return '<option value="' + A.esc(item[0]) + '">' + A.esc(item[1]) + '</option>';
      }).join('');
      select.value = selectedModel === current ? current : 'auto';
      select.onchange = function () { selectedModel = select.value; };
    }
  }

  function toggleChatPanel(force) {
    const panel = $('chatHistoryPanel');
    const scrim = document.querySelector('.chat-panel-scrim');
    const button = document.querySelector('.split-toggle');
    if (!panel) return;
    const open = typeof force === 'boolean' ? force : !document.body.classList.contains('chat-panel-open');
    document.body.classList.toggle('chat-panel-open', open);
    panel.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (scrim) scrim.hidden = !open;
    if (button) button.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function scrollBottom(force) {
    const sc = $('chatScroll');
    if (!sc) return;
    const near = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 220;
    if (force || near) sc.scrollTop = sc.scrollHeight;
  }

  function updateHints() {
    const tier = S().modeTierId(mode());
    const h = $('composerHint');
    if (h) {
      h.textContent = (mode() === 'deep' ? 'DEEP-AI • ISOLATED • ' : 'ASYAAI • Mode Utama • ') + (S().isOwner() ? 'OWNER' : tier);
    }
    renderAgents();
    const l = $('limitHint');
    if (l) {
      const pct = S().usagePct(mode());
      if (S().isUnlimited()) l.textContent = '';
      else if (pct >= 100) l.textContent = 'Limit habis — reset 00.00 WIB';
      else if (pct >= 80) l.textContent = 'Limit hampir habis';
      else l.textContent = '';
    }
    const warn = $('usageWarn');
    if (warn) {
      const pct = Math.max(S().usagePct('main'), S().canDeep() ? S().usagePct('deep') : 0);
      warn.hidden = !(pct >= 80 && !S().isUnlimited());
    }
  }

  /* ---------------- Composer ---------------- */
  function autoGrow() {
    const t = $('chatInput');
    if (!t) return;
    t.style.height = 'auto';
    t.style.height = Math.min(168, t.scrollHeight) + 'px';
  }

  function buildContext(history, limit) {
    const out = [];
    let budget = limit || 12;
    for (let i = history.length - 1; i >= 0 && out.length < 16; i--) {
      const m = history[i];
      if (!m.content) continue;
      if (budget <= 0) break;
      out.unshift({ role: m.role, content: m.content });
      budget -= Math.max(1, Math.ceil(m.content.length / 500));
    }
    return out;
  }

  async function send() {
    const input = $('chatInput');
    if (!input) return;
    if (streaming) { stopStream(); return; }
    const raw = input.value.trim();
    if (!raw && !pending.length) return;
    if (selectedAgent === 'deep' && mode() !== 'deep') { A.app.setMode('deep'); return; }

    // slash: /deep
    if (/^\/deep\b/i.test(raw)) {
      input.value = ''; autoGrow();
      A.app.setMode('deep');
      return;
    }
    if (/^\/lanjut\b/i.test(raw)) {
      // handled as normal message (demo answers with suggestions)
    }

    const atts = pending.slice();
    const text = composeWithAttachments(raw, atts);
    pending = [];
    renderAttachments();

    const chat = ensureChat();
    const userMsg = {
      id: A.uid('m'), role: 'user', content: text, display: raw, ts: new Date().toISOString(),
      attachments: atts.map(function (a) { return { name: a.name, type: a.type, size: a.size }; }),
      mode: mode(), agent: selectedAgent, model: selectedModel
    };
    chat.updatedAt = userMsg.ts;
    chat.agent = selectedAgent; chat.model = selectedModel;
    chat.messages.push(userMsg);
    if (chat.title === 'Chat baru') chat.title = (raw || atts[0] && atts[0].name || 'Chat').slice(0, 46);
    input.value = ''; autoGrow();
    renderMessages(); renderHistory();
    S().log('chat', 'send', raw.slice(0, 60));

    // /image special path
    if (/^\/image\b/i.test(raw)) {
      await runImage(raw, chat);
      return;
    }

    // pre-checks
    const est = A.estimateTokens(text) + 200;
    const g = S().guard(mode(), est);
    if (!g.ok) { handleGuard(g); return; }

    runCompletion(text, chat, atts);
  }

  function composeWithAttachments(text, atts) {
    if (!atts.length) return text;
    const parts = atts.map(function (a) {
      if (a.text) return '\n\n--- Lampiran: ' + a.name + ' ---\n' + a.text.slice(0, 4000);
      return '\n\n[Lampiran: ' + a.name + ' (' + a.type + ', ' + Math.round(a.size / 1024) + ' KB)]';
    }).join('');
    return (text || 'Analisis lampiran berikut.') + parts;
  }

  async function runCompletion(userText, chat, atts) {
    const ctrl = new AbortController();
    const requestMode = mode();
    const requestAgent = selectedAgent;
    const requestModel = selectedModel;
    const msg = {
      id: A.uid('m'), role: 'assistant', content: '', ts: new Date().toISOString(),
      mode: requestMode, agent: requestAgent, model: requestModel, demo: !A.api.hasEndpoint(requestAgent)
    };
    chat.messages.push(msg);
    S().save();

    // skeleton
    const box = $('messages');
    const wrap = document.createElement('div');
    wrap.className = 'msg assistant' + (mode() === 'deep' ? ' deepep' : '');
    wrap.dataset.mid = msg.id;
    wrap.innerHTML =
      '<div class="msg-avatar">' + (mode() === 'deep' ? 'D' : 'A') + '</div>' +
      '<div class="msg-body"><div class="msg-head"><strong>' + (mode() === 'deep' ? 'ASYAAI DEEP-AI' : 'ASYAAI') + '</strong>' +
      (mode() === 'deep' ? '<span class="tag">ISOLATED</span>' : '') +
      '<time>' + A.clock(msg.ts) + '</time></div>' +
      '<div class="msg-text md"><span class="typing"><i></i><i></i><i></i></span></div></div>';
    if (box) { box.appendChild(wrap); scrollBottom(true); }

    const sendBtn = $('sendBtn');
    if (sendBtn) { sendBtn.classList.add('is-stop'); sendBtn.innerHTML = A.icon('stop'); sendBtn.setAttribute('aria-label', 'Stop'); }
    streaming = { ctrl: ctrl, chat: chat, msg: msg, el: wrap };
    A.mascot.react('thinking');
    if (A.state.prefs.sfx) A.app.sfx('send');

    let textEl = wrap.querySelector('.msg-text');
    let raf = null;
    const paint = function () {
      if (!textEl || !textEl.isConnected || raf) return;
      raf = requestAnimationFrame(function () {
        raf = null;
        textEl.innerHTML = A.md(msg.content) || '<span class="typing"><i></i><i></i><i></i></span>';
        scrollBottom(false);
      });
    };

    const history = buildContext(chat.messages.slice(0, -1), 14);
    let full = '';
    try {
      full = await A.api.chat({
        messages: history,
        mode: requestMode,
        agent: requestAgent,
        model: requestModel,
        signal: ctrl.signal,
        onMeta: function (meta) { if (meta && meta.reason === 'worker-error') msg.demo = true; },
        onDelta: function (d) { msg.content += d; paint(); }
      });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        msg.content = msg.content || '_Dihentikan._';
      } else if (err && err.userMessage) {
        msg.content = '> ' + err.userMessage + '\n\nCek **Akun → Usage** atau **Membership** untuk lanjut.';
        A.toast(err.userMessage, 'bad', 5200);
      } else {
        console.error(err);
        msg.content = msg.content || 'Maaf, terjadi kendala koneksi. Coba kirim ulang.';
      }
    }

    // finalize
    if (!msg.content) msg.content = full || 'Tidak ada respons. Coba lagi.';
    msg.content = msg.content.replace(/\n{3,}/g, '\n\n');
    msg.ts = new Date().toISOString();
    wrap.outerHTML = msgHTML(msg, chat);
    textEl = null;
    const fresh = document.querySelector('[data-mid="' + msg.id + '"]');
    if (fresh) bindMessageActions(fresh, chat);

    // usage
    const tin = A.estimateTokens(userText) + 120;
    const tout = A.estimateTokens(msg.content);
    S().addUsage(requestMode, tin, tout);
    S().log('chat', 'response', 'in=' + tin + ' out=' + tout + ' mode=' + requestMode);
    chat.updatedAt = msg.ts;

    // followups for heavy answers
    if (/^\/code|^\/steam|^\/plan|^\/tutorial|^\/deep|```/.test(userText) || msg.content.length > 900) {
      addFollowups(msg, chat);
    }

    S().saveNow();
    streaming = null;
    if (sendBtn) { sendBtn.classList.remove('is-stop'); sendBtn.innerHTML = A.icon('send'); sendBtn.setAttribute('aria-label', 'Kirim'); }
    updateHints();
    A.mascot.react('happy', 1600);
    if (A.state.prefs.sfx) A.app.sfx('done');
    if (A.state.prefs.voiceAuto) A.speak(msg.content);
    scrollBottom(true);
    checkLimitAfter();
  }

  function addFollowups(msg, chat) {
    const base = (chat.messages.slice().reverse().find(function (m) { return m.role === 'user'; }) || {}).content || 'topik ini';
    const ideas = mode() === 'deep'
      ? ['Buat checklist hardening untuk hasil di atas', 'Simulasikan skenario serangan di lab lokal', 'Tulis laporan temuan + remediasi']
      : ['Buat versi produksinya + test suite', 'Jelaskan trade-off dan alternatif arsitektur', 'Susun langkah deploy + monitoring'];
    msg.followups = ideas.map(function (t) { return t + ' — konteks: ' + base.slice(0, 60); });
    const node = document.querySelector('[data-mid="' + msg.id + '"]');
    if (!node) return;
    node.outerHTML = msgHTML(msg, chat);
    const fresh = document.querySelector('[data-mid="' + msg.id + '"]');
    if (fresh) bindMessageActions(fresh, chat);
  }

  function stopStream() {
    if (!streaming) return;
    streaming.ctrl.abort();
    A.toast('Generasi dihentikan', 'warn');
  }

  function checkLimitAfter() {
    const pct = S().usagePct(mode());
    if (!S().isUnlimited() && pct >= 100) {
      A.toast('Ups, limit anda habis, silahkan login/melakukan pembayaran', 'bad', 6000);
      updateHints();
    } else if (!S().isUnlimited() && pct >= 80) {
      A.toast('Limit kamu hampir habis. Cek Akun → Usage.', 'warn');
    }
  }

  function handleGuard(g) {
    if (g.code === 'limit') {
      A.modal({
        title: 'Limit habis',
        sub: 'Ups, limit anda habis, silahkan login/melakukan pembayaran',
        body: '<p class="fine">Reset otomatis setiap 00.00 WIB. Kamu juga bisa upgrade paket untuk limit lebih besar.</p>',
        actions: [
          { label: 'Lihat Paket', kind: 'primary', onClick: function () { A.app.go('pricing'); } },
          { label: 'Tutup', kind: 'ghost' }
        ]
      });
      A.mascot.say('<b>Limit habis.</b> Reset 00.00 WIB, atau upgrade paket untuk lanjut sekarang.');
    } else if (g.code === 'deep-locked') {
      A.modal({
        title: 'DEEP-AI terkunci',
        sub: 'Mode terisolasi butuh paket DEEP-AI (bisa dibeli terpisah).',
        actions: [
          { label: 'Lihat Paket', kind: 'primary', onClick: function () { A.app.go('pricing'); } },
          { label: 'Aktivasi Key', kind: 'ghost', onClick: function () { A.account.licenseModal(); } }
        ]
      });
    } else if (g.code === 'main-chat-locked' || g.code === 'main_chat_locked') {
      A.modal({
        title: 'DEEP-AI • Isolated',
        sub: 'Paket DEEP-AI hanya dapat memakai sesi, lab, dan agent terisolasi.',
        actions: [
          { label: 'Buka DEEP-AI', kind: 'primary', onClick: function () { A.app.setMode('deep'); } },
          { label: 'Lihat Paket', kind: 'ghost', onClick: function () { A.app.go('pricing'); } }
        ]
      });
    } else {
      A.toast(g.message, 'warn', 4800);
    }
  }

  async function runImage(raw, chat) {
    const prompt = raw.replace(/^\/image\s*/i, '').trim();
    if (!prompt) {
      A.toast('Tulis prompt setelah /image.', 'warn');
      const inp = $('chatInput'); if (inp) { inp.value = '/image '; inp.focus(); }
      return;
    }
    const style = (A.state.prefs.lastStyle) || 'neobrutalism poster';
    const ratio = '1:1';
    A.mascot.react('thinking');
    const entry = await A.image.generate(prompt, style, ratio, { allowGuest: true });
    A.mascot.react('happy', 1400);
    if (!entry) return;

    const msg = {
      id: A.uid('m'), role: 'assistant', content:
        '### Image selesai\n**Prompt:** ' + prompt + '\n\n' +
        'Gambar dirender di mode ' + (entry.demo ? '**lokal (demo)**' : '**endpoint image**') + '. Buka **Image Studio** untuk unduh atau regenerasi.\n\n' +
        '**Tips**: tambahkan pencahayaan, komposisi, dan palette warna agar hasil lebih konsisten.',
      image: entry.url, ts: new Date().toISOString(), mode: mode(), demo: entry.demo
    };
    chat.messages.push(msg);
    S().addUsage(mode(), A.estimateTokens(prompt) + 100, 2500);
    S().saveNow();
    renderMessages();
    A.toast('Gambar dibuat. Cek juga Image Studio.', 'good');
    updateHints();
  }

  /* ---------------- Slash palette ---------------- */
  function showSlash() {
    const pal = $('slashPalette');
    const input = $('chatInput');
    if (!pal || !input) return;
    const v = input.value;
    const m = v.match(/^\/([a-z-]*)$/i);
    if (!m) { hideSlash(); return; }
    const q = m[1].toLowerCase();
    const list = A.COMMANDS.filter(function (c) { return c.cmd.slice(1).startsWith(q); });
    if (!list.length) { hideSlash(); return; }
    slashSel = A.clamp(slashSel, 0, list.length - 1);
    pal.innerHTML = list.map(function (c, i) {
      return '<button type="button" class="slash-item ' + (i === slashSel ? 'is-sel' : '') + '" data-cmd="' + c.cmd + '">' +
        '<code>' + c.cmd + (c.arg ? ' ' + c.arg : '') + '</code><small>' + c.desc + '</small></button>';
    }).join('');
    pal.hidden = false; slashOpen = true;
    pal.querySelectorAll('[data-cmd]').forEach(function (b) {
      b.addEventListener('click', function () { pickCommand(b.dataset.cmd); });
    });
  }
  function hideSlash() {
    const pal = $('slashPalette');
    if (pal) pal.hidden = true;
    slashOpen = false; slashSel = 0;
  }
  function pickCommand(cmd) {
    const input = $('chatInput');
    if (!input) return;
    input.value = cmd + ' ';
    hideSlash(); autoGrow(); input.focus();
  }

  /* ---------------- Attachments ---------------- */
  function renderAttachments() {
    const row = $('attachRow');
    if (!row) return;
    if (!pending.length) { row.hidden = true; row.innerHTML = ''; return; }
    row.hidden = false;
    row.innerHTML = pending.map(function (a, i) {
      return '<span class="attach-pill">' + A.icon('file') + A.esc(a.name) +
        ' <small class="muted">' + Math.round(a.size / 1024) + ' KB</small>' +
        '<button type="button" data-att-del="' + i + '" aria-label="Hapus lampiran">' + A.icon('x') + '</button></span>';
    }).join('');
    row.querySelectorAll('[data-att-del]').forEach(function (b) {
      b.addEventListener('click', function () { pending.splice(+b.dataset.attDel, 1); renderAttachments(); });
    });
  }

  function handleFiles(files) {
    const owner = S().isOwner();
    let unreadable = 0;
    Array.from(files || []).forEach(function (f) {
      if (pending.length >= 3) { A.toast('Maksimal 3 lampiran per pesan.', 'warn'); return; }
      if (/^video\//.test(f.type) && !owner) { A.toast('Video diblokir, hanya Owner yang bisa upload video.', 'bad'); return; }
      if (f.size > 45 * 1024 * 1024) { A.toast('File melebihi 45MB.', 'bad'); return; }
      const att = { name: f.name, type: f.type || 'unknown', size: f.size, text: '' };
      if (/^(text\/|application\/(json|javascript|xml))/.test(f.type) || /\.(txt|md|json|csv|js|ts|py|php|html|css|xml)$/i.test(f.name)) {
        const r = new FileReader();
        r.onload = function () { att.text = String(r.result || '').slice(0, 12000); renderAttachments(); };
        r.readAsText(f);
      } else unreadable++;
      pending.push(att);
    });
    if (unreadable) A.toast('Isi PDF, gambar, dan ZIP belum dibaca model; hanya nama dan tipe file yang dikirim. Gunakan file teks/source untuk mengirim isinya.', 'warn', 6000);
    renderAttachments();
    const fi = $('fileInput');
    if (fi) fi.value = '';
  }

  /* ---------------- Init ---------------- */
  function init() {
    const input = $('chatInput');
    const form = $('composer');
    if (!input || !form) return;

    input.addEventListener('input', function () { autoGrow(); showSlash(); });
    input.addEventListener('keydown', function (e) {
      if (slashOpen) {
        const pal = $('slashPalette');
        const items = pal ? Array.from(pal.querySelectorAll('[data-cmd]')) : [];
        if (e.key === 'ArrowDown') { e.preventDefault(); slashSel = (slashSel + 1) % items.length; showSlash(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); slashSel = (slashSel - 1 + items.length) % items.length; showSlash(); }
        else if (e.key === 'Enter' && items[slashSel]) { e.preventDefault(); pickCommand(items[slashSel].dataset.cmd); }
        else if (e.key === 'Escape') { hideSlash(); }
      } else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        send();
      }
    });
    input.addEventListener('blur', function () { setTimeout(hideSlash, 150); });

    form.addEventListener('submit', function (e) { e.preventDefault(); send(); });

    document.addEventListener('click', function (e) {
      const promptBtn = e.target.closest('[data-prompt]');
      if (promptBtn) {
        const inp = $('chatInput');
        if (inp) {
          inp.value = promptBtn.dataset.prompt;
          autoGrow(); inp.focus();
          A.app.go('chat', { keepMode: true });
          setTimeout(send, 60);
        }
      }
    });

    const fi = $('fileInput');
    if (fi) fi.addEventListener('change', function () { handleFiles(fi.files); });

    // paste image
    input.addEventListener('paste', function (e) {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      const files = [];
      for (let i = 0; i < items.length; i++) if (items[i].kind === 'file') files.push(items[i].getAsFile());
      if (files.length) { e.preventDefault(); handleFiles(files); }
    });

    document.addEventListener('asyaai:mode', function () { renderMessages(); renderHistory(); updateHints(); renderAgents(); });
    document.addEventListener('asyaai:chats', function () { renderMessages(); renderHistory(); });
    document.addEventListener('asyaai:auth', function () { updateHints(); renderMessages(); renderAgents(); });

    if (A.hydrateIcons) A.hydrateIcons($('view-chat'));
    renderHistory();
    renderMessages();
    updateHints();
    autoGrow();
  }

  A.chat = {
    init: init,
    renderMessages: renderMessages,
    renderHistory: renderHistory,
    updateHints: updateHints,
    newChat: newChat,
    send: send,
    stop: stopStream,
    handleFiles: handleFiles,
    openChat: openChat,
    togglePanel: toggleChatPanel,
    renderAgents: renderAgents
  };
})();
