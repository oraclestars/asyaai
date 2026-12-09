-- ============================================================================
-- ASYAAI — migrasi 011: update harga membership
-- (C) BSD-SYBER
-- VIP 200.000 -> 245.000 | DEEP-AI 188.000 -> 222.000 | PRO tetap 145.000
-- Jalankan di Supabase SQL Editor (idempotent).
-- ============================================================================

update public.memberships set harga = 245000, updated_at = now()
where nama = 'VIP';

update public.memberships set harga = 222000, updated_at = now()
where nama = 'DEEP-AI';

-- Tambah guest limits (spam guard anon) kalau migrasi 010 belum jalan.
insert into public.app_settings (key, value) values
(
  'limits',
  '{
    "chatRpm": 20,
    "authRpm": 10,
    "guestRpm": 5,
    "guestRpd": 100,
    "imageRpm": 12,
    "voiceRpm": 15,
    "gatewayRpm": 120,
    "gatewayRpd": 5000,
    "timeoutMs": 60000
  }'::jsonb
)
on conflict (key) do update set
  value = jsonb_set(jsonb_set(app_settings.value, '{guestRpm}', '5'), '{guestRpd}', '100'),
  updated_at = now();
