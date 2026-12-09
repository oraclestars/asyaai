import assert from 'node:assert/strict';
import { test as baseTest } from 'node:test';
import worker from '../src/index.js';

// Reset bucket rate limit per-IP sebelum tiap kasus — bucket in-memory di
// index.js persisten antar test karena IP/uanya sama, sehingga guard anon
// 5 RPM memicu 429 palsu pada test ke-6 dan seterusnya.
const test = (name, options, fn) => {
  if (typeof options === 'function') { fn = options; options = undefined; }
  return baseTest(name, options, (t) => {
    worker._resetRateLimits();
    return fn(t);
  });
};

const originalFetch = globalThis.fetch;

function sseResponse(text) {
  return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: text } }] }) + '\n\ndata: [DONE]\n\n', {
    headers: { 'content-type': 'text/event-stream' }
  });
}

async function postChat(env, body, fetchMock) {
  globalThis.fetch = fetchMock;
  try {
    return await worker.fetch(new Request('https://worker.test/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '203.0.113.1' },
      body: JSON.stringify(body)
    }), { FREE_MODELS_ONLY: 'false', CHAT_ROUTE_ROTATE: 'false', CHAT_GUEST_RPM: '1000', CHAT_GUEST_RPD: '100000', ...env }, { waitUntil: promise => promise }, {});
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test('main chat fails over in configured order and streams the available provider', async () => {
  const calls = [];
  const response = await postChat({
    LLM_ROUTES_MAIN: JSON.stringify([
      { provider: 'groq', model: 'free-chat' },
      { provider: 'cerebras', model: 'backup-chat' }
    ]),
    GROQ_API_KEY: 'groq-test-key',
    CEREBRAS_API_KEY: 'cerebras-test-key'
  }, {
    mode: 'main',
    model: 'auto',
    messages: [{ role: 'user', content: 'main context' }]
  }, async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes('groq.com')) return new Response('quota', { status: 429 });
    return sseResponse('routed');
  });

  assert.equal(response.status, 200);
  assert.deepEqual(calls.map(call => call.url), [
    'https://api.groq.com/openai/v1/chat/completions',
    'https://api.cerebras.ai/v1/chat/completions'
  ]);
  assert.equal(JSON.parse(calls[1].init.body).model, 'backup-chat');
  assert.equal(await response.text().then(text => text.includes('"delta":"routed"')), true);
});

test('selected provider and model are tried before the rest of the route pool', async () => {
  const calls = [];
  const response = await postChat({
    LLM_ROUTES_MAIN: JSON.stringify([
      { provider: 'groq', model: 'first-model' },
      { provider: 'groq', model: 'shared-model' },
      { provider: 'cerebras', model: 'shared-model' }
    ]),
    GROQ_API_KEY: 'groq-test-key',
    CEREBRAS_API_KEY: 'cerebras-test-key'
  }, {
    mode: 'main',
    model: 'shared-model',
    provider: 'cerebras',
    messages: [{ role: 'user', content: 'hello' }]
  }, async url => {
    calls.push(String(url));
    return sseResponse('selected');
  });

  assert.equal(response.status, 200);
  assert.deepEqual(calls, ['https://api.cerebras.ai/v1/chat/completions']);
  await response.text();
});

test('new chat providers use their JSON registry and keep endpoint secrets private', async () => {
  let upstreamRequest;
  const env = {
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'mistral', model: 'mistral-small-latest' }]),
    MISTRAL_API_KEY: 'mistral-secret-test'
  };
  const response = await postChat(env, {
    mode: 'main',
    model: 'auto',
    language: 'en',
    messages: [{ role: 'user', content: 'How does the gateway work?' }]
  }, async (url, init) => {
    upstreamRequest = { url: String(url), init };
    return sseResponse('routed');
  });

  assert.equal(response.status, 200);
  assert.equal(upstreamRequest.url, 'https://api.mistral.ai/v1/chat/completions');
  assert.equal(upstreamRequest.init.headers.Authorization, 'Bearer mistral-secret-test');
  assert.match(JSON.parse(upstreamRequest.init.body).messages[0].content, /Reply in English/);
  await response.text();

  const configResponse = await worker.fetch(new Request('https://worker.test/config'), env, {}, {});
  const publicConfig = await configResponse.text();
  assert.equal(publicConfig.includes('mistral-secret-test'), false);
  assert.equal(publicConfig.includes('MISTRAL_API_KEY'), false);
  assert.equal(publicConfig.includes('api.mistral.ai'), false);
});

test('new OpenAI-compatible providers route through their registered APIs', async () => {
  const providers = [
    { id: 'ai21', model: 'jamba-large', key: 'AI21_API_KEY', value: 'ai21-test-key', base: 'https://api.ai21.com/studio/v1' },
    { id: 'cohere', model: 'command-a-plus-05-2026', key: 'COHERE_API_KEY', value: 'cohere-test-key', base: 'https://api.cohere.ai/compatibility/v1' },
    { id: 'friendli', model: 'zai-org/GLM-5.4', key: 'FRIENDLI_API_KEY', value: 'friendli-test-key', base: 'https://api.friendli.ai/serverless/v1' },
    { id: 'minimax', model: 'MiniMax-M4', key: 'MINIMAX_API_KEY', value: 'minimax-test-key', base: 'https://api.minimax.io/v1' },
    { id: 'vercel', model: 'anthropic/claude-opus-5', key: 'VERCEL_AI_GATEWAY_API_KEY', value: 'vercel-test-key', base: 'https://ai-gateway.vercel.sh/v1' },
    { id: 'tencent', model: 'hunyuan-turbos-latest', key: 'TENCENT_HUNYUAN_API_KEY', value: 'tencent-test-key', base: 'https://api.hunyuan.cloud.tencent.com/v1' },
    { id: 'sarvam', model: 'sarvam-105b', key: 'SARVAM_API_KEY', value: 'sarvam-test-key', base: 'https://api.sarvam.ai/v1' },
    { id: 'upstage', model: 'solar-pro-4', key: 'UPSTAGE_API_KEY', value: 'upstage-test-key', base: 'https://api.upstage.ai/v1' }
  ];

  for (const provider of providers) {
    let upstreamRequest;
    const env = {
      LLM_ROUTES_MAIN: JSON.stringify([{ provider: provider.id, model: provider.model }]),
      [provider.key]: provider.value
    };
    const response = await postChat(env, {
      mode: 'main',
      model: 'auto',
      messages: [{ role: 'user', content: 'hello' }]
    }, async (url, init) => {
      upstreamRequest = { url: String(url), init };
      return sseResponse('ok');
    });

    assert.equal(response.status, 200, provider.id);
    assert.equal(upstreamRequest.url, provider.base + '/chat/completions', provider.id);
    assert.equal(upstreamRequest.init.headers.Authorization, 'Bearer ' + provider.value, provider.id);
    if (provider.id === 'sarvam') assert.equal(upstreamRequest.init.headers['api-subscription-key'], provider.value);
    assert.equal(JSON.parse(upstreamRequest.init.body).model, provider.model, provider.id);
    await response.text();
  }
});

test('Azure OpenAI uses deployment routing, its configured API version, and api-key auth', async () => {
  let upstreamRequest;
  const response = await postChat({
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'azure_openai', model: 'asyaai-chat-prod' }]),
    AZURE_OPENAI_ENDPOINT: 'https://asyaai-resource.openai.azure.com/',
    AZURE_OPENAI_API_VERSION: '2024-10-21',
    AZURE_OPENAI_API_KEY: 'azure-test-key'
  }, {
    mode: 'main',
    messages: [{ role: 'user', content: 'hello' }]
  }, async (url, init) => {
    upstreamRequest = { url: String(url), init };
    return sseResponse('azure response');
  });

  assert.equal(response.status, 200);
  assert.equal(upstreamRequest.url, 'https://asyaai-resource.openai.azure.com/openai/deployments/asyaai-chat-prod/chat/completions?api-version=2024-10-21');
  assert.equal(upstreamRequest.init.headers['api-key'], 'azure-test-key');
  assert.equal(upstreamRequest.init.headers.Authorization, undefined);
  assert.equal(JSON.parse(upstreamRequest.init.body).model, undefined);
  assert.equal(JSON.parse(upstreamRequest.init.body).stream, true);
  await response.text();
});

test('custom OpenAI-compatible routes use a private HTTPS endpoint from Worker config', async () => {
  let upstreamRequest;
  const env = {
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'custom_openai', model: 'custom-chat' }]),
    CUSTOM_OPENAI_BASE_URL: 'https://llm.example.test/v1/',
    CUSTOM_OPENAI_API_KEY: 'custom-test-key'
  };
  const response = await postChat(env, {
    mode: 'main',
    messages: [{ role: 'user', content: 'hello' }]
  }, async (url, init) => {
    upstreamRequest = { url: String(url), init };
    return sseResponse('custom response');
  });

  assert.equal(response.status, 200);
  assert.equal(upstreamRequest.url, 'https://llm.example.test/v1/chat/completions');
  assert.equal(upstreamRequest.init.headers.Authorization, 'Bearer custom-test-key');
  await response.text();

  const configResponse = await worker.fetch(new Request('https://worker.test/config'), env, {}, {});
  const publicConfigText = await configResponse.text();
  assert.equal(publicConfigText.includes('llm.example.test'), false);
  assert.equal(publicConfigText.includes('CUSTOM_OPENAI_API_KEY'), false);
  assert.equal(publicConfigText.includes('custom-test-key'), false);
});

test('Cloudflare AI Gateway routes OpenAI-compatible chat with the account and gateway headers', async () => {
  let upstreamRequest;
  const env = {
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'cloudflare_gateway', model: '@cf/meta/llama-3.1-8b-instruct' }]),
    CLOUDFLARE_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
    CLOUDFLARE_AI_GATEWAY_ID: 'asyaai',
    CLOUDFLARE_API_TOKEN: 'cloudflare-test-token'
  };
  const response = await postChat(env, {
    mode: 'main',
    messages: [{ role: 'user', content: 'hello' }]
  }, async (url, init) => {
    upstreamRequest = { url: String(url), init };
    return sseResponse('cloudflare response');
  });

  assert.equal(response.status, 200);
  assert.equal(upstreamRequest.url, 'https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/ai/v1/chat/completions');
  assert.equal(upstreamRequest.init.headers.Authorization, 'Bearer cloudflare-test-token');
  assert.equal(upstreamRequest.init.headers['cf-aig-gateway-id'], 'asyaai');
  assert.equal(JSON.parse(upstreamRequest.init.body).model, '@cf/meta/llama-3.1-8b-instruct');
  await response.text();
});

test('custom Anthropic-compatible routes use the configured private endpoint', async () => {
  let upstreamRequest;
  const response = await postChat({
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'custom_anthropic', model: 'custom-claude' }]),
    CUSTOM_ANTHROPIC_BASE_URL: 'https://anthropic-compatible.example.test',
    CUSTOM_ANTHROPIC_API_KEY: 'custom-anthropic-key'
  }, {
    mode: 'main',
    messages: [{ role: 'user', content: 'hello' }]
  }, async (url, init) => {
    upstreamRequest = { url: String(url), init };
    return new Response('event: content_block_delta\ndata: ' + JSON.stringify({
      type: 'content_block_delta',
      delta: { type: 'text_delta', text: 'custom response' }
    }) + '\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
  });

  assert.equal(response.status, 200);
  assert.equal(upstreamRequest.url, 'https://anthropic-compatible.example.test/v1/messages');
  assert.equal(upstreamRequest.init.headers['x-api-key'], 'custom-anthropic-key');
  assert.equal(JSON.parse(upstreamRequest.init.body).model, 'custom-claude');
  await response.text();
});

test('configured custom endpoints require HTTPS and Cloudflare routes require valid account/gateway values', async () => {
  const httpEndpoint = await worker.fetch(new Request('https://worker.test/config'), {
    FREE_MODELS_ONLY: 'false',
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'custom_openai', model: 'test-model' }]),
    CUSTOM_OPENAI_BASE_URL: 'http://localhost:9000/v1'
  }, {}, {});
  assert.equal(httpEndpoint.status, 503);
  assert.match((await httpEndpoint.json()).message, /valid HTTPS URL/);

  const missingGateway = await worker.fetch(new Request('https://worker.test/config'), {
    FREE_MODELS_ONLY: 'false',
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'cloudflare_gateway', model: '@cf/meta/llama-3.1-8b-instruct' }]),
    CLOUDFLARE_ACCOUNT_ID: 'not-an-account-id',
    CLOUDFLARE_API_TOKEN: 'cloudflare-test-token'
  }, {}, {});
  assert.equal(missingGateway.status, 503);
  assert.match((await missingGateway.json()).message, /32-character Cloudflare Account ID/);
});

test('chat defaults to Indonesian and only accepts the English language hint', async () => {
  const prompts = [];
  for (const language of [undefined, 'en', 'fr']) {
    const response = await postChat({
      LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'groq', model: 'test-model' }]),
      GROQ_API_KEY: 'groq-test-key'
    }, {
      mode: 'main',
      language,
      messages: [{ role: 'user', content: 'Tolong jelaskan gateway ini.' }]
    }, async (url, init) => {
      prompts.push(JSON.parse(init.body).messages[0].content);
      return sseResponse('ok');
    });
    assert.equal(response.status, 200);
    await response.text();
  }
  assert.match(prompts[0], /Balas dalam Bahasa Indonesia/);
  assert.match(prompts[1], /Reply in English/);
  assert.match(prompts[2], /Balas dalam Bahasa Indonesia/);
});

test('/activity records a login for an authenticated user and rejects anonymous calls', async () => {
  const originalFetch = globalThis.fetch;
  let wrote = null;
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    const method = (init && init.method) || 'GET';
    if (target.includes('/auth/v1/user')) return Response.json({ id: 'user-act', email: 'act@example.test' });
    if (target.includes('/rest/v1/users?select=')) {
      return Response.json([{ id: 'user-act', role: 'user', membership_aktif: 'FREE' }]);
    }
    if (target === 'https://supabase.test/rest/v1/activity_logs' && method === 'POST') {
      wrote = JSON.parse(init.body);
      return new Response(null, { status: 201 });
    }
    throw new Error('Unexpected request: ' + target);
  };
  const env = { SUPABASE_URL: 'https://supabase.test', SUPABASE_SERVICE_KEY: 'service' };
  try {
    const anonymous = await worker.fetch(new Request('https://worker.test/activity', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'login' })
    }), env, { waitUntil: promise => promise }, {});
    assert.equal(anonymous.status, 401);

    const recorded = await worker.fetch(new Request('https://worker.test/activity', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer test-token' },
      body: JSON.stringify({ action: 'login', detail: 'manual' })
    }), env, { waitUntil: promise => promise }, {});
    assert.equal(recorded.status, 200);
    assert.equal(wrote.user_id, 'user-act');
    assert.equal(wrote.aktivitas, 'login');
    assert.equal(wrote.detail, 'manual');

    const rejected = await worker.fetch(new Request('https://worker.test/activity', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer test-token' },
      body: JSON.stringify({ action: 'root-shell' })
    }), env, { waitUntil: promise => promise }, {});
    assert.equal(rejected.status, 400);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('BYOK requires an authenticated user and chat never accepts a plaintext key', async () => {
  const unauthenticated = await worker.fetch(new Request('https://worker.test/byok', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode: 'main', provider: 'openai', model: 'gpt-test', apiKey: 'secret-key' })
  }), {
    SUPABASE_URL: 'https://supabase.test',
    SUPABASE_SERVICE_KEY: 'service-test-key'
  }, {}, {});
  assert.equal(unauthenticated.status, 401);

  const response = await postChat({}, {
    mode: 'main',
    byok: { provider: 'anthropic', apiKey: 'secret-byok-test', model: 'claude-test' },
    messages: [{ role: 'user', content: 'hello' }]
  }, async () => {
    throw new Error('Legacy plaintext BYOK must not reach a provider.');
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, 'byok_key_not_accepted');
});

test('BYOK stores only a browser-sealed blob and requires the key per chat request', async () => {
  const originalFetch = globalThis.fetch;
  const secret = 'secret-byok-test';
  const rawEncryptionKey = new Uint8Array(32).fill(7);
  const encryptionKey = btoa(String.fromCharCode.apply(null, Array.from(rawEncryptionKey)));
  let storedRecord = null;
  let providerRequest = null;
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    const method = init && init.method || 'GET';
    if (target === 'https://supabase.test/auth/v1/user') {
      return Response.json({ id: 'user-byok', email: 'user@example.test' });
    }
    if (target.includes('/rest/v1/users?')) {
      return Response.json([{ id: 'user-byok', role: 'user', membership_aktif: 'PRO' }]);
    }
    if (target.includes('/rest/v1/byok_credentials?on_conflict=')) {
      storedRecord = JSON.parse(init.body);
      assert.equal(storedRecord.encrypted_key.includes(secret), false);
      assert.equal(init.headers.Prefer, 'resolution=merge-duplicates,return=minimal');
      return new Response(null, { status: 201 });
    }
    if (target.includes('/rest/v1/byok_credentials?select=provider,model&')) {
      return Response.json(storedRecord ? [{ provider: storedRecord.provider, model: storedRecord.model }] : []);
    }
    if (target.includes('/rest/v1/byok_credentials?select=mode,provider,model')) {
      return Response.json(storedRecord ? [{
        mode: storedRecord.mode,
        provider: storedRecord.provider,
        model: storedRecord.model,
        updated_at: '2026-01-01T00:00:00Z',
        encrypted_key: storedRecord.encrypted_key,
        iv: storedRecord.iv,
        kdf_salt: storedRecord.kdf_salt,
        kdf_iterations: storedRecord.kdf_iterations
      }] : []);
    }
    if (target.includes('/rest/v1/byok_credentials?select=mode,provider,model,encrypted_key,iv')) {
      return Response.json(storedRecord ? [storedRecord] : []);
    }
    if (target === 'https://api.anthropic.com/v1/messages') {
      providerRequest = { url: target, init };
      return new Response('event: content_block_delta\ndata: ' + JSON.stringify({
        type: 'content_block_delta',
        delta: { type: 'text_delta', text: 'claude response' }
      }) + '\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
    }
    if (target === 'https://supabase.test/rest/v1/memberships?select=*') return Response.json([]);
    if (target.includes('/rest/v1/usage_logs?select=token_total')) return Response.json([]);
    if (target === 'https://supabase.test/rest/v1/usage_logs' && method === 'POST') return new Response(null, { status: 201 });
    if (target.includes('/rest/v1/byok_credentials?user_id=eq.') && method === 'DELETE') {
      storedRecord = null;
      return new Response(null, { status: 204 });
    }
    throw new Error('Unexpected request: ' + target);
  };

  const env = {
    FREE_MODELS_ONLY: 'false',
    SUPABASE_URL: 'https://supabase.test',
    SUPABASE_SERVICE_KEY: 'service-test-key',
    SUPABASE_ANON_KEY: 'anon-test-key'
  };
  const authHeaders = { Authorization: 'Bearer test-token', 'content-type': 'application/json' };
  try {
    const envelope = {
      ciphertext: 'c2VhbGVkLWNpcGhlcnRleHQtYnl0ZXM=',
      iv: 'c2VhbGVkLWl2',
      salt: 'c2VhbGVkLXNhbHQ=',
      iterations: 210000
    };

    const bare = await worker.fetch(new Request('https://worker.test/byok', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ mode: 'main', provider: 'anthropic', model: 'claude-test', testKey: secret, apiKey: secret })
    }), env, {}, {});
    assert.equal(bare.status, 400);
    assert.equal((await bare.json()).error, 'byok_envelope_required');
    assert.equal(storedRecord, null);

    const saveResponse = await worker.fetch(new Request('https://worker.test/byok', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ mode: 'main', provider: 'anthropic', model: 'claude-test', testKey: secret, envelope })
    }), env, {}, {});
    assert.equal(saveResponse.status, 200);
    assert.equal((await saveResponse.text()).includes(secret), false);
    assert.equal(storedRecord.encrypted_key, envelope.ciphertext);
    assert.equal(storedRecord.kdf_salt, envelope.salt);
    assert.equal(JSON.stringify(storedRecord).includes(secret), false);

    const statusResponse = await worker.fetch(new Request('https://worker.test/byok', {
      headers: { Authorization: 'Bearer test-token' }
    }), env, {}, {});
    const statusText = await statusResponse.text();
    assert.equal(statusResponse.status, 200);
    assert.equal(statusText.includes(secret), false);
    assert.deepEqual(JSON.parse(statusText).credentials.map(({ mode, provider, model }) => ({ mode, provider, model })), [
      { mode: 'main', provider: 'anthropic', model: 'claude-test' }
    ]);

    const lockedResponse = await worker.fetch(new Request('https://worker.test/chat', {
      method: 'POST',
      headers: { ...authHeaders },
      body: JSON.stringify({
        mode: 'main',
        useByok: true,
        provider: 'anthropic',
        model: 'claude-test',
        messages: [{ role: 'user', content: 'hello' }]
      })
    }), env, { waitUntil: promise => promise }, {});
    assert.equal(lockedResponse.status, 400);
    assert.equal((await lockedResponse.json()).error, 'byok_key_required');

    const chatResponse = await worker.fetch(new Request('https://worker.test/chat', {
      method: 'POST',
      headers: { ...authHeaders },
      body: JSON.stringify({
        mode: 'main',
        useByok: true,
        byokKey: secret,
        provider: 'anthropic',
        model: 'claude-test',
        messages: [{ role: 'user', content: 'hello' }]
      })
    }), env, { waitUntil: promise => promise }, {});
    const chatText = await chatResponse.text();
    assert.equal(chatResponse.status, 200);
    assert.equal(providerRequest.url, 'https://api.anthropic.com/v1/messages');
    assert.equal(providerRequest.init.headers['x-api-key'], secret);
    assert.equal(providerRequest.init.headers.Authorization, undefined);
    assert.equal(JSON.parse(providerRequest.init.body).model, 'claude-test');
    assert.equal(chatText.includes('claude response'), true);
    assert.equal(chatText.includes(secret), false);

    const deleteResponse = await worker.fetch(new Request('https://worker.test/byok?mode=main', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer test-token' }
    }), env, {}, {});
    assert.equal(deleteResponse.status, 200);
    assert.equal(storedRecord, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('FREE members are locked to ASYAAI auto-route and BYOK falls back to it', async () => {
  const originalFetch = globalThis.fetch;
  const authHeaders = { Authorization: 'Bearer test-token', 'content-type': 'application/json' };
  const chatRequest = (env, body, fetchMock) => {
    globalThis.fetch = fetchMock;
    return worker.fetch(new Request('https://worker.test/chat', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(body)
    }), env, { waitUntil: promise => promise }, {}).finally(() => { globalThis.fetch = originalFetch; });
  };
  try {
    // FREE tier: BYOK use is rejected even with a valid unlocked key.
    const freeResponse = await chatRequest({
      FREE_MODELS_ONLY: 'false',
      SUPABASE_URL: 'https://supabase.test',
      SUPABASE_SERVICE_KEY: 'service-test-key',
      SUPABASE_ANON_KEY: 'anon-test-key'
    }, {
      mode: 'main',
      useByok: true,
      byokKey: 'secret-byok-test',
      provider: 'anthropic',
      model: 'claude-test',
      messages: [{ role: 'user', content: 'hello' }]
    }, async (url) => {
      const target = String(url);
      if (target === 'https://supabase.test/auth/v1/user') return Response.json({ id: 'user-free', email: 'free@example.test' });
      if (target.includes('/rest/v1/users?')) return Response.json([{ id: 'user-free', role: 'user', membership_aktif: 'FREE' }]);
      throw new Error('FREE BYOK must be rejected before any provider call.');
    });
    assert.equal(freeResponse.status, 403);
    assert.equal((await freeResponse.json()).error, 'byok_membership_required');

    // PRO tier: a failing BYOK provider falls through to the ASYAAI auto-route.
    const calls = [];
    const fallbackResponse = await chatRequest({
      FREE_MODELS_ONLY: 'false',
      SUPABASE_URL: 'https://supabase.test',
      SUPABASE_SERVICE_KEY: 'service-test-key',
      SUPABASE_ANON_KEY: 'anon-test-key',
      LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'groq', model: 'free-chat' }]),
      GROQ_API_KEY: 'groq-test-key'
    }, {
      mode: 'main',
      useByok: true,
      byokKey: 'secret-byok-test',
      provider: 'anthropic',
      model: 'claude-test',
      messages: [{ role: 'user', content: 'hello' }]
    }, async (url, init) => {
      const target = String(url);
      const method = (init && init.method) || 'GET';
      if (target === 'https://supabase.test/auth/v1/user') return Response.json({ id: 'user-byok-fb', email: 'byok@example.test' });
      if (target.includes('/rest/v1/users?')) return Response.json([{ id: 'user-byok-fb', role: 'user', membership_aktif: 'PRO' }]);
      if (target.includes('/rest/v1/byok_credentials?select=provider,model&')) {
        return Response.json([{ provider: 'anthropic', model: 'claude-test' }]);
      }
      if (target.includes('/rest/v1/byok_credentials?select=mode,provider,model')) {
        return Response.json([{ mode: 'main', provider: 'anthropic', model: 'claude-test', updated_at: '2026-01-01T00:00:00Z', encrypted_key: 'x', iv: 'x', kdf_salt: 'x', kdf_iterations: 210000 }]);
      }
      if (target.includes('/rest/v1/usage_logs?select=token_total')) return Response.json([]);
      if (target === 'https://supabase.test/rest/v1/usage_logs' && method === 'POST') return new Response(null, { status: 201 });
      if (target.includes('api.anthropic.com') || target.includes('api.groq.com')) calls.push({ url: target, init });
      if (target === 'https://api.anthropic.com/v1/messages') return new Response('overloaded', { status: 500 });
      if (target === 'https://api.groq.com/openai/v1/chat/completions') {
        return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: 'fallback response' } }] }) + '\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
      }
      throw new Error('Unexpected request: ' + target);
    });
    assert.equal(fallbackResponse.status, 200);
    assert.equal(await fallbackResponse.text().then(text => text.includes('fallback response')), true);
    assert.deepEqual(calls.map(call => call.url), [
      'https://api.anthropic.com/v1/messages',
      'https://api.groq.com/openai/v1/chat/completions'
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('payment proofs are private, authenticated, and accepted only once per runtime', async () => {
  const originalFetch = globalThis.fetch;
  const runtimeId = '20b5c3a0-6638-4f98-8d0a-4df0f7c5e711';
  const payments = [];
  const uploads = [];
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    if (target === 'https://supabase.test/auth/v1/user') {
      return Response.json({ id: 'user-payment', email: 'buyer@example.test' });
    }
    if (target.includes('/rest/v1/users?select=*&id=eq.')) {
      return Response.json([{ id: 'user-payment', role: 'user', membership_aktif: 'FREE' }]);
    }
    if (target.includes('/rest/v1/users?select=id&id=eq.')) {
      return Response.json([{ id: 'user-payment' }]);
    }
    if (target.includes('/rest/v1/memberships?select=nama,harga&nama=eq.PRO')) {
      return Response.json([{ nama: 'PRO', harga: 199000 }]);
    }
    if (target.includes('/rest/v1/payments?select=user_id,status&runtime_id=eq.')) {
      return Response.json(payments.filter(row => row.runtime_id === runtimeId).map(({ user_id, status }) => ({ user_id, status })));
    }
    if (target.startsWith('https://supabase.test/storage/v1/object/transaction-proofs/') && init.method === 'POST') {
      assert.equal(init.headers.Authorization, 'Bearer service-test-key');
      assert.equal(init.headers['x-upsert'], 'false');
      uploads.push({ url: target, contentType: init.headers['content-type'], bytes: init.body });
      return Response.json({ Key: target });
    }
    if (target === 'https://supabase.test/rest/v1/payments' && init.method === 'POST') {
      payments.push(JSON.parse(init.body));
      return new Response(null, { status: 201 });
    }
    throw new Error('Unexpected request: ' + target);
  };

  const makeRequest = () => {
    const form = new FormData();
    form.set('membership', 'PRO');
    form.set('method', 'QRIS');
    form.set('runtime_id', runtimeId);
    form.set('proof', new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])], {
      type: 'image/png'
    }), 'receipt.png');
    return new Request('https://worker.test/payments/proof', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-token' },
      body: form
    });
  };

  try {
    const env = {
      SUPABASE_URL: 'https://supabase.test',
      SUPABASE_SERVICE_KEY: 'service-test-key',
      SUPABASE_ANON_KEY: 'anon-test-key'
    };
    const response = await worker.fetch(makeRequest(), env, {}, {});
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { ok: true, status: 'pending' });
    assert.equal(uploads.length, 1);
    assert.equal(uploads[0].contentType, 'image/png');
    assert.match(uploads[0].url, new RegExp('/transaction-proofs/user-payment/' + runtimeId + '\\.png$'));
    assert.equal(payments.length, 1);
    assert.deepEqual({
      user_id: payments[0].user_id,
      membership: payments[0].membership,
      metode: payments[0].metode,
      amount: payments[0].amount,
      bukti_mime: payments[0].bukti_mime,
      runtime_id: payments[0].runtime_id
    }, {
      user_id: 'user-payment',
      membership: 'PRO',
      metode: 'QRIS',
      amount: 199000,
      bukti_mime: 'image/png',
      runtime_id: runtimeId
    });
    assert.match(payments[0].bukti, new RegExp('^user-payment/' + runtimeId + '\\.png$'));

    const duplicate = await worker.fetch(makeRequest(), env, {}, {});
    assert.equal(duplicate.status, 200);
    assert.deepEqual(await duplicate.json(), { ok: true, duplicate: true, status: 'pending' });
    assert.equal(uploads.length, 1);
    assert.equal(payments.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('payment proof rejects invalid image signatures before storage upload', async () => {
  const originalFetch = globalThis.fetch;
  let uploaded = false;
  globalThis.fetch = async url => {
    const target = String(url);
    if (target === 'https://supabase.test/auth/v1/user') {
      return Response.json({ id: 'user-payment', email: 'buyer@example.test' });
    }
    if (target.includes('/rest/v1/users?select=*&id=eq.')) {
      return Response.json([{ id: 'user-payment', role: 'user', membership_aktif: 'FREE' }]);
    }
    if (target.includes('/rest/v1/users?select=id&id=eq.')) return Response.json([{ id: 'user-payment' }]);
    if (target.includes('/rest/v1/payments?select=user_id,status&runtime_id=eq.')) return Response.json([]);
    if (target.includes('/rest/v1/memberships?select=nama,harga&nama=eq.PRO')) return Response.json([{ nama: 'PRO', harga: 199000 }]);
    if (target.includes('/storage/v1/object/')) uploaded = true;
    throw new Error('Unexpected request: ' + target);
  };
  try {
    const form = new FormData();
    form.set('membership', 'PRO');
    form.set('method', 'QRIS');
    form.set('runtime_id', '20b5c3a0-6638-4f98-8d0a-4df0f7c5e711');
    form.set('proof', new Blob(['not a png'], { type: 'image/png' }), 'receipt.png');
    const response = await worker.fetch(new Request('https://worker.test/payments/proof', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-token' },
      body: form
    }), {
      SUPABASE_URL: 'https://supabase.test',
      SUPABASE_SERVICE_KEY: 'service-test-key',
      SUPABASE_ANON_KEY: 'anon-test-key'
    }, {}, {});

    assert.equal(response.status, 415);
    assert.equal((await response.json()).error, 'invalid_proof_image');
    assert.equal(uploaded, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('deep chat only uses its isolated route list and system prompt', async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    if (target === 'https://supabase.test/auth/v1/user') {
      return Response.json({ id: 'user-1', email: 'owner@example.test' });
    }
    if (target === 'https://supabase.test/rest/v1/memberships?select=*') {
      return Response.json([]);
    }
    if (target.includes('/rest/v1/users?')) {
      return Response.json([{ id: 'user-1', role: 'owner', membership_aktif: 'VIP' }]);
    }
    if (target === 'https://supabase.test/rest/v1/usage_logs' && init.method === 'POST') {
      return new Response(null, { status: 201 });
    }
    if (target.includes('/rest/v1/usage_logs?select=token_total')) {
      return Response.json([]);
    }
    if (target === 'https://api.cerebras.ai/v1/chat/completions') {
      calls.push(JSON.parse(init.body));
      return sseResponse('isolated');
    }
    throw new Error('Unexpected request: ' + target);
  };
  try {
    const response = await worker.fetch(new Request('https://worker.test/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer test-token' },
      body: JSON.stringify({
        mode: 'deep',
        model: 'auto',
        messages: [{ role: 'user', content: 'deep-only context' }]
      })
    }), {
      SUPABASE_URL: 'https://supabase.test',
      SUPABASE_SERVICE_KEY: 'service-test-key',
      SUPABASE_ANON_KEY: 'anon-test-key',
      FREE_MODELS_ONLY: 'false',
      LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'groq', model: 'main-model' }]),
      LLM_ROUTES_DEEP: JSON.stringify([{ provider: 'cerebras', model: 'deep-model' }]),
      CEREBRAS_API_KEY: 'cerebras-test-key'
    }, { waitUntil: promise => promise }, {});

    assert.equal(response.status, 200);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].model, 'deep-model');
    assert.match(calls[0].messages[0].content, /mode terisolasi/i);
    assert.equal(calls[0].messages.some(message => message.content.includes('main context')), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('an image block is translated to image_url for OpenAI-compatible providers', async () => {
  const originalFetch = globalThis.fetch;
  let providerBody = null;
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    if (target === 'https://api.cohere.ai/compatibility/v1/chat/completions') {
      providerBody = JSON.parse(init.body);
      return new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n', {
        headers: { 'content-type': 'text/event-stream' }
      });
    }
    throw new Error('Unexpected request: ' + target);
  };
  try {
    const response = await worker.fetch(new Request('https://worker.test/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        mode: 'main',
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: 'apa ini?' },
            { type: 'image', mimeType: 'image/png', data: 'iVBORw0KGgo=' }
          ]
        }]
      })
    }), {
      FREE_MODELS_ONLY: 'false',
      LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'cohere', model: 'c4ai-aya-vision-32b' }]),
      COHERE_API_KEY: 'test-key'
    }, { waitUntil: promise => promise }, {});
    assert.equal(response.status, 200);
    const lastMessage = providerBody.messages[providerBody.messages.length - 1];
    assert.equal(Array.isArray(lastMessage.content), true);
    assert.deepEqual(lastMessage.content[1], {
      type: 'image_url',
      image_url: { url: 'data:image/png;base64,iVBORw0KGgo=' }
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('a vision request is rejected when no route model advertises vision', async () => {
  const response = await worker.fetch(new Request('https://worker.test/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      mode: 'main',
      capabilities: ['vision'],
      messages: [{ role: 'user', content: 'describe this image' }]
    })
  }), {
    FREE_MODELS_ONLY: 'false',
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'deepseek', model: 'deepseek-chat' }]),
    DEEPSEEK_API_KEY: 'test-key'
  }, { waitUntil: promise => promise }, {});
  assert.equal(response.status, 415);
  const body = await response.json();
  assert.equal(body.error, 'unsupported_capability');
  assert.deepEqual(body.required, ['vision']);
});

test('public config lists mode-specific routes without exposing provider keys', async () => {
  const response = await worker.fetch(new Request('https://worker.test/config'), {
    FREE_MODELS_ONLY: 'false',
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'groq', model: 'main-model' }]),
    LLM_ROUTES_DEEP: JSON.stringify([{ provider: 'cerebras', model: 'deep-model' }]),
    GROQ_API_KEY: 'must-not-be-returned'
  }, {}, {});
  const text = await response.text();
  const config = JSON.parse(text);

  assert.equal(response.status, 200);
  // groq di-enumerasi di modelCapabilities — model tak terdaftar text-only.
  assert.deepEqual(config.routing.main, [{ provider: 'groq', model: 'main-model', caps: ['text'] }]);
  assert.deepEqual(config.routing.deep, [{ provider: 'cerebras', model: 'deep-model', caps: ['text', 'tools'] }]);
  assert.equal(config.providers.length, 99);
  assert.deepEqual(config.providers.find(provider => provider.id === 'mistral'), {
    id: 'mistral',
    label: 'Mistral',
    hint: 'mistral-small-latest',
    requiresApiKey: true,
    apiKeySecret: 'MISTRAL_API_KEY',
    access: 'all'
  });
  assert.deepEqual(config.providers.find(provider => provider.id === 'cohere'), {
    id: 'cohere',
    label: 'Cohere',
    hint: 'command-a-plus-05-2026',
    requiresApiKey: true,
    apiKeySecret: 'COHERE_API_KEY',
    access: 'all'
  });
  assert.deepEqual(config.providers.find(provider => provider.id === 'vercel'), {
    id: 'vercel',
    label: 'Vercel AI Gateway',
    hint: 'anthropic/claude-opus-5',
    requiresApiKey: true,
    apiKeySecret: 'VERCEL_AI_GATEWAY_API_KEY',
    access: 'all'
  });
  assert.deepEqual(config.providers.find(provider => provider.id === 'ai21'), {
    id: 'ai21',
    label: 'AI21 Labs',
    hint: 'jamba-large',
    requiresApiKey: true,
    apiKeySecret: 'AI21_API_KEY',
    access: 'all'
  });
  assert.deepEqual(config.providers.find(provider => provider.id === 'sarvam'), {
    id: 'sarvam',
    label: 'Sarvam AI',
    hint: 'sarvam-105b',
    requiresApiKey: true,
    apiKeySecret: 'SARVAM_API_KEY',
    access: 'all'
  });
  assert.deepEqual(config.providers.find(provider => provider.id === 'azure_openai'), {
    id: 'azure_openai',
    label: 'Azure OpenAI',
    hint: 'deployment-name',
    requiresApiKey: true,
    apiKeySecret: 'AZURE_OPENAI_API_KEY',
    access: 'all'
  });
  assert.deepEqual(config.providers.find(provider => provider.id === 'cloudflare_gateway'), {
    id: 'cloudflare_gateway',
    label: 'Cloudflare AI Gateway',
    hint: '@cf/meta/llama-3.1-8b-instruct',
    requiresApiKey: true,
    apiKeySecret: 'CLOUDFLARE_API_TOKEN',
    access: 'all'
  });
  assert.equal(text.includes('must-not-be-returned'), false);
  assert.equal(text.includes('GROQ_API_KEY'), true);
  assert.equal(config.tiers.FREE.daily, undefined);
  assert.equal(config.tiers.PRO.daily, undefined);
  assert.equal(config.tiers.VIP.daily, undefined);
  assert.equal(config.tiers['DEEP-AI'].daily, undefined);
  assert.equal(text.includes('500000'), false);
});

test('public image configuration exposes supported model IDs without secrets or endpoint URLs', async () => {
  const response = await worker.fetch(new Request('https://worker.test/config'), {
    FREE_MODELS_ONLY: 'false',
    IMAGE_ENDPOINT: 'https://images.test/v1/generate',
    IMAGE_MODEL: 'flux-schnell',
    IMAGE_MODELS: JSON.stringify(['flux-schnell', 'sdxl']),
    IMAGE_API_KEY: 'private-image-key'
  }, {}, {});
  const text = await response.text();
  const config = JSON.parse(text);

  assert.equal(response.status, 200);
  assert.deepEqual(config.image, {
    enabled: true,
    providers: ['custom'],
    routes: [
      { provider: 'custom', model: 'flux-schnell' },
      { provider: 'custom', model: 'sdxl' }
    ],
    models: ['flux-schnell', 'sdxl'],
    defaultProvider: 'custom',
    defaultModel: 'flux-schnell'
  });
  assert.equal(text.includes('images.test'), false);
  assert.equal(text.includes('private-image-key'), false);
});

test('image routes select a configured provider and preserve its secret server-side', async () => {
  const originalFetch = globalThis.fetch;
  let upstreamRequest;
  globalThis.fetch = async (url, init) => {
    upstreamRequest = { url: String(url), init };
    return Response.json({ images: [{ url: 'https://fal.test/result.png' }] });
  };
  try {
    const env = {
      FREE_MODELS_ONLY: 'false',
      IMAGE_ROUTES: JSON.stringify([
        { provider: 'fal', model: 'fal-ai/flux/schnell' },
        { provider: 'openai', model: 'gpt-image-1' }
      ]),
      FAL_API_KEY: 'fal-secret-test',
      OPENAI_API_KEY: 'openai-secret-test'
    };
    const configResponse = await worker.fetch(new Request('https://worker.test/config'), env, {}, {});
    const publicConfig = await configResponse.text();
    assert.equal(publicConfig.includes('fal-secret-test'), false);
    assert.equal(publicConfig.includes('openai-secret-test'), false);
    assert.equal(publicConfig.includes('FAL_API_KEY'), false);
    assert.equal(publicConfig.includes('fal.run'), false);

    const response = await worker.fetch(new Request('https://worker.test/image', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        prompt: 'a blue cat',
        provider: 'fal',
        model: 'fal-ai/flux/schnell',
        ratio: '16:9'
      })
    }), env, {}, {});

    assert.equal(response.status, 200);
    assert.equal(upstreamRequest.url, 'https://fal.run/fal-ai/flux/schnell');
    assert.equal(upstreamRequest.init.headers.Authorization, 'Key fal-secret-test');
    assert.deepEqual(JSON.parse(upstreamRequest.init.body), {
      prompt: 'a blue cat',
      image_size: 'landscape_16_9',
      num_images: 1
    });
    assert.equal((await response.json()).url, 'https://fal.test/result.png');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('image endpoint receives the selected allow-listed model', async () => {
  const originalFetch = globalThis.fetch;
  let upstreamBody;
  globalThis.fetch = async (url, init) => {
    assert.equal(String(url), 'https://images.test/generate');
    upstreamBody = JSON.parse(init.body);
    return Response.json({ url: 'https://images.test/result.png' });
  };
  try {
    const response = await worker.fetch(new Request('https://worker.test/image', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'a blue cat', model: 'sdxl', style: 'flat vector' })
    }), {
      FREE_MODELS_ONLY: 'false',
      IMAGE_ENDPOINT: 'https://images.test/generate',
      IMAGE_MODELS: JSON.stringify(['flux-schnell', 'sdxl']),
      IMAGE_API_KEY: 'private-image-key'
    }, {}, {});

    assert.equal(response.status, 200);
    assert.equal(upstreamBody.model, 'sdxl');
    assert.equal(upstreamBody.prompt, 'a blue cat');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('image endpoint rejects VIP-only 3D rendering for unauthenticated users', async () => {
  const originalFetch = globalThis.fetch;
  let upstreamCalled = false;
  globalThis.fetch = async () => {
    upstreamCalled = true;
    return Response.json({ url: 'https://images.test/result.png' });
  };
  try {
    const response = await worker.fetch(new Request('https://worker.test/image', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'a 3d scene', model: 'flux-schnell', style: '3d render, octane' })
    }), {
      FREE_MODELS_ONLY: 'false',
      IMAGE_ENDPOINT: 'https://images.test/generate',
      IMAGE_MODELS: JSON.stringify(['flux-schnell'])
    }, {}, {});

    assert.equal(response.status, 403);
    assert.equal(upstreamCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('VIP image requests can use 3D rendering', async () => {
  const originalFetch = globalThis.fetch;
  let upstreamCalled = false;
  globalThis.fetch = async (url, init) => {
    const target = String(url);
    if (target === 'https://supabase.test/auth/v1/user') {
      return Response.json({ id: 'vip-user', email: 'vip@example.test' });
    }
    if (target.includes('/rest/v1/users?')) {
      return Response.json([{
        id: 'vip-user', role: 'user', membership_aktif: 'VIP',
        expired_at: new Date(Date.now() + 86400000).toISOString()
      }]);
    }
    if (target === 'https://images.test/generate') {
      upstreamCalled = true;
      assert.equal(JSON.parse(init.body).style, '3d render, octane');
      return Response.json({ url: 'https://images.test/result.png' });
    }
    throw new Error('Unexpected request: ' + target);
  };
  try {
    const response = await worker.fetch(new Request('https://worker.test/image', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer vip-test-token' },
      body: JSON.stringify({ prompt: 'a 3d scene', model: 'flux-schnell', style: '3d render, octane' })
    }), {
      SUPABASE_URL: 'https://supabase.test',
      SUPABASE_SERVICE_KEY: 'service-test-key',
      SUPABASE_ANON_KEY: 'anon-test-key',
      FREE_MODELS_ONLY: 'false',
      IMAGE_ENDPOINT: 'https://images.test/generate',
      IMAGE_MODELS: JSON.stringify(['flux-schnell'])
    }, {}, {});

    assert.equal(response.status, 200);
    assert.equal(upstreamCalled, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('guest requests are rejected when the FREE daily quota is exhausted', async () => {
  let providerCalled = false;
  const response = await postChat({
    SUPABASE_URL: 'https://supabase.test',
    SUPABASE_SERVICE_KEY: 'service-test-key',
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'groq', model: 'main-model' }]),
    GROQ_API_KEY: 'groq-test-key'
  }, {
    mode: 'main',
    model: 'auto',
    messages: [{ role: 'user', content: 'hello' }]
  }, async url => {
    const target = String(url);
    if (target === 'https://supabase.test/rest/v1/memberships?select=*') return Response.json([]);
    if (target.includes('/rest/v1/usage_logs?select=token_total')) {
      return Response.json([{ token_total: 100000 }]);
    }
    if (target.includes('api.groq.com')) providerCalled = true;
    throw new Error('Unexpected request: ' + target);
  });

  const body = await response.json();
  assert.equal(response.status, 429, JSON.stringify(body));
  assert.equal(providerCalled, false);
  assert.match(body.message, /kuota harian/i);
});

test('invalid route configuration fails explicitly without calling a provider', async () => {
  let called = false;
  const response = await postChat({
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'unknown', model: 'model-1' }])
  }, {
    mode: 'main',
    messages: [{ role: 'user', content: 'hello' }]
  }, async () => {
    called = true;
    throw new Error('Provider must not be called');
  });

  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'provider_routes_invalid');
});

test('free-only configuration exposes verified catalogs and rejects paid chat routes', async () => {
  const configResponse = await worker.fetch(new Request('https://worker.test/config'), {
    FREE_MODELS_ONLY: 'true'
  }, {}, {});
  const config = await configResponse.json();
  assert.equal(configResponse.status, 200);
  // Katalog free bertambah seiring provider free resmi (pollinations, gemini
  // free tier, dst.) — assert daftar lengkapnya.
  assert.deepEqual(config.providers.map(provider => provider.id).sort(),
    ['aethercomputee', 'ai_horde', 'aion_labs', 'cloudflare_workers_ai', 'cohere', 'freeinference', 'gemini', 'groq', 'huggingface', 'inpherio', 'meganova', 'openrouter', 'opentyphoon', 'plugsky', 'pollinations', 'runcrate', 'sambanova', 'sea_lion', 'zai', 'zro']);
  // Pollinations keyless; sisanya butuh key.
  assert.equal(config.providers.some(provider => provider.id === 'pollinations' && !provider.requiresApiKey), true);
  assert.equal(config.providers.filter(provider => provider.requiresApiKey).length, 19);
  assert.ok(config.catalog.general.some(route => route.provider === 'openrouter' && route.model === 'openrouter/free'));
  assert.ok(config.catalog.coding.some(route => route.model.includes('qwen2.5-coder')));
  assert.equal(config.catalog.image.length, 1);

  const paidRouteResponse = await worker.fetch(new Request('https://worker.test/config'), {
    FREE_MODELS_ONLY: 'true',
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'groq', model: 'paid-model' }])
  }, {}, {});
  assert.equal(paidRouteResponse.status, 503);
  assert.match((await paidRouteResponse.json()).message, /free-tier model allowlist/);
});

test('free-only chat allows an explicitly selected catalog model', async () => {
  let upstreamRequest;
  const response = await postChat({
    FREE_MODELS_ONLY: 'true',
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'openrouter', model: 'openrouter/free' }]),
    OPENROUTER_API_KEY: 'openrouter-free-test-key'
  }, {
    mode: 'main',
    profile: 'general',
    provider: 'openrouter',
    model: 'google/gemma-4-26b-a4b-it:free',
    messages: [{ role: 'user', content: 'hello' }]
  }, async (url, init) => {
    upstreamRequest = { url: String(url), init };
    return sseResponse('free route');
  });

  assert.equal(response.status, 200);
  assert.equal(upstreamRequest.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(JSON.parse(upstreamRequest.init.body).model, 'google/gemma-4-26b-a4b-it:free');
  await response.text();
});

test('the /code prompt uses the isolated coding route profile', async () => {
  let upstreamRequest;
  const response = await postChat({
    FREE_MODELS_ONLY: 'true',
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'openrouter', model: 'openrouter/free' }]),
    LLM_ROUTES_CODE: JSON.stringify([{
      provider: 'cloudflare_workers_ai',
      model: '@cf/qwen/qwen2.5-coder-32b-instruct'
    }]),
    CLOUDFLARE_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
    CLOUDFLARE_API_TOKEN: 'cloudflare-test-token'
  }, {
    mode: 'main',
    model: 'auto',
    messages: [{ role: 'user', content: '/code build a small test' }]
  }, async (url, init) => {
    upstreamRequest = { url: String(url), init };
    return sseResponse('code route');
  });

  assert.equal(response.status, 200);
  assert.equal(upstreamRequest.url, 'https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/ai/v1/chat/completions');
  assert.equal(JSON.parse(upstreamRequest.init.body).model, '@cf/qwen/qwen2.5-coder-32b-instruct');
  await response.text();
});

test('free-only chat and image reject paid provider/model selections', async () => {
  let upstreamCalled = false;
  const chatResponse = await postChat({
    FREE_MODELS_ONLY: 'true',
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'openrouter', model: 'openrouter/free' }]),
    OPENROUTER_API_KEY: 'openrouter-free-test-key'
  }, {
    mode: 'main',
    provider: 'openai',
    model: 'gpt-4.1',
    messages: [{ role: 'user', content: 'hello' }]
  }, async () => {
    upstreamCalled = true;
    return sseResponse('should not run');
  });
  assert.equal(chatResponse.status, 403);
  assert.equal((await chatResponse.json()).error, 'model_not_allowed');
  assert.equal(upstreamCalled, false);

  const imageConfigResponse = await worker.fetch(new Request('https://worker.test/config'), {
    FREE_MODELS_ONLY: 'true',
    IMAGE_ROUTES: JSON.stringify([{ provider: 'openai', model: 'gpt-image-1' }])
  }, {}, {});
  assert.equal(imageConfigResponse.status, 503);
  assert.match((await imageConfigResponse.json()).message, /free-tier image allowlist/);
});

test('Cloudflare Workers AI image routes use the account API and return its base64 image', async () => {
  const originalFetch = globalThis.fetch;
  let upstreamRequest;
  globalThis.fetch = async (url, init) => {
    upstreamRequest = { url: String(url), init };
    return Response.json({ result: { image: 'aGVsbG8=' } });
  };
  try {
    const env = {
      FREE_MODELS_ONLY: 'true',
      IMAGE_PROVIDER: 'cloudflare_workers_ai',
      CLOUDFLARE_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
      CLOUDFLARE_API_TOKEN: 'cloudflare-test-token'
    };
    const configResponse = await worker.fetch(new Request('https://worker.test/config'), env, {}, {});
    const config = await configResponse.json();
    assert.equal(configResponse.status, 200);
    assert.equal(config.image.routes.length, 2);
    assert.ok(config.image.routes.some(route => route.provider === 'cloudflare_workers_ai'));

    const response = await worker.fetch(new Request('https://worker.test/image', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        prompt: 'a blue cat',
        provider: 'cloudflare_workers_ai',
        model: '@cf/black-forest-labs/flux-1-schnell',
        ratio: '16:9'
      })
    }), env, {}, {});

    assert.equal(response.status, 200);
    assert.equal(upstreamRequest.url, 'https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/ai/run/@cf/black-forest-labs/flux-1-schnell');
    assert.equal(upstreamRequest.init.headers.Authorization, 'Bearer cloudflare-test-token');
    assert.deepEqual(JSON.parse(upstreamRequest.init.body), { prompt: 'a blue cat', steps: 4 });
    assert.deepEqual(await response.json(), {
      url: 'data:image/jpeg;base64,aGVsbG8=',
      provider: 'cloudflare_workers_ai',
      model: '@cf/black-forest-labs/flux-1-schnell'
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('intent detection maps request text to code/image/table/research/chat', () => {
  const d = worker._detectIntent;
  assert.equal(d('buatkan kode python untuk scraper berita'), 'code');
  assert.equal(d('/code refactor fungsi ini'), 'code');
  assert.equal(d('tolong debug error di javascript saya'), 'code');
  assert.equal(d('buatkan gambar logo kucing yang lucu'), 'image');
  assert.equal(d('generate poster promosi untuk cafe'), 'image');
  assert.equal(d('buatkan tabel perbandingan paket harga'), 'table');
  assert.equal(d('buat plan konten dalam bentuk tabel'), 'table');
  assert.equal(d('lakukan riset literatur tentang transformer'), 'research');
  assert.equal(d('halo, apa kabar?'), 'chat');
  assert.equal(d(''), 'chat');
});

test('code intent autoroutes to the coding chain without /code prefix', async () => {
  const calls = [];
  const response = await postChat({
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'groq', model: 'main-chat' }]),
    LLM_ROUTES_CODE: JSON.stringify([{ provider: 'cerebras', model: 'code-chat' }]),
    GROQ_API_KEY: 'groq-test-key',
    CEREBRAS_API_KEY: 'cerebras-test-key'
  }, {
    mode: 'main',
    messages: [{ role: 'user', content: 'buatkan kode python untuk membaca csv' }]
  }, async (url) => {
    calls.push(String(url));
    return sseResponse('coded');
  });

  assert.equal(response.status, 200);
  assert.deepEqual(calls, ['https://api.cerebras.ai/v1/chat/completions']);
});

test('chat intent event is emitted with the detected intent and profile', async () => {
  const response = await postChat({
    LLM_ROUTES_MAIN: JSON.stringify([{ provider: 'groq', model: 'main-chat' }]),
    GROQ_API_KEY: 'groq-test-key'
  }, {
    mode: 'main',
    messages: [{ role: 'user', content: 'buatkan tabel jadwal belajar mingguan' }]
  }, async () => sseResponse('tabled'));

  assert.equal(response.status, 200);
  const text = await response.text();
  const intentEvent = text.split('\n')
    .map(line => line.replace(/^data: /, '').trim())
    .filter(Boolean)
    .map(line => { try { return JSON.parse(line); } catch { return null; } })
    .find(event => event && event.event === 'intent');
  assert.ok(intentEvent, 'intent event missing from stream');
  assert.equal(intentEvent.intent, 'table');
});
