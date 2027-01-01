// tests/map-flights.test.js — Wächter: EINE Zeitregel für Kartenfahrten (erst zeichnen, dann fahren; ZoomManager._whenPainted).
// Eine neue Fahrt geht über den ZoomManager, nicht über ein eigenes flyTo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

/** Erlaubte direkte Flüge: im ZoomManager (fly, flyExact) und ein einzelner Pin (Klick auf einen Eintrag, ohne Listenaufbau) */
const ALLOWED = { 'map/zoom-manager.js': 2, 'search/search-header.js': 2 };

const files = readdirSync('js', { recursive: true }).filter(f => f.endsWith('.js'));

test('flyTo nur an den bekannten Stellen', () => {
  const found = {};
  for (const file of files) {
    const count = readFileSync(`js/${file}`, 'utf8').match(/\.flyTo(Bounds)?\(/g)?.length;
    if (count) found[file] = count;
  }
  assert.deepEqual(found, ALLOWED, 'neue Fahrt? über ZoomManager (flyToArea/setupAutoZoom), sonst wartet sie nicht aufs Zeichnen');
});

test('die Fahrten des ZoomManagers warten auf das Zeichnen', () => {
  const source = readFileSync('js/map/zoom-manager.js', 'utf8');
  assert.match(source, /\n  fly\(target, duration\) \{[^}]*?this\._whenPainted\(/s);
  assert.match(source, /flyToArea\([^)]*\) \{[\s\S]{0,200}?this\.fly\(/s);
  assert.match(source, /this\._whenPainted\([\s\S]*?executeThreeFrameZoom\(markersToZoom\)/);
});

// Neugruppieren unterwegs: EINE Stelle für jede Bewegung, sonst springen die Kreise auf einem Weg erst am Ende um
test('Kreise gruppieren nur an einer Stelle neu: map-clusters.js am „zoom“ der Karte', () => {
  const dir = new URL('../js/map/', import.meta.url);
  const calls = readdirSync(dir).filter(f => f.endsWith('.js') && readFileSync(new URL(f, dir), 'utf8').includes('_zoomEnd()'));
  assert.deepEqual(calls, ['map-clusters.js']);
  assert.match(readFileSync(new URL('map-clusters.js', dir), 'utf8'), /map\.on\('zoom', [^\n]*_zoomEnd\(\)/);
});
