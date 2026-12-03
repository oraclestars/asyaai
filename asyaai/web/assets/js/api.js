/* ASYAAI — API client (Worker) + local demo engine + image renderer */
(function () {
  const A = (window.A = window.A || {});

  const fence = function (lang, code) { return '```' + lang + '\n' + code + '\n```'; };
  const refs = function (list) {
    return '\n\n**Referensi**\n' + list.map(function (r) { return '- [' + r[0] + '](' + r[1] + ')'; }).join('\n');
  };

  /* =====================================================================
     Local demo engine — selalu jalan tanpa API key, jawaban terstruktur.
     ===================================================================== */
  function demoGeneral(prompt, mode) {
    const topic = prompt.replace(/^\/\w+\s*/, '').trim() || 'topik ini';
    const deepNote = mode === 'deep'
      ? '> Mode **DEEP-AI (isolated)** — konteks ini tidak masuk ke chat utama.\n\n'
      : '';
    return deepNote +
      '### Jawaban\n' +
      'Untuk **' + topic + '**, pendekatan paling aman adalah memecahnya jadi tiga lapis: tujuan yang terukur, batasan nyata (waktu, biaya, akses), lalu eksperimen kecil yang bisa dibuktikan hari ini.\n\n' +
      '### Alasan\n' +
      '- Tanpa tujuan terukur, hasil sulit dinilai dan mudah melebar.\n' +
      '- Batasan yang ditulis di awal mencegah solusi "terlalu mahal" atau "terlalu ribet".\n' +
      '- Eksperimen kecil memberi umpan balik cepat sebelum komitmen besar.\n\n' +
      '### Langkah Berikutnya\n' +
      '1. Tulis definisi selesai dalam 1 kalimat.\n' +
      '2. Catat 3 batasan utama (waktu, biaya, tools).\n' +
      '3. Jalankan versi paling kecil dalam 30–60 menit.\n' +
      '4. Evaluasi hasil, lalu putuskan: lanjut, ubah, atau hentikan.\n\n' +
      'Kalau kamu kirim detail konteksnya (target, platform, deadline), saya bisa susun rencana yang lebih spesifik.' +
      refs(A.REFERENCES.generic);
  }

  function demoCode(prompt) {
    const p = prompt.toLowerCase();
    const isPy = /python|flask|django|fastapi/.test(p);
    const isPhp = /php|laravel/.test(p);
    const topic = prompt.replace(/^\/code\s*/, '').trim() || 'REST API sederhana';

    if (isPy) {
      return '### Struktur Project\n' +
        '```text\napp/\n├─ main.py\n├─ models.py\n├─ requirements.txt\n└─ test_app.py\n```\n\n' +
        '### Full Code — `main.py`\n' +
        fence('python', [
          'from flask import Flask, jsonify, request',
          '',
          'app = Flask(__name__)',
          'DB = {}  # ganti dengan SQLite/Postgres di produksi',
          '',
          '@app.get("/health")',
          'def health():',
          '    return {"ok": True}',
          '',
          '@app.get("/items")',
          'def list_items():',
          '    return jsonify(list(DB.values()))',
          '',
          '@app.post("/items")',
          'def create_item():',
          '    data = request.get_json(silent=True) or {}',
          '    name = (data.get("name") or "").strip()',
          '    if not name:',
          '        return {"error": "name wajib diisi"}, 400',
          '    item = {"id": len(DB) + 1, "name": name}',
          '    DB[item["id"]] = item',
          '    return item, 201',
          '',
          'if __name__ == "__main__":',
          '    app.run(port=8000, debug=True)'
        ].join('\n')) + '\n\n' +
        '### Tes — `test_app.py`\n' +
        fence('python', [
          'from main import app',
          '',
          'def test_health():',
          '    c = app.test_client()',
          '    assert c.get("/health").status_code == 200',
          '',
          'def test_create_item():',
          '    c = app.test_client()',
          '    r = c.post("/items", json={"name": "kopi"})',
          '    assert r.status_code == 201',
          '    assert r.get_json()["name"] == "kopi"'
        ].join('\n')) + '\n\n' +
        '### Cara Jalanin\n' +
        '```bash\npython -m venv .venv && source .venv/bin/activate\npip install flask pytest\npython main.py\npytest -q\n```\n\n' +
        '### Deploy\n' +
        'Pakai **Railway/Fly.io/Render**: set start command `gunicorn main:app`, health check `/health`, lalu pasang environment `PORT`. Untuk serverless, bungkus handler dengan adapter WSGI.\n\n' +
        '**Catatan**: `DB = {}` hanya untuk lab. Produksi wajib pakai database + validasi + rate limit.\n' +
        refs(A.REFERENCES.coding);
    }

    if (isPhp) {
      return '### Struktur Project\n```text\npublic/index.php\nsrc/ItemRepository.php\ntests/ItemTest.php\ncomposer.json\n```\n\n' +
        '### Full Code — `public/index.php`\n' +
        fence('php', [
          '<?php',
          'declare(strict_types=1);',
          'header("Content-Type: application/json");',
          '',
          '$path = parse_url($_SERVER["REQUEST_URI"], PHP_URL_PATH);',
          '$method = $_SERVER["REQUEST_METHOD"];',
          '$file = __DIR__ . "/../data.json";',
          '$items = file_exists($file) ? json_decode(file_get_contents($file), true) : [];',
          '',
          'if ($path === "/health") { echo json_encode(["ok" => true]); exit; }',
          '',
          'if ($path === "/items" && $method === "GET") {',
          '    echo json_encode(array_values($items)); exit;',
          '}',
          '',
          'if ($path === "/items" && $method === "POST") {',
          '    $body = json_decode(file_get_contents("php://input"), true) ?? [];',
          '    $name = trim($body["name"] ?? "");',
          '    if ($name === "") { http_response_code(400); echo json_encode(["error" => "name wajib"]); exit; }',
          '    $item = ["id" => count($items) + 1, "name" => $name];',
          '    $items[] = $item;',
          '    file_put_contents($file, json_encode($items));',
          '    http_response_code(201); echo json_encode($item); exit;',
          '}',
          '',
          'http_response_code(404);',
          'echo json_encode(["error" => "not found"]);'
        ].join('\n')) + '\n\n' +
        '### Tes cepat\n```bash\nphp -S localhost:8000 -t public\ncurl -X POST localhost:8000/items -H "Content-Type: application/json" -d \'{"name":"kopi"}\'\n```\n\n' +
        '### Deploy\nShared hosting cukup upload folder; untuk VPS pakai Nginx + PHP-FPM. Jangan taruh `data.json` di dalam `public/`.\n' +
        refs(A.REFERENCES.coding);
    }

    return '### Struktur Project\n' +
      '```text\nasyaai-api/\n├─ src/server.js        # HTTP server + routing\n├─ src/store.js         # data layer (in-memory → SQLite)\n├─ test/server.test.js  # tes otomatis\n├─ package.json\n└─ wrangler.toml        # deploy edge (opsional)\n```\n\n' +
      '### Full Code — `src/server.js`\n' +
      fence('js', [
        "import http from 'node:http';",
        "import { listItems, createItem } from './store.js';",
        '',
        'const json = (res, code, data) => {',
        '  res.writeHead(code, { "content-type": "application/json", "access-control-allow-origin": "*" });',
        '  res.end(JSON.stringify(data));',
        '};',
        '',
        'export function handler(req, res) {',
        '  const url = new URL(req.url, "http://localhost");',
        '',
        '  if (url.pathname === "/health") return json(res, 200, { ok: true });',
        '  if (url.pathname === "/items" && req.method === "GET") return json(res, 200, listItems());',
        '',
        '  if (url.pathname === "/items" && req.method === "POST") {',
        '    let body = "";',
        '    req.on("data", c => { body += c; if (body.length > 1e6) req.destroy(); });',
        '    req.on("end", () => {',
        '      try {',
        '        const data = JSON.parse(body || "{}");',
        '        if (!data.name || typeof data.name !== "string") return json(res, 400, { error: "name wajib" });',
        '        return json(res, 201, createItem(data.name.trim()));',
        '      } catch { return json(res, 400, { error: "JSON tidak valid" }); }',
        '    });',
        '    return;',
        '  }',
        '  return json(res, 404, { error: "not found" });',
        '}',
        '',
        'if (import.meta.url === `file://${process.argv[1].replace(/\\\\/g, "/")}`) {',
        '  http.createServer(handler).listen(process.env.PORT || 3000, () =>',
        '    console.log("ASYAAI API on :" + (process.env.PORT || 3000)));',
        '}'
      ].join('\n')) + '\n\n' +
      '### Full Code — `src/store.js`\n' +
      fence('js', [
        'let seq = 0;',
        'const items = [];',
        'export const listItems = () => [...items];',
        'export const createItem = (name) => {',
        '  const item = { id: ++seq, name, createdAt: new Date().toISOString() };',
        '  items.push(item);',
        '  return item;',
        '};'
      ].join('\n')) + '\n\n' +
      '### Tes — `test/server.test.js`\n' +
      fence('js', [
        "import test from 'node:test';",
        "import assert from 'node:assert/strict';",
        "import { listItems, createItem } from '../src/store.js';",
        '',
        "test('create + list item', () => {",
        "  const before = listItems().length;",
        "  const item = createItem('kopi');",
        "  assert.equal(item.name, 'kopi');",
        "  assert.equal(listItems().length, before + 1);",
        '});'
      ].join('\n')) + '\n\n' +
      '### Cara Jalanin\n' +
      '```bash\nnpm init -y && npm pkg set type=module\nnode src/server.js\nnode --test\n```\n\n' +
      '### Deploy\n' +
      '- **Node VPS/Render**: start command `node src/server.js`, health check `/health`.\n' +
      '- **Cloudflare Workers**: pindahkan routing ke `export default { fetch }`, ganti `node:http` dengan Web API, lalu `npx wrangler deploy`.\n' +
      '- Tambahkan rate limit + validasi + database sebelum publik.\n\n' +
      '**Request:** ' + topic + '\n' +
      refs(A.REFERENCES.coding);
  }

  function demoSteam(prompt) {
    const p = prompt.toLowerCase();
    if (/panel surya|solar|efisiensi/.test(p)) {
      return '### Masalah\n' +
        'Berapa efisiensi panel surya jika luas 2 m², iradiasi 1000 W/m², dan output terukur 400 W?\n\n' +
        '### Reason / Logika\n' +
        'Efisiensi = energi listrik keluar ÷ energi matahari masuk. Daya matahari masuk = iradiasi × luas panel.\n\n' +
        '### Perhitungan\n' +
        '```text\nP_in  = 1000 W/m² × 2 m² = 2000 W\nη     = P_out / P_in = 400 / 2000 = 0,20\nη     = 20%\n```\n\n' +
        '### Result\n' +
        'Efisiensi panel = **20%**. Artinya 80% energi matahari hilang sebagai panas/refleksi.\n\n' +
        '### Kesimpulan\n' +
        '20% masih wajar untuk panel silikon komersial (15–22%). Naikkan output dengan orientasi, kemiringan, MPPT, dan pendinginan — bukan hanya menambah luas.\n\n' +
        '**Referensi**\n- [NREL — Solar Cell Efficiency](https://www.nrel.gov/pv/cell-efficiency.html)\n- [NIST Engineering Statistics](https://www.itl.nist.gov/div898/handbook/)';
    }
    return '### Masalah\n' + prompt.replace(/^\/steam\s*/, '') + '\n\n' +
      '### Reason / Logika\n' +
      'Pecah soal menjadi besaran yang diketahui, besaran yang dicari, dan hukum/rumus yang menghubungkan keduanya. Tulis asumsi eksplisit supaya hasil bisa diverifikasi.\n\n' +
      '### Perhitungan\n' +
      '```text\nDiketahui : ...\nRumus     : ...\nSubstitusi: ...\nHasil     : ...\n```\n\n' +
      '### Result\n' +
      'Hasil numerik + satuan + rentang ketidakpastian.\n\n' +
      '### Kesimpulan\n' +
      'Interpretasi hasil dalam konteks soal, plus faktor yang paling mempengaruhi sensitivitas.\n\n' +
      'Kirim angka-angkanya, saya isi perhitungan lengkapnya.' +
      refs(A.REFERENCES.steam);
  }

  function demoPlan(prompt) {
    return '### Ringkasan\nRencana eksekusi untuk **' + prompt.replace(/^\/plan\s*/, '') + '**.\n\n' +
      '### Fase & Milestone\n' +
      '| Fase | Durasi | Output | Gate |\n|---|---|---|---|\n' +
      '| Discovery | 3 hari | Problem statement, user, batasan | Disetujui owner |\n' +
      '| Arsitektur | 2 hari | Diagram, stack, risiko | Review teknis |\n' +
      '| Build MVP | 10 hari | Fitur inti jalan | Demo internal |\n' +
      '| Test & Hardening | 4 hari | Test suite, load test | Bug kritikal = 0 |\n' +
      '| Launch | 2 hari | Deploy, monitoring, rollback | Runbook siap |\n\n' +
      '### Kebutuhan Teknis\n' +
      '- Repo + CI (lint, test, build).\n' +
      '- Environment terpisah: dev / staging / prod.\n' +
      '- Monitoring: error tracking + uptime + log terpusat.\n' +
      '- Backup harian + prosedur restore yang sudah dites.\n\n' +
      '### Risiko Utama\n' +
      '1. Scope creep → kunci daftar fitur MVP.\n' +
      '2. Ketergantungan vendor → siapkan fallback.\n' +
      '3. Data loss → backup + restore drill.\n\n' +
      '### Langkah Berikutnya\n' +
      '1. Setujui definisi MVP (1 halaman).\n' +
      '2. Buat backlog + estimasi kasar.\n' +
      '3. Mulai fase discovery besok.' +
      refs(A.REFERENCES.cloud);
  }

  function demoTutorial(prompt) {
    const topic = prompt.replace(/^\/tutorial\s*/, '') || 'topik ini';
    return '### Tujuan\nBisa menyelesaikan **' + topic + '** dari nol, dengan hasil yang bisa dicek.\n\n' +
      '### Prasyarat\n- Komputer dengan Node.js 20+ atau Python 3.11+.\n- Akun Git + editor (VS Code).\n- Koneksi internet stabil.\n\n' +
      '### Langkah 1 — Siapkan workspace\n```bash\nmkdir latihan && cd latihan\ngit init\nnpm init -y\n```\nPastikan `node -v` menampilkan versi 20+.\n\n' +
      '### Langkah 2 — Buat file pertama\n```js\n// index.js\nconsole.log("ASYAAI siap");\n```\nJalankan `node index.js`. Kalau muncul teksnya, environment beres.\n\n' +
      '### Langkah 3 — Tambah fitur kecil\nBuat satu fungsi, satu input, satu output. Jangan lebih.\n\n' +
      '### Langkah 4 — Tes\n```bash\nnode --test\n```\nTulis minimal 1 tes untuk perilaku utama.\n\n' +
      '### Langkah 5 — Simpan & publikasikan\n```bash\ngit add . && git commit -m "feat: init"\ngit push\n```\n\n' +
      '### Cek Keberhasilan\n- [ ] Perintah jalan tanpa error.\n- [ ] Tes lulus.\n- [ ] Bisa diulang dari awal oleh orang lain.\n\n' +
      'Mau saya lanjutkan ke versi produksi (deploy + monitoring)?' +
      refs(A.REFERENCES.cloud);
  }

  function demoBug(prompt) {
    const err = prompt.replace(/^\/bug\s*/, '').trim();
    const isMap = /\.map|undefined/.test(err);
    return '### Diagnosis\nError: `' + (err || 'tidak disebutkan') + '`\n\n' +
      'Penyebab paling umum: nilai yang diakses masih `undefined` saat render pertama, biasanya karena data async belum selesai atau nama field salah.\n\n' +
      '### Reproduksi Cepat\n' +
      fence('js', [
        'const data = undefined;',
        '// ini yang bikin crash:',
        'data.map(x => x.id);'
      ].join('\n')) + '\n\n' +
      '### Patch\n' +
      fence('js', [
        '// 1) guard default value',
        'const list = Array.isArray(data) ? data : [];',
        'return list.map(item => <Row key={item.id} item={item} />);',
        '',
        '// 2) optional chaining + fallback UI',
        'if (!data?.length) return <EmptyState />;'
      ].join('\n')) + '\n\n' +
      (isMap ? 'Karena error menyebut `.map`, fokus pada tiga hal: tipe data (array?), waktu (data belum datang?), dan nama field (typo?).\n\n' : '') +
      '### Langkah Berikutnya\n' +
      '1. `console.log(typeof data, data)` tepat sebelum `.map`.\n' +
      '2. Pastikan fetch punya `await` dan state di-set array.\n' +
      '3. Tambahkan error boundary + loading state.\n' +
      '4. Tulis tes untuk kasus data kosong.\n\n' +
      'Tempel stack trace lengkap kalau mau saya lacak sampai baris spesifik.' +
      refs(A.REFERENCES.coding);
  }

  function demoOsint(prompt) {
    return '### Batas Etis\nOSINT hanya untuk **data publik** dan tujuan legal (due diligence, verifikasi, riset). Tanpa doxing, tanpa akses paksa, tanpa data pribadi sensitif.\n\n' +
      '### Target\n' + prompt.replace(/^\/osint\s*/, '') + '\n\n' +
      '### Sumber Publik yang Sah\n' +
      '1. Website resmi + halaman "about" + sitemap.\n' +
      '2. Registry domain (WHOIS) dan sertifikat TLS (crt.sh).\n' +
      '3. Profil organisasi di media sosial resmi.\n' +
      '4. Arsip publik (Wayback Machine).\n' +
      '5. Dokumen terbuka: laporan tahunan, press release, job posting.\n\n' +
      '### Matriks Verifikasi\n' +
      '| Temuan | Sumber A | Sumber B | Status |\n|---|---|---|---|\n' +
      '| Nama organisasi | Website | Registry | ... |\n' +
      '| Kontak resmi | Website | Dokumen publik | ... |\n\n' +
      '### Pelaporan\n' +
      'Tulis temuan + URL sumber + waktu akses + tingkat keyakinan. Jangan simpan data pribadi yang tidak relevan.\n\n' +
      'Sebutkan target publiknya (domain/organisasi), saya susun checklist yang lebih spesifik.' +
      refs([['Bellingcat — OSINT Guide', 'https://www.bellingcat.com/resources/'], ['OSINT Framework', 'https://osintframework.com']]);
  }

  function demoAuto(prompt) {
    return '### Otomasi yang Disarankan\n' + prompt.replace(/^\/auto\s*/, '') + '\n\n' +
      '### Desain Alur\n```text\ntrigger → validasi → aksi → notifikasi → log\n```\n\n' +
      '### Contoh Implementasi (Node)\n' +
      fence('js', [
        "import { setTimeout as sleep } from 'node:timers/promises';",
        '',
        'async function run() {',
        '  const items = await fetchSource();',
        '  for (const item of items) {',
        '    if (!isValid(item)) continue;',
        '    await process(item);',
        '    await sleep(250); // hindari rate limit',
        '  }',
        '  await notify({ ok: true, count: items.length });',
        '}',
        '',
        'run().catch(err => { console.error(err); process.exit(1); });'
      ].join('\n')) + '\n\n' +
      '### Aturan Aman\n' +
      '- Idempotent: aman dijalankan ulang.\n' +
      '- Retry dengan backoff, maksimal 3×.\n' +
      '- Log setiap langkah + alert saat gagal.\n' +
      '- Dry-run sebelum produksi.\n\n' +
      '### Langkah Berikutnya\n1. Tentukan trigger (cron/webhook/manual).\n2. Tulis 1 aksi terkecil.\n3. Tambah log + notifikasi.\n4. Baru tambah aksi lain.' +
      refs(A.REFERENCES.cloud);
  }

  function demoDeep(prompt) {
    return '```text\n[ DEEP-AI // ISOLATED SESSION ]\n[ scope: lab / authorized only ]\n```\n\n' +
      '### Ringkasan\nPermintaan: **' + prompt.replace(/^\/deep\s*/, '') + '**\n\n' +
      '### Scope & Legal\n' +
      '- Wajib ada izin tertulis (rules of engagement) untuk target apa pun.\n' +
      '- Di luar itu, saya hanya membantu untuk lab lokal, CTF, atau hardening.\n\n' +
      '### Checklist Lab\n' +
      '1. Siapkan VM terisolasi + snapshot.\n' +
      '2. Catat hipotesis, tool, dan waktu.\n' +
      '3. Uji pada aset sendiri (`127.0.0.1`, `lab.local`).\n' +
      '4. Simpan bukti (log, screenshot, hash).\n' +
      '5. Tulis remediation + verifikasi patch.\n\n' +
      '### Tooling Umum\n' +
      '```bash\n# recon lokal\nnmap -sV -p- 127.0.0.1\n# web proxy\n# burp / zap (manual)\n# dependency audit\nnpm audit --omit=dev\n```\n\n' +
      '### Catatan Isolasi\nSesi ini punya konteks & counter terpisah. Gunakan **WIPE / BURN** untuk menghapus konteks sekarang.\n\n' +
      'Sebutkan lingkungan lab-mu (OS, service, tujuan), saya bantu susun langkah uji yang aman.' +
      refs([['OWASP Testing Guide', 'https://owasp.org/www-project-web-security-testing-guide/'], ['MITRE ATT&CK', 'https://attack.mitre.org']]);
  }

  function demoLanjut(prompt) {
    return '### 3 Saran Lanjutan\n' +
      '1. **Perdalam teknis** — minta saya bedah arsitektur, trade-off, dan edge case.\n' +
      '2. **Bikin versi produksi** — tambah auth, database, monitoring, dan deployment.\n' +
      '3. **Uji & amankan** — buat test suite + audit keamanan dasar.\n\n' +
      'Ketik salah satu, atau minta saya pilihkan yang paling relevan dengan progresmu.';
  }

  function demoImagePrompt(prompt) {
    return '### Image Prompt\n' + prompt.replace(/^\/image\s*/, '') + '\n\n' +
      'Gambar sedang dirender di **Image Studio**. Buka tab Image untuk hasil penuh, unduh, atau regenerasi.\n\n' +
      '**Tips prompt**: subjek + gaya + pencahayaan + komposisi + warna. Contoh: "kucing robot, neobrutalism poster, outline hitam tebal, palette biru, ruang negatif luas".';
  }

  function demoAnswer(prompt, mode) {
    const p = (prompt || '').trim();
    const low = p.toLowerCase();
    if (mode === 'deep') return demoDeep(p);
    if (/^\/image\b/.test(low)) return demoImagePrompt(p);
    if (/^\/code\b/.test(low) || /\b(kode|code|coding|buat aplikasi|buat web|api|function|script)\b/.test(low)) return demoCode(p);
    if (/^\/steam\b/.test(low) || /\b(hitung|efisiensi|fisika|matematika|rumus)\b/.test(low)) return demoSteam(p);
    if (/^\/plan\b/.test(low) || /\b(rencana|roadmap|planning|plan)\b/.test(low)) return demoPlan(p);
    if (/^\/tutorial\b/.test(low) || /\b(tutorial|cara|langkah|setup|install)\b/.test(low)) return demoTutorial(p);
    if (/^\/bug\b/.test(low) || /\b(error|bug|traceback|exception|gagal)\b/.test(low)) return demoBug(p);
    if (/^\/osint\b/.test(low)) return demoOsint(p);
    if (/^\/auto\b/.test(low) || /\b(automation|otomasi|otomatis)\b/.test(low)) return demoAuto(p);
    if (/^\/lanjut\b/.test(low)) return demoLanjut(p);
    return demoGeneral(p, mode);
  }
  A.demoAnswer = demoAnswer;

  /* =====================================================================
     Chat transport
     ===================================================================== */
  function endpoint() {
    return (A.state.api.endpoint || '').trim().replace(/\/$/, '');
  }

  async function authRequest(path, body, token) {
    const ep = endpoint();
    if (!ep) throw new Error('Isi URL Cloudflare Worker di Owner Panel → Model & API terlebih dahulu.');
    const headers = { 'content-type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(ep + path, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(body || {})
    });
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      const error = new Error(data.message || data.error || ('HTTP ' + response.status));
      error.code = data.error || 'auth_failed';
      throw error;
    }
    return data;
  }

  async function profileForToken(token) {
    const ep = endpoint();
    if (!ep) throw new Error('Worker ASYAAI belum dikonfigurasi.');
    const response = await fetch(ep + '/auth/profile', {
      headers: { Authorization: 'Bearer ' + token }
    });
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok || !data.user) {
      const error = new Error(data.message || 'Profil Supabase tidak dapat dimuat.');
      error.code = data.error || 'auth_profile_failed';
      throw error;
    }
    return data.user;
  }

  async function signIn(path, body, provider) {
    const session = await authRequest(path, body);
    if (!session.access_token) {
      return { session: null, user: null, confirmationRequired: true };
    }
    const user = await profileForToken(session.access_token);
    user.authProvider = provider || 'manual';
    return { session: session, user: user };
  }

  async function authHeaders() {
    let session = A.store.authSession();
    if (!session || !session.access_token) return {};
    if (session.refresh_token && session.expires_at && session.expires_at <= Math.floor(Date.now() / 1000) + 60) {
      try {
        session = await authRequest('/auth/refresh', { refresh_token: session.refresh_token });
        A.store.setAuthSession(session);
      } catch (error) {
        A.store.setAuthSession(null);
        error.code = 'unauthorized';
        throw error;
      }
    }
    return { Authorization: 'Bearer ' + session.access_token };
  }

  function sseParse(chunk, onEvent) {
    chunk.split('\n').forEach(function (line) {
      line = line.trim();
      if (!line.startsWith('data:')) return;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') return;
      try {
        const obj = JSON.parse(data);
        const delta = obj.delta || obj.content || (obj.choices && obj.choices[0] && obj.choices[0].delta && obj.choices[0].delta.content) || '';
        if (delta) onEvent(delta);
      } catch (e) {
        onEvent(data);
      }
    });
  }

  A.api = {
    authRegister: function (name, email, password) {
      return signIn('/auth/register', { name: name, email: email, password: password }, 'manual');
    },
    authLogin: function (email, password) {
      return signIn('/auth/login', { email: email, password: password }, 'manual');
    },
    authProfile: profileForToken,
    authHeaders: authHeaders,
    authUpdatePassword: async function (password) {
      const headers = await authHeaders();
      if (!headers.Authorization) throw new Error('Sesi login Supabase sudah berakhir. Silakan masuk kembali.');
      const response = await fetch(endpoint() + '/auth/password', {
        method: 'POST',
        headers: Object.assign({ 'content-type': 'application/json' }, headers),
        body: JSON.stringify({ password: password })
      });
      const data = await response.json().catch(function () { return {}; });
      if (!response.ok) {
        const error = new Error(data.message || data.error || 'Password gagal diperbarui.');
        error.code = data.error || 'password_update_failed';
        throw error;
      }
      return data;
    },
    startGoogleAuth: function () {
      const ep = endpoint();
      if (!ep) throw new Error('Isi URL Cloudflare Worker di Owner Panel → Model & API terlebih dahulu.');
      const callback = window.location.origin + window.location.pathname;
      window.location.assign(ep + '/auth/google?redirect_to=' + encodeURIComponent(callback));
    },

    hasEndpoint: function (agentId) {
      const agent = (A.state.owner.agents || []).find(function (item) { return item.id === agentId; });
      return !!((agent && agent.endpoint && agent.endpoint.trim()) || endpoint());
    },

    /**
     * Stream a chat completion. Falls back to the local demo engine.
     * opts: { messages, mode, onDelta, onDone(fullText), onError, signal }
     */
    chat: async function (opts) {
      const mode = opts.mode === 'deep' ? 'deep' : 'main';
      const messages = opts.messages || [];
      const last = messages[messages.length - 1] || { content: '' };
      const chosenAgent = (A.state.owner.agents || []).find(function (agent) { return agent.id === opts.agent; });
      const customAgentEndpoint = chosenAgent && chosenAgent.endpoint ? chosenAgent.endpoint.trim().replace(/\/$/, '') : '';
      const activeEndpoint = customAgentEndpoint || endpoint();
      const fallback = async function (reason) {
        const text = demoAnswer(last.content, mode);
        if (reason) opts.onMeta && opts.onMeta({ demo: true, reason: reason });
        await streamLocal(text, opts);
        return text;
      };

      if (!activeEndpoint) {
        return fallback('demo');
      }

      const controller = new AbortController();
      const onAbort = function () { controller.abort(); };
      if (opts.signal) opts.signal.addEventListener('abort', onAbort);

      try {
        const useWorker = !customAgentEndpoint && activeEndpoint === (A.state.api.endpoint || '').trim().replace(/\/$/, '');
        const modelKey = mode === 'deep' ? 'DEEP-AI' : A.store.modeTierId('main');
        const body = {
          mode: mode,
          agent: opts.agent || 'asyaai',
          messages: messages.map(function (m) { return { role: m.role, content: m.content }; }),
          model: opts.model && opts.model !== 'auto' && opts.model !== 'custom' ? opts.model : (A.state.owner.models || {})[modelKey],
          temperature: Number(A.state.owner.temperature || 0.7),
          stream: true
        };
        const headers = { 'content-type': 'application/json' };
        if (useWorker) {
          headers['x-asyaai-tier'] = A.store.modeTierId(mode);
          headers['x-asyaai-mode'] = mode;
          Object.assign(headers, await authHeaders());
        }
        const res = await fetch(activeEndpoint + (useWorker ? '/chat' : ''), {
          method: 'POST',
          headers: headers,
          body: JSON.stringify(body),
          signal: controller.signal
        });
        if (!res.ok) {
          let info = {};
          try { info = await res.json(); } catch (e) {}
          const err = new Error(info.message || ('HTTP ' + res.status));
          err.code = info.error || 'http_' + res.status;
          err.userMessage = info.message;
          throw err;
        }

        const ctype = res.headers.get('content-type') || '';
        let full = '';
        if (ctype.includes('text/event-stream') && res.body && res.body.getReader) {
          const reader = res.body.getReader();
          const dec = new TextDecoder();
          let buf = '';
          for (;;) {
            const r = await reader.read();
            if (r.done) break;
            buf += dec.decode(r.value, { stream: true });
            const parts = buf.split('\n\n');
            buf = parts.pop() || '';
            parts.forEach(function (p) { sseParse(p, function (d) { full += d; opts.onDelta && opts.onDelta(d); }); });
          }
          if (buf) sseParse(buf, function (d) { full += d; opts.onDelta && opts.onDelta(d); });
        } else {
          const data = await res.json();
          full = data.content || data.text || (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
          if (!full) throw new Error('Empty response');
          opts.onDelta && opts.onDelta(full);
        }
        if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
        opts.onDone && opts.onDone(full);
        return full;
      } catch (err) {
        if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
        if (err && err.name === 'AbortError') throw err;
        const hard = ['limit_reached', 'deep_locked', 'main_chat_locked', 'prompt_too_long', 'unauthorized', 'forbidden'].indexOf(err && err.code) >= 0;
        if (hard) throw err;
        console.warn('ASYAAI worker error:', err);
        const text = await fallback('worker-error');
        opts.onDone && opts.onDone(text);
        return text;
      }
    },

    generateImage: async function (opts) {
      const ep = (A.state.api.imageEndpoint || '').trim().replace(/\/$/, '');
      if (ep) {
        try {
          const res = await fetch(ep, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ prompt: opts.prompt, style: opts.style, ratio: opts.ratio })
          });
          if (res.ok) {
            const data = await res.json();
            const url = data.url || (data.b64 ? 'data:image/png;base64,' + data.b64 : '');
            if (url) return { url: url, demo: false, note: 'Rendered by image endpoint' };
          }
        } catch (e) { console.warn('image endpoint failed', e); }
      }
      const url = renderLocalArt(opts.prompt, opts.style, opts.ratio);
      return { url: url, demo: true, note: 'Render lokal (demo)' };
    }
  };

  function streamLocal(text, opts) {
    return new Promise(function (resolve) {
      const reduce = A.state.prefs.reduceMotion || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (reduce || !opts.onDelta) {
        opts.onDelta && opts.onDelta(text);
        resolve(text);
        return;
      }
      let i = 0;
      const step = function () {
        if (opts.signal && opts.signal.aborted) { resolve(text.slice(0, i)); return; }
        const size = 2 + Math.floor(Math.random() * 5);
        const chunk = text.slice(i, i + size);
        i += size;
        if (chunk) opts.onDelta && opts.onDelta(chunk);
        if (i >= text.length) { resolve(text); return; }
        setTimeout(step, 8 + Math.random() * 10);
      };
      step();
    });
  }

  /* =====================================================================
     Local procedural image renderer (demo mode, always available)
     ===================================================================== */
  function renderLocalArt(prompt, style, ratio) {
    const dims = {
      '1:1': [768, 768], '16:9': [896, 504], '9:16': [504, 896], '4:3': [800, 600]
    }[ratio || '1:1'] || [768, 768];
    const W = dims[0], H = dims[1];
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    let h = 2166136261;
    const seedStr = (prompt || '') + '|' + (style || '');
    for (let i = 0; i < seedStr.length; i++) { h ^= seedStr.charCodeAt(i); h = Math.imul(h, 16777619); }
    const rnd = function () {
      h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
      return ((h >>> 0) / 4294967296);
    };

    const palettes = [
      ['#0b1220', '#4d6bfe', '#ffd166', '#ff5c8a', '#f5f7ff'],
      ['#0a1b2a', '#00c2ff', '#ffd166', '#ff5c8a', '#eaf6ff'],
      ['#1a0b2e', '#a855f7', '#22d3ee', '#f472b6', '#f5f0ff'],
      ['#2b0b12', '#ff2d55', '#ffb703', '#8ecae6', '#fff1f4'],
      ['#0b1f16', '#10b981', '#a3e635', '#fbbf24', '#f0fff8']
    ];
    const pal = palettes[Math.floor(rnd() * palettes.length)];
    const [bg, c1, c2, c3, light] = pal;
    const deep = A.state.mode === 'deep';

    // background
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, deep ? '#140309' : bg);
    g.addColorStop(1, deep ? '#3a0714' : '#111a2e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // grid
    ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1;
    const gap = Math.max(28, Math.round(W / 26));
    for (let x = 0; x < W; x += gap) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += gap) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    // big shapes
    for (let i = 0; i < 7; i++) {
      const cx = rnd() * W, cy = rnd() * H;
      const r = (0.12 + rnd() * 0.34) * Math.min(W, H);
      ctx.globalAlpha = 0.18 + rnd() * 0.3;
      ctx.fillStyle = [c1, c2, c3][i % 3];
      if (i % 3 === 0) {
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      } else if (i % 3 === 1) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(rnd() * Math.PI);
        ctx.fillRect(-r / 2, -r / 2, r, r); ctx.restore();
      } else {
        ctx.beginPath(); ctx.moveTo(cx, cy - r / 2);
        ctx.lineTo(cx + r / 2, cy + r / 2); ctx.lineTo(cx - r / 2, cy + r / 2);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // robot cat silhouette
    const catX = W * (0.28 + rnd() * 0.44), catY = H * 0.52;
    const s = Math.min(W, H) * 0.14;
    ctx.save();
    ctx.translate(catX, catY);
    ctx.fillStyle = deep ? '#ff2d55' : c1;
    ctx.strokeStyle = '#0b1220'; ctx.lineWidth = Math.max(3, s * 0.05);
    // ears
    ctx.beginPath();
    ctx.moveTo(-s * .95, -s * .35); ctx.lineTo(-s * .62, -s * 1.05); ctx.lineTo(-s * .18, -s * .55); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * .95, -s * .35); ctx.lineTo(s * .62, -s * 1.05); ctx.lineTo(s * .18, -s * .55); ctx.closePath(); ctx.fill(); ctx.stroke();
    // head
    roundRect(ctx, -s, -s * .55, s * 2, s * 1.55, s * .38); ctx.fill(); ctx.stroke();
    // visor
    ctx.fillStyle = '#0b1220';
    roundRect(ctx, -s * .72, -s * .22, s * 1.44, s * .62, s * .28); ctx.fill();
    // eyes
    ctx.fillStyle = light;
    ctx.beginPath(); ctx.arc(-s * .33, s * .09, s * .1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(s * .33, s * .09, s * .1, 0, Math.PI * 2); ctx.fill();
    // antenna
    ctx.strokeStyle = '#0b1220'; ctx.lineWidth = Math.max(2, s * .04);
    ctx.beginPath(); ctx.moveTo(0, -s * .55); ctx.lineTo(0, -s * 1.0); ctx.stroke();
    ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(0, -s * 1.1, s * .1, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // overlay title
    const words = (prompt || 'ASYAAI').split(/\s+/).slice(0, 9);
    let title = words.join(' ');
    if (title.length > 52) title = title.slice(0, 52).trim() + '…';
    ctx.fillStyle = 'rgba(6,10,20,.78)';
    roundRect(ctx, 18, H - 126, W - 36, 108, 18); ctx.fill();
    ctx.fillStyle = light;
    const titleSize = Math.round(Math.min(W, H) * 0.038);
    ctx.font = '800 ' + titleSize + 'px "Segoe UI", system-ui, sans-serif';
    wrapText(ctx, title, 34, H - 92, W - 68, Math.round(titleSize * 1.18), 2);
    ctx.fillStyle = c2;
    ctx.font = '700 ' + Math.round(Math.min(W, H) * 0.024) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('ASYAAI • ' + (style || 'demo render'), 34, H - 30);

    // corner badge
    ctx.fillStyle = c3;
    roundRect(ctx, W - 132, 20, 112, 34, 10); ctx.fill();
    ctx.fillStyle = '#0b1220';
    ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('DEMO RENDER', W - 122, 42);

    return canvas.toDataURL('image/jpeg', 0.85);
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
    const words = text.split(' ');
    let line = '', lines = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line + words[i] + ' ';
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line.trim(), x, y + lines * lineH);
        line = words[i] + ' ';
        lines++;
        if (lines >= maxLines) return;
      } else line = test;
    }
    if (line) ctx.fillText(line.trim(), x, y + lines * lineH);
  }

  A.renderLocalArt = renderLocalArt;
})();
