// tests/map-label.test.js — Kegel zwischen Gruppen-Kreis und Namensliste: Seiten berühren Kreis und runde Ecken als Tangente
import { test } from 'node:test';
import assert from 'node:assert/strict';

global.location = { hash: '', hostname: 'localhost', search: '' };
global.window = { innerWidth: 1024, location: global.location, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };
global.document = { documentElement: { style: { setProperty() {} }, classList: { contains: () => false } }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
global.localStorage = { getItem: () => null, setItem() {} };
const { conePolygon } = await import('../js/map/map-label.js');

const points = polygon => [...polygon.matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g)].map(m => [m[1] - 60, m[2] - 60]);
const lineDistance = ([px, py], [ax, ay], [bx, by]) => Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / Math.hypot(bx - ax, by - ay);

test('beide Seiten sind Tangenten an Kreis (Radius 14) und Ecken (Radius 8), auch bei verschobener Liste und Liste unter dem Kreis', () => {
  const box = { width: 200, height: 100 };
  for (const x of [100, 30, 170]) for (const above of [true, false]) {
    const all = points(conePolygon(box, x, 14, above)), y = above ? 134 : -34, corner = above ? 92 : 8;
    const [right, left] = [[all.at(-1), all[0], [192, corner]], [all[33], all[34], [8, corner]]];
    for (const [circlePoint, cornerPoint, cornerCenter] of [right, left]) {
      assert.ok(Math.abs(lineDistance([x, y], circlePoint, cornerPoint) - 14) < 0.2, `Kreis x=${x} oben=${above}`);
      assert.ok(Math.abs(lineDistance(cornerCenter, circlePoint, cornerPoint) - 8) < 0.2, `Ecke x=${x} oben=${above}`);
    }
  }
});
