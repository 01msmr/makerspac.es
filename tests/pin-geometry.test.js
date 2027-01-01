// tests/pin-geometry.test.js — Pin-Symbol (1-px-Außenrand) und Popup-Pfeil
// Läuft mit: node --test tests/pin-geometry.test.js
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

let createLeafletIcon, AppConfig, cfg;
before(async () => { const m = await import('../js/shared/config.js'); cfg = m; createLeafletIcon = m.createLeafletIcon; AppConfig = m.default; });
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('1c: Popup-Pfeil im Stamm hergeleitet: Spitze fällt auf den Anker, Anker = Oberkante des GROSSEN Pins, gespiegelt = Spitze des großen Pins', () => {
  const { POPUP_GEOMETRY, POPUP_OFFSET, PIN_GEOMETRY, PIN_BIG_SCALE, popupAnchorY, popupFlipGap } = cfg;
  const vertex = POPUP_GEOMETRY.TIP_MARGIN_TOP + POPUP_GEOMETRY.TIP_BOX / 2 * (1 + Math.SQRT2);
  assert.ok(Math.abs(vertex - 12.935) < 0.001);
  assert.deepEqual([...POPUP_OFFSET], [0, 8]);
  const rest = POPUP_OFFSET[1] - POPUP_GEOMETRY.MARGIN_BOTTOM + POPUP_GEOMETRY.TIP_CONTAINER_MARGIN_TOP + vertex;
  assert.ok(Math.abs(rest) < 0.1, `Spitze − Anker = ${rest}`);
  // großer Pin: Skalierung um die Spitze → Oberkante = Spitze − (Spitze − Pfadoben) × 1,4 − Kontur × 1,4 = −16,3 (ab SVG-Oberkante)
  assert.equal(PIN_BIG_SCALE, 1.4);
  const bigTop = PIN_GEOMETRY.TIP_Y - (PIN_GEOMETRY.TIP_Y - PIN_GEOMETRY.TOP_Y) * PIN_BIG_SCALE - PIN_GEOMETRY.OUTLINE * PIN_BIG_SCALE;
  assert.ok(Math.abs(bigTop + 16.3) < 0.001);
  assert.deepEqual(createLeafletIcon('#000').popupAnchor, [0, -57]);        // −(41 + 16,3) = −57,3
  for (const sc of [1, 1.2, 1.5, 2]) {
    const pa = createLeafletIcon('#000', sc).popupAnchor;
    assert.equal(pa[0], 0, `x bei scale ${sc}`);
    assert.equal(pa[1], popupAnchorY(sc));
  }
  // Gespiegelt: 20 (margin-top) − 6,065 (Spitze unter der Popup-Oberkante) + 0,1 × scale (großer Pin ragt unter den Marker-Punkt)
  assert.ok(Math.abs(popupFlipGap(1) - 14.035) < 0.001);
  assert.ok(Math.abs(popupFlipGap(1.5) - 14.085) < 0.001);
  assert.match(read('js/map/marker-manager.js'), /POPUP_OPTIONS = \{[^}]*closeButton: false, offset: POPUP_OFFSET \};/);
  assert.match(read('js/embed.js'), /closeButton: false, offset: POPUP_OFFSET \}\);/);
  assert.match(read('js/map/popup-place.js'), /const FLIP_GAP = popupFlipGap\(pinHeight \/ 41\);/);
  assert.match(read('js/map/popup-place.js'), /flipDy = markerScreenY - popupRect\.top \+ FLIP_GAP;/);
});
