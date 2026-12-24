// tests/tile-mode.test.js — Kachel-Modus: langsame Verbindung / Datensparmodus → Raster; ?tiles= erzwingt einen Modus
import { test } from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130', connection: undefined }, writable: true, configurable: true });
globalThis.location = { search: '' };
const canvas = { getContext: () => ({ getExtension: () => null }) };
globalThis.document = { createElement: () => canvas };

const { isSlowConnection, detectTileMode } = await import('../js/map/tile-loader.js');

test('1: isSlowConnection: ohne API false; saveData oder 3g/2g/slow-2g true; 4g false', () => {
  assert.equal(isSlowConnection(undefined), false);
  assert.equal(isSlowConnection({ effectiveType: '4g' }), false);
  assert.equal(isSlowConnection({ effectiveType: '3g' }), true);
  assert.equal(isSlowConnection({ effectiveType: '2g' }), true);
  assert.equal(isSlowConnection({ effectiveType: 'slow-2g' }), true);
  assert.equal(isSlowConnection({ effectiveType: '4g', saveData: true }), true);
});

test('2: detectTileMode: schnelles Netz + WebGL → vector; langsam/Datensparmodus → raster (ohne WebGL-Prüfung)', () => {
  navigator.connection = { effectiveType: '4g' };
  assert.equal(detectTileMode(), 'vector');
  navigator.connection = { effectiveType: '3g' };
  let glAsked = false;
  document.createElement = () => ({ getContext: () => { glAsked = true; return {}; } });
  assert.equal(detectTileMode(), 'raster');
  assert.equal(glAsked, false, 'bei langsamer Verbindung kein WebGL-Kontext nötig');
  navigator.connection = { saveData: true, effectiveType: '4g' };
  assert.equal(detectTileMode(), 'raster');
  navigator.connection = undefined;
});

test('3: ?tiles=raster|vector erzwingt den Modus; andere Werte werden ignoriert', () => {
  navigator.connection = { effectiveType: '2g' };
  location.search = '?tiles=vector';
  assert.equal(detectTileMode(), 'vector');
  navigator.connection = { effectiveType: '4g' };
  location.search = '?tiles=raster';
  assert.equal(detectTileMode(), 'raster');
  location.search = '?tiles=foo';
  document.createElement = () => canvas;
  assert.equal(detectTileMode(), 'vector');
});
