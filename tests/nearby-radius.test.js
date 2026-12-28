// tests/nearby-radius.test.js — Nearby-Umkreis: Pfeile ‹ › neben dem aktiven Wert, „Umkreis (km)“, Werte ohne „km“, Schrittlogik
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const noop = () => {};
global.location = { hash: '', hostname: 'localhost', search: '' };
global.window = { innerWidth: 1024, location: global.location, matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }), addEventListener: noop, removeEventListener: noop };
global.document = { documentElement: { style: { setProperty: noop }, classList: { contains: () => false } }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, body: { appendChild: noop, classList: { contains: () => false } } };
global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
Object.defineProperty(global, 'navigator', { value: { languages: ['de-DE'], language: 'de-DE' }, writable: true });
global.L = { divIcon: o => o };

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let steppedRadius, setPillValue, radiusSliderHtml, NearbyPopover;
before(async () => {
  ({ steppedRadius, setPillValue, radiusSliderHtml } = await import('../js/nearby/nearby-radius.js'));
  ({ NearbyPopover } = await import('../js/nearby/nearby-popover.js'));
});

const RADII = [10, 15, 25, 40, 65];
const fakePill = () => {
  const classes = new Set(); const value = { textContent: '' };
  return { value, classes, dataset: {}, classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) }, querySelector: () => value };
};

test('steppedRadius: ein Schritt kleiner/größer, an den Enden ohne Wirkung (Pfeil-Buttons und ← → teilen die Logik)', () => {
  assert.equal(steppedRadius(RADII, 25, 1), 40);
  assert.equal(steppedRadius(RADII, 25, -1), 15);
  assert.equal(steppedRadius(RADII, 65, 1), 65, 'am Ende bleibt es beim größten Wert');
  assert.equal(steppedRadius(RADII, 10, -1), 10, 'am Anfang beim kleinsten');
});

test('setPillValue: zeigt nur die Zahl; at-min / at-max an den Enden (Pfeil dort weg)', () => {
  const pill = fakePill();
  setPillValue(pill, RADII, 0);  assert.equal(pill.value.textContent, '10'); assert.ok(pill.classes.has('at-min') && !pill.classes.has('at-max'));
  setPillValue(pill, RADII, 2);  assert.ok(!pill.classes.has('at-min') && !pill.classes.has('at-max'));
  setPillValue(pill, RADII, 4);  assert.ok(!pill.classes.has('at-min') && pill.classes.has('at-max'));
});

test('Slider-HTML: „Umkreis (km)“, Werte ohne „km“, Pfeile ‹ › als Buttons in der Pille (ohne Tab-Stopp, mit aria-label), at-max am Ende', () => {
  const html = radiusSliderHtml(RADII, 65);
  assert.match(html, /Umkreis \(km\)/);
  assert.ok(!/\bkm<|&thinsp;km| km/.test(html.replace('Umkreis (km)', '')), 'Werte und Pille ohne „km“');
  assert.deepEqual([...html.matchAll(/class="nearby-radius-label[^"]*"[^>]*>(\d+)</g)].map(m => m[1]), ['10', '15', '25', '40', '65']);
  assert.match(html, /nearby-radius-step-prev" tabindex="-1" aria-label="[^"]+">&lsaquo;</);
  assert.match(html, /nearby-radius-step-next" tabindex="-1" aria-label="[^"]+">&rsaquo;</);
  assert.match(html, /class="nearby-radius-pill at-max"/);
  assert.match(html, /nearby-radius-pill-value">65</);
  const first = radiusSliderHtml(RADII, 10);
  assert.match(first, /class="nearby-radius-pill at-min"/);
});

test('Pfeile: CSS: an den Enden display:none, beim Ziehen aus; 7 Sprachen', () => {
  const css = read('css/nearby.css');   // Verhalten von Pfeilen, Tasten und Ziehen: tests/browser/nearby.test.js
  assert.match(css, /\.nearby-radius-pill\.at-max \.nearby-radius-step-next \{ display: none; \}/);
  assert.match(css, /\.nearby-radius-pill\.dragging \.nearby-radius-step \{ opacity: 0; \}/);
  const n = JSON.parse(read('lang.json')).nearbySpaces;
  for (const k of ['radiusPrev', 'radiusNext']) for (const l of ['de', 'en', 'fr', 'it', 'nl', 'da', 'uk']) assert.ok(n[k]?.[l], `${k}.${l}`);
});

test('Verkleinern des Umkreises: fällt der markierte Space heraus, wird NICHTS anderes markiert; Liste zeigt alles (passt sie) oder scrollt zum letzten verbliebenen Eintrag', () => {
  const run = (ids, id, scrollHeight = 900) => {
    const calls = [], log = name => (...a) => calls.push([name, a[0]?.dataset?.locationId ?? null].filter(x => x !== null).join(':'));
    const items = ids.map(i => ({ dataset: { locationId: String(i) } }));
    const listingCore = { keyboardIndex: 5, currentHoverItem: {}, updateKeyboardSelection: log('markiert'), removeHoverEffects: log('aufgeräumt'), clearConnection() { this.currentHoverItem = null; }, scrollItemIntoContainer: log('scrollt') };
    const self = { items, listingCore, list: { scrollHeight, clientHeight: 210, scrollTop: 77 }, indexOf: x => ids.indexOf(x) };
    NearbyPopover.prototype.reselect.call(self, id);
    return { calls, index: listingCore.keyboardIndex, hover: listingCore.currentHoverItem, top: self.list.scrollTop };
  };
  const kept = run([1, 2, 3], 2);
  assert.deepEqual([kept.calls, kept.index], [['markiert'], 1], 'gefundener Eintrag bleibt markiert');
  const lost = run([1, 2, 3], 9);
  assert.deepEqual([lost.calls, lost.index, lost.hover], [['scrollt:3'], -1, null]);
  const fits = run([1, 2], 9, 140);
  assert.deepEqual([fits.calls, fits.index, fits.top], [[], -1, 0]);
});

test('Zoom erst ab zwei Größen-Stufen: 15 → 25 km nie, 15 → 40 und 25 → 65 km schon', async () => {
  const { mayZoom } = await import('../js/nearby/nearby-radius.js');
  for (const [from, to] of [[15, 25], [25, 15], [40, 65], [5, 10], [25, 25]]) assert.equal(mayZoom(from, to), false, `${from} → ${to}`);
  for (const [from, to] of [[15, 40], [25, 65], [65, 25], [5, 15]]) assert.equal(mayZoom(from, to), true, `${from} → ${to}`);
});

test('Geknäult: nur wenn sich Pins verdecken UND Heranfahren etwas brächte', async () => {
  const { knotted } = await import('../js/nearby/nearby-radius.js');
  const free = { x: 1000, y: 800 }, small = [{ x: 400, y: 300 }, { x: 550, y: 450 }], big = [{ x: 200, y: 100 }, { x: 600, y: 500 }];
  const tight = [{ x: 470, y: 370 }, { x: 480, y: 375 }], apart = [{ x: 420, y: 320 }, { x: 520, y: 420 }];
  assert.equal(knotted(small[0], small[1], free, tight), true);
  assert.equal(knotted(small[0], small[1], free, apart), false, 'nichts verdeckt');
  assert.equal(knotted(big[0], big[1], free, tight), false, 'Kreis füllt das Bild schon');
});
