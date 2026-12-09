/* ASYAAI — API client (Worker). Semua mode chat & image lewat Worker, tanpa demo lokal. */
(function () {
  const A = (window.A = window.A || {});
  const byokByMode = { main: null, deep: null };
  // Plaintext keys unlocked for this page session only. Never persisted.
  const byokUnlocked = { main: null, deep: null };
  let byokLoaded = false;
  let byokLoading = null;
  let byokGeneration = 0;
  let byokLoadError = null;
  let publicConfig = null;
  let publicConfigAt = 0;
  let publicConfigEndpoint = '';
  let publicConfigGeneration = 0;
  let publicConfigLoading = null;
  let publicConfigLoadingEndpoint = '';
  const BYOK_PROVIDERS = [
    { id: 'openai', label: 'OpenAI', hint: 'gpt-4o-mini' },
    { id: 'ai21', label: 'AI21 Labs', hint: 'jamba-large' },
    { id: 'anthropic', label: 'Claude (Anthropic)', hint: 'claude-3-5-haiku-latest' },
    { id: 'gemini', label: 'Gemini', hint: 'gemini-2.0-flash' },
    { id: 'cohere', label: 'Cohere', hint: 'command-a-plus-05-2026' },
    { id: 'deepseek', label: 'DeepSeek', hint: 'deepseek-chat' },
    { id: 'groq', label: 'Groq', hint: 'llama-3.3-70b-versatile' },
    { id: 'cerebras', label: 'Cerebras', hint: 'llama3.1-70b' },
    { id: 'openrouter', label: 'OpenRouter', hint: 'openrouter/model-id' },
    { id: 'mistral', label: 'Mistral', hint: 'mistral-small-latest' },
    { id: 'xai', label: 'xAI', hint: 'grok-2-latest' },
    { id: 'together', label: 'Together AI', hint: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo' },
    { id: 'fireworks', label: 'Fireworks AI', hint: 'accounts/fireworks/models/llama-v3p1-70b-instruct' },
    { id: 'friendli', label: 'FriendliAI', hint: 'zai-org/GLM-5.4' },
    { id: 'deepinfra', label: 'DeepInfra', hint: 'meta-llama/Meta-Llama-3.1-70B-Instruct' },
    { id: 'sambanova', label: 'SambaNova', hint: 'Meta-Llama-3.1-70B-Instruct' },
    { id: 'nvidia', label: 'NVIDIA NIM', hint: 'meta/llama-3.1-70b-instruct' },
    { id: 'siliconflow', label: 'SiliconFlow', hint: 'Qwen/Qwen2.5-72B-Instruct' },
    { id: 'nebius', label: 'Nebius', hint: 'meta-llama/Meta-Llama-3.1-70B-Instruct' },
    { id: 'perplexity', label: 'Perplexity', hint: 'sonar' },
    { id: 'novita', label: 'Novita', hint: 'meta-llama/llama-3.1-70b-instruct' },
    { id: 'huggingface', label: 'Hugging Face', hint: 'deepseek-ai/DeepSeek-R1' },
    { id: 'hyperbolic', label: 'Hyperbolic', hint: 'meta-llama/Meta-Llama-3.1-70B-Instruct' },
    { id: 'featherless', label: 'Featherless AI', hint: 'meta-llama/Meta-Llama-3.1-70B-Instruct' },
    { id: 'moonshot', label: 'Moonshot AI', hint: 'kimi-k2-0711-preview' },
    { id: 'zai', label: 'Z.ai / GLM', hint: 'glm-4.5' },
    { id: 'dashscope', label: 'Alibaba DashScope', hint: 'qwen-plus' },
    { id: 'minimax', label: 'MiniMax', hint: 'MiniMax-M4' },
    { id: 'vercel', label: 'Vercel AI Gateway', hint: 'anthropic/claude-opus-5' },
    { id: 'tencent', label: 'Tencent Hunyuan', hint: 'hunyuan-turbos-latest' },
    { id: 'sarvam', label: 'Sarvam AI', hint: 'sarvam-105b' },
    { id: 'upstage', label: 'Upstage', hint: 'solar-pro-4' },
    { id: 'azure_openai', label: 'Azure OpenAI', hint: 'deployment-name' },
    { id: 'custom_openai', label: 'Custom OpenAI-compatible', hint: 'model-id' },
    { id: 'cloudflare_gateway', label: 'Cloudflare AI Gateway', hint: '@cf/meta/llama-3.1-8b-instruct' },
    { id: 'custom_anthropic', label: 'Custom Anthropic-compatible', hint: 'model-id' },
    { id: 'requesty', label: 'Requesty', hint: 'openai/gpt-4o-mini' },
    { id: 'novai', label: 'NovAI', hint: 'gpt-4o-mini' },
    { id: 'cheapllm', label: 'CheapLLM.shop', hint: 'gpt-4o-mini' },
    { id: 'llm7', label: 'LLM7.io', hint: 'gpt-4o-mini' },
    { id: 'modelscope', label: 'ModelScope', hint: 'Qwen/Qwen2.5-72B-Instruct' },
    { id: 'ollama_cloud', label: 'Ollama Cloud', hint: 'gpt-oss:120b' },
    { id: 'clarifai', label: 'Clarifai', hint: 'openai/gpt-4o-mini' },
    { id: 'lambda', label: 'Lambda', hint: 'llama3.3-70b-instruct' },
    { id: 'baseten', label: 'Baseten', hint: 'meta-llama/Llama-3.3-70B-Instruct' },
    { id: 'bedrock_openai', label: 'AWS Bedrock (OpenAI-compat)', hint: 'us.anthropic.claude-3-5-haiku-20241022-v1:0' },
    { id: 'portkey', label: 'Portkey Gateway', hint: 'gpt-4o-mini' },
    { id: 'glama', label: 'Glama Gateway', hint: 'openai/gpt-4o-mini' },
    { id: 'martian', label: 'Martian Gateway', hint: 'openai/gpt-4o-mini' },
    { id: 'nano_gpt', label: 'NanoGPT', hint: 'gpt-4o-mini' },
    { id: 'swarms', label: 'Swarms', hint: 'gpt-4o' },
    { id: 'inference_net', label: 'Inference.net', hint: 'deepseek-ai/DeepSeek-V3' },
    { id: 'cortecs', label: 'Cortecs', hint: 'openai/gpt-4o-mini' },
    { id: 'parasail', label: 'Parasail', hint: 'meta-llama/Llama-3.3-70B-Instruct' },
    { id: 'vultr', label: 'Vultr AI', hint: 'meta-llama/llama-3.3-70b-instruct' },
    { id: 'electronhub', label: 'ElectronHub', hint: 'gpt-4o-mini' },
    { id: 'shuttleai', label: 'ShuttleAI', hint: 'gpt-4o-mini' },
    { id: 'ark_doubao', label: 'Volcengine Ark (Doubao)', hint: 'doubao-seed-1.6' },
    { id: 'qianfan', label: 'Baidu Qianfan (ERNIE)', hint: 'ernie-4.5-turbo' },
    { id: 'spark', label: 'iFlytek Spark', hint: 'generalv3.5' },
    { id: 'zhinao', label: '360 Zhinao', hint: '360gpt-pro' },
    { id: 'kilocode', label: 'Kilo Code', hint: 'claude-sonnet-4' },
    { id: 'agnes_ai', label: 'Agnes AI', hint: 'gpt-4o-mini' },
    { id: 'gonka', label: 'Gonka Broker', hint: 'gpt-4o-mini' },
    { id: 'perch_ai', label: 'Perch AI', hint: 'gpt-4o-mini' },
    { id: 'freeaiapikey', label: 'FreeAIapikey', hint: 'gpt-4o-mini' },
    { id: 'free_ai', label: 'Free.ai', hint: 'gpt-4o-mini' },
    { id: 'opencode_zen', label: 'OpenCode Zen', hint: 'grok-code' }
  ];


  /* =====================================================================
     Chat transport
     ===================================================================== */
  function endpoint() {
    return (A.state.api.endpoint || '').trim().replace(/\/$/, '');
  }

  function requireEndpoint() {
    const ep = endpoint();
    if (!ep) throw new Error('Endpoint Worker belum diatur. Isi URL Cloudflare Worker di Owner Panel → Model & API terlebih dahulu.');
    return ep;
  }

  function secureEndpoint(value) {
    if (!value) return false;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    } catch (e) {
      return false;
    }
  }

  /* Fetch JSON generik ke Worker; error dilempar dengan .code dan .status. */
  async function workerFetch(path, init) {
    const ep = requireEndpoint();
    const res = await fetch(ep + path, init);
    const data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      const error = new Error(data.message || data.error || ('HTTP ' + res.status));
      error.code = data.error || 'request_failed';
      error.status = res.status;
      throw error;
    }
    return data;
  }

  /* Headers owner: JWT sesi + header x-owner-token (jika tersimpan di state). */
  async function ownerTokenHeaders() {
    const headers = Object.assign({}, await authHeaders());
    const ownerToken = (A.state.api && A.state.api.ownerToken) || '';
    if (ownerToken) headers['x-owner-token'] = ownerToken;
    return headers;
  }

  /* Mapping field skills: kontrak worker {nama_skill,deskripsi,prompt_skill,icon,min_tier,aktif}
     ke bentuk internal frontend {id,name,desc,prompt,icon,tier,active}. */
  function skillFromServer(row) {
    return {
      id: row.nama_skill || row.id || ('skill_' + Math.random().toString(36).slice(2, 9)),
      name: row.nama_skill || row.name || '',
      desc: row.deskripsi || row.desc || '',
      prompt: row.prompt_skill || row.prompt || '',
      icon: row.icon || 'wand',
      tier: row.min_tier || row.tier || 'FREE',
      active: row.aktif !== undefined ? !!row.aktif : row.active !== false,
      createdAt: row.created_at || row.createdAt || null
    };
  }
  function skillToServer(skill) {
    return {
      nama_skill: skill.name || skill.id || '',
      deskripsi: skill.desc || '',
      prompt_skill: skill.prompt || '',
      icon: skill.icon || 'wand',
      min_tier: skill.tier || 'FREE',
      aktif: skill.active !== false
    };
  }

  async function authRequest(path, body, token) {
    const ep = endpoint();
    if (!ep) throw new Error('Isi URL Cloudflare Worker di Owner Panel → Model & API terlebih dahulu.');
    const headers = { 'content-type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(ep + path, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(body || {})
    });
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      const error = new Error(data.message || data.error || ('HTTP ' + response.status));
      error.code = data.error || 'auth_failed';
      throw error;
    }
    return data;
  }

  async function profileForToken(token) {
    const ep = endpoint();
    if (!ep) throw new Error('Worker ASYAAI belum dikonfigurasi.');
    const response = await fetch(ep + '/auth/profile', {
      headers: { Authorization: 'Bearer ' + token }
    });
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok || !data.user) {
      const error = new Error(data.message || 'Profil tidak dapat dimuat dari server ASYAAI.');
      error.code = data.error || 'auth_profile_failed';
      throw error;
    }
    return data.user;
  }

  async function signIn(path, body, provider) {
    const session = await authRequest(path, body);
    if (!session.access_token) {
      return { session: null, user: null, confirmationRequired: true };
    }
    const user = await profileForToken(session.access_token);
    user.authProvider = provider || 'manual';
    return { session: session, user: user };
  }

  async function authHeaders() {
    const headers = { 'x-asyaai-fp': A.store.fingerprint() };
    let session = A.store.authSession();
    if (!session || !session.access_token) return headers;
    if (session.refresh_token && session.expires_at && session.expires_at <= Math.floor(Date.now() / 1000) + 60) {
      try {
        session = await authRequest('/auth/refresh', { refresh_token: session.refresh_token });
        A.store.setAuthSession(session);
      } catch (error) {
        A.store.setAuthSession(null);
        error.code = 'unauthorized';
        throw error;
      }
    }
    return { Authorization: 'Bearer ' + session.access_token };
  }

  function sseParse(chunk, onEvent, onMeta) {
    chunk.split('\n').forEach(function (line) {
      line = line.trim();
      if (!line.startsWith('data:')) return;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') return;
      try {
        const obj = JSON.parse(data);
        if (obj.event && onMeta) { onMeta(obj); return; }
        const delta = obj.delta || obj.content || (obj.choices && obj.choices[0] && obj.choices[0].delta && obj.choices[0].delta.content) || '';
        if (delta) onEvent(delta);
      } catch (e) {
        onEvent(data);
      }
    });
  }

  A.api = {
    config: async function (force) {
      const ep = endpoint();
      if (!ep) throw new Error('Worker ASYAAI belum dikonfigurasi.');
      if (!force && publicConfig && publicConfigEndpoint === ep && Date.now() - publicConfigAt < 30000) return publicConfig;
      if (!force && publicConfigLoading && publicConfigLoadingEndpoint === ep) return publicConfigLoading;
      const generation = ++publicConfigGeneration;
      const request = (async function () {
        const response = await fetch(ep + '/config');
        const data = await response.json().catch(function () { return {}; });
        if (!response.ok) {
          const error = new Error(data.message || data.error || ('HTTP ' + response.status));
          error.code = data.error || 'config_failed';
          throw error;
        }
        if (generation === publicConfigGeneration) {
          publicConfig = data;
          publicConfigAt = Date.now();
          publicConfigEndpoint = ep;
          document.dispatchEvent(new CustomEvent('asyaai:config'));
        }
        return data;
      })();
      publicConfigLoading = request;
      publicConfigLoadingEndpoint = ep;
      try { return await request; }
      finally {
        if (publicConfigLoading === request) {
          publicConfigLoading = null;
          publicConfigLoadingEndpoint = '';
        }
      }
    },
    ownerPanelEnabled: function () {
      return !!(publicConfig && publicConfig.features && publicConfig.features.ownerPanel);
    },
    imageConfig: function () {
      return publicConfig && publicConfig.image
        ? Object.assign({ ready: true }, publicConfig.image)
        : { ready: false, enabled: false, models: [], defaultModel: '' };
    },
    get byokProviders() {
      return publicConfig && Array.isArray(publicConfig.providers) && publicConfig.providers.length
        ? publicConfig.providers
        : BYOK_PROVIDERS;
    },
    setByok: function (mode, provider, model) {
      byokGeneration++;
      byokLoading = null;
      byokLoadError = null;
      byokByMode[mode === 'deep' ? 'deep' : 'main'] = {
        provider: provider,
        model: model
      };
    },
    clearByok: function (mode) {
      byokGeneration++;
      byokLoading = null;
      byokByMode[mode === 'deep' ? 'deep' : 'main'] = null;
    },
    clearAllByok: function () {
      byokByMode.main = null;
      byokByMode.deep = null;
      byokLoaded = false;
      byokLoadError = null;
      byokGeneration++;
      byokLoading = null;
    },
    byokStatusLoaded: function () { return byokLoaded; },
    byokStatusError: function () { return byokLoadError; },
    invalidateByokStatus: function () {
      byokLoaded = false;
      byokLoadError = null;
      byokByMode.main = null;
      byokByMode.deep = null;
      byokGeneration++;
      byokLoading = null;
    },
    // Owner-only: issues keys that are written to license_keys, so activation
    // can actually find them.
    generateLicenses: async function (input) {
      const ep = endpoint();
      if (!ep) throw new Error('Layanan gateway sedang tidak terhubung. Muat ulang halaman.');
      const headers = await authHeaders();
      headers['content-type'] = 'application/json';
      const ownerToken = (A.state.api && A.state.api.ownerToken) || '';
      if (ownerToken) headers['x-owner-token'] = ownerToken;
      const response = await fetch(ep + '/admin/licenses', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(input || {})
      });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) throw new Error(data.message || data.error || ('HTTP ' + response.status));
      return data;
    },
    // Fire-and-forget trail for the owner console. Never blocks a user action.
    activity: async function (action, detail) {
      const ep = endpoint();
      const session = A.store && A.store.authSession && A.store.authSession();
      if (!ep || !session || !session.access_token) return;
      try {
        const headers = await authHeaders();
        headers['content-type'] = 'application/json';
        await fetch(ep + '/activity', {
          method: 'POST',
          headers: headers,
          body: JSON.stringify({ action: action, detail: detail || '' })
        });
      } catch (error) {
        console.warn('activity log skipped:', error.message);
      }
    },
    byokStatus: function (mode) {
      const saved = byokByMode[mode === 'deep' ? 'deep' : 'main'];
      return saved ? { provider: saved.provider, model: saved.model } : null;
    },
    loadByokStatus: async function (force) {
      if (!force && byokLoaded) return byokByMode;
      if (!force && byokLoading) return byokLoading;
      const session = A.store && A.store.authSession && A.store.authSession();
      if (!session || !session.access_token) {
        byokByMode.main = null;
        byokByMode.deep = null;
        byokLoaded = true;
        byokLoadError = null;
        return byokByMode;
      }
      const ep = endpoint();
      if (!ep) throw new Error('Gateway belum terhubung — status BYOK tidak dapat dimuat.');
      if (!secureEndpoint(ep)) throw new Error('BYOK hanya dikirim melalui HTTPS (localhost diizinkan untuk development).');
      const generation = ++byokGeneration;
      const request = (async function () {
        const headers = await authHeaders();
        const response = await fetch(ep + '/byok', { headers: headers });
        const data = await response.json().catch(function () { return {}; });
        if (!response.ok) {
          const error = new Error(data.message || data.error || ('HTTP ' + response.status));
          error.code = data.error || 'byok_status_failed';
          throw error;
        }
        if (generation !== byokGeneration) return byokByMode;
        byokByMode.main = null;
        byokByMode.deep = null;
        (data.credentials || []).forEach(function (item) {
          if (item.mode === 'main' || item.mode === 'deep') {
            byokByMode[item.mode] = { provider: item.provider, model: item.model };
          }
        });
        byokLoaded = true;
        byokLoadError = null;
        return byokByMode;
      })();
      byokLoading = request;
      try { return await request; }
      catch (error) {
        if (generation === byokGeneration) {
          byokLoaded = true;
          byokLoadError = error;
        }
        throw error;
      }
      finally { if (byokLoading === request) byokLoading = null; }
    },
    saveByok: async function (mode, provider, apiKey, model, passphrase) {
      const ep = endpoint();
      if (!ep) throw new Error('Gateway belum terhubung — BYOK tidak dapat diaktifkan.');
      if (!secureEndpoint(ep)) throw new Error('BYOK hanya dikirim melalui HTTPS (localhost diizinkan untuk development).');
      if (!A.crypto.available()) throw new Error('Browser ini tidak mendukung Web Crypto untuk menyegel key.');
      const phrase = String(passphrase || '');
      if (phrase.length < 8) throw new Error('Passphrase BYOK minimal 8 karakter.');
      const headers = await authHeaders();
      if (!headers.Authorization) throw new Error('Login diperlukan untuk menyimpan key di gateway.');
      const selectedMode = mode === 'deep' ? 'deep' : 'main';
      // Seal locally; only the sealed blob is stored. `testKey` is used once by
      // the Worker for a reachability check and is never persisted.
      const salt = A.crypto.randomSalt();
      const iterations = 210000;
      const wrapKey = await A.crypto.deriveKey(phrase, salt, iterations);
      const sealed = await A.crypto.seal(wrapKey, apiKey);
      const response = await fetch(ep + '/byok', {
        method: 'POST',
        headers: Object.assign({ 'content-type': 'application/json' }, headers),
        body: JSON.stringify({
          mode: selectedMode,
          provider: provider,
          model: model,
          testKey: apiKey,
          envelope: {
            ciphertext: sealed.ciphertext,
            iv: sealed.iv,
            salt: salt,
            iterations: iterations,
          },
        }),
      });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) {
        const error = new Error(data.message || data.error || ('HTTP ' + response.status));
        error.code = data.error || 'byok_save_failed';
        throw error;
      }
      this.setByok(selectedMode, data.provider, data.model);
      byokUnlocked[selectedMode] = { provider: data.provider, model: data.model, key: apiKey };
      byokLoadError = null;
      return data;
    },
    byokUnlocked: function (mode) {
      return byokUnlocked[mode === 'deep' ? 'deep' : 'main'];
    },
    unlockByok: async function (mode, passphrase) {
      const ep = endpoint();
      if (!ep) throw new Error('Worker belum dikonfigurasi.');
      if (!A.crypto.available()) throw new Error('Browser ini tidak mendukung Web Crypto.');
      const selectedMode = mode === 'deep' ? 'deep' : 'main';
      const headers = await authHeaders();
      if (!headers.Authorization) throw new Error('Login diperlukan untuk membuka BYOK.');
      const response = await fetch(ep + '/byok', { headers: headers });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) throw new Error(data.message || 'Status BYOK tidak dapat dimuat.');
      const row = (data.credentials || []).find(function (item) { return item.mode === selectedMode; });
      if (!row || !row.sealed) throw new Error('BYOK belum tersimpan untuk mode ini.');
      const wrapKey = await A.crypto.deriveKey(passphrase, row.sealed.salt, row.sealed.iterations);
      let plain;
      try {
        plain = await A.crypto.open(wrapKey, row.sealed.ciphertext, row.sealed.iv);
      } catch (cause) {
        throw new Error('Passphrase salah atau key tidak dapat dibuka.');
      }
      byokByMode[selectedMode] = { provider: row.provider, model: row.model };
      byokUnlocked[selectedMode] = { provider: row.provider, model: row.model, key: plain };
      return byokUnlocked[selectedMode];
    },
    setPlugin: async function (plugin, connected) {
      const ep = endpoint();
      if (!ep) throw new Error('Worker belum dikonfigurasi.');
      const headers = await authHeaders();
      if (!headers.Authorization) throw new Error('Login diperlukan untuk menyinkronkan plugin.');
      const response = await fetch(ep + '/plugins', {
        method: 'POST',
        headers: Object.assign({ 'content-type': 'application/json' }, headers),
        body: JSON.stringify({ plugin: plugin, connected: !!connected })
      });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) {
        const error = new Error(data.message || data.error || ('HTTP ' + response.status));
        error.code = data.error || 'plugin_sync_failed';
        throw error;
      }
      return data;
    },
    deleteByok: async function (mode) {
      const ep = endpoint();
      if (!ep) throw new Error('Worker belum dikonfigurasi.');
      const headers = await authHeaders();
      if (!headers.Authorization) throw new Error('Login diperlukan untuk menghapus BYOK.');
      const selectedMode = mode === 'deep' ? 'deep' : 'main';
      const response = await fetch(ep + '/byok?mode=' + selectedMode, {
        method: 'DELETE',
        headers: headers
      });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) {
        const error = new Error(data.message || data.error || ('HTTP ' + response.status));
        error.code = data.error || 'byok_delete_failed';
        throw error;
      }
      this.clearByok(selectedMode);
      byokUnlocked[selectedMode] = null;
      return data;
    },
    activateLicense: async function (key) {
      const headers = await authHeaders();
      if (!headers.Authorization) throw new Error('Login diperlukan untuk aktivasi license produksi.');
      const response = await fetch(endpoint() + '/license/activate', {
        method: 'POST',
        headers: Object.assign({ 'content-type': 'application/json' }, headers),
        body: JSON.stringify({ key: key })
      });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) {
        const error = new Error(data.message || data.error || 'Aktivasi license gagal.');
        error.code = data.error || 'license_activation_failed';
        throw error;
      }
      return data;
    },
    submitPaymentProof: async function (membership, method, runtimeId, proof) {
      const ep = endpoint();
      if (!ep) throw new Error('Worker belum dikonfigurasi.');
      if (!secureEndpoint(ep)) throw new Error('Bukti pembayaran hanya boleh dikirim melalui HTTPS.');
      const headers = await authHeaders();
      if (!headers.Authorization) throw new Error('Login diperlukan untuk mengirim bukti pembayaran.');
      const form = new FormData();
      form.append('membership', membership);
      form.append('method', method);
      form.append('runtime_id', runtimeId);
      form.append('proof', proof, proof.name || 'transaction-proof');
      const response = await fetch(ep + '/payments/proof', {
        method: 'POST',
        headers: headers,
        body: form
      });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) {
        const error = new Error(data.message || data.error || ('HTTP ' + response.status));
        error.code = data.error || 'payment_submission_failed';
        throw error;
      }
      return data;
    },
    canUseLocalDemo: function () {
      return location.protocol === 'file:' || location.hostname === 'localhost' ||
        location.hostname === '127.0.0.1' || location.hostname === '[::1]';
    },
    authRegister: function (name, email, password) {
      return signIn('/auth/register', { name: name, email: email, password: password }, 'manual');
    },
    authLogin: function (email, password) {
      return signIn('/auth/login', { email: email, password: password }, 'manual');
    },
    authProfile: profileForToken,
    authHeaders: authHeaders,
    authVerifyOtp: async function (email, token) {
      const response = await fetch(endpoint() + '/auth/otp-verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email, token: token })
      });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) {
        const error = new Error(data.message || data.error || 'Kode OTP salah atau kedaluwarsa.');
        error.code = data.error || 'otp_failed';
        throw error;
      }
      return data;
    },
    authForgot: async function (email, redirectTo) {
      const response = await fetch(endpoint() + '/auth/forgot', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email, redirect_to: redirectTo || window.location.origin })
      });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) {
        const error = new Error(data.message || data.error || 'Permintaan reset gagal.');
        error.code = data.error || 'forgot_failed';
        throw error;
      }
      return data;
    },
    authUpdatePassword: async function (password) {
      const headers = await authHeaders();
      if (!headers.Authorization) throw new Error('Sesi login sudah berakhir. Silakan masuk kembali.');
      const response = await fetch(endpoint() + '/auth/password', {
        method: 'POST',
        headers: Object.assign({ 'content-type': 'application/json' }, headers),
        body: JSON.stringify({ password: password })
      });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) {
        const error = new Error(data.message || data.error || 'Password gagal diperbarui.');
        error.code = data.error || 'password_update_failed';
        throw error;
      }
      return data;
    },
    startGoogleAuth: async function () {
      const ep = endpoint();
      if (!ep) throw new Error('Gateway belum terhubung. Muat ulang halaman, lalu coba lagi.');
      const callback = window.location.origin + window.location.pathname;
      const target = ep + '/auth/google?redirect_to=' + encodeURIComponent(callback);
      // Probe first: if Google OAuth is not enabled upstream, stay on page
      // with a clear message instead of landing on a raw JSON error.
      try {
        const probe = await fetch(target, { redirect: 'manual' });
        if (!probe.ok && probe.type !== 'opaqueredirect') {
          const data = await probe.json().catch(function () { return {}; });
          throw new Error(data.message || 'Google OAuth belum aktif. Pakai login email/password dulu.');
        }
      } catch (error) {
        if (error.message && error.message.indexOf('belum aktif') !== -1) throw error;
        // Network-level failure of the probe itself: still try the redirect.
      }
      window.location.assign(target);
    },

    hasEndpoint: function (agentId) {
      const agent = (A.state.owner.agents || []).find(function (item) { return item.id === agentId; });
      return !!((agent && agent.endpoint && agent.endpoint.trim()) || endpoint());
    },

    /**
     * Owner-only telemetry for the monitoring console.
     * Needs a verified owner session (JWT) or the stored owner token.
     */
    ownerOverview: async function (hours) {
      const ep = endpoint();
      if (!ep) throw new Error('Worker ASYAAI belum dikonfigurasi.');
      const headers = Object.assign({}, await authHeaders());
      const ownerToken = (A.state.api && A.state.api.ownerToken) || '';
      if (ownerToken) headers['x-owner-token'] = ownerToken;
      const response = await fetch(ep + '/admin/overview?hours=' + encodeURIComponent(hours || 24), { headers: headers });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) {
        const error = new Error(data.message || data.error || 'HTTP ' + response.status);
        error.code = data.error || 'admin_overview_failed';
        throw error;
      }
      return data;
    },

    /** Owner CRUD for the live Cloudflare API Gateway control plane. */
    gatewayAdmin: async function (resource, options) {
      const ep = endpoint();
      if (!ep) throw new Error('Worker ASYAAI belum dikonfigurasi.');
      const opts = options || {};
      const headers = Object.assign({}, await authHeaders());
      let path = '/api/admin/' + encodeURIComponent(resource);
      if (opts.id) path += '/' + encodeURIComponent(opts.id);
      const query = new URLSearchParams();
      Object.keys(opts.query || {}).forEach(function (key) {
        if (opts.query[key] !== '' && opts.query[key] != null) query.set(key, String(opts.query[key]));
      });
      if (query.toString()) path += '?' + query.toString();
      const init = { method: opts.method || 'GET', headers: headers };
      if (opts.body !== undefined) {
        headers['content-type'] = 'application/json';
        init.body = JSON.stringify(opts.body);
      }
      const response = await fetch(ep + path, init);
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) {
        const message = data.error && data.error.message || data.message || data.error || 'HTTP ' + response.status;
        const error = new Error(message);
        error.code = data.error && data.error.code || data.error || 'gateway_admin_failed';
        throw error;
      }
      return data;
    },

    /**
     * Stream a chat completion via the Worker. No local demo engine.
     * opts: { messages, mode, onDelta, onDone(fullText), onError, signal }
     */
    chat: async function (opts) {
      const mode = opts.mode === 'deep' ? 'deep' : 'main';
      const activeByok = byokByMode[mode];
      const modelChoice = opts.model && opts.model !== 'auto' && opts.model !== 'custom' ? String(opts.model) : '';
      const isByokChoice = modelChoice.indexOf('byok::') === 0;
      const byokChoiceParts = isByokChoice ? modelChoice.slice(6).split('::') : [];
      const useByok = isByokChoice && byokChoiceParts.length === 2 && activeByok &&
        activeByok.provider === byokChoiceParts[0] && activeByok.model === byokChoiceParts[1];
      if (useByok) {
        const unlocked = byokUnlocked[mode];
        if (!unlocked || unlocked.provider !== byokChoiceParts[0] || unlocked.model !== byokChoiceParts[1]) {
          const error = new Error('Buka kunci BYOK di LLM Gateway sebelum memakai key ini.');
          error.code = 'byok_locked';
          error.userMessage = error.message;
          throw error;
        }
      }
      const messages = opts.messages || [];
      const chosenAgent = (A.state.owner.agents || []).find(function (agent) { return agent.id === opts.agent; });
      const customAgentEndpoint = chosenAgent && chosenAgent.endpoint ? chosenAgent.endpoint.trim().replace(/\/$/, '') : '';
      const activeEndpoint = useByok ? endpoint() : (customAgentEndpoint || endpoint());

      if (isByokChoice && !useByok) {
        const error = new Error('Status BYOK tidak cocok. Muat ulang konfigurasi gateway.');
        error.code = 'byok_status_mismatch';
        error.userMessage = error.message;
        throw error;
      }
      if (!activeEndpoint && useByok) {
        const error = new Error('BYOK perlu gateway Worker yang terhubung.');
        error.code = 'byok_gateway_missing';
        error.userMessage = error.message;
        throw error;
      }
      if (useByok && !secureEndpoint(activeEndpoint)) {
        const error = new Error('BYOK hanya dikirim melalui HTTPS (localhost diizinkan untuk development).');
        error.code = 'insecure_byok_gateway';
        error.userMessage = error.message;
        throw error;
      }
      if (!activeEndpoint) {
        const error = new Error('Endpoint Worker belum diatur. Isi URL Cloudflare Worker di Owner Panel → Model & API terlebih dahulu.');
        error.code = 'endpoint_not_configured';
        error.userMessage = error.message;
        throw error;
      }

      const controller = new AbortController();
      const onAbort = function () { controller.abort(); };
      if (opts.signal) opts.signal.addEventListener('abort', onAbort);

      try {
        const useWorker = useByok || (!customAgentEndpoint && activeEndpoint === (A.state.api.endpoint || '').trim().replace(/\/$/, ''));
        const modelKey = mode === 'deep' ? 'DEEP-AI' : A.store.modeTierId('main');
        const byokModelChoice = useByok ? byokChoiceParts[1] : '';
        const splitChoice = modelChoice.indexOf('::');
        const preferredProvider = useByok ? byokChoiceParts[0] : splitChoice > 0 ? modelChoice.slice(0, splitChoice) : '';
        const preferredModel = useByok ? byokModelChoice : splitChoice > 0 ? modelChoice.slice(splitChoice + 2) : modelChoice;
        const media = Array.isArray(opts.attachments)
          ? opts.attachments.filter(function (a) { return a && a.data && a.mimeType; })
          : [];
        const mediaCaps = media.map(function (a) {
          return a.kind === 'document' ? 'document' : 'vision';
        });
        const wantsCaps = Array.from(new Set(
          (Array.isArray(opts.capabilities) ? opts.capabilities : []).concat(mediaCaps)
        ));
        const body = {
          mode: mode,
          profile: opts.profile === 'coding' ? 'coding' : mode === 'deep' ? 'deep' : 'general',
          agent: opts.agent || 'asyaai',
          messages: messages.map(function (m, index) {
            const isLast = index === messages.length - 1 && m.role === 'user';
            if (!isLast || !media.length) return { role: m.role, content: m.content };
            return {
              role: m.role,
              content: [{ type: 'text', text: m.content }].concat(media.map(function (a) {
                return {
                  type: a.kind === 'document' ? 'document' : 'image',
                  mimeType: a.mimeType,
                  data: a.data,
                };
              })),
            };
          }),
          language: opts.language === 'en' ? 'en' : 'id',
          model: preferredModel
            ? preferredModel
            : (useWorker ? 'auto' : (A.state.owner.models || {})[modelKey]),
          provider: preferredProvider || undefined,
          capabilities: wantsCaps.length ? wantsCaps : undefined,
          useByok: useByok,
          byokKey: useByok ? byokUnlocked[mode].key : undefined,
          temperature: Number(A.state.owner.temperature || 0.7),
          stream: true
        };
        const headers = { 'content-type': 'application/json' };
        if (useWorker) {
          // Owner tier test: the Worker only honours this header for a verified owner session.
          headers['x-asyaai-tier'] = opts.tier || A.store.modeTierId(mode);
          headers['x-asyaai-mode'] = mode;
          Object.assign(headers, await authHeaders());
        }
        const res = await fetch(activeEndpoint + (useWorker ? '/chat' : ''), {
          method: 'POST',
          headers: headers,
          body: JSON.stringify(body),
          signal: controller.signal
        });
        if (!res.ok) {
          let info = {};
          try { info = await res.json(); } catch (e) {}
          const err = new Error(info.message || ('HTTP ' + res.status));
          err.code = info.error || 'http_' + res.status;
          err.userMessage = info.message;
          throw err;
        }

        const ctype = res.headers.get('content-type') || '';
        let full = '';
        if (ctype.includes('text/event-stream') && res.body && res.body.getReader) {
          const reader = res.body.getReader();
          const dec = new TextDecoder();
          let buf = '';
          for (;;) {
            const r = await reader.read();
            if (r.done) break;
            buf += dec.decode(r.value, { stream: true });
            const parts = buf.split('\n\n');
            buf = parts.pop() || '';
            parts.forEach(function (p) { sseParse(p, function (d) { full += d; opts.onDelta && opts.onDelta(d); }, opts.onMeta); });
          }
          if (buf) sseParse(buf, function (d) { full += d; opts.onDelta && opts.onDelta(d); }, opts.onMeta);
        } else {
          const data = await res.json();
          full = data.content || data.text || (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
          if (!full) throw new Error('Empty response');
          opts.onDelta && opts.onDelta(full);
        }
        if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
        opts.onDone && opts.onDone(full);
        return full;
      } catch (err) {
        if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
        if (err && err.name === 'AbortError') throw err;
        if (!err.userMessage) {
          err.userMessage = 'Koneksi Worker/provider gagal: ' + (err.message || 'kesalahan jaringan') +
            '. Periksa URL Worker, CORS, dan konfigurasi provider.';
        }
        throw err;
      }
    },

    /* ================= Kontrak API ASYAAI (Worker) ================= */

    /* GET /plugins — status koneksi plugin milik user yang login. */
    restorePlugins: async function () {
      const headers = await authHeaders();
      if (!headers.Authorization) return [];
      const data = await workerFetch('/plugins', { headers: headers });
      return data.plugins || [];
    },

    /* GET /chats — ringkasan chat per akun (tanpa isi pesan). */
    listChats: async function () {
      const headers = await authHeaders();
      if (!headers.Authorization) return [];
      const data = await workerFetch('/chats', { headers: headers });
      return data.chats || [];
    },

    /* GET /chats?id=<chat_id> — satu chat lengkap dengan messages. */
    getChat: async function (id) {
      const headers = await authHeaders();
      if (!headers.Authorization) return null;
      const data = await workerFetch('/chats?id=' + encodeURIComponent(id), { headers: headers });
      return data.chat || null;
    },

    /* POST /chats — upsert chat per (user_id, id). */
    saveChat: async function (chat) {
      const headers = await authHeaders();
      if (!headers.Authorization) throw new Error('Login diperlukan untuk sinkronisasi chat.');
      return await workerFetch('/chats', {
        method: 'POST',
        headers: Object.assign({ 'content-type': 'application/json' }, headers),
        body: JSON.stringify({
          id: chat.id,
          title: chat.title || 'Chat baru',
          mode: chat.mode === 'deep' ? 'deep' : 'main',
          messages: chat.messages || []
        })
      });
    },

    /* DELETE /chats?id=<chat_id> */
    deleteChat: async function (id) {
      const headers = await authHeaders();
      if (!headers.Authorization) throw new Error('Login diperlukan untuk menghapus chat di akun.');
      return await workerFetch('/chats?id=' + encodeURIComponent(id), { method: 'DELETE', headers: headers });
    },

    /* POST /suggest — 3 saran lanjutan dari <=12 pesan terakhir. */
    suggest: async function (messages) {
      const headers = await authHeaders();
      if (!headers.Authorization) throw new Error('Login diperlukan untuk saran lanjutan.');
      const tail = (messages || [])
        .filter(function (m) { return m && m.role && m.content; })
        .slice(-12)
        .map(function (m) { return { role: m.role, content: String(m.content).slice(0, 4000) }; });
      const data = await workerFetch('/suggest', {
        method: 'POST',
        headers: Object.assign({ 'content-type': 'application/json' }, headers),
        body: JSON.stringify({ messages: tail })
      });
      return data.suggestions || [];
    },

    /* POST /voice multipart — transkripsi audio (whisper-1 di Worker). */
    transcribeVoice: async function (blob, lang) {
      const headers = await authHeaders();
      if (!headers.Authorization) throw new Error('Login diperlukan untuk voice input.');
      const form = new FormData();
      form.append('audio', blob, blob && blob.name ? blob.name : 'voice.webm');
      if (lang) form.append('lang', lang);
      try {
        return await workerFetch('/voice', { method: 'POST', headers: headers, body: form });
      } catch (error) {
        if (error.status === 503) error.code = 'voice_not_configured';
        throw error;
      }
    },

    /* POST /voice JSON — TTS (tts-1 di Worker) → { audioBase64, mime }. */
    speakServer: async function (text) {
      const headers = await authHeaders();
      if (!headers.Authorization) throw new Error('Login diperlukan untuk TTS server.');
      try {
        return await workerFetch('/voice', {
          method: 'POST',
          headers: Object.assign({ 'content-type': 'application/json' }, headers),
          body: JSON.stringify({ text: String(text || '').slice(0, 700) })
        });
      } catch (error) {
        if (error.status === 503) error.code = 'voice_not_configured';
        throw error;
      }
    },

    /* GET /skills — user biasa hanya aktif; owner (requireOwner) melihat semua. */
    listSkills: async function () {
      const headers = await authHeaders();
      const data = await workerFetch('/skills', { headers: headers });
      return (data.skills || []).map(skillFromServer);
    },

    /* POST /mcp/call — jalankan tool MCP terdaftar; butuh login. */
    mcpCall: async function (server, tool, args) {
      const headers = await authHeaders();
      headers['content-type'] = 'application/json';
      return await workerFetch('/mcp/call', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ server: server, tool: tool, arguments: args || {} })
      });
    },

    /* POST /skills (owner) — upsert per PK nama_skill. */
    saveSkill: async function (skill) {
      const headers = await ownerTokenHeaders();
      headers['content-type'] = 'application/json';
      return await workerFetch('/skills', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(skillToServer(skill))
      });
    },

    /* DELETE /skills?nama=<x> (owner). */
    deleteSkill: async function (nama) {
      const headers = await ownerTokenHeaders();
      return await workerFetch('/skills?nama=' + encodeURIComponent(nama), { method: 'DELETE', headers: headers });
    },

    /* GET /admin/byok — ringkasan metadata BYOK user + log aktif (owner). */
    adminByok: async function () {
      const headers = await ownerTokenHeaders();
      const response = await workerFetch('/admin/byok', { headers: headers });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) {
        const error = new Error(data.message || 'Ringkasan BYOK gagal dimuat.');
        error.code = data.error || 'byok_overview_failed';
        throw error;
      }
      return data;
    },

    /* GET /settings — PUBLIK (tanpa auth): harga tier, maintenance, pengumuman, rekening. */
    getSettings: async function () {
      const data = await workerFetch('/settings', {});
      return data.settings || {};
    },

    /* PUT /settings (owner) — upsert app_settings dari object {<key>:<value>}. */
    saveSettings: async function (obj) {
      const headers = await ownerTokenHeaders();
      headers['content-type'] = 'application/json';
      return await workerFetch('/settings', { method: 'PUT', headers: headers, body: JSON.stringify(obj || {}) });
    },

    /* GET /payments (owner). */
    listPayments: async function () {
      const headers = await ownerTokenHeaders();
      const data = await workerFetch('/payments', { headers: headers });
      return data.payments || [];
    },

    /* POST /payments/review (owner) — approve/reject bukti pembayaran. */
    reviewPayment: async function (id, approve) {
      const headers = await ownerTokenHeaders();
      headers['content-type'] = 'application/json';
      return await workerFetch('/payments/review', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ id: id, approve: !!approve })
      });
    },

    /* GET /admin/licenses (owner) — key sudah di-mask di sisi Worker. */
    listLicenses: async function () {
      const headers = await ownerTokenHeaders();
      return await workerFetch('/admin/licenses', { headers: headers });
    },

    generateImage: async function (opts) {
      const workerEndpoint = requireEndpoint();
      const imageConfig = A.api.imageConfig();
      if (!imageConfig.enabled) {
        throw new Error('Image model Worker belum aktif. Hubungkan image model di Worker (Owner Panel → Model & API) terlebih dahulu.');
      }
      const selectedModel = opts.model || 'worker-auto';
      const selectedRoute = selectedModel.indexOf('::') > 0 ? selectedModel.split('::') : [];
      const imageProvider = selectedRoute.length === 2 ? selectedRoute[0] : imageConfig.defaultProvider || '';
      const imageModel = selectedRoute.length === 2
        ? selectedRoute[1]
        : selectedModel === 'worker-auto' ? '' : selectedModel;
      const headers = Object.assign({ 'content-type': 'application/json' }, await authHeaders());
      const res = await fetch(workerEndpoint + '/image', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({
          prompt: opts.prompt, style: opts.style, ratio: opts.ratio,
          provider: imageProvider,
          model: imageModel,
          mode: opts.mode || 'main'
        })
      });
      const data = await res.json().catch(function () { return {}; });
      if (!res.ok) {
        const error = new Error(data.message || data.error || ('HTTP ' + res.status));
        error.code = data.error || 'image_generation_failed';
        throw error;
      }
      const url = data.url || (data.b64 ? 'data:image/png;base64,' + data.b64 : '');
      if (!url) throw new Error('Worker tidak mengembalikan gambar.');
      return { url: url, note: 'Rendered by Worker image model' };
    }
  };

})();
