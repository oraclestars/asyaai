do $$ begin
-- ============================================================================
-- ASYAAI — Supabase schema (PostgreSQL)
-- (C) BSD-SYBER
-- Jalankan di Supabase SQL Editor, lalu isi seed memberships.
-- ============================================================================

create extension "pgcrypto";
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
-- ---------------------------------------------------------------- users
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  nama text not null default 'User',
  avatar text,
  role text not null default 'user' check (role in ('user','owner')),
  membership_aktif text not null default 'FREE',
  deep_ai boolean not null default false,
  deep_expired_at timestamptz,
  expired_at timestamptz,
  created_at timestamptz not null default now()
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.users add column deep_expired_at timestamptz;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
-- -------------------------------------------------------- encrypted BYOK
create table public.byok_credentials (
  user_id uuid not null references public.users(id) on delete cascade,
  mode text not null check (mode in ('main','deep')),
  -- No hard-coded provider list: it is driven by worker/provider-config.json,
  -- which already carries 34+ providers. The old list rejected every provider
  -- added afterwards (novita, zai, sambanova, cohere, ...).
  provider text not null,
  model text not null,
  encrypted_key text not null,
  iv text not null,
  -- Sealed in the browser with a PBKDF2-derived key. The server stores no key
  -- material able to open it.
  kdf_salt text,
  kdf_iterations integer,
  updated_at timestamptz not null default now(),
  primary key (user_id, mode)
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.byok_credentials drop constraint byok_credentials_provider_check;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.byok_credentials add column kdf_salt text;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.byok_credentials add column kdf_iterations integer;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


alter table public.byok_credentials enable row level security;


revoke all on public.byok_credentials from anon, authenticated;


grant all on public.byok_credentials to service_role;

do $$ begin
-- ---------------------------------------------------------------- memberships
create table public.memberships (
  id serial primary key,
  nama text unique not null,
  harga integer not null default 0,
  token_harian integer not null default 100000,
  max_token_per_kirim integer not null default 3000,
  max_image integer not null default 2,
  model text,
  fitur_aktif jsonb not null default '[]'::jsonb,
  durasi_1_bulan boolean not null default true,
  updated_at timestamptz not null default now()
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;



insert into public.memberships (nama, harga, token_harian, max_token_per_kirim, max_image, model, fitur_aktif)
values
  ('FREE',    0,      100000,  10000, 2,  'deepseek-chat',     '["Chat","Research","Coding","STEAM","Image 2x"]'::jsonb),
  ('PRO',     145000, 500000,  20000, 10, 'deepseek-chat',     '["Semua FREE","DeepLearn","MachineLearn","Context Multiple","Image 10x"]'::jsonb),
  ('VIP',     245000, 1000000, 20000, 30, 'deepseek-reasoner', '["Semua PRO","Coding Multilanguage","Draw 2D","Image 30x"]'::jsonb),
  ('DEEP-AI', 222000, 1000000, 20000, 30, 'deepseek-reasoner', '["Cyberlab terisolasi","Authorized security lab","Prompt Lab","Isolated Session","Image 30x"]'::jsonb)
on conflict (nama) do update set
  harga = excluded.harga,
  token_harian = excluded.token_harian,
  max_token_per_kirim = excluded.max_token_per_kirim,
  max_image = excluded.max_image,
  model = excluded.model,
  fitur_aktif = excluded.fitur_aktif,
  updated_at = now();

do $$ begin
-- ---------------------------------------------------------------- license keys
create table public.license_keys (
  key text primary key,
  membership text not null,
  status text not null default 'aktif' check (status in ('aktif','terpakai','expired')),
  dibuat_oleh_owner uuid references public.users(id) on delete set null,
  dipakai_oleh_user uuid references public.users(id) on delete set null,
  expired_at timestamptz,
  created_at timestamptz not null default now()
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
-- ---------------------------------------------------------------- usage logs
create table public.usage_logs (
  id bigserial primary key,
  user_id uuid references public.users(id) on delete cascade,
  tanggal date not null default (now() at time zone 'Asia/Jakarta')::date,
  token_input integer not null default 0,
  token_output integer not null default 0,
  token_total integer not null default 0,
  fitur_yang_dipakai text not null default 'chat',
  model_yang_dipakai text,
  created_at timestamptz not null default now()
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create index usage_logs_user_day on public.usage_logs (user_id, tanggal);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.usage_logs add column actor_key text;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create index usage_logs_actor_day on public.usage_logs (actor_key, tanggal);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
-- Telemetry for the owner monitoring console: which provider served the request,
-- whether it failed, and how long it took. Without these the console can only
-- show token totals, never provider health.
alter table public.usage_logs add column provider text;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.usage_logs add column status text;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.usage_logs add column latency_ms integer;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create index usage_logs_created on public.usage_logs (created_at desc);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create index usage_logs_provider_day on public.usage_logs (provider, tanggal);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
-- ---------------------------------------------------------------- payments
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  membership text not null,
  metode text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','sukses','gagal')),
  amount integer not null default 0,
  bukti text,
  bukti_mime text,
  runtime_id text,
  tanggal timestamptz not null default now(),
  approved_at timestamptz
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.payments add column bukti_mime text;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.payments add column runtime_id text;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create index payments_status on public.payments (status, tanggal desc);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create unique index payments_runtime_id_unique
  on public.payments (runtime_id) where runtime_id is not null;
exception when others then raise notice 'skip: %', sqlerrm; end $$;



-- Wrapped in an exception block: on some projects the postgres role cannot
-- write to storage.buckets directly, and one failing statement must never
-- roll back the whole schema.
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values (
    'transaction-proofs',
    'transaction-proofs',
    false,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp']::text[]
  )
  on conflict (id) do update set
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
exception
  when others then
    raise notice 'storage.buckets dilewati: % (setel manual di Storage dashboard)', sqlerrm;
end $$;

do $$ begin
-- ---------------------------------------------------------------- skills
create table public.skills (
  id uuid primary key default gen_random_uuid(),
  nama_skill text not null,
  deskripsi text,
  prompt_skill text,
  icon text default 'wand',
  min_tier text default 'FREE',
  aktif boolean not null default true,
  dibuat_oleh_owner uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
-- ---------------------------------------------------------------- user plugins
-- Server-side record of plugin connections so the owner console can report
-- them. Metadata only; OAuth tokens are never stored here.
create table public.user_plugins (
  user_id uuid not null references public.users(id) on delete cascade,
  plugin text not null,
  connected_at timestamptz not null default now(),
  primary key (user_id, plugin)
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create index user_plugins_plugin on public.user_plugins (plugin);
exception when others then raise notice 'skip: %', sqlerrm; end $$;


alter table public.user_plugins enable row level security;


revoke all on public.user_plugins from anon, authenticated;


grant all on public.user_plugins to service_role;

do $$ begin
-- ---------------------------------------------------------------- chats
create table public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  judul text not null default 'Chat baru',
  isi_chat jsonb not null default '[]'::jsonb,
  -- The app writes 'main' / 'deep'. The old check only allowed 'utama' /
  -- 'deep-ai', so every chat save died on a constraint violation.
  mode text not null default 'main' check (mode in ('main','deep','utama','deep-ai')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create index chats_user_mode on public.chats (user_id, mode, updated_at desc);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
-- Fix constraint for existing databases
alter table public.chats drop constraint chats_mode_check;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


alter table public.chats add constraint chats_mode_check check (mode in ('main','deep','utama','deep-ai'));

do $$ begin
-- ---------------------------------------------------------------- activity logs
create table public.activity_logs (
  id bigserial primary key,
  user_id uuid references public.users(id) on delete cascade,
  aktivitas text not null,
  detail text,
  ip inet,
  device text,
  waktu timestamptz not null default now()
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create index activity_user_time on public.activity_logs (user_id, waktu desc);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
-- ---------------------------------------------------------------- app settings (owner only)
create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
exception when others then raise notice 'skip: %', sqlerrm; end $$;



-- ============================================================================
-- Helper: is_owner()
-- ============================================================================
create or replace function public.is_owner()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users u where u.id = auth.uid() and u.role = 'owner'
  );
$$;



-- ============================================================================
-- Trigger: create profile on signup
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, nama)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(
      new.raw_user_meta_data->>'nama',
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      split_part(coalesce(new.email,'user'), '@', 1)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

do $$ begin
drop trigger on_auth_user_created on auth.users;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();



-- ============================================================================
-- Row Level Security
-- ============================================================================
alter table public.users          enable row level security;


alter table public.memberships    enable row level security;


alter table public.license_keys   enable row level security;


alter table public.usage_logs     enable row level security;


alter table public.payments       enable row level security;


alter table public.skills         enable row level security;


alter table public.chats          enable row level security;


alter table public.activity_logs  enable row level security;


alter table public.app_settings   enable row level security;

do $$ begin
-- users
drop policy users_select_own on public.users;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy users_select_own on public.users
  for select using (auth.uid() = id or public.is_owner());

do $$ begin
drop policy users_update_own on public.users;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
drop policy users_update_owner on public.users;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy users_update_owner on public.users
  for update using (public.is_owner())
  with check (public.is_owner());

do $$ begin
-- memberships: harga & limit boleh dibaca publik (tanpa prompt/model sensitif)
drop policy memberships_read on public.memberships;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy memberships_read on public.memberships
  for select using (true);

do $$ begin
drop policy memberships_owner_write on public.memberships;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy memberships_owner_write on public.memberships
  for all using (public.is_owner()) with check (public.is_owner());

do $$ begin
-- license keys: user hanya lihat key miliknya; penulisan lewat service role (Worker)
drop policy license_read_own on public.license_keys;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy license_read_own on public.license_keys
  for select using (dipakai_oleh_user = auth.uid() or public.is_owner());

do $$ begin
-- usage logs
drop policy usage_select_own on public.usage_logs;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy usage_select_own on public.usage_logs
  for select using (user_id = auth.uid() or public.is_owner());

do $$ begin
-- insert/update hanya service role (Worker) — tidak ada policy insert untuk client

-- payments
drop policy payments_select_own on public.payments;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy payments_select_own on public.payments
  for select using (user_id = auth.uid() or public.is_owner());

do $$ begin
drop policy payments_insert_own on public.payments;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy payments_insert_own on public.payments
  for insert with check (user_id = auth.uid() and status = 'pending');

do $$ begin
drop policy payments_owner_update on public.payments;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy payments_owner_update on public.payments
  for update using (public.is_owner()) with check (public.is_owner());

do $$ begin
-- skills: aktif boleh dibaca semua
drop policy skills_read on public.skills;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy skills_read on public.skills
  for select using (aktif = true or public.is_owner());

do $$ begin
drop policy skills_owner_write on public.skills;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy skills_owner_write on public.skills
  for all using (public.is_owner()) with check (public.is_owner());

do $$ begin
-- chats: hanya pemilik, dipisah per mode
drop policy chats_own on public.chats;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy chats_own on public.chats
  for all using (user_id = auth.uid() or public.is_owner())
  with check (user_id = auth.uid() or public.is_owner());

do $$ begin
-- activity logs
drop policy activity_select_own on public.activity_logs;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy activity_select_own on public.activity_logs
  for select using (user_id = auth.uid() or public.is_owner());

do $$ begin
-- app settings: owner only (prompt, model, API routing)
drop policy app_settings_owner on public.app_settings;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


create policy app_settings_owner on public.app_settings
  for all using (public.is_owner()) with check (public.is_owner());



-- Set the owner role only for a verified account you control, using a secure SQL session.

