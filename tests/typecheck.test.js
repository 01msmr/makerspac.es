// tests/typecheck.test.js — Typprüfung (tsc --checkJs) über js/ und sw.js: keine einzige Meldung.
// Echte Funde aus diesem Check: `location.id` statt `.ID` (Nearby-Klick), ein toter StyleFilterManager-Zweig und ein vergessener Zugriff auf `window.zoomManager`,
// durch den die Karte bei „In der Nähe“ auf dem Handy stehen geblieben wäre. Wird übersprungen, wenn typescript nicht installiert ist (npm install).
// Meldung bekommen? Fast immer fehlt nur eine Typangabe: `/** @type {HTMLInputElement} */ (…)` an der Stelle; eigene und Leaflet-interne Felder: globals.d.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const TSC = new URL('../node_modules/.bin/tsc', import.meta.url).pathname;

test('tsc --checkJs meldet nichts', { skip: !existsSync(TSC) && 'typescript nicht installiert (npm install)' }, () => {
  const r = spawnSync(TSC, ['-p', 'jsconfig.json', '--noEmit', '--checkJs'], { cwd: new URL('../', import.meta.url).pathname, encoding: 'utf8' });
  assert.equal((r.stdout || '').split('\n').filter(l => /error TS\d+/.test(l)).join('\n'), '');
  assert.equal(r.status, 0, r.stderr);
});
