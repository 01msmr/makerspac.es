// tests/cluster-names.test.js — Kegel zwischen Gruppen-Kreis und Namensliste: läuft ohne Knick aus dem Kreis und in die Kante der Liste
import { test } from 'node:test';
import assert from 'node:assert/strict';

global.location = { hash: '', hostname: 'localhost', search: '' };
global.window = { innerWidth: 1024, location: global.location, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };
global.document = { documentElement: { style: { setProperty() {} }, classList: { contains: () => false } }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
global.localStorage = { getItem: () => null, setItem() {} };
const { conePath } = await import('../js/map/cluster-names.js');

const RADIUS = 14, CORNER = 12;
const close = (a, b, what, tolerance = 0.1) => assert.ok(Math.abs(a - b) < tolerance, `${what}: ${a} statt ${b}`);

/** Obere Flanke, ohne den Zeichenrand (80 px): Anfang, Art (Q, A, L), Zahlen des Bogens, Ende @param {string} path */
function flank(path) {
  const point = (x, y) => [Number(x) - 80, Number(y) - 80];
  const [, sx, sy, kind, rest] = path.match(/^path\("M (\S+) (\S+) ([QAL]) ([^A-Z]+)/), numbers = rest.trim().split(' ').map(Number);
  return { start: point(sx, sy), kind, numbers, end: point(...numbers.slice(-2)) };
}
/** Winkel, mit dem die Flanke den Kreis verlässt: der Anfang liegt um denselben Winkel hinter dem Scheitel @param {number[]} start @param {{x: number, y: number}} center */
const angleAt = (start, { x, y }) => Math.atan2(Math.abs(start[0] - x), y - start[1]) * 180 / Math.PI;

test('hohe Liste: Die Flanke verlässt den Kreis mit 15° und läuft senkrecht in die Kante, bis zum Beginn der runden Ecke; rechts wie links', () => {
  for (const { x, edge } of [{ x: -54, edge: 0 }, { x: 254, edge: 200 }]) {
    const { start, kind, numbers, end } = flank(conePath({ x, y: 150 }, RADIUS, edge, 300));
    assert.equal(kind, 'Q');
    close(angleAt(start, { x, y: 150 }), 15, 'Winkel');
    close(Math.hypot(start[0] - x, start[1] - 150), RADIUS, 'beginnt auf dem Kreis');
    close((start[0] - x) * (numbers[0] - 80 - start[0]) + (start[1] - 150) * (numbers[1] - 80 - start[1]), 0, 'Tangente am Kreis', 1);
    assert.deepEqual([numbers[0] - 80, ...end], [edge, edge, CORNER]);
  }
});

test('kurze Listen (2 bis 7 Namen, auch verschoben): Die Flanke berührt Kreis und runde Ecke, ohne Knick an beiden Enden', () => {
  for (const [height, y] of [[60, 30], [84, 42], [84, 30], [108, 54], [132, 66], [180, 90]]) {
    for (const { x, edge, dir } of [{ x: -54, edge: 0, dir: 1 }, { x: 254, edge: 200, dir: -1 }]) {
      const { start, kind, numbers, end } = flank(conePath({ x, y }, RADIUS, edge, height)), corner = [edge + dir * CORNER, CORNER];
      close(Math.hypot(start[0] - x, start[1] - y), RADIUS, 'beginnt auf dem Kreis');
      close(Math.hypot(end[0] - corner[0], end[1] - corner[1]), CORNER, 'endet auf der runden Ecke');
      const out = [(start[0] - x) / RADIUS, (start[1] - y) / RADIUS], off = [(end[0] - corner[0]) / CORNER, (end[1] - corner[1]) / CORNER];
      assert.ok(off[0] * dir < 0.01 && off[1] < 0.01, 'auf dem Viertel, das zum Kreis zeigt');
      assert.ok(angleAt(start, { x, y }) < 15.1);
      if (kind === 'L') {   // Gerade: rechtwinklig zu beiden Radien
        close((end[0] - start[0]) * out[0] + (end[1] - start[1]) * out[1], 0, 'Tangente am Kreis', 0.5);
        close((end[0] - start[0]) * off[0] + (end[1] - start[1]) * off[1], 0, 'Tangente an der Ecke', 0.5);
      } else {   // Bogen: Seine Mitte liegt auf der Verlängerung beider Radien
        assert.equal(kind, 'A');
        const bow = numbers[0], fromCircle = [0, 1].map(i => start[i] + bow * out[i]), fromCorner = [0, 1].map(i => end[i] + bow * off[i]);
        close(Math.hypot(fromCircle[0] - fromCorner[0], fromCircle[1] - fromCorner[1]) / bow, 0, 'gleiche Bogenmitte', 0.01);
      }
    }
  }
});
