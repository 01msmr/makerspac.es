// tests/listing-core.test.js
// initTooltipDirection(): Richtung der Badge-Tooltips erst beim Überfahren bestimmen, ein Listener je Container
// Läuft mit: node --test tests/listing-core.test.js

global.window = { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, location: { hash: '' } };
global.document = { documentElement: { style: { setProperty() {}, getPropertyValue: () => '' }, getAttribute: () => null }, addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
global.location = { hash: '', search: '', hostname: 'localhost' };
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
Object.defineProperty(global, 'navigator', { value: { language: 'de-DE', languages: ['de-DE'] }, writable: true });

import { test } from 'node:test';
import assert from 'node:assert/strict';
const { ListingCore } = await import('../js/search/listing-core.js'); // erst nach den Browser-Stubs (Imports greifen auf document zu)

/** Container (0–100 px) mit gemerktem pointerover-Listener */
function setup() {
  const listeners = [];
  const container = { getBoundingClientRect: () => ({ top: 0, height: 100 }), addEventListener: (type, fn) => listeners.push([type, fn]) };
  const lc = Object.create(ListingCore.prototype);
  const badge = top => ({ attrs: {}, matches: () => false, getBoundingClientRect: () => ({ top }), setAttribute(k, v) { this.attrs[k] = v; } });
  return { container, listeners, lc, badge, over: el => listeners[0][1]({ target: { closest: () => el } }) };
}

test('1: Badge in der unteren Hälfte klappt nach oben, in der oberen nach unten', () => {
  const { container, lc, badge, over } = setup();
  lc.initTooltipDirection(container);
  for (const [top, want] of [[10, 'bottom-left'], [49, 'bottom-left'], [51, 'top-left'], [90, 'top-left']]) {
    const b = badge(top); over(b);
    assert.equal(b.attrs['data-microtip-position'], want, `bei ${top}`);
  }
  over(null);   // neben den Badges: nichts tun
});

test('2: jeder Neuaufbau der Liste ruft es auf → es bleibt genau EIN Listener, keiner auf scroll', () => {
  const { container, listeners, lc } = setup();
  for (let i = 0; i < 5; i++) lc.initTooltipDirection(container);
  assert.deepEqual(listeners.map(l => l[0]), ['pointerover']);
});
