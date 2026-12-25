// tests/only-values.test.js — was darf ohne Browser-Tests online (tools/only-values.js)? Im Zweifel: mit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maskCss, sameAfterMask, sameShape, reasonAgainst } from '../tools/only-values.js';

const diff = (from, to) => `diff --git a/x b/x\n@@ -1 +1 @@\n-${from}\n+${to}\n`;
const css = (from, to) => sameAfterMask(diff(from, to), maskCss);

test('Farbe und Deckkraft sind nur Werte', () => {
  assert.ok(css('  --popup-bg: rgba(188, 255, 222, .66);', '  --popup-bg: rgba(188, 255, 222, .7);'));
  assert.ok(css('  background: color-mix(in srgb, var(--dropdown-bg) 66%, transparent) padding-box;', '  background: color-mix(in srgb, var(--dropdown-bg) 70%, transparent) padding-box;'));
  assert.ok(css('  color: #fff;   /* alt */', '  color: #eee;   /* neu */'));
  assert.ok(css('  opacity: 0.66;', '  opacity: 0.8;'));
});

test('alles andere braucht die Browser-Tests', () => {
  for (const [from, to] of [
    ['  width: 200px;', '  width: 220px;'],
    ['  transition: opacity .15s;', '  transition: opacity .3s;'],
    ['  opacity: 0;', '  opacity: 1;'],
    ['  opacity: .5;', '  opacity: 0;'],
    ['  display: none;', '  display: block;'],
    ['#add .x:hover {', '#bad .x:hover {'],
    ['  padding: 3px 66%;', '  padding: 3px 70%;'],
    ['  color: #fff', '  color: #eee'],
  ]) assert.ok(!css(from, to), `${from} → ${to}`);
});

test('Texte: gleicher Aufbau ja, neuer Schlüssel nein', () => {
  assert.ok(sameShape({ de: { a: 'x', l: ['y'] } }, { de: { a: 'z', l: ['w'] } }));
  assert.ok(!sameShape({ de: { a: 'x' } }, { de: { a: 'x', b: 'y' } }));
  assert.ok(!sameShape({ de: { a: 'x' } }, { de: { a: 1 } }));
});

test('Gesamturteil: Skripte, neue Dateien und ein Lauf ohne Änderung zählen nie als „nur Werte“', () => {
  const git = (names, patch = '') => args => (args.includes('--name-status') ? names : patch);
  assert.equal(reasonAgainst('b', git('M\tcss/popup.css\nM\tCLAUDE.md\n', diff('  color: #000;', '  color: #111;'))), '');
  assert.equal(reasonAgainst('b', git('M\tsw.js\nM\tcss/popup.css\n', diff("const VERSION = 'v1';", "const VERSION = 'v2';"))).split(':')[0], 'css/popup.css');
  assert.equal(reasonAgainst('b', git('M\tjs/map.js\n')), 'js/map.js');
  assert.match(reasonAgainst('b', git('A\tcss/neu.css\n')), /neu/);
  assert.match(reasonAgainst('b', git('M\tREADME.md\n')), /nichts/);
});
