#!/usr/bin/env node
/*
 * ASYAAI — Cloudflare Pages deploy helper
 *
 *   1. validates the static output in web/
 *   2. stamps the service worker cache so clients pick up the new build
 *   3. runs `wrangler pages deploy`
 *
 * Usage:
 *   node scripts/deploy-pages.js [--project asyaai] [--branch main]
 *                                [--dry-run] [--no-stamp]
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'web');
const args = process.argv.slice(2);

function flag(name, fallback) {
  const index = args.indexOf('--' + name);
  if (index < 0) return fallback;
  const next = args[index + 1];
  return next && !next.startsWith('--') ? next : true;
}

function fail(message) {
  console.error('\n  x ' + message + '\n');
  process.exit(1);
}

const project = String(flag('project', 'asyaai'));
const branch = String(flag('branch', 'main'));
const dryRun = args.includes('--dry-run');
const stamp = !args.includes('--no-stamp');

if (!fs.existsSync(OUT)) fail('Folder web/ tidak ditemukan.');
if (!fs.existsSync(path.join(ROOT, 'wrangler.toml'))) {
  fail('wrangler.toml (Pages) tidak ditemukan di root.');
}

const REQUIRED = [
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  '_headers',
  '_redirects',
  'assets/css/app.css',
  'assets/js/app.js',
  'assets/js/owner.js',
];

const missing = REQUIRED.filter((file) => !fs.existsSync(path.join(OUT, file)));
if (missing.length) fail('File wajib tidak ada: ' + missing.join(', '));

if (stamp) {
  const swPath = path.join(OUT, 'sw.js');
  const source = fs.readFileSync(swPath, 'utf8');
  const version = 'asyaai-v' + new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  const stamped = source.replace(/const CACHE = '[^']*';/, "const CACHE = '" + version + "';");
  if (stamped === source) fail('Baris `const CACHE = ...` tidak ditemukan di web/sw.js.');
  fs.writeFileSync(swPath, stamped);
  console.log('  . service worker cache -> ' + version);
}

console.log('  . output   : web/');
console.log('  . project  : ' + project);
console.log('  . branch   : ' + branch);

if (dryRun) {
  console.log('\n  dry-run: tidak mengirim apa pun.\n');
  process.exit(0);
}

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const result = spawnSync(
  npx,
  [
    'wrangler', 'pages', 'deploy', OUT,
    '--project-name', project,
    '--branch', branch,
    '--commit-dirty=true',
  ],
  // Windows resolves npx as a .cmd shim, which spawnSync only runs via a shell.
  { stdio: 'inherit', cwd: ROOT, shell: process.platform === 'win32' }
);
if (result.error) fail('Gagal menjalankan wrangler: ' + result.error.message);
process.exit(result.status === null ? 1 : result.status);
