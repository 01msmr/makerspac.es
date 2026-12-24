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
let NearbyHeader;
before(async () => { ({ NearbyHeader } = await import('../js/nearby-header.js')); });

const RADII = [10, 15, 25, 40, 65];
const fakePill = () => {
  const classes = new Set(); const value = { textContent: '' };
  return { value, classes, classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) }, querySelector: () => value };
};

test('_stepRadius: ein Schritt kleiner/größer, an den Enden ohne Wirkung (Pfeil-Buttons und ← → teilen die Logik)', () => {
  const calls = [];
  const self = { radii: RADII, currentRadius: 25, changeRadius: r => calls.push(r) };
  NearbyHeader.prototype._stepRadius.call(self, 1);  assert.deepEqual(calls.splice(0), [40]);
  NearbyHeader.prototype._stepRadius.call(self, -1); assert.deepEqual(calls.splice(0), [15]);
  self.currentRadius = 65; NearbyHeader.prototype._stepRadius.call(self, 1);  assert.deepEqual(calls.splice(0), [65], 'am Ende bleibt es beim größten Wert');
  self.currentRadius = 10; NearbyHeader.prototype._stepRadius.call(self, -1); assert.deepEqual(calls.splice(0), [10], 'am Anfang beim kleinsten');
});

test('_setPillValue: zeigt nur die Zahl; at-min / at-max an den Enden (Pfeil dort weg)', () => {
  const self = { radii: RADII };
  const pill = fakePill();
  NearbyHeader.prototype._setPillValue.call(self, pill, 10, 0);  assert.equal(pill.value.textContent, '10'); assert.ok(pill.classes.has('at-min') && !pill.classes.has('at-max'));
  NearbyHeader.prototype._setPillValue.call(self, pill, 25, 2);  assert.ok(!pill.classes.has('at-min') && !pill.classes.has('at-max'));
  NearbyHeader.prototype._setPillValue.call(self, pill, 65, 4);  assert.ok(!pill.classes.has('at-min') && pill.classes.has('at-max'));
});

test('Slider-HTML: „Umkreis (km)“, Werte ohne „km“, Pfeile ‹ › als Buttons in der Pille (ohne Tab-Stopp, mit aria-label), at-max am Ende', () => {
  const html = NearbyHeader.prototype.createSliderHTML.call({ radii: RADII, currentRadius: 65 });
  assert.match(html, /Umkreis \(km\)/);
  assert.ok(!/\bkm<|&thinsp;km| km/.test(html.replace('Umkreis (km)', '')), 'Werte und Pille ohne „km“');
  assert.deepEqual([...html.matchAll(/class="nearby-radius-label[^"]*"[^>]*>(\d+)</g)].map(m => m[1]), ['10', '15', '25', '40', '65']);
  assert.match(html, /nearby-radius-step-prev" tabindex="-1" aria-label="[^"]+">&lsaquo;</);
  assert.match(html, /nearby-radius-step-next" tabindex="-1" aria-label="[^"]+">&rsaquo;</);
  assert.match(html, /class="nearby-radius-pill at-max"/);
  assert.match(html, /nearby-radius-pill-value">65</);
  const first = NearbyHeader.prototype.createSliderHTML.call({ radii: RADII, currentRadius: 10 });
  assert.match(first, /class="nearby-radius-pill at-min"/);
});

test('Pfeile: Handler stoppen das Ziehen der Pille, Tastatur nutzt dieselbe Schrittfunktion; CSS: an den Enden display:none, beim Ziehen aus; 7 Sprachen', () => {
  const js = read('js/nearby-header.js'), css = read('css/nearby.css');
  assert.match(js, /nearby-radius-step'\)\.forEach\(btn => \{\s*btn\.addEventListener\('pointerdown', \(e\) => e\.stopPropagation\(\)\)/);
  assert.match(js, /this\._stepRadius\(e\.key === 'ArrowRight' \? 1 : -1\)/);
  assert.match(css, /\.nearby-radius-pill\.at-max \.nearby-radius-step-next \{ display: none; \}/);
  assert.match(css, /\.nearby-radius-pill\.dragging \.nearby-radius-step \{ opacity: 0; \}/);
  const n = JSON.parse(read('lang.json')).nearbySpaces;
  for (const k of ['radiusPrev', 'radiusNext']) for (const l of ['de', 'en', 'fr', 'it', 'nl', 'da', 'uk']) assert.ok(n[k]?.[l], `${k}.${l}`);
});

test('Verkleinern des Umkreises: fällt der markierte Space heraus, wird NICHTS anderes markiert; Liste zeigt alles (passt sie) oder scrollt zum letzten verbliebenen Eintrag', () => {
  const js = read('js/nearby-header.js');
  const a = js.indexOf('if (foundIndex !== -1) {');
  const branch = js.slice(a, js.indexOf('if (this.map) this.map.dragging.enable();', a));
  const [found, notFound] = branch.split('} else {');
  assert.match(found, /updateKeyboardSelection\(items\)/, 'gefundener Eintrag bleibt markiert');
  assert.ok(!/updateKeyboardSelection|keyboardIndex = items\.length/.test(notFound), 'im Verlustfall wird kein Ersatz markiert');
  assert.match(notFound, /keyboardIndex = -1;\s*this\.listingCore\.currentHoverItem = null;/);
  assert.match(notFound, /removeHoverEffects\(gone\)/);
  assert.match(notFound, /list\.scrollHeight <= list\.clientHeight \+ 1\) list\.scrollTop = 0;\s*else this\.listingCore\.scrollItemIntoContainer\(items\[items\.length - 1\]\)/);
});
