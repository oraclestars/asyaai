/* ASYAAI — chat engine, composer, slash commands, streaming */
(function () {
  const A = (window.A = window.A || {});
  const S = function () { return A.store; };

  let pending = [];           // attachments
  let streaming = null;       // { ctrl, chat, msg, el }
  let slashSel = 0;
  let slashOpen = false;
  let selectedAgent = 'asyaai';
  const selectedModelByMode = { main: 'auto', deep: 'auto' };
  const selectedProfileByMode = { main: 'general', deep: 'deep' };
  let routeConfigEndpoint = '';
  let routeConfigFetchedAt = 0;
  let routeConfigLoading = false;
  let routeConfig = {};
  let routeCatalog = {};
  let routeModels = {};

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
        if (A.state.user && A.state.api.endpoint) {
          A.api.deleteChat(id).catch(function (err) { console.warn('ASYAAI chat delete skipped:', err.message); });
        }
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
    const av = isUser ? (A.state.user ? (A.state.user.name || 'U')[0].toUpperCase() : 'G') : '';
    const avatar = isUser ? A.esc(av) : A.brandMark();
    const name = isUser ? (A.state.user ? A.state.user.name : 'Guest') : (isDeep ? 'ASYAAI DEEP-AI' : 'ASYAAI');
    const shown = isUser ? (m.display || m.content) : m.content;
    const text = isUser
      ? (m.editing
        ? '<div class="msg-edit-box"><textarea data-edit-input="' + A.esc(m.id) + '" rows="3">' + A.esc(shown) + '</textarea><div class="msg-edit-actions"><button type="button" class="btn sm primary" data-edit-save="' + A.esc(m.id) + '">Simpan & kirim ulang</button><button type="button" class="btn sm" data-edit-cancel="' + A.esc(m.id) + '">Batal</button></div></div>'
        : '<div class="msg-text">' + A.esc(shown) + '</div>')
      : '<div class="msg-text md">' + A.md(m.content) + '</div>'; 
    const follow = (!isUser && m.followups && m.followups.length)
      ? '<div class="followups" id="followups-' + A.esc(m.id) + '">' + m.followups.map(function (t) {
        return '<button type="button" data-followup="' + A.esc(t) + '">' + A.esc(t) + ' →</button>';
      }).join('') +
      '<button type="button" class="fu-ctl" data-fu-play="' + A.esc(m.id) + '" title="Bacakan saran">' + A.icon('volume') + '</button>' +
      '<button type="button" class="fu-ctl" data-fu-close="' + A.esc(m.id) + '" title="Tutup saran">' + A.icon('x') + '</button>' +
      '</div>' : '';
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
      '<div class="msg-avatar' + (isUser ? '' : ' brand-avatar') + '">' + avatar + '</div>' +
      '<div class="msg-body">' +
      '<div class="msg-head"><strong>' + A.esc(name) + '</strong>' +
      (isDeep ? '<span class="tag">ISOLATED</span>' : '') +
      '<time>' + A.clock(m.ts) + '</time>' +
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

  /* ---------------- Live Canvas ----------------
   * Pratinjau hidup untuk blok ```html: iframe sandbox DENGAN script aktif
   * (origin opaque — tanpa akses parent/cookie/localStorage) dan auto-refresh
   * selama jawaban masih streaming. CSP tetap memblokir network kecuali
   * data:/blob:.
   */
  let liveCanvas = null;

  function extractHtmlArtifact(content) {
    const blocks = String(content || '').match(/```html\n([\s\S]*?)(?:```|$)/gi);
    if (!blocks || !blocks.length) return '';
    const last = blocks[blocks.length - 1].replace(/^```html\n/i, '').replace(/```\s*$/, '');
    return last.trim();
  }

  function closeLiveCanvas() {
    if (liveCanvas) {
      if (liveCanvas.refreshTimer) clearInterval(liveCanvas.refreshTimer);
      liveCanvas.overlay.remove();
      liveCanvas = null;
    }
  }

  function refreshLiveCanvas(source) {
    if (!liveCanvas) return;
    liveCanvas.iframe.srcdoc = source;
  }

  function setCanvasState(state) {
    if (!liveCanvas) return;
    const overlay = liveCanvas.overlay;
    overlay.classList.toggle('is-max', state === 'max');
    overlay.classList.toggle('is-min', state === 'min');
    const maxBtn = overlay.querySelector('[data-canvas-max]');
    if (maxBtn) {
      maxBtn.innerHTML = A.icon(state === 'max' ? 'restore' : 'maximize');
      maxBtn.title = state === 'max' ? 'Kembalikan ukuran' : 'Fullscreen';
    }
  }

  function openLiveCanvas(msgId, initialSource) {
    closeLiveCanvas();
    const overlay = document.createElement('div');
    overlay.className = 'canvas-overlay';
    overlay.innerHTML =
      '<div class="canvas-window" role="dialog" aria-label="Live Canvas ASYAAI">' +
      '<div class="canvas-head"><strong>LIVE CANVAS</strong>' +
      '<span class="fine canvas-sub">render otomatis saat ASYAAI menulis</span>' +
      '<div class="canvas-ctl">' +
      '<button type="button" class="mini-btn" data-canvas-min title="Minimize">' + A.icon('minimize') + '</button>' +
      '<button type="button" class="mini-btn" data-canvas-max title="Fullscreen">' + A.icon('maximize') + '</button>' +
      '<button type="button" class="mini-btn" data-canvas-close title="Tutup">' + A.icon('x') + '</button>' +
      '</div></div>' +
      '<iframe class="canvas-frame" sandbox="allow-scripts" referrerpolicy="no-referrer" title="Live Canvas"></iframe></div>';
    document.body.appendChild(overlay);
    const iframe = overlay.querySelector('.canvas-frame');
    iframe.srcdoc = initialSource;
    overlay.querySelector('[data-canvas-close]').addEventListener('click', closeLiveCanvas);
    overlay.querySelector('[data-canvas-min]').addEventListener('click', function () {
      setCanvasState(overlay.classList.contains('is-min') ? 'normal' : 'min');
    });
    overlay.querySelector('[data-canvas-max]').addEventListener('click', function () {
      setCanvasState(overlay.classList.contains('is-max') ? 'normal' : 'max');
    });
    // Klik judul di mode minimize = kembalikan ukuran normal.
    overlay.querySelector('.canvas-head').addEventListener('click', function (e) {
      if (e.target.closest('.mini-btn')) return;
      if (overlay.classList.contains('is-min')) setCanvasState('normal');
    });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) closeLiveCanvas(); });
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { closeLiveCanvas(); document.removeEventListener('keydown', esc); }
    });
    liveCanvas = { msgId: msgId, overlay: overlay, iframe: iframe, refreshTimer: null, lastSource: initialSource };
    // Auto-refresh selama streaming pesan ini masih berjalan.
    liveCanvas.refreshTimer = setInterval(function () {
      if (!liveCanvas) return;
      // Sumber: streaming.msg jika masih aktif, atau cari pesan by id.
      const m = (streaming && streaming.msg && streaming.msg.id === liveCanvas.msgId)
        ? streaming.msg
        : findMessageAnywhere(liveCanvas.msgId);
      if (!m) return;
      const src = extractHtmlArtifact(m.content);
      if (src && src !== liveCanvas.lastSource) {
        liveCanvas.lastSource = src;
        refreshLiveCanvas(src);
      }
    }, 1200);
  }

  function findMessageAnywhere(msgId) {
    const modes = ['main', 'deep'];
    for (const listMode of modes) {
      for (const c of (A.state.chats[listMode] || [])) {
        const m = (c.messages || []).find(function (x) { return x.id === msgId; });
        if (m) return m;
      }
    }
    return null;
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
        runCompletion(updated, chat, m.attachments || [], m.language);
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
    box.querySelectorAll('[data-live-canvas]').forEach(function (b) {
      b.addEventListener('click', function () {
        const block = b.closest('.code-block');
        const code = block && block.querySelector('pre code');
        const wrap = b.closest('[data-mid]');
        if (!code) return;
        openLiveCanvas(wrap ? wrap.dataset.mid : '', code.textContent);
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
        // Toggle: kalau sedang memutar, stop. Kalau tidak, putar ulang.
        if (A.speaking && A.speaking()) { A.stopSpeaking(); return; }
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
        if (prevUser) runCompletion(prevUser.content, chat, prevUser.attachments, prevUser.language);
      });
    });
    box.querySelectorAll('[data-followup]').forEach(function (b) {
      b.addEventListener('click', function () {
        const inp = $('chatInput');
        if (inp) { inp.value = b.dataset.followup; autoGrow(); inp.focus(); }
      });
    });
    // "Baca" plays the suggestion list via TTS (toggle stop), "close" hides it.
    box.querySelectorAll('[data-fu-play]').forEach(function (b) {
      b.addEventListener('click', function () {
        const node = document.getElementById('followups-' + b.dataset.fuPlay);
        if (!node) return;
        const text = Array.from(node.querySelectorAll('[data-followup]'))
          .map(function (x) { return x.dataset.followup; }).join('. ');
        if (A.speaking && A.speaking()) {
          A.stopSpeaking();
          b.classList.remove('is-on');
          return;
        }
        b.classList.add('is-on');
        A.speak(text, function () { b.classList.remove('is-on'); });
      });
    });
    box.querySelectorAll('[data-fu-close]').forEach(function (b) {
      b.addEventListener('click', function () {
        const node = document.getElementById('followups-' + b.dataset.fuClose);
        if (node) node.remove();
      });
    });
  }

  function loadRouteConfig() {
    const configEndpoint = (A.state.api.endpoint || '').trim().replace(/\/$/, '');
    if (!configEndpoint) {
      routeConfigEndpoint = '';
      routeConfigFetchedAt = 0;
      routeConfig = {};
      routeCatalog = {};
      routeModels = {};
      return;
    }
    if (routeConfigLoading || (configEndpoint === routeConfigEndpoint && Date.now() - routeConfigFetchedAt <= 60000)) return;

    routeConfigEndpoint = configEndpoint;
    routeConfigLoading = true;
    A.api.config().then(function (config) {
      if (routeConfigEndpoint !== configEndpoint) return;
      routeConfig = config.routing || {};
      routeCatalog = config.catalog || {};
      routeModels = config.models || {};
      routeConfigFetchedAt = Date.now();
    }).catch(function (error) {
      if (routeConfigEndpoint !== configEndpoint) return;
      console.warn('ASYAAI provider config unavailable:', error.message);
      routeConfigFetchedAt = Date.now();
    }).finally(function () {
      routeConfigLoading = false;
      if (routeConfigEndpoint !== configEndpoint) loadRouteConfig();
      else renderModelPicker();
    });
  }

  function renderModelPicker() {
    const select = $('modelSelect');
    loadRouteConfig();
    // FREE users are locked to ASYAAI auto-route; provider/model picks and
    // BYOK are membership perks.
    const isFreeUser = !S().isOwner() && S().membershipId() === 'FREE';
    if (!isFreeUser && A.state.api.endpoint && A.state.user && !A.api.byokStatusLoaded()) {
      A.api.loadByokStatus().then(function () {
        renderModelPicker();
      }).catch(function (error) {
        console.warn('ASYAAI BYOK status unavailable:', error.message);
      });
    }
    selectedAgent = mode() === 'deep' ? 'deep' : 'asyaai';
    if (select) {
      const modelMap = A.state.owner.models || {};
      const tierKey = mode() === 'deep' ? 'DEEP-AI' : S().modeTierId('main');
      const current = routeModels[tierKey] || modelMap[tierKey] || '';
      const selectedMode = mode();
      const defaultProfile = selectedMode === 'deep' ? 'deep' : 'general';
      if (isFreeUser) {
        select.innerHTML = '<option value="auto">Auto-route ASYAAI (FREE)</option>';
        select.value = 'auto';
        selectedModelByMode[selectedMode] = 'auto';
        selectedProfileByMode[selectedMode] = defaultProfile;
        select.disabled = true;
        select.title = 'Paket FREE terkunci ke auto-route ASYAAI. Upgrade membership untuk pilih LLM/provider atau BYOK.';
        return;
      }
      const choices = [['auto', A.state.api.endpoint ? 'Auto-route (Worker)' : 'ASYAAI Auto (tier)', defaultProfile]];
      const byok = A.api.byokStatus(mode());
      if (byok) {
        choices.push(['byok::' + byok.provider + '::' + byok.model, 'BYOK · ' + byok.provider + ' · ' + byok.model, defaultProfile]);
      }
      if (current) choices.push([current, current, defaultProfile]);
      const configured = routeConfig[mode() === 'deep' ? 'deep' : 'main'] || [];
      configured.forEach(function (route) {
        const value = route && route.provider && route.model ? route.provider + '::' + route.model : '';
        if (!value || choices.some(function (item) { return item[0] === value; })) return;
        choices.push([value, route.provider + ' · ' + route.model, defaultProfile]);
      });
      const manualModels = routeCatalog[selectedMode === 'deep' ? 'deep' : 'general'] || [];
      manualModels.forEach(function (route) {
        const value = route && route.provider && route.model ? route.provider + '::' + route.model : '';
        if (!value || choices.some(function (item) { return item[0] === value; })) return;
        choices.push([value, route.provider + ' · ' + route.model, defaultProfile]);
      });
      if (selectedMode === 'main') {
        const codeModels = (routeCatalog.coding || []).concat(routeConfig.coding || []);
        codeModels.forEach(function (route) {
          const value = route && route.provider && route.model ? route.provider + '::' + route.model : '';
          if (!value || choices.some(function (item) { return item[0] === value; })) return;
          choices.push([value, 'Code Expert · ' + route.provider + ' · ' + route.model, 'coding']);
        });
      }
      if (!choices.some(function (item) { return item[0] === selectedModelByMode[selectedMode]; })) selectedModelByMode[selectedMode] = 'auto';
      select.innerHTML = choices.map(function (item) {
        return '<option value="' + A.esc(item[0]) + '" data-profile="' + A.esc(item[2]) + '">' + A.esc(item[1]) + '</option>';
      }).join('');
      select.value = selectedModelByMode[selectedMode];
      selectedProfileByMode[selectedMode] = selectedMode === 'deep'
        ? 'deep'
        : ((select.selectedOptions[0] && select.selectedOptions[0].dataset.profile) || 'general');
      select.disabled = false;
      select.onchange = function () {
        selectedModelByMode[selectedMode] = select.value;
        selectedProfileByMode[selectedMode] = selectedMode === 'deep'
          ? 'deep'
          : ((select.selectedOptions[0] && select.selectedOptions[0].dataset.profile) || 'general');
      };
    }
  }

  function refreshRoutes() {
    routeConfigEndpoint = '';
    routeConfigFetchedAt = 0;
    routeConfig = {};
    routeCatalog = {};
    routeModels = {};
    renderModelPicker();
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
    renderModelPicker();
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

  function detectLanguage(text) {
    const value = String(text || '').toLowerCase();
    const fallback = document.documentElement.lang === 'en' ? 'en' : 'id';
    const idMatches = value.match(/\b(?:aku|anda|saya|kamu|kita|tolong|bisa|buat|jelaskan|bagaimana|kenapa|mengapa|apa|ini|itu|yang|dan|dengan|untuk|dari|tidak|nggak|gak|adalah|sebagai|mohon|ingin|mau|sudah|belum|apakah|caranya|dong|aja)\b/g) || [];
    const enMatches = value.match(/\b(?:i|you|we|they|please|can|could|make|build|explain|how|why|what|this|that|with|for|from|not|is|are|the|and|or|want|need|help|should|would|does|do|have|has)\b/g) || [];
    if (idMatches.length === enMatches.length) return fallback;
    return idMatches.length > enMatches.length ? 'id' : 'en';
  }
  A.detectLanguage = detectLanguage;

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
    if (pending.some(function (attachment) { return attachment.reading; })) {
      A.toast('Tunggu sampai isi file selesai dibaca.', 'warn');
      return;
    }
    if (selectedAgent === 'deep' && mode() !== 'deep') { A.app.setMode('deep'); return; }

    // slash: /deep
    if (/^\/deep\b/i.test(raw)) {
      input.value = ''; autoGrow();
      A.app.setMode('deep');
      return;
    }

    const atts = pending.slice();
    const text = composeWithAttachments(raw, atts);
    const responseLanguage = detectLanguage(raw || text);
    pending = [];
    renderAttachments();

    const chat = ensureChat();
    const userMsg = {
      id: A.uid('m'), role: 'user', content: text, display: raw, ts: new Date().toISOString(),
      attachments: atts.map(function (a) { return { name: a.name, type: a.type, size: a.size }; }),
      mode: mode(), agent: selectedAgent, model: selectedModelByMode[mode()], language: responseLanguage
    };
    chat.updatedAt = userMsg.ts;
    chat.agent = selectedAgent; chat.model = selectedModelByMode[mode()];
    chat.messages.push(userMsg);
    if (chat.title === 'Chat baru') chat.title = (raw || atts[0] && atts[0].name || 'Chat').slice(0, 46);
    input.value = ''; autoGrow();
    renderMessages(); renderHistory();
    S().log('chat', 'send', raw.slice(0, 60));

    // /lanjut -> 3 saran lanjutan via Worker /suggest (bukan demo)
    if (/^\/lanjut\b/i.test(raw)) {
      await runLanjut(chat);
      return;
    }

    // /image special path
    if (/^\/image\b/i.test(raw)) {
      await runImage(raw, chat);
      return;
    }

    // pre-checks
    const est = A.estimateTokens(text) + 200;
    const g = S().guard(mode(), est);
    if (!g.ok) { handleGuard(g); return; }

    runCompletion(text, chat, atts, responseLanguage);
  }

  function composeWithAttachments(text, atts) {
    if (!atts.length) return text;
    const parts = atts.map(function (a) {
      if (a.text) return '\n\n--- Lampiran: ' + a.name + ' ---\n' + a.text.slice(0, 6000);
      return '\n\n[Lampiran: ' + a.name + ' (' + a.type + ', ' + Math.round(a.size / 1024) + ' KB)]';
    }).join('');
    return (text || 'Analisis lampiran berikut.') + parts;
  }

  async function runCompletion(userText, chat, atts, language) {
    const ctrl = new AbortController();
    const requestMode = mode();
    const requestAgent = selectedAgent;
    const requestModel = selectedModelByMode[requestMode];
    const requestProfile = requestMode === 'deep'
      ? 'deep'
      : /^\/code\b/i.test(userText) ? 'coding' : selectedProfileByMode.main;
    const responseLanguage = language === 'en' || language === 'id' ? language : detectLanguage(userText);
    const msg = {
      id: A.uid('m'), role: 'assistant', content: '', ts: new Date().toISOString(),
      mode: requestMode, agent: requestAgent, model: requestModel
    };
    chat.messages.push(msg);
    S().save();

    // skeleton
    const box = $('messages');
    const wrap = document.createElement('div');
    wrap.className = 'msg assistant is-generating' + (requestMode === 'deep' ? ' deepep' : '');
    wrap.dataset.mid = msg.id;
    wrap.innerHTML =
      '<div class="msg-avatar brand-avatar">' + A.brandMark() + '</div>' +
      '<div class="msg-body"><div class="msg-head"><strong>' + (requestMode === 'deep' ? 'ASYAAI DEEP-AI' : 'ASYAAI') + '</strong>' +
      (requestMode === 'deep' ? '<span class="tag">ISOLATED</span>' : '') +
      '<time>' + A.clock(msg.ts) + '</time><span class="msg-live-status" role="status" aria-live="polite"><span class="fly-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="thinking-glow">' +
      'BERPIKIR' +
      '</span></span></div>' +
      '<div class="msg-text md"><div class="answer-content"></div></div></div>';
    if (box) { box.appendChild(wrap); scrollBottom(true); }

    const sendBtn = $('sendBtn');
    if (sendBtn) { sendBtn.classList.add('is-stop'); sendBtn.innerHTML = A.icon('stop'); sendBtn.setAttribute('aria-label', 'Stop'); }
    streaming = { ctrl: ctrl, chat: chat, msg: msg, el: wrap };
    A.mascot.react('thinking');
    if (A.state.prefs.sfx) A.app.sfx('send');

    let textEl = wrap.querySelector('.answer-content');
    let statusEl = wrap.querySelector('.msg-live-status .thinking-glow');
    let raf = null;
    const paint = function () {
      if (!textEl || !textEl.isConnected || raf) return;
      const target = textEl;
      raf = requestAnimationFrame(function () {
        raf = null;
        if (!target.isConnected) return;
        target.innerHTML = A.md(msg.content);
        scrollBottom(false);
      });
    };

    const history = buildContext(chat.messages.slice(0, -1), 14);
    let full = '';
    let quotaBlocked = false;
    try {
      full = await A.api.chat({
        messages: history,
        attachments: (atts || [])
          .filter(function (a) { return a && a.data && a.mimeType; })
          .map(function (a) {
            return {
              kind: a.mimeType === 'application/pdf' ? 'document' : 'image',
              mimeType: a.mimeType,
              data: a.data,
            };
          }),
        mode: requestMode,
        agent: requestAgent,
        profile: requestProfile,
        model: requestModel,
        language: responseLanguage,
        signal: ctrl.signal,
        onMeta: function (meta) {
          if (!meta || meta.event !== 'route') return;
          const label = String(meta.provider || '').replace(/_/g, ' ').toUpperCase();
          if (meta.failed > 0 && statusEl) statusEl.textContent = 'ROUTE \u2192 ' + label;
          else if (statusEl) statusEl.textContent = label;
        },
        onDelta: function (d) {
          if (statusEl) {
            statusEl.textContent = 'MENGETIK';
            statusEl = null;
            wrap.classList.remove('is-generating');
            const text = wrap.querySelector('.msg-text');
            if (text) {
              text.classList.add('is-streaming');
            }
          }
          msg.content += d;
          paint();
        }
      });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        msg.content = msg.content || '_Dihentikan._';
      } else if (err && err.code === 'limit_reached') {
        quotaBlocked = true;
        msg.content = err.userMessage || 'Kuota harian sudah habis.';
      } else if (err && err.userMessage) {
        const providerError = ['server_not_configured', 'provider_unavailable', 'provider_routes_invalid'].indexOf(err.code) >= 0;
        msg.content = '> ' + err.userMessage + (providerError ? '' : '\n\nCek **Akun → Usage** atau **Membership** untuk lanjut.');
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
    if (raf) cancelAnimationFrame(raf);
    wrap.classList.remove('is-generating');
    wrap.outerHTML = msgHTML(msg, chat);
    textEl = null;
    const fresh = document.querySelector('[data-mid="' + msg.id + '"]');
    if (fresh) bindMessageActions(fresh, chat);

    // usage
    const tin = A.estimateTokens(userText) + 120;
    const tout = A.estimateTokens(msg.content);
    if (!quotaBlocked) S().addUsage(requestMode, tin, tout);
    S().log('chat', 'response', 'in=' + tin + ' out=' + tout + ' mode=' + requestMode);
    chat.updatedAt = msg.ts;

    // followups for heavy answers
    if (/^\/code|^\/steam|^\/plan|^\/tutorial|^\/deep|```/.test(userText) || msg.content.length > 900) {
      addFollowups(msg, chat);
    }

    S().saveNow();
    scheduleChatSync(chat);
    streaming = null;
    if (sendBtn) { sendBtn.classList.remove('is-stop'); sendBtn.innerHTML = A.icon('send'); sendBtn.setAttribute('aria-label', 'Kirim'); }
    updateHints();
    A.mascot.react('happy', 1600);
    if (A.state.prefs.sfx) A.app.sfx('done');
    if (A.state.prefs.voiceAuto) A.speak(msg.content);
    scrollBottom(true);
    if (quotaBlocked) handleGuard({ code: 'limit_reached', message: msg.content });
    else checkLimitAfter();

    // MCP hop: bila model meminta tool via blok ```mcp```, jalankan lalu lanjut otomatis.
    if (!quotaBlocked && A.api.mcpCall) {
      const mcpMatch = msg.content.match(/```mcp\s*\n?([\s\S]*?)```/);
      const prevUser = chat.messages[chat.messages.length - 2];
      if (mcpMatch && !(prevUser && /^\[HASIL TOOL MCP/.test(prevUser.content || ''))) {
        await runMcpHop(mcpMatch[1]);
      }
    }
  }

  function summarizeMcpResult(result) {
    const content = result && result.content;
    if (Array.isArray(content)) {
      return content.map(function (c) {
        return c && c.type === 'text' && typeof c.text === 'string' ? c.text : JSON.stringify(c);
      }).join('\n');
    }
    return JSON.stringify(result || {});
  }

  /* Jalankan tool ```mcp``` yang diminta model, lalu kirim hasilnya sebagai
     pesan lanjutan supaya model menyusun jawaban akhir. Satu hop per jawaban. */
  async function runMcpHop(rawJson) {
    let req = null;
    try { req = JSON.parse(String(rawJson || '').trim()); } catch (err) { req = null; }
    if (!req || !req.server || !req.tool) return;
    let resultText;
    try {
      const res = await A.api.mcpCall(req.server, req.tool, req.arguments);
      resultText = res && res.ok ? summarizeMcpResult(res.result) : 'ERROR: ' + ((res && res.message) || 'tool gagal dijalankan.');
    } catch (err) {
      resultText = 'ERROR: ' + (err.userMessage || err.message || 'tool gagal dijalankan.');
    }
    const input = $('chatInput');
    if (!input) return;
    input.value = '[HASIL TOOL MCP ' + req.server + '/' + req.tool + ']\n' +
      String(resultText).slice(0, 3500) +
      '\n\nLanjutkan jawabanmu menggunakan hasil tool di atas.';
    await send();
  }

  /* Saran lanjutan via Worker /suggest (fallback demo lokal dihapus). */
  async function addFollowups(msg, chat) {
    let ideas = null;
    try {
      ideas = await A.api.suggest(buildContext(chat.messages.slice(0, -1), 12));
    } catch (err) {
      console.warn('ASYAAI suggest skipped:', err.message);
      return;
    }
    if (!Array.isArray(ideas) || !ideas.length) return;
    msg.followups = ideas.slice(0, 3);
    const node = document.querySelector('[data-mid="' + msg.id + '"]');
    if (!node) return;
    node.outerHTML = msgHTML(msg, chat);
    const fresh = document.querySelector('[data-mid="' + msg.id + '"]');
    if (fresh) bindMessageActions(fresh, chat);
  }

  /* /lanjut — 3 saran lanjutan dari konteks terakhir via POST /suggest. */
  async function runLanjut(chat) {
    const msg = { id: A.uid('m'), role: 'assistant', content: '', ts: new Date().toISOString(), mode: mode() };
    chat.messages.push(msg);
    renderMessages();
    try {
      const ideas = await A.api.suggest(buildContext(chat.messages.slice(0, -1), 12));
      if (!Array.isArray(ideas) || !ideas.length) throw new Error('Tidak ada saran dari server.');
      msg.content = '### 3 Saran Lanjutan\n' + ideas.slice(0, 3).map(function (s, i) {
        return (i + 1) + '. ' + s;
      }).join('\n');
      msg.followups = ideas.slice(0, 3);
    } catch (err) {
      A.toast('Saran lanjutan gagal: ' + (err.message || 'error'), 'bad', 4800);
      chat.messages = chat.messages.filter(function (m) { return m.id !== msg.id; });
      renderMessages();
      return;
    }
    chat.updatedAt = new Date().toISOString();
    S().saveNow();
    renderMessages();
    scheduleChatSync(chat);
  }

  /* ---------------- Sinkronisasi chat per akun (Worker /chats) ---------------- */
  let chatSyncTimer = null;

  function chatModeOf(id) {
    if ((A.state.chats.main || []).some(function (c) { return c.id === id; })) return 'main';
    return 'deep';
  }

  /* POST /chats dengan debounce ~2 detik setelah jawaban asisten selesai. */
  function scheduleChatSync(chat) {
    if (!A.state.user || !A.state.api.endpoint) return;
    clearTimeout(chatSyncTimer);
    chatSyncTimer = setTimeout(function () {
      A.api.saveChat(Object.assign({}, chat, { mode: chatModeOf(chat.id) }))
        .catch(function (err) { console.warn('ASYAAI chat sync skipped:', err.message); });
    }, 2000);
  }

  /* GET /chats saat login/app load: merge ke localStorage, server menang jika
     updated_at lebih baru. Chat offline tidak pernah dihapus. */
  async function syncChatsFromServer() {
    if (!A.state.user || !A.state.api.endpoint) return;
    let summaries = [];
    try {
      summaries = await A.api.listChats();
    } catch (err) {
      console.warn('ASYAAI chat list unavailable:', err.message);
      return;
    }
    if (!Array.isArray(summaries) || !summaries.length) return;
    let changed = false;
    for (let i = 0; i < summaries.length; i++) {
      const row = summaries[i] || {};
      if (!row.id) continue;
      const listMode = row.mode === 'deep' ? 'deep' : 'main';
      if (listMode === 'deep' && !S().canDeep()) continue;
      const list = A.state.chats[listMode] = A.state.chats[listMode] || [];
      const local = list.find(function (c) { return c.id === row.id; });
      const remoteTs = row.updated_at || '';
      const localTs = local ? (local.updatedAt || local.createdAt || '') : '';
      if (local && !(remoteTs && remoteTs > localTs)) continue;
      try {
        const full = await A.api.getChat(row.id);
        if (!full) continue;
        if (local) {
          local.title = full.title || local.title || 'Chat baru';
          local.messages = Array.isArray(full.messages) ? full.messages : local.messages;
          local.updatedAt = full.updated_at || remoteTs || local.updatedAt;
        } else {
          list.unshift({
            id: full.id || row.id,
            title: full.title || row.title || 'Chat baru',
            createdAt: full.updated_at || remoteTs || new Date().toISOString(),
            updatedAt: full.updated_at || remoteTs || new Date().toISOString(),
            messages: Array.isArray(full.messages) ? full.messages : []
          });
        }
        changed = true;
      } catch (err) {
        console.warn('ASYAAI chat restore skipped:', err.message);
      }
    }
    if (changed) {
      S().saveNow();
      renderHistory();
      renderMessages();
    }
  }

  function stopStream() {
    if (!streaming) return;
    streaming.ctrl.abort();
    A.toast('Generasi dihentikan', 'warn');
  }

  function checkLimitAfter() {
    const pct = S().usagePct(mode());
    if (!S().isUnlimited() && pct >= 100) {
      handleGuard({ code: 'limit' });
      updateHints();
    } else if (!S().isUnlimited() && pct >= 80) {
      A.toast('Limit kamu hampir habis. Cek Akun → Usage.', 'warn');
    }
  }

  function handleGuard(g) {
    if (g.code === 'limit' || g.code === 'limit_reached') {
      A.modal({
        title: 'Limit habis',
        sub: g.message || 'Kuota harian sudah terpakai.',
        body: '<p class="fine">Layanan tersedia kembali setelah reset harian pukul 00.00 WIB. Kamu juga bisa memilih membership lain untuk melanjutkan.</p>',
        actions: [
          { label: 'Pilih Membership', kind: 'primary', onClick: function () { A.app.go('pricing'); } },
          { label: 'Buka Lynk.id', kind: 'ghost', close: false, onClick: function () { window.open('https://lynk.id/bagasy1ahdev', '_blank', 'noopener'); } },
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
        'Gambar dirender oleh **image model Worker**. Buka **Image Studio** untuk unduh atau regenerasi.\n\n' +
        '**Tips**: tambahkan pencahayaan, komposisi, dan palette warna agar hasil lebih konsisten.',
      image: entry.url, ts: new Date().toISOString(), mode: mode()
    };
    chat.messages.push(msg);
    S().addUsage(mode(), A.estimateTokens(prompt) + 100, 2500);
    S().saveNow();
    scheduleChatSync(chat);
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
    const m = v.match(/^\/([\w-]*)$/);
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
      // pointerdown beats the input blur that would close the palette first
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); pickCommand(b.dataset.cmd); });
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
        ' <small class="muted">' + (a.reading ? 'membaca…' : Math.round(a.size / 1024) + ' KB') + '</small>' +
        '<button type="button" data-att-del="' + i + '" aria-label="Hapus lampiran">' + A.icon('x') + '</button></span>';
    }).join('');
    row.querySelectorAll('[data-att-del]').forEach(function (b) {
      b.addEventListener('click', function () { pending.splice(+b.dataset.attDel, 1); renderAttachments(); });
    });
  }

  function handleFiles(files) {
    const owner = S().isOwner();
    const membership = S().membershipId();
    const maxSize = owner || membership === 'PRO' || membership === 'VIP' || membership === 'DEEP-AI'
      ? 45 * 1024 * 1024
      : 5 * 1024 * 1024;
    const maxLabel = maxSize === 45 * 1024 * 1024 ? '45MB' : '5MB';
    let unreadable = 0;
    Array.from(files || []).forEach(function (f) {
      if (pending.length >= 3) { A.toast('Maksimal 3 lampiran per pesan.', 'warn'); return; }
      if (/^video\//.test(f.type) && !owner) { A.toast('Video diblokir, hanya Owner yang bisa upload video.', 'bad'); return; }
      if (f.size > maxSize) { A.toast('Ukuran maksimal file untuk paket ini: ' + maxLabel + '.', 'bad'); return; }
      const att = { name: f.name, type: f.type || 'unknown', size: f.size, text: '', reading: false };
      // Images travel as base64 blocks so the Worker can route them to a model
      // that actually advertises vision. Text files below stay as text.
      if (/^image\/(png|jpe?g|webp|gif)$/i.test(f.type)) {
        const imgReader = new FileReader();
        att.reading = true;
        imgReader.onload = function () {
          const url = String(imgReader.result || '');
          const comma = url.indexOf(',');
          att.data = comma >= 0 ? url.slice(comma + 1) : '';
          att.mimeType = f.type.toLowerCase();
          att.reading = false;
          renderAttachments();
        };
        imgReader.onerror = function () {
          att.reading = false;
          A.toast('Gambar tidak bisa dibaca: ' + f.name, 'bad');
          renderAttachments();
        };
        imgReader.readAsDataURL(f);
      }
      if (/^application\/pdf$/i.test(f.type)) {
        const pdfReader = new FileReader();
        att.reading = true;
        pdfReader.onload = function () {
          const url = String(pdfReader.result || '');
          const comma = url.indexOf(',');
          att.data = comma >= 0 ? url.slice(comma + 1) : '';
          att.mimeType = 'application/pdf';
          att.reading = false;
          renderAttachments();
        };
        pdfReader.onerror = function () {
          att.reading = false;
          A.toast('PDF tidak bisa dibaca: ' + f.name, 'bad');
          renderAttachments();
        };
        pdfReader.readAsDataURL(f);
      }
      if (/^(text\/|application\/(json|javascript|xml))/.test(f.type) || /\.(txt|md|json|csv|js|ts|py|php|html|css|xml)$/i.test(f.name)) {
        const r = new FileReader();
        att.reading = true;
        r.onload = function () {
          const sample = String(r.result || '');
          att.text = sample.slice(0, 6000) + (f.size > 64 * 1024 || sample.length > 6000 ? '\n[Isi file dipotong agar muat dalam konteks chat.]' : '');
          att.reading = false;
          renderAttachments();
        };
        r.onerror = function () {
          att.reading = false;
          A.toast('File tidak dapat dibaca: ' + f.name, 'bad');
          renderAttachments();
        };
        r.readAsText(f.slice(0, 64 * 1024));
      } else unreadable++;
      pending.push(att);
    });
    if (unreadable) A.toast('AI membaca file teks, CSV, dan source code. PDF, gambar, dan ZIP belum diekstrak; file tersebut hanya dilampirkan sebagai metadata.', 'warn', 6000);
    renderAttachments();
    const fi = $('fileInput');
    if (fi) fi.value = '';
  }

  /* ---------------- Init ---------------- */
  function init() {
    const input = $('chatInput');
    const form = $('composer');
    if (!input || !form) return;

    input.lang = detectLanguage(input.value);
    input.addEventListener('input', function () { input.lang = detectLanguage(input.value); autoGrow(); showSlash(); });
    input.addEventListener('focus', function () { showSlash(); });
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
    input.addEventListener('blur', function (e) {
      const pal = $('slashPalette');
      if (pal && e.relatedTarget && pal.contains(e.relatedTarget)) return;
      setTimeout(hideSlash, 200);
    });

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

    // drag & drop file langsung ke composer
    const dropZone = form;
    if (dropZone) {
      let dragDepth = 0;
      dropZone.addEventListener('dragenter', function (e) { e.preventDefault(); dragDepth++; dropZone.classList.add('is-dragover'); });
      dropZone.addEventListener('dragover', function (e) { e.preventDefault(); });
      dropZone.addEventListener('dragleave', function () { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) dropZone.classList.remove('is-dragover'); });
      dropZone.addEventListener('drop', function (e) {
        e.preventDefault(); dragDepth = 0; dropZone.classList.remove('is-dragover');
        const files = e.dataTransfer && e.dataTransfer.files;
        if (files && files.length) handleFiles(files);
      });
    }

    // paste image
    input.addEventListener('paste', function (e) {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      const files = [];
      for (let i = 0; i < items.length; i++) if (items[i].kind === 'file') files.push(items[i].getAsFile());
      if (files.length) { e.preventDefault(); handleFiles(files); }
    });

    document.addEventListener('asyaai:mode', function () { renderMessages(); renderHistory(); updateHints(); renderModelPicker(); });
    document.addEventListener('asyaai:chats', function () { renderMessages(); renderHistory(); });
    document.addEventListener('asyaai:auth', function () {
      updateHints(); renderMessages(); renderModelPicker();
      if (A.state.user && A.state.api.endpoint) syncChatsFromServer();
    });

    if (A.hydrateIcons) A.hydrateIcons($('view-chat'));
    renderHistory();
    renderMessages();
    updateHints();
    autoGrow();
    if (A.state.user && A.state.api.endpoint) syncChatsFromServer();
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
    renderModelPicker: renderModelPicker,
    refreshRoutes: refreshRoutes
  };
})();
