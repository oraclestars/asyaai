do $$ begin
-- ============================================================================
-- ASYAAI — 004 user plugins
-- Plugin connections were only stored in the browser, so the owner console
-- could not report them. This table is the server-side record. Keys are
-- service-role only: a customer reads their own rows through the Worker.
-- Safe to re-run.
-- ============================================================================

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



-- Verify:
-- select plugin, count(*) from public.user_plugins group by 1 order by 2 desc;

