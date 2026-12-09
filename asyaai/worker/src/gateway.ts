type Hooks = {
  db: any;
  profile: (request: Request) => Promise<any>;
  requireOwner: (request: Request) => Promise<any>;
  providers: Record<string, any>;
  isFreeRoute: (provider: string, model: string) => boolean;
  providerRequest: (route: any, options: any, env: any) => { url: string; init: RequestInit };
  providerDelta: (provider: string, data: any) => string;
};
type ModelRow = { id: string; provider_id: string; model_id: string; display_name: string; context_window: number; is_free_tier: boolean; is_enabled: boolean };
type ProviderRow = { id: string; name: string; base_url: string | null; auth_type: string; is_enabled: boolean; priority: number; rate_limit_rpm: number };
type KeyRow = { id: string; user_id: string; key_hash: string; key_prefix: string; label: string; quota_daily_requests: number; quota_daily_tokens: number; rpm_limit: number; is_active: boolean; expires_at: string | null };

const TABLES: Record<string, { fields: string[]; create: string[]; update: string[] }> = {
  users: { fields: ['id','email','role','status','membership_aktif','deep_ai','created_at','oauth_id'], create: [], update: ['role','status','membership_aktif','deep_ai'] },
  llm_providers: { fields: ['id','name','base_url','auth_type','is_enabled','priority','rate_limit_rpm','created_at'], create: ['name','base_url','auth_type','is_enabled','priority','rate_limit_rpm'], update: ['name','base_url','auth_type','is_enabled','priority','rate_limit_rpm'] },
  llm_models: { fields: ['id','provider_id','model_id','display_name','context_window','is_free_tier','is_enabled','created_at'], create: ['provider_id','model_id','display_name','context_window','is_free_tier','is_enabled'], update: ['provider_id','model_id','display_name','context_window','is_free_tier','is_enabled'] },
  gateway_keys: { fields: ['id','user_id','key_prefix','label','quota_daily_requests','quota_daily_tokens','rpm_limit','is_active','expires_at','created_at'], create: ['user_id','label','quota_daily_requests','quota_daily_tokens','rpm_limit','expires_at','is_active'], update: ['label','quota_daily_requests','quota_daily_tokens','rpm_limit','expires_at','is_active'] },
  byok_keys: { fields: ['id','user_id','provider_id','key_mask','is_active','created_at'], create: [], update: ['is_active'] },
  traffic_logs: { fields: ['id','gateway_key_id','provider_id','model_id','status_code','latency_ms','prompt_tokens','completion_tokens','error_message','created_at'], create: [], update: [] }
};

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

function response(data: unknown, status = 200, cors: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...cors } });
}

function err(code: string, status: number, cors: Record<string, string>, message?: string) {
  return response({ error: { message: message || code, type: status >= 500 ? 'server_error' : 'invalid_request_error', code } }, status, cors);
}

function validId(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function boundedInt(value: unknown, min: number, max: number, fallback: number) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}
function object(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value); }
function cleanString(value: unknown, max: number) { return typeof value === 'string' ? value.trim().slice(0, max) : ''; }
function queryString(query: Record<string, string>) { return new URLSearchParams(query).toString(); }
function base64(bytes: Uint8Array) { let s=''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); }
function unbase64(value: string) { return Uint8Array.from(atob(value), c => c.charCodeAt(0)); }

async function hash(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(v => v.toString(16).padStart(2,'0')).join('');
}
async function encryptKey(raw: string, env: any) {
  const master = String(env.BYOK_MASTER_KEY || '');
  if (!master) throw new Error('byok_not_configured');
  let keyBytes: Uint8Array;
  try { keyBytes = unbase64(master); } catch { throw new Error('byok_master_key_invalid'); }
  if (keyBytes.length !== 32) throw new Error('byok_master_key_invalid');
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(raw));
  return { ciphertext: base64(new Uint8Array(cipher)), iv: base64(iv) };
}
async function decryptKey(row: any, env: any) {
  const keyBytes = unbase64(String(env.BYOK_MASTER_KEY || ''));
  if (keyBytes.length !== 32) throw new Error('byok_master_key_invalid');
  const key = await crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unbase64(row.iv) }, key, unbase64(row.encrypted_api_key));
  return new TextDecoder().decode(plain);
}

async function rest(env: any, table: string, method = 'GET', query = '', body?: unknown, extra: Record<string,string> = {}) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) throw new Error('db_not_configured');
  const base = String(env.SUPABASE_URL).replace(/\/$/, '');
  const response = await fetch(base + '/rest/v1/' + table + (query ? '?' + query : ''), {
    method,
    headers: {
      apikey: env.SUPABASE_SERVICE_KEY,
      Authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY,
      'content-type': 'application/json',
      Prefer: method === 'GET' ? 'count=exact' : 'return=representation',
      ...extra
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 400);
    throw new Error('db_' + response.status + (detail ? ':' + detail : ''));
  }
  const text = await response.text();
  const range = response.headers.get('content-range');
  const count = range && range.includes('/') ? Number(range.split('/')[1]) : null;
  return { data: text ? JSON.parse(text) : [], count };
}

async function rpc(env: any, name: string, body: Record<string,unknown>) {
  const result = await rest(env, 'rpc/' + name, 'POST', '', body);
  return result.data;
}

async function ownerOnly(request: Request, hooks: Hooks, cors: Record<string,string>) {
  const access = await hooks.requireOwner(request);
  return access.ok ? null : response({ error: access.error }, access.status, cors);
}

async function getGatewayKey(request: Request, env: any): Promise<KeyRow | null> {
  const auth = request.headers.get('authorization') || '';
  const candidate = request.headers.get('x-api-key') || (auth.startsWith('Bearer ') ? auth.slice(7) : '');
  if (!/^asy_live_[A-Za-z0-9_-]{32,100}$/.test(candidate)) return null;
  const digest = await hash(candidate);
  const rows = await rest(env, 'gateway_keys', 'GET', queryString({ select: '*', key_hash: 'eq.' + digest, is_active: 'eq.true', limit: '1' }));
  const row = (rows.data || [])[0] as KeyRow | undefined;
  if (!row || row.expires_at && Date.parse(row.expires_at) <= Date.now()) return null;
  const users = await rest(env, 'users', 'GET', queryString({ select: 'id,status', id: 'eq.' + row.user_id, limit: '1' }));
  if (!users.data[0] || users.data[0].status !== 'active') return null;
  return row;
}

async function models(env: any) {
  const [p, m] = await Promise.all([
    rest(env, 'llm_providers', 'GET', queryString({ select: '*', is_enabled: 'eq.true', order: 'priority.asc', limit: '500' })),
    rest(env, 'llm_models', 'GET', queryString({ select: '*', is_enabled: 'eq.true', order: 'created_at.asc', limit: '2000' }))
  ]);
  const providers = p.data as ProviderRow[];
  const providerMap = new Map(providers.map(provider => [provider.id, provider]));
  const active = (m.data as ModelRow[]).filter(model => providerMap.has(model.provider_id));
  active.sort((a,b) => (providerMap.get(a.provider_id)!.priority - providerMap.get(b.provider_id)!.priority) || a.model_id.localeCompare(b.model_id));
  return { providers, providerMap, models: active };
}

function validateMessages(raw: unknown): { role: string; content: string }[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 100) return null;
  const result = [];
  let total = 0;
  for (const item of raw) {
    if (!object(item) || !['system','developer','user','assistant'].includes(String(item.role)) || typeof item.content !== 'string') return null;
    const content = item.content;
    total += content.length;
    if (content.length > 32000 || total > 120000) return null;
    result.push({ role: String(item.role), content });
  }
  return result;
}

function normalizeCompletion(provider: string, data: any, model: string) {
  let content = '';
  let prompt = 0;
  let completion = 0;
  if (provider === 'anthropic' || provider === 'custom_anthropic') {
    content = Array.isArray(data.content) ? data.content.filter((x:any) => x.type === 'text').map((x:any) => x.text || '').join('') : '';
    prompt = Number(data.usage?.input_tokens || 0); completion = Number(data.usage?.output_tokens || 0);
  } else if (provider === 'gemini') {
    const parts = data.candidates?.[0]?.content?.parts || [];
    content = parts.map((p:any) => p.text || '').join('');
    prompt = Number(data.usageMetadata?.promptTokenCount || 0); completion = Number(data.usageMetadata?.candidatesTokenCount || 0);
  } else {
    content = String(data.choices?.[0]?.message?.content || '');
    prompt = Number(data.usage?.prompt_tokens || 0); completion = Number(data.usage?.completion_tokens || 0);
  }
  if (!prompt) prompt = 0;
  if (!completion) completion = Math.ceil(content.length / 4);
  return {
    body: {
      id: String(data.id || 'chatcmpl-' + crypto.randomUUID()), object: 'chat.completion', created: Number(data.created || Math.floor(Date.now()/1000)),
      model, choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: data.choices?.[0]?.finish_reason || 'stop' }],
      usage: { prompt_tokens: prompt, completion_tokens: completion, total_tokens: prompt + completion }
    }, prompt, completion
  };
}

async function storeLog(env: any, keyId: string, providerId: string | null, modelId: string, statusCode: number, latency: number, promptTokens: number, completionTokens: number, ipHash: string | null, message: string | null) {
  try {
    await rest(env, 'traffic_logs', 'POST', '', {
      gateway_key_id: keyId, provider_id: providerId, model_id: modelId, status_code: statusCode,
      latency_ms: latency, prompt_tokens: promptTokens, completion_tokens: completionTokens,
      ip_hash: ipHash, error_message: message ? message.slice(0, 240) : null
    });
    await rpc(env, 'add_gateway_tokens', { p_key_id: keyId, p_tokens: Math.max(0,completionTokens) });
  } catch (e) { console.error('gateway log failed', String(e)); }
}

async function ipDigest(request: Request, env: any) {
  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '';
  if (!ip) return null;
  return hash(String(env.USAGE_HASH_SECRET || env.SUPABASE_SERVICE_KEY || 'asyaai-ip-v1') + ':' + ip);
}

async function handleModels(request: Request, env: any, hooks: Hooks, cors: Record<string,string>) {
  const key = await getGatewayKey(request, env);
  if (!key) return err('invalid_api_key',401,cors);
  const catalog = await models(env);
  const active = env.FREE_MODELS_ONLY === 'false' ? catalog.models : catalog.models.filter(model => hooks.isFreeRoute(catalog.providerMap.get(model.provider_id)!.name, model.model_id));
  return response({ object:'list', data:active.map(model => ({ id:catalog.providerMap.get(model.provider_id)!.name+'/'+model.model_id, object:'model', created:Math.floor(Date.parse(model.created_at || new Date().toISOString())/1000), owned_by:catalog.providerMap.get(model.provider_id)!.name })) },200,cors);
}

async function handleByok(request: Request, env: any, hooks: Hooks, cors: Record<string,string>) {
  const profile = await hooks.profile(request);
  const key = profile?.user?.id ? null : await getGatewayKey(request,env);
  const userId = profile?.user?.id || key?.user_id;
  if (!userId) return err('unauthorized',401,cors);
  if (request.method === 'GET') {
    const rows = await rest(env,'byok_keys','GET',queryString({ select:'id,provider_id,key_mask,is_active,created_at',user_id:'eq.'+userId,order:'created_at.desc',limit:'100' }));
    return response({ data: rows.data },200,cors);
  }
  if (request.method === 'DELETE') {
    const id = new URL(request.url).searchParams.get('id') || '';
    if (!validId(id)) return err('invalid_id',400,cors);
    await rest(env,'byok_keys','DELETE',queryString({ id:'eq.'+id,user_id:'eq.'+userId }));
    return response({ deleted:true },200,cors);
  }
  let body: any;
  try { body=await request.json(); } catch { return err('bad_json',400,cors); }
  if (!object(body) || !validId(String(body.provider_id || '')) || typeof body.api_key !== 'string' || body.api_key.length < 8 || body.api_key.length > 512) return err('invalid_byok',400,cors,'Provider dan API key tidak valid.');
  const provider = await rest(env,'llm_providers','GET',queryString({ select:'id,name,is_enabled',id:'eq.'+body.provider_id,is_enabled:'eq.true',limit:'1' }));
  if (!provider.data[0]) return err('provider_unavailable',404,cors);
  let sealed;
  try { sealed=await encryptKey(body.api_key,env); } catch(e:any) { return err(e.message,503,cors); }
  const keyMask = body.api_key.length > 8 ? body.api_key.slice(0,3)+'••••'+body.api_key.slice(-4) : '••••'+body.api_key.slice(-4);
  const row = { id:crypto.randomUUID(),user_id:userId,provider_id:body.provider_id,encrypted_api_key:sealed.ciphertext,key_mask:keyMask,iv:sealed.iv,is_active:true };
  await rest(env,'byok_keys','POST',queryString({ on_conflict:'user_id,provider_id' }),row,{ Prefer:'resolution=merge-duplicates,return=representation' });
  return response({ provider_id:body.provider_id,key_mask:keyMask,is_active:true },201,cors);
}

function validResource(table:string, body:any, mode:'create'|'update') {
  const cfg=TABLES[table]; if(!cfg || !object(body)) return null;
  const allowed=mode==='create'?cfg.create:cfg.update;
  const row:Record<string,any>={};
  for(const field of allowed) if(Object.prototype.hasOwnProperty.call(body,field)) row[field]=body[field];
  if(Object.keys(row).length!==Object.keys(body).filter(k=>allowed.includes(k)).length || Object.keys(body).some(k=>!allowed.includes(k))) return null;
  const str=(key:string,max:number,pattern?:RegExp)=>typeof row[key]==='string'&&row[key].trim().length>0&&row[key].length<=max&&(!pattern||pattern.test(row[key]));
  if(table==='llm_providers') {
    if(mode==='create'&&!str('name',48,/^[a-z][a-z0-9_-]*$/)) return null;
    if('name'in row&&!str('name',48,/^[a-z][a-z0-9_-]*$/)) return null;
    if('base_url'in row&&row.base_url!==null){try{const u=new URL(row.base_url);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(u.hostname))return null;}catch{return null;}}
    if('auth_type'in row&&!['bearer','api-key','none'].includes(row.auth_type)) return null;
    for(const n of ['priority','rate_limit_rpm']) if(n in row&&(!Number.isInteger(row[n])||row[n]<1||row[n]>100000)) return null;
    if('is_enabled'in row&&typeof row.is_enabled!=='boolean') return null;
  }
  if(table==='llm_models') {
    if(mode==='create'&&(!validId(String(row.provider_id||''))||!str('model_id',120,/^[A-Za-z0-9@][A-Za-z0-9@._:/-]*$/)||!str('display_name',120)))return null;
    if('provider_id'in row&&!validId(String(row.provider_id)))return null;
    if('model_id'in row&&!str('model_id',120,/^[A-Za-z0-9@][A-Za-z0-9@._:/-]*$/))return null;
    if('display_name'in row&&!str('display_name',120))return null;
    if('context_window'in row&&(!Number.isInteger(row.context_window)||row.context_window<256||row.context_window>2000000))return null;
    for(const n of ['is_enabled','is_free_tier'])if(n in row&&typeof row[n]!=='boolean')return null;
  }
  if(table==='gateway_keys') {
    if(mode==='create'&&(!validId(String(row.user_id||''))||!str('label',80)))return null;
    if('user_id'in row&&!validId(String(row.user_id)))return null;
    if('label'in row&&!str('label',80))return null;
    for(const n of ['quota_daily_requests','rpm_limit'])if(n in row&&(!Number.isInteger(row[n])||row[n]<1||row[n]>10000000))return null;
    if('quota_daily_tokens'in row&&(!Number.isSafeInteger(row.quota_daily_tokens)||row.quota_daily_tokens<1||row.quota_daily_tokens>1000000000))return null;
    if('is_active'in row&&typeof row.is_active!=='boolean')return null;
    if('expires_at'in row&&row.expires_at!==null&&(!Number.isFinite(Date.parse(row.expires_at))))return null;
  }
  if(table==='users') {
    if('role'in row&&!['owner','user'].includes(row.role))return null;
    if('status'in row&&!['active','suspended','pending'].includes(row.status))return null;
    if('membership_aktif'in row&&!['FREE','PRO','VIP','DEEP-AI'].includes(row.membership_aktif))return null;
    if('deep_ai'in row&&typeof row.deep_ai!=='boolean')return null;
  }
  return Object.keys(row).length?row:null;
}

async function handleAdmin(request:Request,env:any,hooks:Hooks,cors:Record<string,string>,path:string[]) {
  const denied=await ownerOnly(request,hooks,cors);if(denied)return denied;
  const table=path[2]||''; if(!TABLES[table])return err('resource_not_found',404,cors);
  const cfg=TABLES[table],url=new URL(request.url),id=path[3]||'';
  if(request.method==='GET') {
    const page=boundedInt(url.searchParams.get('page'),1,1000000,1),limit=boundedInt(url.searchParams.get('limit'),1,100,25),offset=(page-1)*limit;
    const query:Record<string,string>={select:cfg.fields.join(','),limit:String(limit),offset:String(offset)};
    const order=table==='traffic_logs'?'created_at.desc':table==='users'?'created_at.desc':'created_at.desc';query.order=order;
    if(id){if(!validId(id))return err('invalid_id',400,cors);query.id='eq.'+id;}
    for(const field of ['status','is_enabled','is_active','provider_id','model_id','status_code','user_id']) {
      const value=url.searchParams.get(field);if(value&&cfg.fields.includes(field))query[field]='eq.'+value.slice(0,120);
    }
    const from=url.searchParams.get('from'),to=url.searchParams.get('to');
    if(table==='traffic_logs'){if(from&&Number.isFinite(Date.parse(from)))query.created_at='gte.'+from;if(to&&Number.isFinite(Date.parse(to)))query.created_at='lte.'+to;}
    const result=await rest(env,table,'GET',queryString(query));
    return response({data:result.data,pagination:{page,limit,total:result.count}},200,cors);
  }
  if(request.method==='POST') {
    if(table==='traffic_logs'||table==='byok_keys'||table==='users')return err('operation_not_allowed',405,cors,'Entity ini dibuat melalui proses autentikasi atau gateway.');
    let body:any;try{body=await request.json();}catch{return err('bad_json',400,cors);}
    const row=validResource(table,body,'create');if(!row)return err('validation_error',400,cors);
    if(table==='gateway_keys') {
      const raw='asy_live_'+Array.from(crypto.getRandomValues(new Uint8Array(32))).map(v=>v.toString(16).padStart(2,'0')).join('');
      const digest=await hash(raw);const prefix=raw.slice(0,16);
      const result=await rest(env,table,'POST','',{...row,key_hash:digest,key_prefix:prefix});
      const saved=result.data?.[0]||{};
      const safe=Object.fromEntries(cfg.fields.filter(field=>field in saved).map(field=>[field,saved[field]]));
      return response({data:safe,api_key:raw},201,cors);
    }
    if(table==='llm_providers'&&!hooks.providers[String(row.name)])return err('unsupported_provider',400,cors,'Provider ini tidak memiliki adapter server-side.');
    if(table==='llm_models'&&env.FREE_MODELS_ONLY!=='false'&&row.is_free_tier===true) {
      const providerRow=(await rest(env,'llm_providers','GET',queryString({select:'name',id:'eq.'+row.provider_id,limit:'1'}))).data[0];
      if(!providerRow||!hooks.isFreeRoute(providerRow.name,String(row.model_id)))return err('model_not_allowlisted',403,cors);
    }
    const result=await rest(env,table,'POST','',row);
    return response({data:result.data?.[0]},201,cors);
  }
  if(request.method==='PATCH') {
    if(!id||!validId(id))return err('invalid_id',400,cors);
    if(!cfg.update.length)return err('operation_not_allowed',405,cors);
    let body:any;try{body=await request.json();}catch{return err('bad_json',400,cors);}
    const row=validResource(table,body,'update');if(!row)return err('validation_error',400,cors);
    const result=await rest(env,table,'PATCH',queryString({id:'eq.'+id}),row);
    return result.data?.length?response({data:result.data[0]},200,cors):err('not_found',404,cors);
  }
  if(request.method==='DELETE') {
    if(!id||!validId(id))return err('invalid_id',400,cors);
    if(table==='traffic_logs')return err('immutable_audit_log',405,cors,'Traffic logs are append-only.');
    if(table==='users') {
      const result=await fetch(String(env.SUPABASE_URL).replace(/\/$/,'')+'/auth/v1/admin/users/'+id,{method:'DELETE',headers:{apikey:env.SUPABASE_SERVICE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_KEY}});
      if(!result.ok)return err('delete_failed',502,cors);
      return response({deleted:true},200,cors);
    }
    await rest(env,table,'DELETE',queryString({id:'eq.'+id}));return response({deleted:true},200,cors);
  }
  return err('method_not_allowed',405,cors);
}

async function handleCompletion(request:Request,env:any,ctx:any,hooks:Hooks,cors:Record<string,string>) {
  const started=Date.now(),key=await getGatewayKey(request,env);
  if(!key)return err('invalid_api_key',401,cors);
  let body:any;try{body=await request.json();}catch{return err('bad_json',400,cors);}
  if(!object(body))return err('invalid_request',400,cors);
  const messages=validateMessages(body.messages);if(!messages)return err('invalid_messages',400,cors,'Messages must contain 1–100 text messages with valid roles and a maximum of 120,000 characters.');
  const modelRequest=cleanString(body.model,180)||'auto';
  const stream=body.stream===true;
  const maxTokens=boundedInt(body.max_tokens,1,8192,1024);
  const temperature=typeof body.temperature==='number'&&Number.isFinite(body.temperature)?Math.max(0,Math.min(2,body.temperature)):0.7;
  const promptTokens=Math.ceil(messages.reduce((n,m)=>n+m.content.length,0)/4);
  const ipHash=await ipDigest(request,env);
  let quota:any;
  try { quota=await rpc(env,'consume_gateway_request',{p_key_id:key.id,p_ip_hash:ipHash,p_request_limit:key.quota_daily_requests,p_token_limit:key.quota_daily_tokens,p_prompt_tokens:promptTokens,p_key_rpm:key.rpm_limit,p_ip_rpm:boundedInt(env.GATEWAY_IP_RPM,1,100000,120),p_ip_rpd:boundedInt(env.GATEWAY_IP_RPD,1,10000000,5000)}); }
  catch(e:any){return err('quota_unavailable',503,cors,String(e.message||''));}
  if(!quota?.allowed){const code=quota?.reason||'rate_limit';return err(code,429,cors,'Gateway quota or rate limit exceeded.');}
  let catalog;
  try{catalog=await models(env);}catch(e:any){return err('model_catalog_unavailable',503,cors,String(e.message||''));}
  let candidates=catalog.models;
  if(env.FREE_MODELS_ONLY!=='false') candidates=candidates.filter(item=>hooks.isFreeRoute(catalog.providerMap.get(item.provider_id)!.name,item.model_id));
  if(modelRequest!=='auto') {
    const slash=modelRequest.indexOf('/');
    const requestedProvider=slash>0?modelRequest.slice(0,slash):'';
    const requestedModel=slash>0?modelRequest.slice(slash+1):modelRequest;
    candidates=candidates.filter(item=>item.model_id===requestedModel&&(!requestedProvider||catalog.providerMap.get(item.provider_id)?.name===requestedProvider));
  }
  if(!candidates.length){return err('model_not_found',404,cors,'No enabled model matches this request.');}
  let byok:any=null;
  if(body.byok===true||request.headers.get('x-asyaai-byok')==='true') {
    const match=await rest(env,'byok_keys','GET',queryString({select:'*',user_id:'eq.'+key.user_id,is_active:'eq.true',limit:'1'}));
    if(!match.data[0])return err('byok_not_configured',404,cors);
    try{byok={...match.data[0],apiKey:await decryptKey(match.data[0],env)};}catch{return err('byok_unavailable',503,cors);}
    candidates=candidates.filter(item=>item.provider_id===byok.provider_id);
    if(!candidates.length)return err('byok_model_mismatch',400,cors);
  }
  let lastStatus=502,lastMessage='All configured providers failed.';
  const timeoutMs=boundedInt(env.GATEWAY_TIMEOUT_MS,1000,120000,60000);
  for(const model of candidates) {
    const provider=catalog.providerMap.get(model.provider_id) as ProviderRow;
    const config=hooks.providers[provider.name];
    if(!config)continue;
    let providerAllowed=false;
    try { providerAllowed=!!await rpc(env,'consume_gateway_provider_rpm',{p_provider_id:provider.id,p_limit:provider.rate_limit_rpm}); }
    catch { return err('provider_limit_unavailable',503,cors); }
    if(!providerAllowed){lastStatus=429;lastMessage='Provider rate limit reached.';continue;}
    const systemKey=env[config.key];
    const apiKey=byok?.apiKey&&byok.provider_id===provider.id?byok.apiKey:systemKey;
    if(config.key&&!apiKey)continue;
    const route={provider:provider.name,model:model.model_id,apiKey,baseURL:provider.base_url};
    const system=messages.filter(m=>m.role==='system'||m.role==='developer').map(m=>m.content).join('\n\n');
    const prompt=messages.filter(m=>m.role!=='system'&&m.role!=='developer');
    const requestOptions={system,messages:prompt,temperature,maxTokens,stream};
    for(let attempt=0;attempt<2;attempt++) {
      let upstream:Response;
      try {
        const requestSpec=hooks.providerRequest(route,requestOptions,env);
        const timeout=AbortSignal.timeout(timeoutMs);
        upstream=await fetch(requestSpec.url,{...requestSpec.init,signal:timeout});
      } catch(e:any) {lastStatus=502;lastMessage=String(e.message||'upstream_network_error').slice(0,240);break;}
      if(!upstream.ok) {
        lastStatus=upstream.status;lastMessage='Upstream provider returned HTTP '+upstream.status;
        try{await upstream.body?.cancel();}catch{}
        if((upstream.status===429||upstream.status>=500)&&attempt===0)continue;
        break;
      }
      if(stream) {
        const encoder=new TextEncoder(),decoder=new TextDecoder(),completionId='chatcmpl-'+crypto.randomUUID(),created=Math.floor(Date.now()/1000);
        const reader=upstream.body!.getReader();let buffer='',output='',closed=false;
        const source=new ReadableStream<Uint8Array>({
          async pull(controller){
            try{
              while(true){
                const {done,value}=await reader.read();
                if(done){
                  if(!closed){controller.enqueue(encoder.encode('data: '+JSON.stringify({id:completionId,object:'chat.completion.chunk',created,model:modelRequest==='auto'?provider.name+'/'+model.model_id:modelRequest,choices:[{index:0,delta:{},finish_reason:'stop'}]})+'\n\n'));controller.enqueue(encoder.encode('data: [DONE]\n\n'));closed=true;controller.close();const out=Math.ceil(output.length/4);const task=storeLog(env,key.id,provider.id,model.model_id,200,Date.now()-started,promptTokens,out,ipHash,null);if(ctx?.waitUntil)ctx.waitUntil(task);else await task;}return;
                }
                buffer+=decoder.decode(value,{stream:true});const lines=buffer.split('\n');buffer=lines.pop()||'';
                for(const line of lines){const v=line.trim();if(!v.startsWith('data:'))continue;const data=v.slice(5).trim();if(!data||data==='[DONE]')continue;let parsed:any;try{parsed=JSON.parse(data);}catch{continue;}const delta=hooks.providerDelta(provider.name,parsed);if(!delta)continue;output+=delta;controller.enqueue(encoder.encode('data: '+JSON.stringify({id:completionId,object:'chat.completion.chunk',created,model:modelRequest==='auto'?provider.name+'/'+model.model_id:modelRequest,choices:[{index:0,delta:{content:delta},finish_reason:null}]})+'\n\n'));}
                return;
              }
            }catch(e:any){controller.error(e);if(!closed){closed=true;const task=storeLog(env,key.id,provider.id,model.model_id,502,Date.now()-started,promptTokens,Math.ceil(output.length/4),ipHash,String(e.message||'stream_error'));if(ctx?.waitUntil)ctx.waitUntil(task);}}
          },cancel(){return reader.cancel();}
        });
        return new Response(source,{status:200,headers:{...cors,'content-type':'text/event-stream; charset=utf-8','cache-control':'no-cache, no-transform','connection':'keep-alive','x-accel-buffering':'no','x-asyaai-provider':provider.name,'x-asyaai-model':model.model_id}});
      }
      let data:any;try{data=await upstream.json();}catch{lastStatus=502;lastMessage='Invalid provider response.';break;}
      const normalized=normalizeCompletion(provider.name,data,modelRequest==='auto'?provider.name+'/'+model.model_id:modelRequest);
      const task=storeLog(env,key.id,provider.id,model.model_id,200,Date.now()-started,normalized.prompt||promptTokens,normalized.completion,ipHash,null);if(ctx?.waitUntil)ctx.waitUntil(task);else await task;
      return response(normalized.body,200,cors);
    }
  }
  const task=storeLog(env,key.id,null,modelRequest,lastStatus,Date.now()-started,promptTokens,0,ipHash,lastMessage);if(ctx?.waitUntil)ctx.waitUntil(task);else await task;
  return err(lastStatus===401?502:lastStatus>=400?502:lastStatus,502,cors,lastMessage);
}

export async function handleGateway(request:Request,env:any,ctx:any,cors:Record<string,string>,hooks:Hooks) {
  const url=new URL(request.url),path=url.pathname.split('/').filter(Boolean);
  try {
    if(url.pathname==='/api/health'&&request.method==='GET') {
      let db='unavailable';try{await rest(env,'llm_providers','GET',queryString({select:'id',limit:'1'}));db='connected';}catch{}
      const providers=Object.keys(hooks.providers).map(id=>({id,configured:!!env[hooks.providers[id].key]}));
      return response({ok:db==='connected',service:'asyaai-api-gateway',database:db,providers,now:new Date().toISOString()},db==='connected'?200:503,cors);
    }
    if(url.pathname==='/api/v1/models'&&request.method==='GET')return await handleModels(request,env,hooks,cors);
    if(url.pathname==='/api/v1/chat/completions'&&request.method==='POST')return await handleCompletion(request,env,ctx,hooks,cors);
    if(url.pathname==='/api/v1/byok'&&['GET','POST','DELETE'].includes(request.method))return await handleByok(request,env,hooks,cors);
    if(path[0]==='api'&&path[1]==='admin')return await handleAdmin(request,env,hooks,cors,path);
    return err('not_found',404,cors);
  } catch(e:any) {
    console.error('gateway request failed',String(e?.message||e));
    return err(String(e?.message||'gateway_error').startsWith('db_')?'database_error':'gateway_error',500,cors);
  }
}
