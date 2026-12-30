// tests/color-scheme.test.js — Hell und Dunkel unterscheiden sich nur an einer Stelle (css/main-layout.css): Karte, eingebettete Karte und Admin sehen gleich aus
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const layout = read('css/main-layout.css').replace(/\/\*[\s\S]*?\*\//g, '');
const values = block => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]));
const blockAfter = selector => { const from = layout.indexOf(selector); assert.ok(from >= 0, selector); return values(layout.slice(from, layout.indexOf('}', from))); };

const light = blockAfter(':root {'), device = blockAfter(':root:where(:not([data-color-scheme="light"])) {'), chosen = blockAfter('[data-color-scheme="dark"] {');

test('Dunkles Gerät und Einstellung „Dunkel“ ergeben dieselben Farben', () => {
  assert.ok(Object.keys(device).length > 30);
  assert.deepEqual(chosen, device);
});

test('Jede dunkle Farbe hat ihr helles Gegenstück', () => {
  assert.deepEqual(Object.keys(device).filter(name => !(name in light)), []);
});

test('Kein Bauteil hat eigene Regeln für den Dunkelmodus (sie würden die Einstellung „Hell/Dunkel“ übergehen)', () => {
  const files = [...readdirSync(new URL('../css', import.meta.url)).filter(f => f.endsWith('.css')).map(f => `css/${f}`), 'admin/admin.css', 'admin/spaces.css'];
  for (const f of files.filter(f => f !== 'css/main-layout.css')) assert.doesNotMatch(read(f).replace(/\/\*[\s\S]*?\*\//g, ''), /prefers-color-scheme|data-color-scheme="/, f);
  assert.equal(layout.match(/prefers-color-scheme/g).length, 1);
});

test('„+“-Fenster und Filter-Fenster: Flächen und Schrift nur über Variablen (feste Farben blieben im Dunkeln weiß)', () => {
  for (const f of ['css/overlay.css', 'css/space-form-view.css', 'css/changes-panel.css', 'css/mobile-filter.css']) {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\.mobile-active-filters\s*{[^}]*}/, '');   // Chip-Leiste: schwarze Fläche in Hell und Dunkel
    assert.deepEqual(css.match(/\bbackground: (white|black|blue)\b|[^-]\bcolor: (black|blue)\b/g) ?? [], [], f);
  }
});

test('Karte, eingebettete Karte und Admin laden diese Farben; die eingebettete folgt dem Gerät', () => {
  for (const page of ['index.html', 'embed.html', 'admin/index.html']) assert.match(read(page), /css\/main-layout\.css/, page);
  assert.doesNotMatch(read('embed.html'), /data-color-scheme/);
});
