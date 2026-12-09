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
│  ├─ provider-config.json  # Provider endpoints/protocols + secret variable names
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

Auth produksi memakai Supabase Auth melalui Worker. Local demo tidak mempunyai akun Owner atau license key bawaan; license produksi diterbitkan oleh Owner. Tidak ada key demo yang dapat diaktivasi.

Untuk login dan membership produksi, atur Worker URL di sidebar → **Deployment**, lalu konfigurasi Supabase. Tanpa login, demo lokal tetap bisa digunakan.

> Paket berbayar berlaku **30 hari sejak aktivasi**; kuota layanan direset pukul 00.00 WIB. UI menampilkan status “Layanan tersedia”, bukan jumlah token harian.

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
- Lampiran: FREE maks **5MB**, PRO/VIP/DEEP-AI maks **45MB**, maksimal 3 file. Isi teks/source dibaca hingga 6.000 karakter per file; PDF/gambar/ZIP belum diekstrak.
- Voice input (Web Speech), TTS "Baca", regenerate, stop generation.
- 3 saran "Lanjutkan Chat" otomatis setelah jawaban berat.
- Riwayat per mode (utama vs DEEP-AI) — tidak pernah tercampur.

### DEEP-AI (isolated)
- Session, konteks, counter token, dan tampilan terpisah.
- Paket DEEP-AI mandiri hanya membuka sesi/lab/agent terisolasi; chat utama ASYAAI tidak termasuk.
- Tombol **WIPE / BURN** menghapus konteks (usage tetap tercatat untuk audit).
- Bisa dibeli terpisah; bisa digabung VIP + DEEP-AI.

### Membership & token
- FREE · PRO · VIP · DEEP-AI memiliki kuota harian internal; angka batas tidak ditampilkan pada UI.
- Perhitungan **per token**: `USAGE = (input + output + file) / limit harian`.
- Paket berbayar aktif selama 30 hari sejak aktivasi; kuota harian di-reset pukul 00.00 WIB. Owner terverifikasi dikecualikan dari batas token.
- Angka token **hanya** muncul di **Akun → Usage** (default tersembunyi, tombol reveal).
- Halaman chat hanya menampilkan status membership.
- Limit gambar terpisah dari token. Jika gambar habis, chat tetap jalan.
- Reset 00.00 WIB (Asia/Jakarta).

### Owner Panel (BSD-SYBER)
Ringkasan · Harga & Token · Model & API · Prompt · Skills · License · Users · Payments · Logs · Maintenance & Pay.
Panel Owner terpisah dari halaman Deployment, tidak ditampilkan untuk deployment publik secara default (`OWNER_PANEL_ENABLED=false`), dan hanya dapat dibuka akun Owner yang diverifikasi Supabase. API key provider server **tidak** disimpan di frontend.

### LLM Gateway & BYOK
- Auto-route provider dan model dikonfigurasi terpisah untuk ASYAAI dan DEEP-AI.
- BYOK is stored encrypted by the Worker. With the deployed free-only policy, only OpenRouter and Cloudflare Workers AI models on the verified allowlist can be saved or used; paid/unverified models are rejected server-side.
- BYOK berlaku hanya untuk mode terpilih. Key dikirim sekali melalui HTTPS, diuji dan dienkripsi AES-GCM di Worker sebelum disimpan pada tabel Supabase `byok_credentials`; browser hanya menerima status provider/model dan key dibersihkan dari field setelah submit. Penggunaan chat berikutnya hanya mengirim flag BYOK, bukan key.
- Atur `BYOK_ENCRYPTION_KEY` sebagai Cloudflare Worker secret, migrasikan schema Supabase untuk membuat tabel BYOK, dan simpan backup secret secara aman. Tanpa secret tersebut, Worker menolak penyimpanan BYOK; key tidak disimpan dalam plaintext.
- Model picker mengambil route/model dari konfigurasi Worker dan membedakan model provider dari BYOK. Pilihan model BYOK bersifat eksplisit; Auto-route tetap memakai daftar route server.
- Chat, model pilihan, BYOK, konteks, serta riwayat DEEP-AI tetap terpisah dari ASYAAI.
- Riwayat percakapan disimpan di browser dan belum disinkronkan ke Supabase; gunakan perangkat/browser yang sama untuk mengaksesnya.
- FREE dapat mengimpor file hingga 5MB; PRO/VIP/DEEP-AI hingga 45MB. Isi file teks, CSV, dan source code dimasukkan ke konteks (maksimum 6.000 karakter per file); PDF, gambar, dan ZIP belum diekstrak.
- VIP membuka gaya 3D rendering. Preview lokal gratis bersifat prosedural/demo, bukan model AI; model generatif dapat dipilih jika dikonfigurasi melalui Worker image routes/endpoint.

### Plugin
Figma · Canva · AutoCAD · CapCut · Gmail · Google Calendar · Google Drive · GitHub · Notion.
Tombol connect plugin saat ini hanya menyimpan preferensi lokal; OAuth produksi hanya tersedia untuk login Google melalui Supabase.

### Image Studio
- Style & rasio, galeri, klik gambar untuk pratinjau lebih besar, download, reuse prompt, hapus.
- Tanpa endpoint image → **render lokal prosedural** (selalu jalan, ditandai DEMO).
- Dengan Worker image route/endpoint → hasil dari model produksi.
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
4. Setelah membuat akun Owner khusus, berikan role hanya dari SQL Editor yang aman:
   ```sql
   update public.users
   set role='owner', membership_aktif='VIP', deep_ai=true
   where email='your-verified-owner@example.com';
   ```

**Supabase lokal (opsional, untuk pengembangan):** Worker memanggil Supabase murni lewat REST (`/rest/v1`), jadi selain project remote kamu bisa memakai Supabase lokal gratis:

```bash
npm i -g supabase        # atau: npx supabase
supabase init
supabase start           # perlu Docker; API di http://127.0.0.1:54321
supabase status          # salin anon key & service_role key
# apply skema:
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
  -f worker/schema.sql -f worker/migrations/*.sql
```

Lalu isi `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY` di `worker/.dev.vars` dengan nilai lokal tersebut. Tanpa DB sama sekali pun worker tetap jalan (fitur akun/usage/BYOK yang butuh DB nonaktif otomatis). Alternatif lain harus kompatibel PostgREST API karena worker tidak memakai koneksi Postgres langsung.

### 4.2 Cloudflare Worker
```bash
cd worker
npm install
npx wrangler login

npx wrangler secret put DEEPSEEK_API_KEY
npx wrangler secret put SUPABASE_SERVICE_KEY
npx wrangler secret put SUPABASE_ANON_KEY
# Generate 32 random bytes, copy the base64 output, then paste it at the prompt.
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
npx wrangler secret put BYOK_ENCRYPTION_KEY
# Simpan hanya secret yang dipakai oleh route di provider-config.json.
npx wrangler secret put AI21_API_KEY
npx wrangler secret put COHERE_API_KEY
npx wrangler secret put GROQ_API_KEY
npx wrangler secret put CEREBRAS_API_KEY
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put OPENAI_API_KEY
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put MISTRAL_API_KEY
npx wrangler secret put XAI_API_KEY
npx wrangler secret put TOGETHER_API_KEY
npx wrangler secret put FIREWORKS_API_KEY
npx wrangler secret put FRIENDLI_API_KEY
npx wrangler secret put DEEPINFRA_API_KEY
npx wrangler secret put SAMBANOVA_API_KEY
npx wrangler secret put NVIDIA_API_KEY
npx wrangler secret put SILICONFLOW_API_KEY
npx wrangler secret put NEBIUS_API_KEY
npx wrangler secret put PERPLEXITY_API_KEY
npx wrangler secret put NOVITA_API_KEY
npx wrangler secret put HUGGINGFACE_API_KEY
npx wrangler secret put HYPERBOLIC_API_KEY
npx wrangler secret put FEATHERLESS_API_KEY
npx wrangler secret put MOONSHOT_API_KEY
npx wrangler secret put ZAI_API_KEY
npx wrangler secret put DASHSCOPE_API_KEY
npx wrangler secret put MINIMAX_API_KEY
npx wrangler secret put VERCEL_AI_GATEWAY_API_KEY
npx wrangler secret put TENCENT_HUNYUAN_API_KEY
npx wrangler secret put SARVAM_API_KEY
npx wrangler secret put UPSTAGE_API_KEY
npx wrangler secret put AZURE_OPENAI_API_KEY
npx wrangler secret put CUSTOM_OPENAI_API_KEY
npx wrangler secret put CUSTOM_ANTHROPIC_API_KEY
npx wrangler secret put CLOUDFLARE_API_TOKEN
npx wrangler secret put FAL_API_KEY
npx wrangler secret put IMAGE_API_KEY

# edit wrangler.toml → SUPABASE_URL, ALLOWED_ORIGINS (domain frontend), model, dll
npm run deploy
```

`worker/provider-config.json` adalah registry terpusat endpoint, protokol, **nama environment secret**, allowlist free-tier, dan profil model chat/code/DEEP-AI/image. File ini sengaja tidak berisi nilai API key: simpan key nyata dengan `wrangler secret put` agar tidak masuk git atau bundle frontend. `/config` hanya mengembalikan nama secret yang perlu disiapkan, tidak pernah nilainya.

Deployment default menetapkan `FREE_MODELS_ONLY=true`. Worker menolak model/provier yang tidak tercantum di allowlist, termasuk pada route server dan BYOK. Model katalog yang saat ini diverifikasi mencakup model gratis OpenRouter (model bertanda `:free` dan router `openrouter/free`) serta model Workers AI terpilih. Kedua layanan tetap memerlukan API key/token. Free-tier memiliki batas kuota dan ketentuan akun; kode tidak dapat memastikan billing upstream pengguna tidak aktif atau mencegah biaya setelah jatah gratis habis.

Untuk memakai image generation Workers AI, set vars `IMAGE_PROVIDER = "cloudflare_workers_ai"` dan `CLOUDFLARE_ACCOUNT_ID`, lalu simpan token sebagai secret. Katalog saat ini hanya mengaktifkan satu model text-to-image yang statusnya diverifikasi aktif dan memakai format endpoint yang didukung:

```toml
IMAGE_PROVIDER = "cloudflare_workers_ai"
CLOUDFLARE_ACCOUNT_ID = "<32-character-account-id>"
```

Provider gambar berbayar dan endpoint gambar kustom ditolak pada mode free-only. Target sepuluh model image belum tercapai; model-model alternatif di katalog resmi yang ditemukan termasuk model berbayar atau telah deprecated, jadi tidak diaktifkan sebagai “gratis”. Mode lokal tetap hanya preview prosedural, bukan model generatif. URL upstream dan nilai API key tidak dibuka di `/config`.

#### Auto-route dan provider tambahan

Registry saat ini memiliki 37 konektor provider; dalam deploy free-only, hanya OpenRouter dan Cloudflare Workers AI yang ditampilkan/diizinkan. Konektor lain tetap terdaftar untuk kompatibilitas konfigurasi lama, tetapi route berbayar atau yang belum diverifikasi ditolak server-side. `LLMs.md` berisi 74 kandidat provider; belum tersedia 88 nama provider yang bisa diverifikasi. Ada 29 model chat yang dapat dipilih lintas profil general/Code/DEEP-AI; profil auto Code memakai empat route fallback yang dipilih, bukan 40+ model khusus coding. Target 40+ model Code/DEEP-AI dan sepuluh model image generation belum tercapai; katalog tidak diisi dengan entri rekaan atau model berbayar.

Workers AI Free menyediakan alokasi 10.000 Neurons/hari; pada Workers Free, penggunaan di atas batas gagal, sedangkan Workers Paid dapat menagih penggunaan di atas alokasi. Periksa [pricing resmi Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) sebelum mengaktifkan billing. Daftar OpenRouter gratis juga berubah; model `:free` yang tidak lagi tersedia akan gagal, bukan dialihkan ke model berbayar karena route tetap dibatasi allowlist.

Simpan key sebagai Cloudflare Worker secret (jangan pernah di frontend). Model manual tersedia dari katalog; untuk mengganti urutan auto-route, hanya gunakan model/provider yang ada di `worker/provider-config.json`:

```toml
# ASYAAI utama, Code Expert, dan DEEP-AI memakai profil route terpisah.
LLM_ROUTES_MAIN = '[{"provider":"openrouter","model":"openrouter/free"},{"provider":"cloudflare_workers_ai","model":"@cf/meta/llama-3.1-8b-instruct-fp8"}]'
LLM_ROUTES_CODE = '[{"provider":"cloudflare_workers_ai","model":"@cf/qwen/qwen2.5-coder-32b-instruct"}]'
LLM_ROUTES_DEEP = '[{"provider":"openrouter","model":"openrouter/free"},{"provider":"cloudflare_workers_ai","model":"@cf/deepseek-ai/deepseek-r1-distill-qwen-32b"}]'
```

`/code` memilih profil Code Expert. Route manual maupun auto-route tetap melewati allowlist yang sama; `FREE_MODELS_ONLY=false` hanya untuk pengujian lokal, bukan deployment. Route DEEP-AI terisolasi dan tidak mewarisi route utama. Untuk lokal, salin vars dan secrets yang diperlukan ke `worker/.dev.vars`.

Composer mendeteksi prompt Bahasa Indonesia atau English dan mengirim preferensi bahasa ke Worker. Jika teks terlalu pendek/campuran, default-nya Bahasa Indonesia (`id`); permintaan eksplisit seperti “answer in English” tetap diikuti model.

Atur `OWNER_PANEL_ENABLED=true` hanya bila deployment memang membutuhkan UI Owner, dan hanya berikan role `owner` lewat Supabase yang terlindungi. Default deployment menyembunyikan panel. Owner harus login dengan sesi Supabase terverifikasi; jangan membuat Owner lokal atau menerbitkan key Owner di frontend. Simpan `OWNER_TOKEN`, `SUPABASE_SERVICE_KEY`, serta provider keys sebagai Worker secrets. Kuota akun disimpan di Supabase; kuota guest memakai HMAC IP harian bila Supabase dan `USAGE_HASH_SECRET` (atau service key) dikonfigurasi.

### 4.3 API Gateway OpenAI-compatible

Untuk deployment baru, jalankan `worker/schema.sql` lalu file `worker/migrations/*.sql` berurutan di Supabase SQL Editor. Migrasi `006_api_gateway.sql` menambahkan tabel provider/model, hash Gateway Key, BYOK AES-GCM, traffic log, dan counter kuota atomik. Email `sy1ahstore@gmail.com` diberi role owner hanya setelah Supabase mengonfirmasi alamatnya; email sama yang belum diverifikasi tetap menjadi user.

Siapkan Worker secrets berikut selain secret provider yang dipakai:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
npx wrangler secret put BYOK_MASTER_KEY
npx wrangler secret put SUPABASE_SERVICE_KEY
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put CLOUDFLARE_API_TOKEN
```

Tambahkan `SUPABASE_URL` dan `CLOUDFLARE_ACCOUNT_ID` sebagai Worker vars, lalu deploy dengan `npm run worker:deploy`. `.dev.vars.example` berisi nama variabel untuk lokal. BYOK dienkripsi AES-256-GCM di Worker; API response hanya mengirim mask. Gateway key hanya disimpan dalam bentuk SHA-256 dan raw key ditampilkan satu kali saat dibuat.

Semua request gateway memakai `Authorization: Bearer asy_live_…` atau `x-api-key`. Gateway menerapkan quota harian per key, RPM per key/IP dan RPD per IP dengan counter atomik PostgreSQL. Provider/model dirutekan berdasarkan prioritas; transient 429/5xx dicoba ulang sekali sebelum failover. Komunikasi upstream terjadi di Worker.

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| GET | `/api/health` | publik | Status Worker, database, dan kesiapan secret provider tanpa menampilkan nilainya |
| GET | `/api/v1/models` | Gateway Key | Katalog model aktif dalam format `provider/model` |
| POST | `/api/v1/chat/completions` | Gateway Key | Chat Completions kompatibel OpenAI, SSE atau JSON |
| GET/POST/DELETE | `/api/v1/byok` | Session Supabase atau Gateway Key | Simpan, lihat mask, dan cabut BYOK user |
| GET/POST/PATCH/DELETE | `/api/admin/{resource}` | Owner session | CRUD berpaginasi untuk user/provider/model/key; read metadata BYOK dan traffic logs |

Provider secret dikelola lewat Cloudflare Worker secrets (`wrangler secret put`), bukan disimpan atau ditampilkan oleh dashboard. Provider baru harus memiliki adapter server-side di `worker/provider-config.json`; menambah data provider di tabel saja tidak membuka URL upstream bebas. Traffic log bersifat append-only untuk menjaga integritas audit; BYOK tidak dapat dimasukkan lewat CRUD generik.

Contoh:

```bash
curl https://asyaai-worker.<subdomain>.workers.dev/api/v1/models \
  -H "Authorization: Bearer asy_live_<key>"

curl https://asyaai-worker.<subdomain>.workers.dev/api/v1/chat/completions \
  -H "Authorization: Bearer asy_live_<key>" -H "Content-Type: application/json" \
  -d '{"model":"auto","messages":[{"role":"user","content":"Halo"}],"stream":true}'
```

Endpoint yang tersedia:

| Method | Path | Fungsi |
|---|---|---|
| GET | `/health` | health check |
| GET | `/config` | ketersediaan fitur, model, dan ringkasan route (tanpa secret atau angka kuota token) |
| POST | `/auth/register` | signup email/password (min. 8 karakter) |
| POST | `/auth/login` | login email/password |
| GET | `/auth/google` | mulai Google OAuth |
| POST | `/auth/refresh` | perbarui sesi Supabase |
| GET | `/auth/profile` | profil + membership dari sesi Supabase |
| POST | `/auth/password` | ganti password sesi aktif |
| POST | `/chat` | streaming SSE + limit + usage log |
| GET | `/byok` | status provider/model BYOK (JWT; tidak pernah mengembalikan key) |
| POST | `/byok` | uji lalu simpan BYOK terenkripsi (JWT + BYOK_ENCRYPTION_KEY) |
| DELETE | `/byok?mode=main` atau `mode=deep` | hapus key BYOK tersimpan (JWT) |
| POST | `/image` | proxy image generation |
| POST | `/license/activate` | aktivasi key (butuh JWT Supabase) |
| POST | `/payments/proof` | unggah bukti pembayaran privat (JWT; satu submission per browser runtime) |
| GET | `/admin/stats` | statistik owner (`x-owner-token`) |
| GET | `/api/health` | status API Gateway dan database |
| GET | `/api/v1/models` | katalog aktif (Gateway Key) |
| POST | `/api/v1/chat/completions` | API kompatibel OpenAI (Gateway Key; SSE/JSON) |
| GET/POST/PATCH/DELETE | `/api/admin/{resource}` | CRUD owner berpaginasi dengan RBAC |

### 4.4 Sambungkan frontend
Deployment Pages produksi ASYAAI sudah terhubung otomatis ke `https://asyaai-worker.sy1ah.workers.dev` (endpoint tertanam di aplikasi, tidak bisa diubah pengguna; panel **Deployment** hanya untuk Owner host). Untuk database baru, jalankan seluruh `worker/schema.sql` di Supabase SQL Editor sebelum memakai Worker. Migrasi tambahan `worker/migrations/001_byok_credentials.sql` sampai `006_api_gateway.sql` diperlukan untuk instalasi/upgrade yang belum memiliki tabel-tabel tersebut. Gunakan halaman **LLM Gateway / BYOK** untuk melihat route dan mengelola key pribadi; halaman Owner terpisah dan tidak ikut tersedia di deployment publik secara default.
Image provider multi-route dapat diatur sebagai Worker var `IMAGE_ROUTES`; untuk endpoint khusus tetap gunakan `IMAGE_ENDPOINT`.

Klik **Tes Koneksi** untuk melihat daftar provider/model yang dirutekan. Jika endpoint Worker
belum diisi, frontend memakai **demo engine lokal**; jika Worker sudah tersambung tetapi semua
provider gagal, error provider ditampilkan agar masalah kuota/key/model tidak tertutup oleh demo.

> Catatan keamanan: verifikasi JWT & hitung limit dilakukan di Worker, bukan hanya di frontend.
> Jangan pernah menaruh API key di JS atau `.dev.vars.example`.
> Login Supabase memerlukan `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_KEY` di Worker; atur `ALLOWED_ORIGINS` ke domain frontend. Google OAuth juga harus diaktifkan dan URL callback diizinkan di Supabase.
> Bukti pembayaran hanya dapat dikirim setelah Worker/Auth aktif; Worker menyimpan gambar JPEG/PNG/WebP (maks. 5 MB) di bucket privat `transaction-proofs` dan membuat baris pending di `payments`. Satu browser runtime hanya dapat mengirim satu bukti; database menegakkan batas yang sama. Pengiriman tidak otomatis mengaktifkan membership—Owner tetap memverifikasi pembayaran.
> Real LLM juga belum aktif hanya dengan membuka preview lokal: deploy Worker, konfigurasi Supabase, lalu set API key provider sebagai Worker secret terlebih dahulu.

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
- Batas import mengikuti paket: FREE 5MB, paket berbayar 45MB.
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
