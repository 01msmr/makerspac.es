// tests/css-layers.test.js — Cascade Layers: jede CSS-Datei liegt in ihrer Ebene, die Reihenfolge steht einmal in tokens.css.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LAYER_OF } from '../tools/wrap-css-layers.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const ORDER = read('css/tokens.css').match(/^@layer ([a-z, ]+);$/m)?.[1].split(',').map(s => s.trim());

test('1: Ebenen-Reihenfolge steht in tokens.css, vendor ganz unten', () => {
  assert.ok(ORDER, '@layer-Reihenfolge fehlt in tokens.css');
  assert.equal(ORDER[0], 'vendor');
  assert.deepEqual([...new Set(Object.values(LAYER_OF))].sort(), [...ORDER].sort());
});

test('2: jede CSS-Datei ist in ihre Ebene gewickelt (node tools/wrap-css-layers.js)', () => {
  for (const [f, name] of Object.entries(LAYER_OF)) {
    const s = read(f);
    assert.ok(s.includes(`/* layer:${name} */\n@layer ${name} {`), `${f}: nicht in @layer ${name}`);
    assert.ok(/\n}\n$/.test(s), `${f}: schließende Klammer der Ebene fehlt`);
    const code = s.replace(/\/\*[\s\S]*?\*\/|"[^"\n]*"|'[^'\n]*'/g, '');
    assert.equal(code.split('{').length, code.split('}').length, `${f}: Klammern gehen nicht auf`);
  }
});

test('3: kein nicht eingetragenes CSS in css/ (neue Datei → LAYER_OF + tokens.css ergänzen)', async () => {
  const { readdirSync } = await import('node:fs');
  const files = readdirSync(new URL('../css/', import.meta.url)).map(f => `css/${f}`).filter(f => f.endsWith('.css'));
  for (const f of files) assert.ok(f in LAYER_OF, `${f} fehlt in tools/wrap-css-layers.js LAYER_OF`);
});

test('4: Seiten, die App-CSS laden, laden tokens.css vor allen Ebenen-Dateien', () => {
  for (const page of ['index.html', 'embed.html', 'admin/index.html']) {
    const html = read(page);
    const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+\.css)"/g)].map(m => m[1].replace(/^\//, ''));
    const t = links.indexOf('css/tokens.css');
    assert.ok(t >= 0, `${page}: tokens.css fehlt`);
    for (const l of links.slice(0, t)) assert.ok(LAYER_OF[l.replace(/^\.\//, '')] === 'vendor' || !(l in LAYER_OF), `${page}: ${l} vor tokens.css`);
  }
});
