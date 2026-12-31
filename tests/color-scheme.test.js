// tests/color-scheme.test.js — Hell und Dunkel unterscheiden sich nur an einer Stelle (css/main-layout.css): Karte, eingebettete Karte und Admin sehen gleich aus
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const bare = f => read(f).replace(/\/\*[\s\S]*?\*\//g, '');
const layout = bare('css/main-layout.css'), dark = bare('css/colors-dark.css');
const values = block => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]));
const light = values(layout.slice(layout.indexOf(':root {'), layout.indexOf('}', layout.indexOf(':root {'))));

test('Jede dunkle Farbe hat ihr helles Gegenstück', () => {
  assert.ok(Object.keys(values(dark)).length > 30);
  assert.deepEqual(Object.keys(values(dark)).filter(name => !(name in light)), []);
});

test('Hell/Dunkel entscheidet nur das media-Attribut von colors-dark.css: keine eigenen Regeln in einer CSS-Datei', () => {
  const files = [...readdirSync(new URL('../css', import.meta.url)).filter(f => f.endsWith('.css')).map(f => `css/${f}`), 'admin/admin.css', 'admin/spaces.css'];
  for (const f of files) assert.doesNotMatch(bare(f), /prefers-color-scheme|data-color-scheme/, f);
});

test('„+“-Fenster und Filter-Fenster: Flächen und Schrift nur über Variablen (feste Farben blieben im Dunkeln weiß)', () => {
  for (const f of ['css/overlay.css', 'css/space-form-view.css', 'css/changes-panel.css', 'css/mobile-filter.css']) {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\.mobile-active-filters\s*{[^}]*}/, '');   // Chip-Leiste: schwarze Fläche in Hell und Dunkel
    assert.deepEqual(css.match(/\bbackground: (white|black|blue)\b|[^-]\bcolor: (black|blue)\b/g) ?? [], [], f);
  }
});

test('Karte, eingebettete Karte und Admin laden die dunklen Werte direkt nach den hellen, anfangs nach dem Gerät', () => {
  for (const [page, pre] of [['index.html', ''], ['embed.html', ''], ['admin/index.html', '/']])
    assert.match(read(page), new RegExp(`href="${pre}css/main-layout\\.css"\\s*/?>\\s*<link rel="stylesheet" id="dark-colors" href="${pre}css/colors-dark\\.css" media="\\(prefers-color-scheme: dark\\)">`), page);
});
