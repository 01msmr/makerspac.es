// Länder und Regionen: Gruppen und Platzregel der Länder-/Regionenmarken (ohne Karte)
import { test } from 'node:test';
import { topLevel } from '../tools/lib/iso-regions.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { borderPoints, clusterScale, contains, fitLabel, shortCode, groupsOf, layoutOf } from '../js/map/region-layer.js';
import { COUNTRY } from '../js/shared/place.js';
import { isRegionCommand } from '../js/search/commands.js';

const space = (ID, country, region, lat, long) => ({ ID, region, loc: { country, lat, long } });
const spaces = [space(1, 'Germany', 'DE-BY', 48, 11), space(2, 'Germany', 'DE-HH', 53.5, 10), space(3, 'Germany', 'DE-BE', 52.5, 13.4), space(4, 'Austria', 'AT-9', 48.2, 16.4)];
const codes = scale => layoutOf(groupsOf(spaces, COUNTRY), ([lat, long]) => ({ x: long * scale, y: -lat * scale })).map(i => i.group.code).sort();

test('Oberste Ebene nur Länder; Regionen erst, wenn ein Land als einziges gewählt ist und sie Platz haben', () => {
  assert.deepEqual(codes(100), ['AT', 'DE']);
  const germany = groupsOf(spaces, COUNTRY).filter(c => c.code === 'DE');
  const at = zoom => layoutOf(germany, ([lat, long]) => ({ x: long * zoom, y: lat * zoom })).map(m => m.group.code).sort();
  assert.deepEqual([at(100), at(1)], [['DE-BE', 'DE-BY', 'DE-HH'], ['DE']]);
});

test('Marken weichen einander, Kreisen und Pins aus, zur Seite mit dem meisten Platz', () => {
  const free = (a, b) => Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2;
  const circle = { x: 0, y: 0, w: 52, h: 52 }, above = { x: 0, y: -40, w: 60, h: 30 };
  const placed = layoutOf(groupsOf(spaces, COUNTRY), () => ({ x: 0, y: 0 }), [circle, above]);
  for (const mark of placed) for (const other of [circle, above, ...placed.filter(p => p !== mark)]) assert.ok(free(mark, other), `${mark.group.code} verdeckt`);
  assert.ok(placed[0].y >= 0 || placed[0].x !== 0, 'nicht dorthin, wo schon etwas liegt');
});

test('Flaggen kommen aus libs/flag-icons, nie selbst gemalt', () => {
  assert.doesNotMatch(readFileSync('css/regions.css', 'utf8'), /gradient|#[0-9a-f]{3}/i);
  assert.match(readFileSync('js/map/region-layer.js', 'utf8'), /class="fi fi-/);
});

test('die Namensdatei geht mit online (publish-live.sh GENERATED)', () => {
  assert.match(readFileSync('tools/publish-live.sh', 'utf8'), /^GENERATED=\([^)]*data\/region-names\.json/m);
});

test('„/regio“ im Suchfeld wird als Befehl erkannt', () => {
  assert.ok(isRegionCommand(' /Regio ') && !isRegionCommand('regio'));
});

test('Haben die Länder keinen Platz, steht eine Europa-Marke für alle, auch Nicht-EU', () => {
  const list = [...spaces, space(5, 'Switzerland', 'CH-ZH', 47.4, 8.5)];
  const [only, ...rest] = layoutOf(groupsOf(list, COUNTRY), () => ({ x: 0, y: 0 }));
  assert.equal(rest.length, 0);
  assert.equal(only.group.code, 'EU');
  assert.equal(only.group.spaces.length, 5);
  assert.deepEqual(only.group.codes.sort(), ['AT', 'CH', 'DE']);
  assert.ok(readFileSync('libs/flag-icons/flags/4x3/eu.svg', 'utf8').includes('<svg'));
});

test('Die betretene Ebene zeigt ihre Kinder auch eng; Übersee zählt nicht zu den Grenzen', () => {
  const list = [...spaces, space(5, 'Switzerland', 'CH-ZH', 47.4, 8.5)];
  const at = open => layoutOf(groupsOf(list, COUNTRY), () => ({ x: 0, y: 0 }), [], open).map(i => i.group.code).sort();
  assert.deepEqual(at('EU'), ['AT', 'CH', 'DE']);
  assert.ok(at('DE').some(code => code.startsWith('DE-')));
  const ring = (long, lat) => [[long, lat], [long + 1, lat + 1]];
  assert.deepEqual(borderPoints([{ type: 'MultiPolygon', coordinates: [[ring(2, 46)], [ring(-61, 4)]] }]), [[46, 2], [47, 3]]);
});

test('Fläche: innen, außen, Loch; ausweichen nur, wo erlaubt', () => {
  const square = (a, b) => [[a, a], [b, a], [b, b], [a, b]];
  const shape = { type: 'Polygon', coordinates: [square(0, 10), square(4, 6)] };
  assert.ok(contains(shape, { lat: 2, lng: 2 }) && !contains(shape, { lat: 5, lng: 5 }) && !contains(shape, { lat: 12, lng: 2 }));
  const circle = { x: 0, y: 0, w: 40, h: 40 };
  const placed = layoutOf(groupsOf(spaces, COUNTRY), () => ({ x: 0, y: 0 }), [circle], null, { inside: () => false, outside: () => false });
  assert.ok(placed.every(item => item.x === 0 && item.y === 0));
});

test('Gebiet kleiner als die Marke: sie steht außen, mit Pfeilziel; die kleine Fläche bleibt frei', () => {
  const area = { x: 0, y: 0, w: 20, h: 20 };
  const outside = (group, box) => Math.abs(box.x) > (area.w + box.w) / 2 || Math.abs(box.y) > (area.h + box.h) / 2;
  const [mark] = layoutOf(groupsOf([spaces[0]], COUNTRY), () => ({ x: 0, y: 0 }), [], null, { area: () => area, outside });
  assert.deepEqual(mark.anchor, { x: 0, y: 0 });
  assert.ok(outside(null, mark));
});

test('Kürzel nur aus der Norm: Buchstaben allein, Ziffern mit Land', () => {
  assert.deepEqual(['DE-BY', 'AT-9', 'PL-14', 'NL-NH', 'FR-ARA'].map(shortCode), ['BY', 'AT-9', 'PL-14', 'NH', 'ARA']);
});

test('ISO 3166-2: Tieferes und Abgelöstes führt zur gültigen ersten Ebene, Unklares zu nichts', () => {
  const top = topLevel({
    validity: "<id type='subdivision' idStatus='regular'>itvao it23 pl02 at9 lud~d</id>",
    containment: '<subgroup type="IT" contains="it23"/><subgroup type="it23" contains="itao"/><subgroup type="PL" contains="pl02"/><subgroup type="AT" contains="at9"/>',
    metadata: '<subdivisionAlias type="plds" replacement="pl02"/><subdivisionAlias type="lud" replacement="lucl ludi"/>',
  });
  assert.deepEqual(['IT-AO', 'PL-DS', 'AT-9', 'LU-D'].map(top), ['IT-23', 'PL-02', 'AT-9', null]);
});

test('Kreise neben den Marken: weit draußen kleiner, nie unter lesbar, nie größer als nah', () => {
  assert.deepEqual([4, 5, 6.5, 8].map(z => +clusterScale(z).toFixed(2)), [.55, .55, .67, .67]);
});

test('Name in der Fläche: so groß wie möglich, ausweichend, nie kleiner als lesbar', () => {
  const box = { x: 100, y: 100, w: 200, h: 100 };
  const inside = (x, y, w, h) => x - w / 2 >= 0 && x + w / 2 <= 200 && y - h / 2 >= 50 && y + h / 2 <= 150;
  const free = fitLabel(box, 4, inside), half = fitLabel(box, 4, (x, y, w, h) => inside(x, y, w, h) && x + w / 2 <= 100);
  assert.deepEqual([free.x, free.y, Math.round(free.size)], [100, 100, 50]);
  assert.ok(half.size < free.size && half.x < 100);
  assert.equal(fitLabel(box, 4, () => false).size, 16);
});

test('Außen: höchstens kurz und seitlich; ohne Platz keine Marke, und keine verdeckt eine andere', () => {
  const area = { x: 0, y: 0, w: 20, h: 20 }, one = groupsOf([spaces[0]], COUNTRY);
  const far = layoutOf(one, () => ({ x: 0, y: 0 }), [], null, { area: () => area, outside: (g, box) => Math.abs(box.x) > 400 });
  assert.ok(far[0].hidden && !far[0].anchor);
  const heap = layoutOf(groupsOf(spaces, COUNTRY), () => ({ x: 0, y: 0 }), [], null, { inside: () => false, outside: () => false });
  assert.equal(heap.filter(m => !m.hidden).length, 1);
});

test('Beim Verschieben: Marken nur für Flächen im Bild', () => {
  const marks = layoutOf(groupsOf(spaces, COUNTRY), () => ({ x: 0, y: 0 }), [], null, { where: group => (group.code === 'AT' ? null : { x: 0, y: 0 }) });
  assert.deepEqual(marks.map(m => m.group.code), ['DE']);
});
