do $$ begin
create table public.byok_credentials (
  user_id uuid not null references public.users(id) on delete cascade,
  mode text not null check (mode in ('main','deep')),
  provider text not null check (provider in ('deepseek','groq','cerebras','openrouter','openai','anthropic','gemini')),
  model text not null,
  encrypted_key text not null,
  iv text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, mode)
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;



alter table public.byok_credentials enable row level security;


revoke all on public.byok_credentials from anon, authenticated;


grant all on public.byok_credentials to service_role;
