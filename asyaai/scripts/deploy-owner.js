#!/usr/bin/env node
/*
 * ASYAAI — owner host deploy
 *
 *   npm run owner:deploy
 *
 * Builds dist-owner/ from the public bundle, then:
 *   1. marks the shell with <body data-owner-host> so the panel is reachable
 *      only here, and adds a noindex meta tag
 *   2. overlays the strict owner `_headers` / `_redirects`
 *   3. stamps the service worker cache
 *   4. deploys to the separate Pages project `asyaai-owner`
 *
 * Flags: --project <name> --branch <name> --dry-run --no-stamp
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'web');
const OVERLAY = path.join(ROOT, 'owner-host');
const OUT = path.join(ROOT, 'dist-owner');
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

const project = String(flag('project', 'asyaai-owner'));
const branch = String(flag('branch', 'main'));
const dryRun = args.includes('--dry-run');
const stamp = !args.includes('--no-stamp');

if (!fs.existsSync(SRC)) fail('Folder web/ tidak ditemukan.');
if (!fs.existsSync(path.join(ROOT, 'wrangler.owner.toml'))) {
  fail('wrangler.owner.toml tidak ditemukan di root.');
}
for (const name of ['_headers', '_redirects']) {
  if (!fs.existsSync(path.join(OVERLAY, name))) fail('owner-host/' + name + ' tidak ada.');
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, { recursive: true });

// 1. owner shell
const indexPath = path.join(OUT, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
if (!/<body[^>]*data-owner-host/.test(html)) {
  html = html.replace('<body', '<body data-owner-host');
}
if (!/name="robots"/.test(html)) {
  html = html.replace('</head>', '  <meta name="robots" content="noindex,nofollow" />\n</head>');
}
if (!/data-owner-host/.test(html)) fail('Penanda data-owner-host gagal dipasang.');
fs.writeFileSync(indexPath, html);

// 2. strict headers
for (const name of ['_headers', '_redirects']) {
  fs.copyFileSync(path.join(OVERLAY, name), path.join(OUT, name));
}

// 3. cache stamp (separate namespace so the two hosts never cross-cache)
if (stamp) {
  const swPath = path.join(OUT, 'sw.js');
  const source = fs.readFileSync(swPath, 'utf8');
  const version = 'asyaai-owner-v' + new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  const stamped = source.replace(/const CACHE = '[^']*';/, "const CACHE = '" + version + "';");
  if (stamped === source) fail('Baris `const CACHE = ...` tidak ditemukan di web/sw.js.');
  fs.writeFileSync(swPath, stamped);
  console.log('  . service worker cache -> ' + version);
}

console.log('  . output   : dist-owner/');
console.log('  . project  : ' + project);
console.log('  . branch   : ' + branch);

if (dryRun) {
  console.log('\n  dry-run: tidak mengirim apa pun.\n');
  process.exit(0);
}

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const result = spawnSync(
  npx,
  ['wrangler', 'pages', 'deploy', OUT, '--project-name', project, '--branch', branch, '--commit-dirty=true'],
  // Windows resolves npx as a .cmd shim, which spawnSync only runs via a shell.
  { stdio: 'inherit', cwd: ROOT, shell: process.platform === 'win32' }
);
if (result.error) fail('Gagal menjalankan wrangler: ' + result.error.message);
process.exit(result.status === null ? 1 : result.status);
