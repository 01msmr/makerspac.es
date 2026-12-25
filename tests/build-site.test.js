// tests/build-site.test.js — ausgelieferte Fassung (tools/build-site.js, ADR-016): Verweise stimmen, nichts läuft doppelt, der Start bleibt klein
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { within } from './_limits.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const skip = !existsSync(path.join(ROOT, 'node_modules/esbuild')) && 'esbuild nicht installiert (npm install)';
const dir = mkdtempSync(path.join(tmpdir(), 'site-'));
const read = f => readFileSync(path.join(dir, f), 'utf8');
let site;

before(async () => {
  if (skip) return;
  for (const f of ['js', 'css', 'admin', 'tools/lib', 'index.html', 'embed.html', 'sw.js', 'lang.json']) cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
  const { buildSite } = await import('../tools/build-site.js');
  site = await buildSite(dir);
});
after(() => rmSync(dir, { recursive: true, force: true }));

test('Seiten und Precache verweisen nur auf gebaute Dateien, und die gibt es', { skip }, () => {
  for (const [page, re] of [['index.html', /(?:href|src)="((?:js|css)\/[^"]+)"/g], ['embed.html', /(?:href|src)="((?:js|css)\/[^"]+)"/g], ['admin/index.html', /href="\/(css\/[^"]+)"/g], ['sw.js', /^\s*'\/((?:js|css)\/[^']+)'/gm]]) {
    const refs = [...read(page).matchAll(re)].map(m => m[1]);
    assert.ok(refs.length >= 3, page);
    for (const f of refs) {
      assert.ok(existsSync(path.join(dir, f)), `${page}: ${f} fehlt`);
      if (f !== 'js/embed-loader.js') assert.match(f, /-[A-Z0-9]{8}\.(js|css)$/, `${page}: ${f} ohne Prüfsumme`);   // embed-loader.js: feste Adresse für fremde Seiten
    }
  }
  assert.match(read('index.html'), /import\('\.\/js\/map\/tile-loader-[A-Z0-9]{8}\.js'\)/);
  assert.ok(existsSync(path.join(dir, 'admin', read('admin/index.html').match(/import\('\.\/(admin-[A-Z0-9]{8}\.js)'\)/)[1])));
});

test('Sprachdateien hängen an der Prüfsumme der Texte: neuer Code erwischt nie eine alte Kopie', { skip }, () => {
  for (const page of ['index.html', 'embed.html']) assert.match(read(page), /<html data-texts="[0-9a-f]{8}" lang=/, page);
  assert.doesNotMatch(readFileSync(path.join(ROOT, 'index.html'), 'utf8'), /<html[^>]*data-texts/, 'nur in der gebauten Fassung');
});

test('von den Quelldateien geht nur online, was eine feste Adresse braucht', { skip }, () => {
  const raw = ['js', 'css', 'admin', 'tools/lib'].flatMap(d => readdirSync(path.join(dir, d), { recursive: true }).map(f => `${d}/${f}`)).filter(f => /\.(js|css)$/.test(f) && !site.files.includes(f));
  assert.deepEqual(raw, ['js/embed-loader.js', 'admin/reset.js']);
});

test('nur auf Kopien: in einem Repository weigert sich der Bau (er entfernt Quelldateien)', { skip }, async () => {
  const { buildSite } = await import('../tools/build-site.js');
  await assert.rejects(buildSite(ROOT), /Repository/);
});

test('nachgeladene Stylesheets heißen auch im JavaScript richtig', { skip }, () => {
  const js = site.files.filter(f => f.endsWith('.js')).map(read).join('\n');
  const refs = [...js.matchAll(/css\/[\w-]+\.css/g)].map(m => m[0]);
  assert.ok(refs.length >= 3);
  for (const f of refs) assert.ok(site.files.includes(f), f);
});

test('Start der Karte: höchstens 8 Skripte und 58 KB (gzip); Selteneres bleibt nachgeladen', { skip }, () => {
  const kb = site.start.reduce((n, f) => n + gzipSync(read(f)).length, 0) / 1024;
  assert.ok(site.start.length <= 8, site.start.join(', '));
  within(kb, 58, 'Skripte beim Start (KB, gzip)');
  for (const lazy of ['js/overlay/embed-overlay.js', 'js/extras/demo-mode.js', 'js/nearby/nearby-header.js', 'js/settings/push-notify.js']) assert.ok(!site.start.includes(site.names[lazy]), lazy);
});
