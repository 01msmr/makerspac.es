// tests/connection-line.test.js — Linie vom Listeneintrag zum Pin: ein Umriss mit dem Schweif (Zusammenspiel mit Karte und Liste: tests/browser/map.test.js)
// Läuft mit: node --test tests/connection-line.test.js
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const noop = () => {};
global.window = { innerWidth: 1280, matchMedia: () => ({ matches: false, addEventListener: noop }), addEventListener: noop };
let line;
before(async () => { line = await import('../js/map/connection-line.js'); });
const numbers = path => path.match(/-?\d+(\.\d+)?/g).map(Number);

test('Schweif: volle Höhe an der Listenkante, am linken Ende so dick wie die Linie, oben und unten gespiegelt', () => {
  const path = line.tailPath(100, 200, 37, 3);
  assert.ok(path.startsWith('M100 163L100 163C'), path);
  assert.ok(path.includes(' 40 197L40 203C'), path);   // 60 px weiter links: 6 px dick
  assert.ok(line.tailPath(100, 200, 37, 3, '', 200).endsWith(' 100 237L300 237Z'), 'geht rechts auf voller Höhe weiter');
  const [top, bottom] = path.match(/C[^LZ]+/g).map(numbers);
  assert.deepEqual([[73, 163], [73, 197], [40, 197]].flat(), top);
  assert.deepEqual([[73, 203], [73, 237], [100, 237]].flat(), bottom);
});

test('Linie: beginnt waagerecht am Schweif und endet mit runder Kappe am Pin, überall gleich dick', () => {
  for (const to of [{ x: 200, y: 500 }, { x: 880, y: 90 }, { x: 1100, y: 640 }]) {   // links unten, nah am Schweif, rechts davon
    const from = { x: 900, y: 300 }, path = line.linePath(from, to, 3);
    const [upper, lower] = path.split('A3 3 0 0 0 ').map(half => half.replace(/^L/, '').split('L').map(point => point.split(' ').map(Number)));
    lower.reverse();
    assert.equal(upper.length, lower.length);
    upper.forEach(([x, y], i) => assert.ok(Math.abs(Math.hypot(x - lower[i][0], y - lower[i][1]) - 6) < 0.05));
    assert.ok(Math.abs(upper[0][0] - 900) < 0.6 && Math.abs(upper[0][1] - 297) < 0.1, `Anfang ${upper[0]}`);
    assert.ok(Math.hypot((upper.at(-1)[0] + lower.at(-1)[0]) / 2 - to.x, (upper.at(-1)[1] + lower.at(-1)[1]) / 2 - to.y) < 0.02, 'Ende am Pin');
  }
});

test('Schattenbreite im CSS passt zum Umriss (FRAME_LEFT)', () => {
  const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const left = read('js/map/connection-line.js').match(/const FRAME_LEFT = (\d+);/)[1];
  assert.match(read('css/main-components.css'), new RegExp(`\\.nearby-popover::after \\{[^}]*inset: 0 auto 0 -${left}px;`));
});
