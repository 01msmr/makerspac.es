// tests/route-hash.test.js — Links wie #/austria überleben Start und Neuladen: Nur Nutzeraktionen schreiben #s=… in die Adresse
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../data-store.js', import.meta.url), 'utf8');
const method = name => { const a = src.search(new RegExp(`^  ${name}\\(.*\\) \\{$`, 'm')); assert.ok(a > 0, name); return src.slice(a, src.indexOf('\n  }\n', a)); };

test('Start wendet das Farbschema an, ohne die Adresse zu ändern (sonst wird aus #/austria #s=0de und die Liste zeigt alles)', () => {
  assert.match(method('loadColorScheme'), /this\.applyColorScheme\(/);
  for (const m of ['loadColorScheme', 'applyColorScheme']) assert.doesNotMatch(method(m).replace(/\/\/.*/g, ''), /setColorScheme|updateSettingsHash|replaceState|location\.hash/);
  assert.match(method('setColorScheme'), /updateSettingsHash\(\)/);   // eigene Auswahl → Settings-Link wie bisher
});
