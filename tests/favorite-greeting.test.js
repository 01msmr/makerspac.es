import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embedPanel } from './_overlay.js';
import { readFileSync } from 'node:fs';
import { formatIn, formatClock, isUnseen } from '../js/extras/favorite-greeting.js';
import { statusColorVar } from '../js/shared/colours.js';
import { dueSpaces } from '../js/data/push-due.js';
import { installI18n } from './_i18n.js';

installI18n();   // Texte kommen aus lang.json → greeting (appContext.i18n.get)

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('formatIn: Dauer bis zum Termin je Sprache', () => {
  assert.equal(formatIn(135, 'de'), 'in 2 h 15 min');
  assert.equal(formatIn(120, 'de'), 'in 2 h');
  assert.equal(formatIn(45, 'en'), 'in 45 min');
  assert.equal(formatIn(0, 'de'), 'jetzt');
  assert.equal(formatIn(30, 'fr'), 'dans 30 min');
  assert.equal(formatIn(30, 'xx'), 'in 30 min', 'Fallback en');
});

test('formatClock', () => {
  assert.equal(formatClock(19 * 60), '19:00');
  assert.equal(formatClock(7 * 60 + 5), '07:05');
});

test('isUnseen: Karte bis zum Schließen; geschlossen gilt je Space und Tag, ein neuer Favorit bringt sie zurück', () => {
  const a = { id: 1, date: '2026-12-02' }, b = { id: 2, date: '2026-12-02' };
  assert.equal(isUnseen([a], {}), true);
  assert.equal(isUnseen([a], { 1: '2026-12-02' }), false);
  assert.equal(isUnseen([a], { 1: '2026-11-25' }), true, 'letzte Woche geschlossen');
  assert.equal(isUnseen([a, b], { 1: '2026-12-02' }), true, 'zweiter Favorit kommt dazu');
  assert.equal(isUnseen([], {}), false);
});

test('dueSpaces: ignoreQuiet zeigt auch nachts, Standard (Push) bleibt stumm', () => {
  // Mittwoch 06:30 Berlin (= 05:30 UTC im Winter); Termin 08:00
  const spaces = new Map([[1, { ID: 1, name: 'A', loc: { country: 'Germany' }, weekly: { weekday: 3, time: 800 } }]]);
  const now = new Date('2026-12-02T05:30:00Z');
  assert.equal(dueSpaces([1], spaces, {}, now).length, 0);
  assert.equal(dueSpaces([1], spaces, {}, now, { ignoreQuiet: true }).length, 1);
});

test('Wiring: lazy aus map.js, im SW-Precache, NICHT in modulepreload; Server importiert dieselbe Regel', () => {
  assert.match(read('js/map.js'), /import\('\.\/extras\/favorite-greeting\.js'\)/);
  const sw = read('sw.js');
  assert.match(sw, /'\/js\/extras\/favorite-greeting\.js'/);
  assert.match(sw, /'\/js\/data\/push-due\.js'/);
  assert.ok(!/favorite-greeting\.js/.test(read('index.html')), 'lazy: nicht in modulepreload');
  assert.match(read('tools/lib/push-due.js'), /export \* from '\.\.\/\.\.\/js\/data\/push-due\.js'/);
});

test('Nearby-Popover: nie z-weise unter/über der Suchspalte — links daneben oder komplett darunter (y); Ziehen: tests/browser/nearby.test.js', async () => {
  const search = { left: 900, right: 1200, bottom: 500, width: 300 };
  const old = { window: globalThis.window, document: globalThis.document };
  const at = (innerWidth, rect) => {
    globalThis.window = { ...old.window, innerWidth, innerHeight: 800 };
    globalThis.document = { ...old.document, querySelector: () => ({ getBoundingClientRect: () => rect }) };
  };
  globalThis.window ??= {}; globalThis.document ??= {};
  try {
    at(1280, search);
    const { placeClear } = await import('../js/nearby/nearby-popover.js');
    assert.deepEqual(placeClear(100, 100, 320, 300), { left: 100, top: 100 }, 'frei: bleibt, wo es soll');
    assert.deepEqual(placeClear(800, 100, 320, 250), { left: 572, top: 100 }, 'sonst links daneben');
    assert.deepEqual(placeClear(850, 520, 320, 250), { left: 850, top: 520 }, 'komplett darunter ist erlaubt');
    assert.deepEqual(placeClear(2000, 2000, 320, 250), { left: 952, top: 542 }, 'nie aus dem Fenster');
    at(500, { left: 150, right: 450, bottom: 300, width: 300 });
    assert.deepEqual(placeClear(100, 50, 320, 250), { left: 100, top: 308 }, 'kein Platz links: darunter');
  } finally { Object.assign(globalThis, old); }
});

test('Embed-Reiter: die Live-Vorschau „b) mit Minikarte“ zeigt die Minikarte (&minimap), die Vorschau „a) ohne“ nicht; embed.css bleibt unverändert', () => {
  const o = embedPanel();
  assert.match(o, /<iframe src="embed\.html\?id=1&friends=2,45,67&noscroll=1&minimap&lang=[a-z]{2}"/);
  assert.match(o, /<iframe src="embed\.html\?id=1&friends=73,187,45,67&noscroll=1&lang=[a-z]{2}" /);
  assert.match(read('css/embed.css'), /@media \(max-height: 600px\) \{\s*#minimap-container \{\s*display: none !important;/, 'echtes Embed: Verhalten wie bisher');
});

test('Karten: Statusfarbe wie in der Liste (offen / geschlossen / unbekannt mit SpaceAPI / sonst Standard)', () => {
  assert.equal(statusColorVar({ isOpen: true }), 'var(--space-open)');
  assert.equal(statusColorVar({ isOpen: false }), 'var(--space-closed)');
  assert.equal(statusColorVar({ isOpen: null, spaceapi: { endpoint: 'https://x' } }), 'var(--space-unknown)');
  assert.equal(statusColorVar({}), 'var(--space-hover)');
  assert.equal(statusColorVar(undefined), 'var(--space-hover)');
});
