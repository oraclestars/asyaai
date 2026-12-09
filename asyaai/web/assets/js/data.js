/* ASYAAI — static data: tiers, tools, plugins, commands, captions */
(function () {
  const A = (window.A = window.A || {});

  A.VERSION = '1.0.0';

  /* ---------------- Membership defaults (owner can override in DB) ---------------- */
  A.DEFAULT_TIERS = {
    FREE: {
      id: 'FREE', name: 'FREE', price: 0,
      daily: 100000, perSend: 10000, images: 2, imageMax: 1,
      tagline: 'Mulai tanpa login', featured: false,
      features: [
        'Identity SYS ASYAAI', 'Chat Context', 'Research DeepLearn', 'Scientology',
        'Struktur Data', 'Engineering Plan', 'Coding', 'Generate All',
        'Tutorial & Referensi', 'Voice / Translate Auto', 'Import file teks ≤ 5MB'
      ]
    },
    PRO: {
      id: 'PRO', name: 'PRO', price: 145000,
      daily: 500000, perSend: 20000, images: 10, imageMax: 1,
      tagline: 'Untuk produktivitas harian', featured: true,
      features: [
        'Semua fitur FREE', 'DeepLearn', 'MachineLearn', 'Context Multiple',
        'LLMs Integrasi',         'Generate IMG 10× / hari', 'Import file ≤ 45MB'
      ]
    },
    VIP: {
      id: 'VIP', name: 'VIP', price: 245000,
      daily: 1000000, perSend: 20000, images: 30, imageMax: 1,
      tagline: 'Full power + 2D / 3D rendering', featured: false,
      features: [
        'Semua fitur PRO', 'Coding Multilanguage', 'LLMs Integrated',
        'Draw 2D & 3D Rendering', 'Generate IMG 30× / hari', 'Import file ≤ 45MB', 'Priority queue'
      ]
    },
    'DEEP-AI': {
      id: 'DEEP-AI', name: 'DEEP-AI', price: 222000,
      daily: 1000000, perSend: 20000, images: 30, imageMax: 1,
      tagline: 'Mode terisolasi • cyberlab', featured: false, isolated: true,
      features: [
        'Sesi dan konteks terisolasi', 'Cyberlab & Prompt Lab',
        'Agent DEEP-AI khusus', 'Import file ≤ 45MB', 'Chat ASYAAI utama tidak termasuk'
      ]
    }
  };

  A.TIER_ORDER = ['FREE', 'PRO', 'VIP', 'DEEP-AI'];
  A.TIER_RANK = { FREE: 0, PRO: 1, VIP: 2, 'DEEP-AI': 3, OWNER: 9 };
  A.AGENTS = [
    { id: 'asyaai', label: 'ASYAAI', description: 'Asisten umum' },
    { id: 'code', label: 'Code', description: 'Fokus pemrograman' },
    { id: 'steam', label: 'STEAM', description: 'Sains, teknik, dan matematika' },
    { id: 'research', label: 'Riset', description: 'Analisis dan riset' },
    { id: 'deep', label: 'DEEP-AI', description: 'Mode terisolasi' }
  ];
  A.CONTACT_URL = 'https://sy1ah.pages.dev';

  /* ---------------- 25 Tools ---------------- */
  A.TOOLS = [
    { id: 'chat', name: 'Chat Universal / LLMs', icon: 'chat', tier: 'FREE', desc: 'Ngobrol bebas, tanya konsep, minta opini terstruktur.', prompt: '' },
    { id: 'tutorial', name: 'Tutorial Step-by-Step', icon: 'book', tier: 'FREE', desc: 'Panduan praktik dengan contoh nyata, bukan teori.', prompt: '/tutorial ' },
    { id: 'research', name: 'Scientology & Deep Research', icon: 'search', tier: 'FREE', desc: 'Riset mendalam, bandingkan sumber, tarik kesimpulan.', prompt: 'Lakukan riset mendalam tentang ' },
    { id: 'steam', name: 'STEAM Reasoning', icon: 'flask', tier: 'FREE', desc: 'Masalah > Reason > Perhitungan > Result > Kesimpulan.', prompt: '/steam ' },
    { id: 'image', name: 'Generate Image & Render', icon: 'image', tier: 'FREE', desc: 'Generate ilustrasi, poster, concept art, dan rendering.', prompt: '/image ' },
    { id: 'engineer', name: 'Engineer Plan & Real Engineer', icon: 'map', tier: 'FREE', desc: 'Rencana teknis, BOM, tahapan, risiko, dan estimasi.', prompt: '/plan ' },
    { id: 'coding', name: 'Coding Multilanguage', icon: 'code', tier: 'FREE', desc: 'Full code + struktur + tes + deploy di banyak bahasa.', prompt: '/code ' },
    { id: 'data', name: 'Struktur Data', icon: 'layers', tier: 'FREE', desc: 'Array, tree, graph, kompleksitas, dan implementasi.', prompt: 'Jelaskan struktur data ' },
    { id: 'schedule', name: 'Schedule / Planning', icon: 'calendar', tier: 'FREE', desc: 'Susun jadwal realistis, prioritas, dan milestone.', prompt: 'Buat jadwal / planning untuk ' },
    { id: 'cyber', name: 'Cyber Offensive (lab)', icon: 'shield', tier: 'DEEP-AI', desc: 'Authorized pentest, PoC, hardening. Wajib izin.', prompt: '/deep Rencana pentest legal untuk aset milik sendiri: ' },
    { id: 'mcp', name: 'MCP Chat', icon: 'plug', tier: 'FREE', desc: 'Hubungkan konteks eksternal lewat Model Context Protocol.', prompt: 'Bantu rancang MCP server untuk ' },
    { id: 'bug', name: 'Bug Hunter', icon: 'bug', tier: 'DEEP-AI', desc: 'Debug dari stack trace, reproduksi, sampai patch.', prompt: '/bug ' },
    { id: 'auto', name: 'Automation', icon: 'bot', tier: 'DEEP-AI', desc: 'Script & workflow otomatis, cron, webhook, CI.', prompt: '/auto ' },
    { id: 'network', name: 'Network', icon: 'network', tier: 'FREE', desc: 'Topologi, DNS, firewall, troubleshooting koneksi.', prompt: 'Analisis masalah jaringan: ' },
    { id: 'osint', name: 'Bot OSINT', icon: 'globe', tier: 'DEEP-AI', desc: 'Hanya data publik & legal. Tanpa doxing.', prompt: '/osint ' },
    { id: 'database', name: 'Database Design & Optimasi', icon: 'database', tier: 'FREE', desc: 'Skema, index, query tuning, migrasi, RLS.', prompt: 'Desain database untuk ' },
    { id: 'fullstack', name: 'Generate Code Full + Deploy', icon: 'cloud', tier: 'FREE', desc: 'Full code, tes, lab, dan langkah deploy.', prompt: '/code full stack app: ' },
    { id: 'reference', name: 'Reference Source dari Browser', icon: 'external', tier: 'FREE', desc: 'Cari referensi dokumentasi resmi & contoh kode.', prompt: 'Carikan referensi resmi untuk ' },
    { id: 'voice', name: 'Voice / Translate Auto', icon: 'volume', tier: 'FREE', desc: 'Input suara, baca jawaban, terjemahan otomatis.', prompt: 'Terjemahkan dan jelaskan: ' },
    { id: 'file', name: 'File Import', icon: 'upload', tier: 'FREE', desc: 'Import file teks hingga 5MB (FREE) atau 45MB (paket berbayar).', prompt: 'Analisis file yang saya lampirkan.' },
    { id: 'followup', name: 'Saran Lanjutkan Chat', icon: 'arrow', tier: 'FREE', desc: '3 arahan relevan setelah jawaban berat.', prompt: '/lanjut' },
    { id: 'promptlab', name: 'Prompt Lab', icon: 'wand', tier: 'DEEP-AI', desc: 'Uji, bandingkan, dan optimasi prompt.', prompt: 'Optimalkan prompt ini: ' },
    { id: 'multi', name: 'Multitasking', icon: 'grid', tier: 'DEEP-AI', desc: 'Pecah satu tugas besar jadi alur paralel.', prompt: 'Pecah proyek ini menjadi tugas paralel: ' },
    { id: 'ml', name: 'Machine / Deep Learning', icon: 'brain', tier: 'PRO', desc: 'Dataset, arsitektur, training, evaluasi.', prompt: 'Rancang model ML untuk ' },
    { id: 'context', name: 'Context Multiple', icon: 'file', tier: 'PRO', desc: 'Kelola beberapa konteks proyek sekaligus.', prompt: 'Buat konteks proyek terpisah untuk ' }
  ];

  /* ---------------- Plugins ---------------- */
  A.PLUGINS = [
    { id: 'figma', name: 'Figma', desc: 'Import frame & design token', color: '#a259ff', icon: 'figma', url: 'https://www.figma.com' },
    { id: 'canva', name: 'Canva', desc: 'Template & brand kit', color: '#00c4cc', icon: 'canva', url: 'https://www.canva.com' },
    { id: 'cad', name: 'AutoCAD', desc: 'DWG layer & BOM', color: '#e51937', icon: 'cad', url: 'https://www.autodesk.com' },
    { id: 'capcut', name: 'CapCut', desc: 'Storyboard & subtitle', color: '#111', icon: 'capcut', url: 'https://www.capcut.com' },
    { id: 'gmail', name: 'Gmail', desc: 'Draft, ringkas, balas email', color: '#ea4335', icon: 'mail', url: 'https://mail.google.com' },
    { id: 'gcal', name: 'Google Calendar', desc: 'Jadwal & reminder', color: '#4285f4', icon: 'calendar', url: 'https://calendar.google.com' },
    { id: 'gdrive', name: 'Google Drive', desc: 'Baca & simpan dokumen', color: '#0f9d58', icon: 'drive', url: 'https://drive.google.com' },
    { id: 'github', name: 'GitHub', desc: 'Repo, issue, pull request', color: '#24292f', icon: 'code', url: 'https://github.com' },
    { id: 'gmaps', name: 'Google Maps', desc: 'Rute, lokasi & place', color: '#34a853', icon: 'map', url: 'https://maps.google.com' }
  ];

  /* ---------------- Slash commands ---------------- */
  A.COMMANDS = [
    { cmd: '/image', arg: 'deskripsi', desc: 'Generate image dari prompt' },
    { cmd: '/code', arg: 'request', desc: 'Coding full: file, tes, deploy' },
    { cmd: '/tutorial', arg: 'topik', desc: 'Tutorial langkah demi langkah' },
    { cmd: '/steam', arg: 'soal', desc: 'Mode STEAM: logika & perhitungan' },
    { cmd: '/plan', arg: 'project', desc: 'Engineer plan + risiko' },
    { cmd: '/osint', arg: 'target publik', desc: 'OSINT legal (data publik)' },
    { cmd: '/bug', arg: 'kode/error', desc: 'Bug hunter & patch' },
    { cmd: '/auto', arg: 'tugas', desc: 'Automation workflow' },
    { cmd: '/deep', arg: '', desc: 'Masuk mode DEEP-AI (isolasi)' },
    { cmd: '/lanjut', arg: '', desc: '3 saran lanjutan chat' }
  ];

  /* ---------------- Dynamic daily captions (paid members) ---------------- */
  A.CAPTIONS = [
    'Hari ini bukan tentang cepat — tapi tentang selesai.',
    'Satu commit kecil hari ini lebih baik dari sepuluh rencana.',
    'Ide bagusmu layak dikirim, bukan cuma disimpan.',
    'Bangun versi 0.1. Sempurna itu urusan nanti.',
    'Kompleks itu mudah. Sederhana itu kerja keras.',
    'Debug dimulai dari asumsi yang berani diuji.',
    'Kalau bingung, kecilkan masalahnya sampai bisa diselesaikan.',
    'Produktivitas hari ini: satu hal penting, bukan sepuluh hal receh.',
    'Dokumentasi yang jelek lebih murah daripada karyawan yang resign.',
    'Riset 20 menit bisa hemat 2 hari coding.',
    'Ukur dulu, baru optimasi. Jangan sebaliknya.',
    'Rapat yang bisa jadi pesan, jadikan pesan.',
    'Belajar satu hal baru, lalu pakai hari ini juga.',
    'Kecepatan tanpa arah cuma bikin jauh dari tujuan.',
    'Ship it. Lalu dengerin user, bukan ego.'
  ];
  A.dailyCaption = function (name) {
    const day = A.dayKey();
    let h = 0;
    for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) | 0;
    const cap = A.CAPTIONS[Math.abs(h) % A.CAPTIONS.length];
    return name ? cap : cap;
  };

  /* ---------------- Demo knowledge extras ---------------- */
  A.REFERENCES = {
    generic: [
      ['DeepSeek API Docs', 'https://api-docs.deepseek.com'],
      ['MDN Web Docs', 'https://developer.mozilla.org']
    ],
    coding: [
      ['Node.js Documentation', 'https://nodejs.org/docs/latest/api/'],
      ['MDN — Fetch API', 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API']
    ],
    steam: [
      ['NIST — Engineering Statistics Handbook', 'https://www.itl.nist.gov/div898/handbook/'],
      ['MIT OpenCourseWare', 'https://ocw.mit.edu']
    ],
    cloud: [
      ['Cloudflare Workers Docs', 'https://developers.cloudflare.com/workers/'],
      ['MDN Web Docs', 'https://developer.mozilla.org']
    ]
  };
})();
