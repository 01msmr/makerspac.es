// tests/embed-logo-shadow.test.js — Embed: Schatten des Logos (und der Dropdowns) wird nicht mehr vom overflow:hidden der Seitenleiste abgeschnitten
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('#embed-sidebar: rundum Schatten-Polster (--embed-pad), um das Polster nach links/oben versetzt → Inhalt bleibt bei 1em', () => {
  const js = read('js/embed.js');
  const style = js.slice(js.indexOf("container.id = 'embed-sidebar'"), js.indexOf('container.innerHTML'));
  assert.match(style, /left: calc\(1em - var\(--embed-pad\)\)/);
  assert.match(style, /top: calc\(1em - var\(--embed-pad\)\)/);
  assert.match(style, /padding: var\(--embed-pad\)/);
  assert.match(style, /max-height: calc\(100vh - 2em \+ var\(--embed-pad\) \* 2 - 14px\)/);
});

test('Polster ≥ Schatten-Reichweite des Logos (Spread + Blur + Versatz bei 1,7em Schrift ≈ 31 px) und Skalierung unter 800 px um die Inhalts-Ecke', () => {
  const css = read('css/embed.css'), layout = read('css/main-layout.css');
  const pad = Number(css.match(/--embed-pad: (\d+)px/)[1]);
  // .title { font-size: 1.7em; box-shadow: .2em -.1em .6em .35em } bei 16 px Basisschrift
  const [dx, dy, blur, spread] = layout.match(/\.title \{[^}]*box-shadow: ([^;]+);/)[1].split(/\s+/).map(v => parseFloat(v) * 1.7 * 16);
  const reach = { links: spread + blur - dx, rechts: spread + blur + dx, oben: spread + blur - dy, unten: spread + blur + dy };
  for (const [seite, px] of Object.entries(reach)) assert.ok(pad >= px, `Polster ${pad}px reicht nicht für den Schatten nach ${seite} (${px.toFixed(1)}px)`);
  assert.match(css, /transform: scale\(0\.8\);\s*transform-origin: var\(--embed-pad\) var\(--embed-pad\);/);
});

test('Das transparente Polster blockiert die Karte nicht (pointer-events: Container none, Kinder auto)', () => {
  const css = read('css/embed.css');
  assert.match(css, /#embed-sidebar \{ pointer-events: none; \}/);
  assert.match(css, /#embed-sidebar > \* \{ pointer-events: auto; \}/);
});
