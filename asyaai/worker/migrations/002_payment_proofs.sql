do $$ begin
-- Store one private transaction proof per browser runtime.
alter table public.payments add column bukti_mime text;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
alter table public.payments add column runtime_id text;
exception when others then raise notice 'skip: %', sqlerrm; end $$;

do $$ begin
create unique index payments_runtime_id_unique
  on public.payments (runtime_id) where runtime_id is not null;
exception when others then raise notice 'skip: %', sqlerrm; end $$;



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
