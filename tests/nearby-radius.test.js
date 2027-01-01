// tests/nearby-radius.test.js — Nearby-Umkreis: Regler, Werte ohne „km“, Schrittlogik
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installI18n } from './_i18n.js';

const noop = () => {};
global.location = { hash: '', hostname: 'localhost', search: '' };
global.window = { innerWidth: 1024, location: global.location, matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }), addEventListener: noop, removeEventListener: noop };
global.document = { documentElement: { style: { setProperty: noop }, classList: { contains: () => false } }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, body: { appendChild: noop, classList: { contains: () => false } } };
global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
Object.defineProperty(global, 'navigator', { value: { languages: ['de-DE'], language: 'de-DE' }, writable: true });
global.L = { divIcon: o => o };

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
let setPillValue, radiusSliderHtml;
before(async () => {
  installI18n();
  ({ setPillValue, radiusSliderHtml } = await import('../js/nearby/nearby-radius.js'));
});

const RADII = [10, 15, 25, 40, 65];
const fakePill = () => {
  const classes = new Set(); const value = { textContent: '' };
  return { value, classes, dataset: {}, classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) }, querySelector: () => value };
};


test('setPillValue: zeigt Zahl und „km“', () => {
  const pill = fakePill();
  setPillValue(pill, RADII, 2);
  assert.equal(pill.value.textContent, '25 km');
});

test('Slider-HTML: keine Beschriftung davor, „km“ nur in der Pille, keine Pfeile', () => {
  const html = radiusSliderHtml(RADII, 65);
  assert.match(html, /aria-label="Umkreis \(km\)"/);
  assert.doesNotMatch(html, /label-prefix/);
  assert.deepEqual([...html.matchAll(/class="nearby-radius-label[^"]*"[^>]*>(\d+)</g)].map(m => m[1]), ['10', '15', '25', '40', '65']);
  assert.match(html, /nearby-radius-pill-value">65 km</);
  assert.doesNotMatch(html, /radius-step/);
});



test('Umkreis leer: der Ausschnitt richtet sich nach dem Kreis selbst, sonst nach Ursprung und Spaces darin', async () => {
  const { circleScope } = await import('../js/nearby/nearby-radius.js');
  globalThis.L = { latLng: () => ({ toBounds: () => ({ getSouth: () => 1, getWest: () => 2, getNorth: () => 3, getEast: () => 4 }) }) };
  const center = { lat: 51, lng: 7 };
  assert.deepEqual(circleScope(center, 5, []), [[1, 2], [3, 4]]);
  assert.deepEqual(circleScope(center, 5, [{ loc: { lat: 51.01, long: 7 } }, { loc: { lat: 52, long: 7 } }]), [[51, 7], [51.01, 7]]);
});
