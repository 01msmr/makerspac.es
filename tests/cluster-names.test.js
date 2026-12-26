// tests/cluster-names.test.js — Kegel zwischen Gruppen-Kreis und Namensliste: läuft ohne Knick aus dem Kreis und in die Kante der Liste
import { test } from 'node:test';
import assert from 'node:assert/strict';

global.location = { hash: '', hostname: 'localhost', search: '' };
global.window = { innerWidth: 1024, location: global.location, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };
global.document = { documentElement: { style: { setProperty() {} }, classList: { contains: () => false } }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
global.localStorage = { getItem: () => null, setItem() {} };
const { conePath, clearShift } = await import('../js/map/cluster-names.js');

const RADIUS = 14, CORNER = 12;
const close = (a, b, what, tolerance = 0.1) => assert.ok(Math.abs(a - b) < tolerance, `${what}: ${a} statt ${b}`);

/** Obere Flanke ohne den Zeichenrand (80 px): Anfang, die beiden Griffe, Ende @param {string} path */
function flank(path) {
  const n = path.match(/^path\("M (\S+ \S+) C ([^A-Z]+)/).slice(1).join(' ').trim().split(' ').map(v => Number(v) - 80);
  return { start: n.slice(0, 2), near: n.slice(2, 4), far: n.slice(4, 6), end: n.slice(6, 8) };
}
const minus = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], unit = a => a.map(v => v / Math.hypot(...a));

test('jede Listenhöhe (2 bis 12 Namen, auch verschoben), rechts wie links: Die Flanke verlässt den Kreis als Tangente und berührt die runde Ecke ohne Knick', () => {
  for (const [height, y] of [[60, 30], [84, 42], [84, 30], [108, 54], [132, 66], [180, 90], [300, 150]]) {
    for (const { x, edge, dir } of [{ x: -54, edge: 0, dir: 1 }, { x: 254, edge: 200, dir: -1 }]) {
      const { start, near, far, end } = flank(conePath({ x, y }, RADIUS, 200, height)), corner = [edge + dir * CORNER, CORNER];
      const out = minus(start, [x, y]), off = minus(end, corner);
      close(Math.hypot(...out), RADIUS, 'beginnt auf dem Kreis');
      close(Math.hypot(...off), CORNER, 'endet auf der runden Ecke');
      assert.ok(off[0] * dir < 0.01 && off[1] < 0.01, 'auf dem Viertel, das zum Kreis zeigt');
      close(dot(unit(out), unit(minus(near, start))), 0, 'Tangente am Kreis', 0.01);
      close(dot(unit(off), unit(minus(end, far))), 0, 'Tangente an der Ecke', 0.01);
    }
  }
});

test('hohe Listen: Die Flanke läuft senkrecht in die Kante, bis zum Beginn der runden Ecke', () => {
  const { far, end } = flank(conePath({ x: -54, y: 150 }, RADIUS, 200, 300));
  assert.deepEqual([far[0], ...end], [0, 0, CORNER]);
});

test('Kegel und Rand der Liste sind ein Stück: außen im Drehsinn des Kegels, innen dagegen — sonst ein Loch an der Naht oder eine zugemalte Liste', () => {
  for (const [x, outer] of [[-54, 1], [254, 0]]) {
    const path = conePath({ x, y: 150 }, RADIUS, 200, 300);
    assert.deepEqual([...path.matchAll(/a (\d+) \1 0 0 ([01])/g)].map(m => [Number(m[1]), Number(m[2])]), [...Array(4).fill([12, outer]), ...Array(4).fill([9, 1 - outer])]);
  }
});

test('Liste weicht einem Fenster nach oben oder unten aus, so weit der Kegel reicht', () => {
  const box = { left: 100, top: 100, width: 200, height: 300 }, block = { left: 250, right: 500, top: 350, bottom: 600 };
  assert.equal(clearShift(box, undefined, 0, 100), 0, 'kein Fenster: bleibt');
  assert.equal(clearShift({ ...box, left: 20 }, { ...block, left: 300 }, 0, 100), 0, 'daneben: bleibt');
  assert.equal(clearShift(box, block, 0, 100), -58, 'so weit nach oben, dass 8 px Luft bleiben');
  assert.equal(clearShift(box, block, 0, 40), null, 'mehr, als der Kegel erlaubt: diese Seite ist verstellt');
});

test('Titel: oben ist der Rand so viel breiter, die helle Fläche beginnt darunter', () => {
  const inner = path => path.split(' Z ').at(-1);
  const start = path => Number(inner(path).match(/^M [\d.]+ ([\d.]+)/)[1]);
  assert.equal(start(conePath({ x: -54, y: 150 }, RADIUS, 200, 300, 24)) - start(conePath({ x: -54, y: 150 }, RADIUS, 200, 300)), 24);
});
