do $$ begin
-- ============================================================================
-- ASYAAI — 003 usage telemetry
-- Adds the columns the owner monitoring console needs. Without them the
-- console can only total tokens; it cannot show which provider served a
-- request, whether it failed, or how slow it was.
-- Safe to re-run.
-- ============================================================================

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



-- The owner tier test tags its own traffic so production aggregates can
-- exclude it (the console has a "sertakan traffic uji" toggle).
comment on column public.usage_logs.fitur_yang_dipakai is
  'chat | deep-chat | image | owner-test:chat | owner-test:deep-chat';



-- Verify:
-- select provider, status, count(*), sum(token_total)
--   from public.usage_logs
--  where created_at >= now() - interval '24 hours'
--  group by 1, 2 order by 4 desc;

