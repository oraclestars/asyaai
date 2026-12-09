#!/usr/bin/env node
/*
 * ASYAAI - sync API key provider dari worker/api-keys.env.
 *
 *   node scripts/sync-keys.mjs           → merge semua key terisi ke worker/.dev.vars (lokal)
 *   node scripts/sync-keys.mjs --push    → kirim semua key terisi ke Cloudflare secret produksi
 *                                          (npx wrangler secret put <NAMA>, satu per satu)
 *
 * Sumber: worker/api-keys.env (gitignored). Baris format: NAMA=value / NAMA="value".
 */
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const workerDir = join(here, '..');
const sourcePath = join(workerDir, 'api-keys.env');
const devVarsPath = join(workerDir, '.dev.vars');
const push = process.argv.includes('--push');

function parseEnvFile(text) {
  const out = new Map();
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const name = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!/^[A-Z0-9_]+$/.test(name)) continue;
    out.set(name, value);
  }
  return out;
}

if (!existsSync(sourcePath)) {
  console.error('File tidak ditemukan: ' + sourcePath);
  process.exit(1);
}
const keys = parseEnvFile(readFileSync(sourcePath, 'utf8'));
const filled = [...keys.entries()].filter(([, v]) => v);
console.log('api-keys.env: ' + keys.size + ' slot, ' + filled.length + ' terisi.');

if (!filled.length) {
  console.log('Tidak ada key terisi. Tempel key di worker/api-keys.env terlebih dahulu.');
  process.exit(0);
}

if (!push) {
  const existing = existsSync(devVarsPath) ? readFileSync(devVarsPath, 'utf8') : '';
  const lines = existing.split(/\r?\n/);
  const seen = new Set();
  for (const [name, value] of filled) {
    seen.add(name);
    const idx = lines.findIndex((l) => new RegExp('^' + name + '=').test(l));
    const entry = name + '=' + JSON.stringify(value).slice(1, -1).replace(/"/g, '\\"') || (name + '=' + value);
    const lineOut = name + '=' + value.replace(/"/g, '\\"');
    if (idx >= 0) lines[idx] = lineOut;
    else lines.push(lineOut);
  }
  writeFileSync(devVarsPath, lines.filter((l, i, a) => l !== '' || i === a.length - 1 || (a[i - 1] || '') !== '').join('\n'));
  for (const name of seen) console.log('.dev.vars <- ' + name);
  console.log('Selesai. Key aktif untuk `npx wrangler dev`. Untuk produksi: npm run keys:push');
  process.exit(0);
}

let ok = 0, fail = 0;
for (const [name, value] of filled) {
  const res = spawnSync('npx', ['wrangler', 'secret', 'put', name], {
    cwd: workerDir,
    input: value + '\n',
    encoding: 'utf8',
    shell: process.platform === 'win32'
  });
  const good = res.status === 0;
  if (good) { ok++; console.log('secret put OK   ' + name); }
  else { fail++; console.error('secret put GAGAL ' + name + ' :: ' + String(res.stderr || res.stdout || '').split('\n').slice(-3).join(' | ')); }
}
console.log('Push selesai: ' + ok + ' OK, ' + fail + ' gagal.');
process.exit(fail ? 1 : 0);
