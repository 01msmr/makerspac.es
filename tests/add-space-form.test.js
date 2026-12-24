// tests/add-space-form.test.js — Add-/Edit-Space: Suche (Name, Stadt, PLZ, ID), Stil ohne Vorauswahl, Zeilen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const loc = (ID, name, plz, city, country = 'Germany') => ({ ID, name, loc: { plz, city, country } });
const spaces = [loc(20, 'Lab Zwanzig', 80331, 'München'), loc(1, 'Fabulous St. Pauli', 20457, 'Hamburg'), loc(204, 'RO-LIP', 83024, 'Rosenheim'),
  loc(5, 'Eigenbaukombinat', 6112, 'Halle (Saale)'), loc(234, 'Metalab', 1010, 'Wien', 'Austria')];
// Browser-Stubs für config.js (zfill)
const noop = () => {};
globalThis.window = { locationById: new Map(spaces.map(s => [s.ID, s])), innerWidth: 1024, addEventListener: noop, matchMedia: () => ({ matches: false, addEventListener: noop }) };
globalThis.document = { documentElement: { style: { setProperty: noop } }, querySelector: () => null, addEventListener: noop };
const { searchSpaces } = await import('../js/add-space-form.js');
const ids = q => searchSpaces(q).map(s => s.ID);

test('Suche: Ziffern treffen ID und PLZ; genaue ID zuerst', () => {
  assert.deepEqual(ids('20457'), [1], 'volle PLZ');
  assert.deepEqual(ids('20'), [20, 204, 1], 'genaue ID, IDs, dann PLZ-Anfang');
  assert.deepEqual(ids('06112'), [5], 'deutsche PLZ mit führender Null (als Zahl gespeichert)');
  assert.deepEqual(ids('1010'), [234], 'österreichische PLZ bleibt vierstellig');
});

test('Suche: Wörter in Name, Stadt oder PLZ, auch gemischt; leer = alle nach Name', () => {
  assert.deepEqual(ids('20457 hamburg'), [1]);
  assert.deepEqual(ids('st. pauli'), [1]);
  assert.deepEqual(ids('wien'), [234]);
  assert.deepEqual(ids('hamburg wien'), []);
  assert.equal(ids('  ').length, spaces.length);
});

test('Stil: Pflichtfeld ohne Vorauswahl; ohne Auswahl wird ein neuer Space nicht abgeschickt', () => {
  const overlay = readFileSync(new URL('../js/embed-overlay.js', import.meta.url), 'utf8');
  assert.match(overlay, /<select name="style"[^>]*required><option value="" disabled selected hidden>/);
  assert.match(readFileSync(new URL('../js/add-space-form.js', import.meta.url), 'utf8'), /!selectedSpace && !style\.value/);
});
