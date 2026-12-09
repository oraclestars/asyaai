do $$ begin
-- 008: manual payment review
-- 1) 'approved'/'rejected' join the allowed payment statuses so the Worker
--    can store them without falling back to the legacy 'sukses'/'gagal'.
-- 2) Membership auto-activation itself lives in the Worker
--    (activatePaidMembership on POST /payments/review); no schema change
--    needed for it — users.membership_aktif / expired_at already exist.
alter table public.payments drop constraint payments_status_check;
exception when others then raise notice 'skip: %', sqlerrm; end $$;


alter table public.payments add constraint payments_status_check
  check (status in ('pending', 'approved', 'rejected', 'sukses', 'gagal'));
