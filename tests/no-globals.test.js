// tests/no-globals.test.js — Module reden über Importe und `appContext` miteinander, nicht über `window`: so findet man per Suche, wer wen benutzt,
// und ein umbenanntes Feld fällt der Typprüfung auf (tests/typecheck.test.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jsFiles } from './_sources.js';
import { readFileSync } from 'node:fs';

/** `window.app`: Kontext für Konsole, Browser-Tests und das Inline-Skript in index.html (gesetzt nur in js/map.js) */
const ALLOWED = { 'js/map.js': ['app'] };

test('kein Modul legt eigene window-Variablen an', () => {
  const found = [];
  for (const file of jsFiles()) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/[^\n]*/g, '$1');
    for (const [, name] of src.matchAll(/\b(?:window|globalThis|self)\.(\w+)\s*(?:\?\?|\|\|)?=(?!=)/g))
      if (!/^(location|onerror)$/.test(name) && !ALLOWED[file]?.includes(name)) found.push(`${file}: window.${name}`);
  }
  assert.deepEqual(found, [], 'Stattdessen importieren oder ein Feld in js/shared/app-context.js anlegen');
});

test('Module importieren appContext, statt window.app zu lesen', () => {
  const readers = jsFiles().filter(file => file !== 'js/map.js' && /\bwindow\.app\b/.test(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')));
  assert.deepEqual(readers, []);
});
