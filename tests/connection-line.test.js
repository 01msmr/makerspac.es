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
  assert.ok(path.includes(' 18 197L18 203C'), path);   // 82 px weiter links: 6 px dick
  assert.ok(line.tailPath(100, 200, 37, 3, '', 200).endsWith(' 100 237L300 237Z'), 'geht rechts auf voller Höhe weiter');
  const [top, bottom] = path.match(/C[^LZ]+/g).map(numbers);
  assert.deepEqual([[68, 163], [50, 197], [18, 197]].flat(), top);
  assert.deepEqual([[50, 203], [68, 237], [100, 237]].flat(), bottom);
});

test('Linie: beginnt waagerecht am Schweif und endet mit runder Kappe am Pin, überall gleich dick', () => {
  for (const to of [{ x: 200, y: 500 }, { x: 880, y: 90 }, { x: 1100, y: 640 }]) {   // links unten, nah am Schweif, rechts davon
    const from = { x: 900, y: 300 }, path = line.linePath(from, to, 3);
    const [upper, lower] = path.split('A3 3 0 0 0 ').map(half => half.replace(/^L/, '').split('L').map(point => point.split(' ').map(Number)));
    lower.reverse();
    assert.equal(upper.length, lower.length);
    upper.forEach(([x, y], i) => assert.ok(Math.abs(Math.hypot(x - lower[i][0], y - lower[i][1]) - 6) < 0.05));
    assert.ok(Math.abs(upper[0][0] - 928) < 0.6 && Math.abs(upper[0][1] - 297) < 0.1, `Anfang ${upper[0]}`);   // 28 px vor dem Schweifende
    assert.ok(Math.hypot((upper.at(-1)[0] + lower.at(-1)[0]) / 2 - to.x, (upper.at(-1)[1] + lower.at(-1)[1]) / 2 - to.y) < 0.02, 'Ende am Pin');
  }
});

test('Schattenbreite im CSS passt zum Umriss (FRAME_LEFT)', () => {
  const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const left = read('js/map/connection-line.js').match(/const FRAME_LEFT = (\d+);/)[1];
  assert.match(read('css/main-components.css'), new RegExp(`\\.nearby-popover::after \\{[^}]*inset: 0 auto 0 -${left}px;`));
});

test('Linie: der zweite Bogen ist 20 % der Breite, aber mindestens 60 px und höchstens die Hälfte', () => {
  // an der Bézierkurve nachgemessen: vom Wendepunkt (die Krümmung wechselt die Seite) bis zum Pin
  const secondBow = (x) => {
    const p = line.guidePoints({ x: 900, y: 300 }, { x, y: 500 });
    const d1 = (t, k) => 3 * (1 - t) ** 2 * (p[1][k] - p[0][k]) + 6 * (1 - t) * t * (p[2][k] - p[1][k]) + 3 * t * t * (p[3][k] - p[2][k]);
    const d2 = (t, k) => 6 * (1 - t) * (p[2][k] - 2 * p[1][k] + p[0][k]) + 6 * t * (p[3][k] - 2 * p[2][k] + p[1][k]);
    const side = (t) => Math.sign(d1(t, 'x') * d2(t, 'y') - d1(t, 'y') * d2(t, 'x'));
    let t = 0.01;
    while (t < 1 && side(t) === side(0.01)) t += 0.0001;
    const at = (1 - t) ** 3 * p[0].x + 3 * (1 - t) ** 2 * t * p[1].x + 3 * (1 - t) * t * t * p[2].x + t ** 3 * p[3].x;
    return at - x;
  };
  assert.ok(Math.abs(secondBow(200) - 140) < 1, '700 px breit: 20 %');
  assert.ok(Math.abs(secondBow(700) - 60) < 1, '200 px breit: Untergrenze');
  assert.ok(Math.abs(secondBow(800) - 50) < 1, '100 px breit: Hälfte');
});

test('Linie: beginnt vor dem Ende der Verengung und schließt dort ohne Stufe an den Schweif an', () => {
  const x = 100, y = 200, h = 37, w = 3;   // Listenkante, Mitte und halbe Höhe des Eintrags
  const path = line.tailPath(x, y, h, w, line.linePath({ x: x - 82, y }, { x: -600, y: 500 }, w, h), 0, 28);
  const [before, after] = path.split(/L(.+)/);                  // Flanke des Schweifs | Linie und Rest
  const cut = numbers(before).slice(-2), first = numbers(after).slice(0, 2);
  assert.ok(Math.hypot(cut[0] - first[0], cut[1] - first[1]) < 0.05, `${cut} gegen ${first}`);
  assert.ok(cut[0] > x - 82 + 27 && y - cut[1] > 2 * w, 'beim Start noch dicker als die Linie');
});
