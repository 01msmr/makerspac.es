// tests/status-fill.test.js — Statusfarben in zwei Rollen (js/shared/colours.js STATUS_COLOURS): Schrift hell, Fläche tiefer, beides im Dark Mode lesbar
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { STATUS_COLOURS } from '../js/shared/colours.js';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('Flächen in Statusfarbe nehmen --status-fill / --space-*-fill, nie die helle Farbe selbst', () => {
  for (const file of readdirSync(new URL('../css/', import.meta.url)).filter(f => f.endsWith('.css'))) {
    const css = read(`css/${file}`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes nearby-limit-flicker[\s\S]*?\n\}/, '');   // kurzes Aufblitzen ohne Schrift
    assert.deepEqual(css.match(/background(-color|-image)?\s*:[^;]*var\(--(status-color|space-(open|closed|unknown|hover))\b(?!-)[^;]*;/g) ?? [], [], file);
  }
});

const light = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = hex => { const [r, g, b] = hex.match(/\w\w/g).map(v => light(parseInt(v, 16))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [dark, bright] = [luminance(a), luminance(b)].sort((x, y) => x - y); return (bright + 0.05) / (dark + 0.05); };

test('Dark Mode: farbige Schrift auf beiden Zeilenfarben der Liste mind. 4,5 : 1, weiße Schrift auf der Fläche mind. 3 : 1', () => {
  const rows = read('css/main-responsive.css').match(/--dropdown(?:-alt)?-bg: #\w+/g).slice(0, 2).map(line => line.split('#')[1]).map(hex => (hex.length === 3 ? hex.replace(/./g, '$&$&') : hex));
  for (const [name, { dark, darkFill }] of Object.entries(STATUS_COLOURS)) {
    for (const row of rows) assert.ok(contrast(dark, row) >= 4.5, `${name} auf #${row}: ${contrast(dark, row).toFixed(2)}`);
    assert.ok(contrast('ffffff', darkFill) >= 3, `Weiß auf ${name}: ${contrast('ffffff', darkFill).toFixed(2)}`);
  }
});

test('Jede Statusfarbe, die JavaScript an ein Element gibt, bringt ihre Fläche mit', () => {
  const css = read('css/main-components.css');
  for (const name of Object.keys(STATUS_COLOURS)) assert.ok(css.includes(`[style*="--status-color: var(--space-${name})"] { --status-fill: var(--space-${name}-fill); }`), name);
});

test('Die eingebettete Karte ist immer hell, also auch ihre Farben', () => {
  assert.match(read('embed.html'), /<html[^>]* data-color-scheme="light"/);
});
