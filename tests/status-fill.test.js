// tests/status-fill.test.js — Statusfarbe als Fläche: immer die tiefere Fassung (--…-fill), damit weiße Schrift darauf auch im Dark Mode lesbar ist
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { COLOURS } from '../js/shared/colours.js';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('Flächen in Statusfarbe nehmen --status-fill / --space-*-fill, nie die helle Farbe selbst', () => {
  for (const file of readdirSync(new URL('../css/', import.meta.url)).filter(f => f.endsWith('.css'))) {
    const css = read(`css/${file}`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes nearby-limit-flicker[\s\S]*?\n\}/, '');   // kurzes Aufblitzen ohne Schrift
    assert.deepEqual(css.match(/background(-color|-image)?\s*:[^;]*var\(--(status-color|space-(open|closed|unknown|hover))\b(?!-)[^;]*;/g) ?? [], [], file);
  }
});

test('Weiße Schrift auf jeder Fläche im Dark Mode: Kontrast mindestens 3 : 1 (fette Schrift, Symbole)', () => {
  const shade = 1 - Number(read('js/shared/colours.js').match(/'--fill-shade',\s+dark \? '(\d+)%' : '0%'/)[1]) / 100;
  const light = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  for (const name of ['darkOpen', 'darkClosed', 'darkUnknown', 'hoverDark']) {
    const [r, g, b] = COLOURS[name].match(/\w\w/g).map(hex => light(parseInt(hex, 16) * shade));
    const contrast = 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
    assert.ok(contrast >= 3, `${name}: ${contrast.toFixed(2)}`);
  }
});
