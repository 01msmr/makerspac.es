// tests/cluster-names.test.js — Kegel zwischen Gruppen-Kreis und Namensliste: läuft ohne Knick aus dem Kreis und in die Kante der Liste
import { test } from 'node:test';
import assert from 'node:assert/strict';

global.location = { hash: '', hostname: 'localhost', search: '' };
global.window = { innerWidth: 1024, location: global.location, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };
global.document = { documentElement: { style: { setProperty() {} }, classList: { contains: () => false } }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
global.localStorage = { getItem: () => null, setItem() {} };
const { conePath } = await import('../js/map/cluster-names.js');

/** Punkte des Pfads ohne den Zeichenrand (80 px): Start, je Kurve Stützpunkt + Ende … */
const points = path => [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)(?= [A-Z]| -?[\d.]+ -?[\d.]+|")/g)].map(m => [m[1] - 80, m[2] - 80]);

test('Kegel beginnt oben/unten am Kreis waagerecht und endet senkrecht in der Listenkante vor den runden Ecken; rechts wie links', () => {
  for (const { x, edge } of [{ x: -54, edge: 0 }, { x: 254, edge: 200 }]) {
    const path = conePath({ x, y: 80 }, 14, edge, 160), [start, control, end] = points(path);
    assert.deepEqual(start, [x, 66]);
    assert.equal(control[1], start[1], 'waagerecht aus dem Kreis');
    assert.deepEqual([control[0], ...end], [edge, edge, 8], 'senkrecht in die Kante, bis zur Ecke');
    assert.match(path, new RegExp(`A 12 12 0 0 ${edge > x ? 0 : 1} `), 'Kreis ausgespart');
  }
});
