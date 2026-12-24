// tests/list-grid.test.js — Listen-Raster (Handy/Tablet): Maße im CSS (result-list.css) = gridSpec() in layout-mode.js (Blättern rechnet damit)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gridSpec } from '../js/shared/layout-mode.js';

const css = readFileSync(new URL('../css/result-list.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const LAYOUTS = [
  ['Handy', { tablet: false, landscape: false }, 'grid-template-columns: 1fr 1fr'],
  ['Tablet hochkant', { tablet: true, landscape: false }, 'grid-template-columns: repeat(4, 1fr)'],
  ['Tablet quer', { tablet: true, landscape: true }, 'grid-template-columns: repeat(6, 1fr)'],
];

for (const [name, mode, columns] of LAYOUTS) {
  test(`${name}: Spalten, Höhe und Seitenanfang stimmen mit gridSpec überein`, () => {
    const { cols, rowsPerPage, pageHeight } = gridSpec(mode);
    const at = css.indexOf(columns);
    assert.ok(at > 0, columns);
    const rule = css.slice(at, css.indexOf('}', at));
    assert.match(rule, new RegExp(`min-height: ${pageHeight}px;\\s*max-height: ${pageHeight}px`));
    assert.ok(css.includes(`:nth-child(${cols * rowsPerPage}n+1 of .listing-item) { scroll-snap-align: start`), 'Seitenanfang');
    assert.ok(css.includes(`:nth-child(${cols}n of .listing-item, .mf-ghost-item) { border-right: none`), 'letzte Spalte');
  });
}
