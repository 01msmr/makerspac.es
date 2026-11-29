// tests/typecheck.test.js — Typprüfung (tsc --checkJs) als Ratsche: Gesamtzahl der Meldungen und „Signal“-Codes (nicht definierte Namen, Tippfehler in Eigenschaften, fehlende Module) dürfen nicht steigen.
// Echte Funde aus diesem Check waren u. a. `location.id` statt `.ID` (Nearby-Klick) und ein toter StyleFilterManager-Zweig. Wird übersprungen, wenn typescript nicht installiert ist (npm install).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const TSC = new URL('../node_modules/.bin/tsc', import.meta.url).pathname;
const MAX_TOTAL = 262;                       // Stand 2026-11-29; sinkt der Wert, hier senken
const MAX_SIGNAL = { TS2304: 0, TS2552: 0, TS2307: 0, TS2724: 0, TS2305: 0, TS2551: 2, TS2694: 5 };   // 2551: search-filter addLayers/removeLayers (MarkerCluster-Typen fehlen); 2694: demo-mode AppContext-Typedef

test('tsc --checkJs: Meldungen steigen nicht, Signal-Codes sind (fast) null', { skip: !existsSync(TSC) && 'typescript nicht installiert (npm install)' }, () => {
  const r = spawnSync(TSC, ['-p', 'jsconfig.json', '--noEmit', '--checkJs'], { cwd: new URL('../', import.meta.url).pathname, encoding: 'utf8' });
  const lines = (r.stdout || '').split('\n').filter(l => /error TS\d+/.test(l));
  const by = {};
  for (const l of lines) { const c = l.match(/error (TS\d+)/)[1]; by[c] = (by[c] || 0) + 1; }
  assert.ok(lines.length <= MAX_TOTAL, `Typfehler ${lines.length} > ${MAX_TOTAL}`);
  for (const [code, max] of Object.entries(MAX_SIGNAL)) assert.ok((by[code] || 0) <= max, `${code}: ${by[code] || 0} > ${max}\n${lines.filter(l => l.includes(code)).join('\n')}`);
});
