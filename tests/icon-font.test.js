// tests/icon-font.test.js — die Symbol-Schrift behält ihren Dateinamen und liegt bis zu 30 Tage im Zwischenspeicher (.htaccess).
// Ohne neue Kennung an der Adresse fehlt ein neu aufgenommenes Symbol auf Geräten mit der alten Datei.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url));

test('Symbol-Schrift: überall dieselbe Adresse mit der Prüfsumme der Datei', () => {
  const hash = createHash('sha256').update(read('libs/fontawesome/webfonts/fa-solid-900.woff2')).digest('hex').slice(0, 8);
  for (const file of ['libs/fontawesome/css/subset.min.css', 'index.html', 'sw.js']) {
    const used = String(read(file)).match(/fa-solid-900\.woff2[^'")]*/g) ?? [];
    assert.deepEqual([...new Set(used)], [`fa-solid-900.woff2?v=${hash}`], `${file}: nach einer Änderung der Schrift ?v=${hash} eintragen`);
  }
});
