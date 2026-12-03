# ASYAAI — AI Assistant by BSD-SYBER

Web app interaktif untuk ASYAAI: chat, coding, STEAM, riset, image generation, 25 tools,
membership, owner panel, dan robot **CAT PET** yang bisa diklik / digeser / disembunyikan.

> Web • Desktop • Tablet • Ponsel. Tanpa build step (HTML/CSS/JS murni) sehingga mudah
> dibungkus jadi **APK (Capacitor)** atau **EXE (Electron)**.

---

## 1. Struktur Project

```text
asyaai/
├─ web/                     # frontend (PWA, bisa dibuka langsung)
│  ├─ index.html
│  ├─ manifest.webmanifest
│  ├─ sw.js
│  ├─ assets/css/app.css
│  ├─ assets/js/
│  │  ├─ util.js            # icons, markdown, modal, toast, QR, speech
│  │  ├─ data.js            # tier, 25 tools, plugins, command, caption
│  │  ├─ store.js           # state, token, membership, auth, license
│  │  ├─ api.js             # worker client + demo engine + render image
│  │  ├─ mascot.js          # robot CAT PET (drag, click, hide)
│  │  ├─ account.js         # akun, usage, payment, license
│  │  ├─ owner.js           # owner panel
│  │  ├─ image.js           # image studio
│  │  ├─ chat.js            # chat, slash command, streaming
│  │  └─ app.js             # routing, theme, chrome
│  └─ icons/
├─ worker/                  # Cloudflare Worker (proxy LLM + Supabase)
│  ├─ src/index.js
│  ├─ schema.sql            # tabel + RLS Supabase
│  ├─ wrangler.toml
│  └─ .dev.vars.example
├─ desktop/main.js          # Electron shell
├─ scripts/serve.js         # static dev server (zero dependency)
├─ capacitor.config.json
└─ package.json
```

---

## 2. Cara Menjalankan

**Tanpa install apa pun:**

```bash
cd asyaai
node scripts/serve.js
# → http://localhost:5173
```

Atau buka `web/index.html` langsung di browser (mode `file://` juga jalan, service worker tidak aktif).

**Akun & key demo (lokal):**

| Tipe | Nilai |
|---|---|
| Owner | `owner@bsd-syber.dev` / `bsd-syber` |
| License PRO | `ASYAAI-PRO-2026` |
| License VIP | `ASYAAI-VIP-2026` |
| License DEEP-AI | `ASYAAI-DEEP-2026` |
| License OWNER | `ASYAAI-OWNER-2026` |

Alur coba cepat: **Daftar** → **Membership** → masukkan license key → status langsung berubah.

> Tanpa login kamu tetap bisa chat sebagai **FREE** (60.000 token/hari, 3.000/kirim, 2 gambar/hari).
> Data demo disimpan di `localStorage`. Produksi memakai Supabase + Worker.

---

## 3. Fitur

### Tema & tampilan
- **Light Neobrutalism** (default) — border tebal, hard shadow, aksen DeepSeek blue.
- **Dark Neon** — glow, panel gelap, aksen neon.
- **DEEP-AI Red Canvas** — tema merah terisolasi + scanline + font mono.
- Responsif: sidebar desktop, drawer mobile, composer aman untuk keyboard ponsel.
- Hormati `prefers-reduced-motion` + toggle manual "Kurangi animasi".

### Robot CAT PET
- SVG robot kucing interaktif: **klik** = tips, **double-click** = panel Intel, **drag** = pindah, tombol **×** = sembunyikan.
- Posisi disimpan; toggle global di topbar & Akun → Preferensi.
- Reaksi: thinking saat generate, happy saat selesai.

### Chat
- Streaming typewriter, markdown + code highlight + tombol copy/share untuk blok kode dan tabel.
- Slash command: `/image /code /tutorial /steam /plan /osint /bug /auto /deep /lanjut`.
- Lampiran: gambar/PDF/TXT/JSON/CSV maks **45MB**, maks 3 file. **Video diblokir kecuali Owner.**
- Voice input (Web Speech), TTS "Baca", regenerate, stop generation.
- 3 saran "Lanjutkan Chat" otomatis setelah jawaban berat.
- Riwayat per mode (utama vs DEEP-AI) — tidak pernah tercampur.

### DEEP-AI (isolated)
- Session, konteks, counter token, dan tampilan terpisah.
- Paket DEEP-AI mandiri hanya membuka sesi/lab/agent terisolasi; chat utama ASYAAI tidak termasuk.
- Tombol **WIPE / BURN** menghapus konteks (usage tetap tercatat untuk audit).
- Bisa dibeli terpisah; bisa digabung VIP + DEEP-AI.

### Membership & token
- FREE 60k/hari · PRO 199k 300k/hari · VIP 399k 650k/hari · DEEP-AI 345k 500k/hari.
- Perhitungan **per token**: `USAGE = (input + output + file) / limit harian`.
- Angka token **hanya** muncul di **Akun → Usage** (default tersembunyi, tombol reveal).
- Halaman chat hanya menampilkan status membership.
- Limit gambar terpisah dari token. Jika gambar habis, chat tetap jalan.
- Reset 00.00 WIB (Asia/Jakarta).

### Owner Panel (BSD-SYBER)
Ringkasan · Harga & Token · Model & API · Prompt · Skills · License · Users · Payments · Logs · Maintenance & Pay.
Semua perubahan langsung dipakai frontend tanpa deploy ulang. API key LLM **tidak** disimpan di frontend.

### Plugin
Figma · Canva · AutoCAD · CapCut · Gmail · Google Calendar · Google Drive · GitHub · Notion.
Di demo, tombol connect menyimpan preferensi lokal. OAuth produksi disiapkan di Worker.

### Image Studio
- Style & rasio, galeri, klik gambar untuk pratinjau lebih besar, download, reuse prompt, hapus.
- Tanpa endpoint image → **render lokal prosedural** (selalu jalan, ditandai DEMO).
- Dengan endpoint image → hasil dari model produksi.
- Hasil gambar di chat juga dapat diperbesar dan diunduh.

### Pratinjau HTML
- Code fence berlabel `html`, `htm`, atau `xhtml` menyediakan pratinjau statis di dalam chat.
- JavaScript, form, iframe, dan pemuatan resource eksternal diblokir di pratinjau.

### Lampiran chat
- File teks/source yang dikenali (TXT, MD, JSON, CSV, JS, TS, PY, PHP, HTML, CSS, XML) dimasukkan sebagai teks ke konteks model yang dipilih.
- PDF, gambar, dan ZIP saat ini hanya ditampilkan sebagai lampiran; kontennya belum diekstrak atau dikirim untuk dibaca model.

---

## 4. Menghubungkan API (Produksi)

### 4.1 Supabase
1. Buat project Supabase.
2. Jalankan `worker/schema.sql` di SQL Editor.
3. Aktifkan provider Auth (email / Google). Untuk Google, isi Google Client ID/Secret di Supabase dan tambahkan URL situs serta `http://localhost:5173/` ke daftar redirect URL yang diizinkan.
4. Set role owner:
   ```sql
   update public.users
   set role='owner', membership_aktif='VIP', deep_ai=true
   where email='owner@bsd-syber.dev';
   ```

### 4.2 Cloudflare Worker
```bash
cd worker
npm install
npx wrangler login

npx wrangler secret put DEEPSEEK_API_KEY
npx wrangler secret put SUPABASE_SERVICE_KEY
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put OWNER_TOKEN
# opsional
npx wrangler secret put IMAGE_API_KEY

# edit wrangler.toml → SUPABASE_URL, ALLOWED_ORIGINS (domain frontend), model, dll
npm run deploy
```

Endpoint yang tersedia:

| Method | Path | Fungsi |
|---|---|---|
| GET | `/health` | health check |
| GET | `/config` | tier & model publik |
| POST | `/auth/register` | signup email/password (min. 8 karakter) |
| POST | `/auth/login` | login email/password |
| GET | `/auth/google` | mulai Google OAuth |
| POST | `/auth/refresh` | perbarui sesi Supabase |
| GET | `/auth/profile` | profil + membership dari sesi Supabase |
| POST | `/auth/password` | ganti password sesi aktif |
| POST | `/chat` | streaming SSE + limit + usage log |
| POST | `/image` | proxy image generation |
| POST | `/license/activate` | aktivasi key (butuh JWT Supabase) |
| GET | `/admin/stats` | statistik owner (`x-owner-token`) |

### 4.3 Sambungkan frontend
Buka **Owner Panel → Model & API**, isi:

- Chat endpoint: `https://asyaai-worker.<subdomain>.workers.dev`
- Image endpoint: `https://.../image`

Klik **Tes Koneksi**. Jika kosong / gagal, frontend otomatis memakai **demo engine lokal**
(tidak error, semua fitur tetap bisa dicoba).

> Catatan keamanan: di produksi, verifikasi JWT & hitung limit **di Worker** (sudah disiapkan),
> bukan hanya di frontend. Jangan pernah menaruh API key di JS.
> Login Supabase memerlukan `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_KEY` di Worker; atur `ALLOWED_ORIGINS` ke domain frontend. Google OAuth juga harus diaktifkan dan URL callback diizinkan di Supabase. Tanpa konfigurasi Worker, aplikasi hanya memakai autentikasi demo lokal.
> Metode pembayaran saat ini tetap manual: paket menjadi aktif setelah Owner menyetujui pembayaran pending. Tidak ada verifikasi otomatis dari gateway/QRIS pada versi ini.

---

## 5. Build APK / EXE

### Desktop (EXE)
```bash
npm install
npm run desktop          # jalankan langsung
npm run dist:win         # installer NSIS + portable di folder release/
```

### Android (APK)
```bash
npm install
npx cap add android
npm run cap:sync
npm run cap:open:android # build APK dari Android Studio
```

`webDir` sudah diarahkan ke `web/`. Aplikasi berjalan offline (demo) atau online (Worker).

---

## 6. Aturan & Keamanan yang Diterapkan

- Video upload: **hanya Owner**. Non-owner langsung ditolak tanpa potong token.
- File > 45MB ditolak.
- API key hanya di Worker / secret store.
- Usage/token hanya di Pengaturan Akun (masked default).
- OSINT hanya data publik; cyberlab hanya untuk izin tertulis / lab / CTF.
- RLS Supabase aktif: user hanya membaca datanya sendiri; owner membaca semua.
- Chat utama & DEEP-AI dipisah di state dan tabel (`chats.mode`).

---

## 7. Referensi

- [Cloudflare Workers Docs](https://developers.cloudflare.com/workers/)
- [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [DeepSeek API](https://api-docs.deepseek.com)
- [MDN — Server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events)
- [Capacitor](https://capacitorjs.com/docs) · [Electron](https://www.electronjs.org/docs)
- [sy1ah.pages.dev](https://sy1ah.pages.dev) · [sy1ahtools.pages.dev](https://sy1ahtools.pages.dev)

---

License (C) BSD-SYBER. ASYAAI bukan ChatGPT, bukan Claude, bukan Gemini.
