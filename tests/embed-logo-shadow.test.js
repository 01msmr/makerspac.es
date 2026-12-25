// tests/embed-logo-shadow.test.js — Embed: Schatten des Logos (und der Dropdowns) wird nicht mehr vom overflow:hidden der Seitenleiste abgeschnitten
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('Das transparente Polster blockiert die Karte nicht (pointer-events: Container none, Kinder auto)', () => {
  const css = read('css/embed.css');
  assert.match(css, /#embed-sidebar \{ pointer-events: none; \}/);
  assert.match(css, /#embed-sidebar > \* \{ pointer-events: auto; \}/);
});
