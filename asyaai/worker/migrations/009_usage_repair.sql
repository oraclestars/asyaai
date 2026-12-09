-- 009: perbaikan cepat jalur chat (guest + member)
-- Ditulis dengan DO-block karena SQL Editor Supabase menolak sintaks
-- ALTER TABLE ... ADD COLUMN IF NOT EXISTS. Tiap statement aman dijalankan
-- ulang: kalau sudah ada, dilewati dengan notice.

do $$ begin
  alter table public.usage_logs add column actor_key text;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  create index usage_logs_actor_day on public.usage_logs (actor_key, tanggal);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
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
  create table public.chats (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references public.users(id) on delete cascade,
    judul text not null default 'Chat baru',
    isi_chat jsonb not null default '[]'::jsonb,
    mode text not null default 'main' check (mode in ('main','deep','utama','deep-ai')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  create index chats_user_mode on public.chats (user_id, mode, updated_at desc);
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  alter table public.chats drop constraint chats_mode_check;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  alter table public.chats add constraint chats_mode_check
    check (mode in ('main','deep','utama','deep-ai'));
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  alter table public.payments add column bukti_mime text;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  alter table public.payments add column runtime_id text;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  alter table public.payments add column approved_at timestamptz;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  alter table public.payments drop constraint payments_status_check;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  alter table public.payments add constraint payments_status_check
    check (status in ('pending','approved','rejected','sukses','gagal'));
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  create unique index payments_runtime_id_unique
    on public.payments (runtime_id) where runtime_id is not null;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  create table public.app_settings (
    key text primary key,
    value jsonb not null,
    updated_at timestamptz not null default now()
  );
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  alter table public.app_settings enable row level security;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  drop policy app_settings_owner on public.app_settings;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  create policy app_settings_owner on public.app_settings
    for all using (public.is_owner()) with check (public.is_owner());
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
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
  alter table public.activity_logs enable row level security;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  drop policy activity_select_own on public.activity_logs;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
  create policy activity_select_own on public.activity_logs
    for select using (user_id = auth.uid() or public.is_owner());
exception when others then raise notice 'skip: %', sqlerrm; end $$;
