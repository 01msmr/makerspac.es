// tests/load-path-guards.test.js — Ladepfad (ADR-005): modulepreload ⇄ Import-Graph von map.js ⇄ sw.js STATIC_ASSETS
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { jsFiles } from './_sources.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

/** Alle statisch importierten lokalen Module ab `entry` (ohne den Einstieg selbst), Pfade ab js/ */
function importGraph(entry, seen = new Set()) {
  for (const m of read(`js/${entry}`).matchAll(/^\s*import\s[^'"]*['"](\.{1,2}\/[^'"]+)['"]/gm)) {
    const file = path.posix.join(path.posix.dirname(entry), m[1]);
    if (!seen.has(file)) { seen.add(file); importGraph(file, seen); }
  }
  return seen;
}

const preload = new Set([...read('index.html').matchAll(/rel="modulepreload" href="js\/([^"]+)"/g)].map(m => m[1]));
const precache = new Set([...read('sw.js').matchAll(/'\/js\/([^']+\.js)'/g)].map(m => m[1]));

test('1: jedes statisch importierte Modul von map.js steht in der modulepreload-Liste', () => {
  const missing = [...importGraph('map.js')].filter(f => !preload.has(f));
  assert.deepEqual(missing, [], `fehlt in index.html (modulepreload): ${missing}`);
});

test('2: jedes modulepreload-Modul wird vom Service Worker vorgecacht', () => {
  const missing = [...preload].filter(f => !precache.has(f));
  assert.deepEqual(missing, [], `fehlt in sw.js STATIC_ASSETS: ${missing}`);
});

test('3: selten gebrauchte Module (≈ 95 KB) liegen NICHT im statischen Import-Graph von map.js', () => {
  const graph = importGraph('map.js');
  for (const lazy of ['overlay/embed-overlay.js', 'overlay/space-editor.js', 'settings/settings-menu.js', 'overlay/address-lookup.js', 'extras/demo-mode.js', 'nearby/nearby-header.js']) {
    assert.ok(jsFiles().includes(`js/${lazy}`), `${lazy} gibt es nicht mehr: dieser Wächter prüft sonst nichts`);
    assert.ok(!graph.has(lazy), `${lazy} darf nicht statisch importiert werden (erst bei Bedarf per import() laden)`);
    assert.ok(!preload.has(lazy), `${lazy} gehört nicht in die modulepreload-Liste`);
  }
});

test('4: jedes per import() nachgeladene Modul wird vom Service Worker vorgecacht', () => {
  const dynamic = new Set();
  for (const f of ['map.js', ...importGraph('map.js')]) {
    const code = read(`js/${f}`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''); // JSDoc-Typen (import('./types.js')) ausnehmen
    for (const m of code.matchAll(/import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) dynamic.add(path.posix.join(path.posix.dirname(f), m[1]));
  }
  for (const f of ['extras/demo-mode.js', 'overlay/embed-overlay.js', 'nearby/nearby-header.js']) assert.ok(dynamic.has(f), `dynamischer Import fehlt: ${f}`);
  const missing = [...dynamic].filter(f => !precache.has(f));
  assert.deepEqual(missing, [], `fehlt in sw.js STATIC_ASSETS: ${missing}`);
});
