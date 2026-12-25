// tests/zoom-command.test.js — „/zoom“ im Suchfeld: Zoom-Anzeige + Pseudo-Suchbegriff-Chip (Desktop, Tablet, Phone)
// Läuft mit: node --test tests/zoom-command.test.js
import { appContext } from '../js/shared/app-context.js';
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const noop = () => {};
global.location = { hash: '', hostname: 'localhost', search: '' };
appContext.i18n = { t: k => `[${k}]` };
global.window = {
  innerWidth: 1024, location: global.location,
  matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
  addEventListener: noop, removeEventListener: noop,
};
global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
Object.defineProperty(global, 'navigator', { value: { languages: ['de-DE'], language: 'de-DE' }, writable: true });
global.document = {
  documentElement: { style: { setProperty: noop }, classList: { contains: () => false } },
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  addEventListener: noop, removeEventListener: noop, dispatchEvent: noop,
  body: { appendChild: noop, classList: { contains: () => false } },
};

let isZoomCommand, isZoomCommandPrefix, isSmoothCommand, isSmoothCommandPrefix, formatZoom;
before(async () => { ({ isZoomCommand, isZoomCommandPrefix, isSmoothCommand, isSmoothCommandPrefix, formatZoom } = await import('../js/map/zoom-manager.js')); });
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('„/smooth“: Befehl und Anfangsbuchstaben bleiben aus der Suche, anderes nicht', () => {
  for (const v of ['/smooth', ' /SMOOTH ']) assert.equal(isSmoothCommand(v), true, v);
  for (const v of ['/s', '/sm', '/smoot', '/smooth']) assert.equal(isSmoothCommandPrefix(v), true, v);
  for (const v of ['smooth', '/smoothx', '/st', '/zoom']) assert.equal(isSmoothCommandPrefix(v), false, v);
});

test('1: isZoomCommand — nur „/zoom“ (Groß-/Kleinschreibung und Leerzeichen egal)', () => {
  for (const v of ['/zoom', '/ZOOM', '  /zoom  ']) assert.equal(isZoomCommand(v), true, v);
  for (const v of ['zoom', '/zoomen', '/zoom 5', 'Berlin', '', null, undefined]) assert.equal(isZoomCommand(v), false, String(v));
});

test('1b: isZoomCommandPrefix — „/“ bis „/zoom“ (beim Tippen darf die Suche nicht anspringen)', () => {
  for (const v of ['/', '/z', '/zo', '/zoo', '/zoom', '/ZOO']) assert.equal(isZoomCommandPrefix(v), true, v);
  for (const v of ['', 'z', '/zx', '/zoomm', '/a', 'Berlin', null]) assert.equal(isZoomCommandPrefix(v), false, String(v));
});

test('2: formatZoom — ganze Stufen ohne, stufenloser Touch-Zoom mit einer Nachkommastelle', () => {
  assert.equal(formatZoom(14), '14');
  assert.equal(formatZoom(14.6), '14.6');
  assert.equal(formatZoom(13.04), '13');
  assert.equal(formatZoom(15.5), '15.5');
});

test('3: Suchfeld: /zoom schaltet die Anzeige um; Tippen und Absenden lassen Suche, Filter und Auto-Zoom unberührt', () => {
  const sh = read('js/search/search-header.js');
  assert.match(sh, /isZoomCommand\(value\)/);
  assert.match(sh, /toggleZoomIndicator\(\)/);
  const from = sh.indexOf('const value = this.searchBar.value;');
  const block = sh.slice(from, sh.indexOf('this.handleSearchInput();', from));
  assert.ok(!block.includes('clearSearch'), 'darf Pills/Filter nicht löschen (kein clearSearch)');
  assert.match(block, /if \(isZoomCommandPrefix\(value\)\) return;/);   // beim Tippen: keine Suche → kein Auto-Zoom
  assert.ok(!/isZoomCommand\(value\)\) \{[^}]*handleSearchInput/.test(block), 'nach dem Befehl keine neue Suche (sonst springt die Karte auf die Gesamtansicht)');
  assert.match(block, /isPhone\(\)\) appContext\.mobileFilterUI\?\.close\?\.\(\)/);   // Phone: Pane zu, damit die Karte sichtbar ist
});

test('5: Werkzeug-Pills sind keine Filter: eigene Map, kein onChange, überstehen clear()', () => {
  const sp = read('js/search/search-pills.js');
  assert.match(sp, /this\.toolPills = new Map\(\)/);
  const setTool = sp.slice(sp.indexOf('setToolPill('), sp.indexOf('updateToolPillText('));
  assert.ok(!setTool.includes('onChangeCallback'), 'setToolPill löst kein onChange aus');
  const from = sp.indexOf('  clear() {');
  const clear = sp.slice(from, sp.indexOf('\n  }\n', from));
  assert.ok(!clear.includes('toolPills'), 'clear() lässt Werkzeug-Pills stehen');
});
