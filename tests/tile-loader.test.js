// tests/tile-loader.test.js
// Tests für tile-loader.js: detectTileMode() und loadMaplibreIfNeeded()
// Läuft mit: node --test tests/tile-loader.test.js

// ─── Browser-Stubs (vor allen Imports setzen) ─────────────────────────────

let appendedElements = [];
let webglContextFactory = (_type) => null;

const makeCanvas = () => ({
  getContext(type) { return webglContextFactory(type); }
});

global.document = {
  createElement(tag) {
    if (tag === 'canvas') return makeCanvas();
    const el = { tag, src: undefined, href: undefined, rel: undefined, onload: null, onerror: null };
    return el;
  },
  head: {
    appendChild(el) { appendedElements.push(el); }
  }
};

Object.defineProperty(global, 'navigator', {
  value: { userAgent: 'Mozilla/5.0', deviceMemory: undefined },
  writable: true
});

// ─── Modul-Imports ────────────────────────────────────────────────────────
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { detectTileMode, loadMaplibreIfNeeded } from '../js/map/tile-loader.js';

// ─── Hilfsfunktionen ─────────────────────────────────────────────────────

const ANY = 'Mozilla/5.0';

function setNavigator(ua, deviceMemory) {
  global.navigator = { userAgent: ua, deviceMemory };
}

function resetAll() {
  appendedElements = [];
  webglContextFactory = (_type) => null;
}

// ─── Tests: detectTileMode() ───────────────────────────────────────────────

test('1: wenig Arbeitsspeicher (deviceMemory 2) → raster', () => {
  setNavigator(ANY, 2);
  webglContextFactory = () => ({ getExtension: () => null });
  assert.equal(detectTileMode(), 'raster');
});

test('2: kein WebGL2 → raster, auch wenn WebGL 1 da ist (alte Handys, Raspberry Pi)', () => {
  setNavigator(ANY, undefined);
  webglContextFactory = () => null;
  assert.equal(detectTileMode(), 'raster');
  webglContextFactory = type => (type === 'webgl' ? {} : null);
  assert.equal(detectTileMode(), 'raster');
});

test('3: WebGL2 → vector, und der Prüf-Kontext wird sofort freigegeben (Wächter: Handy wurde heiß)', () => {
  setNavigator(ANY, undefined);
  let released = false;
  webglContextFactory = type => (type === 'webgl2' ? { getExtension: name => (name === 'WEBGL_lose_context' ? { loseContext() { released = true; } } : null) } : null);
  assert.equal(detectTileMode(), 'vector');
  assert.ok(released);
});

test('4: keine Sonderregel für einzelne Browser: nirgends wird die Browser-Kennung abgefragt', () => {
  const root = new URL('../js/', import.meta.url);
  for (const f of readdirSync(root, { recursive: true }).filter(f => f.endsWith('.js'))) {
    assert.doesNotMatch(readFileSync(new URL(f, root), 'utf8'), /navigator\.(userAgent|platform|vendor|standalone)|userAgentData/, f);
  }
});

// ─── Tests: loadMaplibreIfNeeded() ────────────────────────────────────────

test('7: raster mode → keine document.head.appendChild-Aufrufe', async () => {
  resetAll();
  setNavigator('Mozilla/5.0 (Linux; Android 10; SM-G960F)', 2); // deviceMemory 2 → raster
  webglContextFactory = (_type) => null;

  await loadMaplibreIfNeeded('raster');
  assert.equal(appendedElements.length, 0, 'im raster-Modus darf kein Element angehängt werden');
});

test('8: vector mode → lädt JS sequenziell + CSS, Promise wartet auf alle onload', async () => {
  resetAll();
  setNavigator('Mozilla/5.0 (Linux; Android 10; SM-G960F)', undefined);
  webglContextFactory = (type) => {
    if (type === 'webgl2') return {}; // WebGL2 vorhanden → vector
    return null;
  };

  const loadPromise = loadMaplibreIfNeeded('vector');

  // CSS-Link und erstes JS-Script müssen sofort angehängt sein (parallel gestartet)
  assert.ok(appendedElements.length >= 2, 'CSS und erstes JS müssen sofort angehängt sein');

  const jsEl1 = appendedElements.find(el => el.src === '/libs/maplibre-gl/maplibre-gl.js');
  const cssEl = appendedElements.find(el => el.href === '/libs/maplibre-gl/maplibre-gl.css');
  assert.ok(jsEl1, 'maplibre-gl.js muss angehängt sein');
  assert.ok(cssEl, 'maplibre-gl.css muss angehängt sein');
  assert.equal(cssEl.rel, 'stylesheet', 'CSS-Link muss rel=stylesheet haben');

  // zweites JS-Script noch NICHT angehängt (sequenziell nach erstem onload)
  const hasSecondJS = appendedElements.some(el => el.src === '/libs/maplibre-leaflet/leaflet-maplibre-gl.js');
  assert.equal(hasSecondJS, false, 'leaflet-maplibre-gl.js darf noch nicht angehängt sein');

  // Erstes JS loaded → zweites JS wird in nächstem Microtask angehängt
  jsEl1.onload();
  await Promise.resolve();

  const jsEl2 = appendedElements.find(el => el.src === '/libs/maplibre-leaflet/leaflet-maplibre-gl.js');
  assert.ok(jsEl2, 'leaflet-maplibre-gl.js muss nach erstem onload angehängt sein');

  // Gesamt-Promise noch nicht resolved
  let resolved = false;
  loadPromise.then(() => { resolved = true; });
  await Promise.resolve();
  assert.equal(resolved, false, 'Promise darf nicht resolved sein, bevor alle onloads gefeuert haben');

  // Restliche onloads abfeuern
  jsEl2.onload();
  if (cssEl.onload) cssEl.onload();

  await loadPromise;
  assert.equal(resolved, true, 'Promise muss nach allen onloads resolved sein');
});

test('9: zweiter vector-Aufruf liefert dasselbe Promise und hängt nichts erneut an', async () => {
  // Test 8 hat das Laden bereits gestartet und abgeschlossen (frühes Anstoßen aus index.html,
  // erneuter Aufruf aus map.js init() darf keine Scripts doppelt injizieren).
  const before = appendedElements.length;
  const p1 = loadMaplibreIfNeeded('vector');
  const p2 = loadMaplibreIfNeeded('vector');
  assert.equal(p1, p2, 'gleiches Promise für wiederholte Aufrufe');
  assert.equal(appendedElements.length, before, 'keine zusätzlichen Elemente');
  await p1;
});
