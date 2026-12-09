do $$ begin
-- ASYAAI API Gateway control plane (Supabase/PostgreSQL).
-- Run in the Supabase SQL editor or with the project's migration runner.
create extension pgcrypto;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.users add column status text not null default 'active';
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.users add column oauth_id text;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.users drop constraint users_status_check;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


alter table public.users add constraint users_status_check check (status in ('active','suspended','pending'));

do $$ begin
create table public.llm_providers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  base_url text,
  auth_type text not null default 'bearer' check (auth_type in ('bearer','api-key','none')),
  is_enabled boolean not null default false,
  priority integer not null default 100 check (priority between 0 and 10000),
  rate_limit_rpm integer not null default 60 check (rate_limit_rpm between 1 and 100000),
  created_at timestamptz not null default now()
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create table public.llm_models (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.llm_providers(id) on delete cascade,
  model_id text not null,
  display_name text not null,
  context_window integer not null default 8192 check (context_window between 256 and 2000000),
  is_free_tier boolean not null default false,
  is_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  unique(provider_id, model_id)
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;



insert into public.llm_providers(name,base_url,auth_type,is_enabled,priority,rate_limit_rpm)
values
  ('deepseek','https://api.deepseek.com','bearer',false,30,60),
  ('groq','https://api.groq.com/openai/v1','bearer',false,40,60),
  ('cerebras','https://api.cerebras.ai/v1','bearer',false,50,60),
  ('cohere','https://api.cohere.ai/compatibility/v1','bearer',false,60,60),
  ('openrouter','https://openrouter.ai/api/v1','bearer',true,20,60),
  ('openai','https://api.openai.com/v1','bearer',false,70,60),
  ('ai21','https://api.ai21.com/studio/v1','bearer',false,80,60),
  ('anthropic','https://api.anthropic.com','api-key',false,90,60),
  ('gemini','https://generativelanguage.googleapis.com/v1beta','api-key',false,100,60),
  ('mistral','https://api.mistral.ai/v1','bearer',false,110,60),
  ('xai','https://api.x.ai/v1','bearer',false,120,60),
  ('together','https://api.together.xyz/v1','bearer',false,130,60),
  ('fireworks','https://api.fireworks.ai/inference/v1','bearer',false,140,60),
  ('friendli','https://api.friendli.ai/serverless/v1','bearer',false,150,60),
  ('deepinfra','https://api.deepinfra.com/v1/openai','bearer',false,160,60),
  ('sambanova','https://api.sambanova.ai/v1','bearer',false,170,60),
  ('nvidia','https://integrate.api.nvidia.com/v1','bearer',false,180,60),
  ('siliconflow','https://api.siliconflow.com/v1','bearer',false,190,60),
  ('nebius','https://api.tokenfactory.nebius.com/v1','bearer',false,200,60),
  ('perplexity','https://api.perplexity.ai','bearer',false,210,60),
  ('novita','https://api.novita.ai/v3/openai','bearer',false,220,60),
  ('huggingface','https://router.huggingface.co/v1','bearer',false,230,60),
  ('hyperbolic','https://api.hyperbolic.xyz/v1','bearer',false,240,60),
  ('featherless','https://api.featherless.ai/v1','bearer',false,250,60),
  ('moonshot','https://api.moonshot.ai/v1','bearer',false,260,60),
  ('zai','https://open.bigmodel.cn/api/paas/v4','bearer',false,270,60),
  ('dashscope','https://dashscope-intl.aliyuncs.com/compatible-mode/v1','bearer',false,280,60),
  ('tencent','https://api.hunyuan.cloud.tencent.com/v1','bearer',false,290,60),
  ('minimax','https://api.minimax.io/v1','bearer',false,300,60),
  ('vercel','https://ai-gateway.vercel.sh/v1','bearer',false,310,60),
  ('sarvam','https://api.sarvam.ai/v1','api-key',false,320,60),
  ('upstage','https://api.upstage.ai/v1','bearer',false,330,60),
  ('azure_openai',null,'api-key',false,340,60),
  ('custom_openai',null,'bearer',false,350,60),
  ('cloudflare_workers_ai','https://api.cloudflare.com/client/v4/accounts','bearer',true,10,60),
  ('cloudflare_gateway','https://api.cloudflare.com/client/v4/accounts','bearer',false,360,60),
  ('custom_anthropic',null,'api-key',false,370,60)
on conflict(name) do nothing;



insert into public.llm_models(provider_id,model_id,display_name,is_free_tier,is_enabled)
select p.id, m.model_id, m.model_id, true, true
from public.llm_providers p
join (values
  ('cloudflare_workers_ai','@cf/meta/llama-3.1-8b-instruct-fp8'),
  ('cloudflare_workers_ai','@cf/google/gemma-4-26b-a4b-it'),
  ('cloudflare_workers_ai','@cf/aisingapore/gemma-sea-lion-v4-27b-it'),
  ('cloudflare_workers_ai','@cf/qwen/qwen2.5-coder-32b-instruct'),
  ('cloudflare_workers_ai','@cf/deepseek-ai/deepseek-r1-distill-qwen-32b'),
  ('cloudflare_workers_ai','@cf/qwen/qwq-32b'),
  ('cloudflare_workers_ai','@cf/meta/llama-4-scout-17b-16e-instruct'),
  ('openrouter','openrouter/free'),
  ('openrouter','nvidia/nemotron-3.5-lightning:free')
) as m(provider_name,model_id) on p.name=m.provider_name
on conflict(provider_id,model_id) do nothing;

do $$ begin
create table public.gateway_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  key_hash text not null unique,
  key_prefix text not null,
  label text not null check (length(label) between 1 and 80),
  quota_daily_requests integer not null default 1000 check (quota_daily_requests between 1 and 10000000),
  quota_daily_tokens bigint not null default 100000 check (quota_daily_tokens between 1 and 1000000000),
  rpm_limit integer not null default 60 check (rpm_limit between 1 and 100000),
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create index gateway_keys_user_created on public.gateway_keys(user_id, created_at desc);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create table public.byok_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  provider_id uuid not null references public.llm_providers(id) on delete cascade,
  encrypted_api_key text not null,
  iv text not null,
  key_mask text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(user_id, provider_id)
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create table public.traffic_logs (
  id bigserial primary key,
  gateway_key_id uuid references public.gateway_keys(id) on delete set null,
  provider_id uuid references public.llm_providers(id) on delete set null,
  model_id text,
  status_code integer not null,
  latency_ms integer not null default 0,
  prompt_tokens integer not null default 0,
  completion_tokens integer not null default 0,
  ip_hash text,
  error_message text,
  created_at timestamptz not null default now()
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create index traffic_logs_created on public.traffic_logs(created_at desc);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create index traffic_logs_provider_created on public.traffic_logs(provider_id, created_at desc);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create index traffic_logs_key_created on public.traffic_logs(gateway_key_id, created_at desc);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
-- Atomic counters keep request and token quotas safe across concurrent isolates.
create table public.gateway_usage_counters (
  gateway_key_id uuid not null references public.gateway_keys(id) on delete cascade,
  usage_day date not null,
  request_count integer not null default 0,
  token_count bigint not null default 0,
  primary key(gateway_key_id, usage_day)
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create table public.gateway_ip_rpm (
  ip_hash text not null,
  bucket_minute timestamptz not null,
  request_count integer not null default 0,
  primary key(ip_hash, bucket_minute)
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create table public.gateway_ip_daily (
  ip_hash text not null,
  usage_day date not null,
  request_count integer not null default 0,
  primary key(ip_hash, usage_day)
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create table public.gateway_provider_rpm (
  provider_id uuid not null references public.llm_providers(id) on delete cascade,
  bucket_minute timestamptz not null,
  request_count integer not null default 0,
  primary key(provider_id,bucket_minute)
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create table public.gateway_key_rpm (
  gateway_key_id uuid not null references public.gateway_keys(id) on delete cascade,
  bucket_minute timestamptz not null,
  request_count integer not null default 0,
  primary key(gateway_key_id, bucket_minute)
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;



create or replace function public.consume_gateway_request(
  p_key_id uuid, p_ip_hash text, p_request_limit integer,
  p_token_limit bigint, p_prompt_tokens integer, p_key_rpm integer, p_ip_rpm integer, p_ip_rpd integer
) returns jsonb language plpgsql security definer set search_path=public as $$
declare
  d date := (now() at time zone 'UTC')::date;
  m timestamptz := date_trunc('minute', now());
  u public.gateway_usage_counters%rowtype;
  k_rpm integer;
  i_rpm integer;
  i_day integer;
begin
  insert into gateway_usage_counters(gateway_key_id,usage_day) values(p_key_id,d)
  on conflict(gateway_key_id,usage_day) do nothing;
  select * into u from gateway_usage_counters where gateway_key_id=p_key_id and usage_day=d for update;
  if u.request_count >= p_request_limit then return jsonb_build_object('allowed',false,'reason','daily_requests'); end if;
  if u.token_count + greatest(0,p_prompt_tokens) > p_token_limit then return jsonb_build_object('allowed',false,'reason','daily_tokens'); end if;
  if p_key_rpm > 0 then
    insert into gateway_key_rpm(gateway_key_id,bucket_minute) values(p_key_id,m)
    on conflict(gateway_key_id,bucket_minute) do update set request_count=gateway_key_rpm.request_count+1
    returning request_count into k_rpm;
    if k_rpm > p_key_rpm then return jsonb_build_object('allowed',false,'reason','key_rpm'); end if;
  end if;
  if p_ip_hash is not null then
    insert into gateway_ip_daily(ip_hash,usage_day) values(p_ip_hash,d)
    on conflict(ip_hash,usage_day) do update set request_count=gateway_ip_daily.request_count+1
    returning request_count into i_day;
    if i_day > p_ip_rpd then return jsonb_build_object('allowed',false,'reason','ip_daily_requests'); end if;
    insert into gateway_ip_rpm(ip_hash,bucket_minute) values(p_ip_hash,m)
    on conflict(ip_hash,bucket_minute) do update set request_count=gateway_ip_rpm.request_count+1
    returning request_count into i_rpm;
    if i_rpm > p_ip_rpm then return jsonb_build_object('allowed',false,'reason','ip_rpm'); end if;
  end if;
  update gateway_usage_counters set request_count=request_count+1,token_count=token_count+greatest(0,p_prompt_tokens)
  where gateway_key_id=p_key_id and usage_day=d;
  return jsonb_build_object('allowed',true,'requests',u.request_count+1,'tokens',u.token_count+greatest(0,p_prompt_tokens));
end $$;



create or replace function public.add_gateway_tokens(p_key_id uuid,p_tokens integer)
returns void language sql security definer set search_path=public as $$
  update gateway_usage_counters set token_count=token_count+greatest(0,p_tokens)
  where gateway_key_id=p_key_id and usage_day=(now() at time zone 'UTC')::date;
$$;



create or replace function public.consume_gateway_provider_rpm(p_provider_id uuid,p_limit integer)
returns boolean language plpgsql security definer set search_path=public as $$
declare
  current_count integer;
  minute_bucket timestamptz := date_trunc('minute',now());
begin
  insert into gateway_provider_rpm(provider_id,bucket_minute) values(p_provider_id,minute_bucket)
  on conflict(provider_id,bucket_minute) do update set request_count=gateway_provider_rpm.request_count+1
  returning request_count into current_count;
  return current_count <= greatest(1,p_limit);
end $$;



revoke all on function public.consume_gateway_request(uuid,text,integer,bigint,integer,integer,integer,integer) from public, anon, authenticated;


revoke all on function public.add_gateway_tokens(uuid,integer) from public, anon, authenticated;


revoke all on function public.consume_gateway_provider_rpm(uuid,integer) from public, anon, authenticated;


grant execute on function public.consume_gateway_request(uuid,text,integer,bigint,integer,integer,integer,integer) to service_role;


grant execute on function public.add_gateway_tokens(uuid,integer) to service_role;


grant execute on function public.consume_gateway_provider_rpm(uuid,integer) to service_role;



alter table public.llm_providers enable row level security;


alter table public.llm_models enable row level security;


alter table public.gateway_keys enable row level security;


alter table public.byok_keys enable row level security;


alter table public.traffic_logs enable row level security;


alter table public.gateway_usage_counters enable row level security;


alter table public.gateway_ip_rpm enable row level security;


alter table public.gateway_key_rpm enable row level security;


alter table public.gateway_ip_daily enable row level security;


alter table public.gateway_provider_rpm enable row level security;


revoke all on public.llm_providers,public.llm_models,public.gateway_keys,public.byok_keys,
  public.traffic_logs,public.gateway_usage_counters,public.gateway_ip_rpm,public.gateway_key_rpm,public.gateway_ip_daily,public.gateway_provider_rpm from anon,authenticated;


grant all on public.llm_providers,public.llm_models,public.gateway_keys,public.byok_keys,
  public.traffic_logs,public.gateway_usage_counters,public.gateway_ip_rpm,public.gateway_key_rpm,public.gateway_ip_daily,public.gateway_provider_rpm to service_role;


grant usage,select on sequence public.traffic_logs_id_seq to service_role;



-- Promote only the requested account after Supabase has verified its email.
update public.users u set role='owner'
where lower(u.email)='sy1ahstore@gmail.com'
  and exists (select 1 from auth.users a where a.id=u.id and a.email_confirmed_at is not null);



create or replace function public.promote_verified_asyaai_owner()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if lower(coalesce(new.email,''))='sy1ahstore@gmail.com' and new.email_confirmed_at is not null then
    update public.users set role='owner' where id=new.id;
  end if;
  return new;
end $$;

do $$ begin
drop trigger promote_verified_asyaai_owner on auth.users;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create trigger promote_verified_asyaai_owner after insert or update of email,email_confirmed_at on auth.users
for each row execute function public.promote_verified_asyaai_owner();
