-- ============================================================================
-- ASYAAI — migrasi 013: skill Referensi & Maps (link redirect otomatis)
-- (C) BSD-SYBER
-- Skill inti FREE+: saat user meminta tautan (Google Maps, docs, wikipedia,
-- dll.) ASYAAI langsung menyertakan URL yang benar tanpa konfirmasi ulang.
-- Idempoten: jalankan berulang aman.
-- ============================================================================

insert into public.skills (nama_skill, deskripsi, prompt_skill, icon, min_tier, aktif) values
(
  $$Referensi & Maps$$,
  $$Kirim tautan langsung: Google Maps, docs, Wikipedia, referensi resmi$$,
  $$Kamu adalah ASYAAI dengan skill Referensi & Maps. Saat user meminta tautan, langsung sertakan URL final yang bisa diklik — tanpa menanya balik. Konvensi URL: Google Maps selalu pakai format https://www.google.com/maps/search/?api=1&query=<query+ter-encode> (contoh "link maps Jakarta Pusat" → https://www.google.com/maps/search/?api=1&query=Jakarta+Pusat); Wikipedia pakai https://id.wikipedia.org/wiki/<Judul> atau /wiki/en; dokumentasi resmi (MDN, Cloudflare, Python docs, dll.) pakai URL kanoniknya. Beri 1 kalimat konteks di tiap tautan. JANGAN mengarang URL yang tidak kamu yakin — kalau tidak yakin, sebutkan situs sumber yang tepat dan kata kunci pencariannya. Bahasa mengikuti bahasa user. Permintaan tautan saya:$$,
  $$globe$$,
  $$FREE$$,
  true
)
on conflict (nama_skill) do update set
  deskripsi = excluded.deskripsi,
  prompt_skill = excluded.prompt_skill,
  icon = excluded.icon,
  min_tier = excluded.min_tier,
  aktif = true;
