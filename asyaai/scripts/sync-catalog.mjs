#!/usr/bin/env node
/**
 * ASYAAI catalog sync — single source of truth: catalog/ai-catalog.json
 *
 * Regenerates from the master catalog:
 *   1. worker/provider-config.json   (chat + capabilities + image + access)
 *   2. web/assets/js/data.js         (A.API_SOURCES block between GENERATED markers)
 *
 * Usage: node scripts/sync-catalog.mjs
 * After editing catalog/ai-catalog.json, run this, then:
 *   - cd worker && npx wrangler deploy
 *   - node scripts/deploy-pages.js
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = path.join(root, 'catalog', 'ai-catalog.json');
const workerCfgPath = path.join(root, 'worker', 'provider-config.json');
const dataJsPath = path.join(root, 'web', 'assets', 'js', 'data.js');

const BEGIN = '/* ASYAAI-CATALOG:GENERATED (jangan edit manual — di-generate dari catalog/ai-catalog.json) */';
const END = '/* /ASYAAI-CATALOG:GENERATED */';

const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

if (!catalog.chat || !catalog.sources) {
  console.error('catalog/ai-catalog.json invalid: missing "chat" or "sources"');
  process.exit(1);
}

/* 1. worker/provider-config.json */
const workerCfg = {
  chat: catalog.chat,
  capabilities: catalog.capabilities || {},
  image: catalog.image || {},
  access: catalog.access || {}
};
fs.writeFileSync(workerCfgPath, JSON.stringify(workerCfg, null, 2) + '\n');
console.log(`worker/provider-config.json  <- ${Object.keys(workerCfg.chat).length} chat providers`);

/* 2. web/assets/js/data.js — replace block between markers */
let dataJs = fs.readFileSync(dataJsPath, 'utf8');
const beginIdx = dataJs.indexOf(BEGIN);
const endIdx = dataJs.indexOf(END);
if (beginIdx === -1 || endIdx === -1) {
  console.error('GENERATED markers not found in web/assets/js/data.js');
  process.exit(1);
}
const lines = catalog.sources.map((s) => {
  const parts = [];
  for (const k of ['name', 'kat', 'free', 'login', 'type', 'url', 'llm', 'asyaai']) {
    const v = s[k];
    if (v === undefined) continue;
    parts.push(`${k}: ${JSON.stringify(v)}`);
  }
  return `    { ${parts.join(', ')} },`;
});
const block = [
  BEGIN,
  '  A.API_SOURCES = [',
  ...lines,
  '  ];',
  END
].join('\n');
dataJs = dataJs.slice(0, beginIdx) + block + dataJs.slice(endIdx + END.length);
fs.writeFileSync(dataJsPath, dataJs);
console.log(`web/assets/js/data.js        <- ${catalog.sources.length} sources`);

console.log('Sync OK. Next: deploy worker + pages, then PUT /settings free_catalog.');
