// tests/list-grid.test.js — Listen-Raster (Handy/Tablet): Maße im CSS (result-list.css) = gridSpec() in layout-mode.js (Blättern rechnet damit)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gridSpec } from '../js/shared/layout-mode.js';
import { gridLayout } from '../js/search/dropdown-pager.js';

const css = readFileSync(new URL('../css/result-list.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const LAYOUTS = [
  ['Handy', { tablet: false, landscape: false }, 'grid-template-columns: 1fr 1fr'],
  ['Tablet hochkant', { tablet: true, landscape: false }, 'grid-template-columns: repeat(3, 1fr)'],
  ['Tablet quer', { tablet: true, landscape: true }, 'grid-template-columns: repeat(4, 1fr)'],
];

for (const [name, mode, columns] of LAYOUTS) {
  test(`${name}: Spalten und Höhe stimmen mit gridSpec überein`, () => {
    const { pageHeight } = gridSpec(mode);
    const at = css.indexOf(columns);
    assert.ok(at > 0, columns);
    const rule = css.slice(at, css.indexOf('}', at));
    assert.match(rule, new RegExp(`min-height: ${pageHeight}px;\\s*max-height: ${pageHeight}px`));
  });
}

test('Raster mit Länderzeilen: Zeile davor wird aufgefüllt, Seitenanfänge zählen nach Zeilen', () => {
  // Land, 3 Einträge, Land, 1 Eintrag bei 2 Spalten × 3 Zeilen
  const cells = gridLayout([true, false, false, false, true, false], 2, 3);
  const has = (/** @type {string} */ name) => cells.flatMap((c, i) => c.classes.includes(name) ? [i] : []);
  assert.deepEqual(cells.map(c => c.index ?? `+${c.before}`), [0, 1, 2, 3, '+4', 4, 5, '+6']);
  assert.deepEqual(has('grid-page-start'), [0, 5], 'Zeile 0 und Zeile 3');
  assert.deepEqual(has('grid-col-end'), [0, 2, 4, 5, 7]);
  assert.deepEqual(has('grid-row-end'), [6, 7]);
  assert.deepEqual(has('grid-top-right'), [0]);
  assert.deepEqual(has('grid-bottom-left'), [6]);
});
