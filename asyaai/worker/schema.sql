-- ============================================================================
-- ASYAAI — Supabase schema (PostgreSQL)
-- (C) BSD-SYBER
-- Jalankan di Supabase SQL Editor, lalu isi seed memberships.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- users
create table if not exists public.users (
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
alter table public.users add column if not exists deep_expired_at timestamptz;

-- ---------------------------------------------------------------- memberships
create table if not exists public.memberships (
  id serial primary key,
  nama text unique not null,
  harga integer not null default 0,
  token_harian integer not null default 60000,
  max_token_per_kirim integer not null default 3000,
  max_image integer not null default 2,
  model text,
  fitur_aktif jsonb not null default '[]'::jsonb,
  durasi_1_bulan boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.memberships (nama, harga, token_harian, max_token_per_kirim, max_image, model, fitur_aktif)
values
  ('FREE',    0,      60000,  3000,  2,  'deepseek-chat',     '["Chat","Research","Coding","STEAM","Image 2x"]'::jsonb),
  ('PRO',     199000, 300000, 8000,  10, 'deepseek-chat',     '["Semua FREE","DeepLearn","MachineLearn","Context Multiple","Image 10x"]'::jsonb),
  ('VIP',     399000, 650000, 15000, 30, 'deepseek-reasoner', '["Semua PRO","Coding Multilanguage","Draw 2D","Image 30x"]'::jsonb),
  ('DEEP-AI', 345000, 500000, 20000, 30, 'deepseek-reasoner', '["Cyberlab","Uncensored Generate","Prompt Lab","Isolated Session","Image 30x"]'::jsonb)
on conflict (nama) do update set
  harga = excluded.harga,
  token_harian = excluded.token_harian,
  max_token_per_kirim = excluded.max_token_per_kirim,
  max_image = excluded.max_image,
  model = excluded.model,
  fitur_aktif = excluded.fitur_aktif,
  updated_at = now();

-- ---------------------------------------------------------------- license keys
create table if not exists public.license_keys (
  key text primary key,
  membership text not null,
  status text not null default 'aktif' check (status in ('aktif','terpakai','expired')),
  dibuat_oleh_owner uuid references public.users(id) on delete set null,
  dipakai_oleh_user uuid references public.users(id) on delete set null,
  expired_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- usage logs
create table if not exists public.usage_logs (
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
create index if not exists usage_logs_user_day on public.usage_logs (user_id, tanggal);

-- ---------------------------------------------------------------- payments
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  membership text not null,
  metode text not null,
  status text not null default 'pending' check (status in ('pending','sukses','gagal')),
  amount integer not null default 0,
  bukti text,
  tanggal timestamptz not null default now(),
  approved_at timestamptz
);
create index if not exists payments_status on public.payments (status, tanggal desc);

-- ---------------------------------------------------------------- skills
create table if not exists public.skills (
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

-- ---------------------------------------------------------------- chats
create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  judul text not null default 'Chat baru',
  isi_chat jsonb not null default '[]'::jsonb,
  mode text not null default 'utama' check (mode in ('utama','deep-ai')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists chats_user_mode on public.chats (user_id, mode, updated_at desc);

-- ---------------------------------------------------------------- activity logs
create table if not exists public.activity_logs (
  id bigserial primary key,
  user_id uuid references public.users(id) on delete cascade,
  aktivitas text not null,
  detail text,
  ip inet,
  device text,
  waktu timestamptz not null default now()
);
create index if not exists activity_user_time on public.activity_logs (user_id, waktu desc);

-- ---------------------------------------------------------------- app settings (owner only)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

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

drop trigger if exists on_auth_user_created on auth.users;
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

-- users
drop policy if exists users_select_own on public.users;
create policy users_select_own on public.users
  for select using (auth.uid() = id or public.is_owner());

drop policy if exists users_update_own on public.users;
drop policy if exists users_update_owner on public.users;
create policy users_update_owner on public.users
  for update using (public.is_owner())
  with check (public.is_owner());

-- memberships: harga & limit boleh dibaca publik (tanpa prompt/model sensitif)
drop policy if exists memberships_read on public.memberships;
create policy memberships_read on public.memberships
  for select using (true);

drop policy if exists memberships_owner_write on public.memberships;
create policy memberships_owner_write on public.memberships
  for all using (public.is_owner()) with check (public.is_owner());

-- license keys: user hanya lihat key miliknya; penulisan lewat service role (Worker)
drop policy if exists license_read_own on public.license_keys;
create policy license_read_own on public.license_keys
  for select using (dipakai_oleh_user = auth.uid() or public.is_owner());

-- usage logs
drop policy if exists usage_select_own on public.usage_logs;
create policy usage_select_own on public.usage_logs
  for select using (user_id = auth.uid() or public.is_owner());
-- insert/update hanya service role (Worker) — tidak ada policy insert untuk client

-- payments
drop policy if exists payments_select_own on public.payments;
create policy payments_select_own on public.payments
  for select using (user_id = auth.uid() or public.is_owner());

drop policy if exists payments_insert_own on public.payments;
create policy payments_insert_own on public.payments
  for insert with check (user_id = auth.uid() and status = 'pending');

drop policy if exists payments_owner_update on public.payments;
create policy payments_owner_update on public.payments
  for update using (public.is_owner()) with check (public.is_owner());

-- skills: aktif boleh dibaca semua
drop policy if exists skills_read on public.skills;
create policy skills_read on public.skills
  for select using (aktif = true or public.is_owner());

drop policy if exists skills_owner_write on public.skills;
create policy skills_owner_write on public.skills
  for all using (public.is_owner()) with check (public.is_owner());

-- chats: hanya pemilik, dipisah per mode
drop policy if exists chats_own on public.chats;
create policy chats_own on public.chats
  for all using (user_id = auth.uid() or public.is_owner())
  with check (user_id = auth.uid() or public.is_owner());

-- activity logs
drop policy if exists activity_select_own on public.activity_logs;
create policy activity_select_own on public.activity_logs
  for select using (user_id = auth.uid() or public.is_owner());

-- app settings: owner only (prompt, model, API routing)
drop policy if exists app_settings_owner on public.app_settings;
create policy app_settings_owner on public.app_settings
  for all using (public.is_owner()) with check (public.is_owner());

-- ============================================================================
-- Contoh owner: jalankan setelah membuat akun lewat Supabase Auth
-- update public.users set role = 'owner', membership_aktif = 'VIP', deep_ai = true
-- where email = 'owner@bsd-syber.dev';
-- ============================================================================

-- Seed license key contoh (ganti sebelum produksi!)
insert into public.license_keys (key, membership, status)
values
  ('ASYAAI-PRO-2026', 'PRO', 'aktif'),
  ('ASYAAI-VIP-2026', 'VIP', 'aktif'),
  ('ASYAAI-DEEP-2026', 'DEEP-AI', 'aktif')
on conflict (key) do nothing;
