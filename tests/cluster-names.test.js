// tests/cluster-names.test.js — Kegel zwischen Gruppen-Kreis und Namensliste: läuft ohne Knick aus dem Kreis und in die Kante der Liste
import { test } from 'node:test';
import assert from 'node:assert/strict';

global.location = { hash: '', hostname: 'localhost', search: '' };
global.window = { innerWidth: 1024, location: global.location, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };
global.document = { documentElement: { style: { setProperty() {} }, classList: { contains: () => false } }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
global.localStorage = { getItem: () => null, setItem() {} };
const { conePath } = await import('../js/map/cluster-names.js');

const RADIUS = 14, HEIGHT = 160;
/** Kegel als Zahlen, ohne den Zeichenrand (80 px) @param {string} path */
function parse(path) {
  const points = part => part.trim().split(' ').map(n => Number(n) - 80);
  const [, start, top, , bottom] = path.match(/^path\("M (.+?) Q (.+?) L (.+?) Q (.+?) L .+Z"\)$/);
  return { top: [points(start), points(top).slice(0, 2), points(top).slice(2)], bottom: [points(bottom).slice(2), points(bottom).slice(0, 2)] };
}
const angleOf = ([ax, ay], [bx, by]) => Math.atan2(Math.abs(by - ay), Math.abs(bx - ax)) * 180 / Math.PI;

test('Kegel verlässt den Kreis als Tangente mit 15°, oben wie unten, rechts wie links, und endet senkrecht vor der runden Ecke', () => {
  for (const { x, edge } of [{ x: -54, edge: 0 }, { x: 254, edge: 200 }]) {
    const { top: [start, bend, end], bottom: [bottomStart, bottomBend] } = parse(conePath({ x, y: 80 }, RADIUS, edge, HEIGHT));
    assert.ok(Math.abs(angleOf(start, bend) - 15) < 0.3 && Math.abs(angleOf(bottomStart, bottomBend) - 15) < 0.3);
    assert.ok(start[1] > bend[1] && bottomStart[1] < bottomBend[1], 'öffnet sich zur Liste');
    assert.ok(Math.abs(Math.hypot(start[0] - x, start[1] - 80) - RADIUS) < 0.1, 'beginnt auf dem Kreis');
    assert.ok(Math.abs((start[0] - x) * (bend[0] - start[0]) + (start[1] - 80) * (bend[1] - start[1])) < 5, 'Tangente: rechtwinklig zum Radius');
    assert.deepEqual([bend[0], ...end], [edge, edge, 12], 'senkrecht in die Kante, bis zur Ecke');
  }
});

test('kurze Liste (zwei Namen): kleinerer Winkel, der Kegel bleibt zwischen den runden Ecken', () => {
  const { top: [start, bend], bottom: [, bottomBend] } = parse(conePath({ x: -54, y: 27 }, RADIUS, 0, 54));
  assert.ok(angleOf(start, bend) < 15);
  assert.ok(bend[1] >= 11.9 && bottomBend[1] <= 42.1);
});
