// Probe ?regio=1: Gruppen und Platzregel der Länder-/Regionenmarken (ohne Karte)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupsOf, layoutOf } from '../js/map/region-layer.js';
import { COUNTRY } from '../js/shared/place.js';
import { isRegionCommand, toggleRegions } from '../js/search/admin-shortcut.js';

const space = (ID, country, region, lat, long) => ({ ID, region, loc: { country, lat, long } });
const spaces = [space(1, 'Germany', 'DE-BY', 48, 11), space(2, 'Germany', 'DE-HH', 53.5, 10), space(3, 'Germany', 'DE-BE', 52.5, 13.4), space(4, 'Austria', 'AT-9', 48.2, 16.4)];
const codes = scale => layoutOf(groupsOf(spaces, COUNTRY), ([lat, long]) => ({ x: long * scale, y: -lat * scale })).map(i => i.group.code).sort();

test('Regionen nur, wenn sie Platz haben, sonst das Land; Österreich bleibt beim Land', () => {
  assert.deepEqual(codes(100), ['AT', 'DE-BE', 'DE-BY', 'DE-HH']);
  assert.deepEqual(codes(1), ['AT', 'DE']);
});

test('was sich dann noch überschneidet, wird auseinandergeschoben', () => {
  const [a, b] = layoutOf(groupsOf(spaces, COUNTRY), () => ({ x: 0, y: 0 }));
  assert.ok(Math.abs(a.y - b.y) >= 22);
});

test('Flaggen kommen aus libs/flag-icons, nie selbst gemalt', () => {
  assert.doesNotMatch(readFileSync('css/regions.css', 'utf8'), /gradient|#[0-9a-f]{3}/i);
  assert.match(readFileSync('js/map/region-layer.js', 'utf8'), /class="fi fi-/);
});

test('die Namensdatei geht mit online (publish-live.sh GENERATED)', () => {
  assert.match(readFileSync('tools/publish-live.sh', 'utf8'), /^GENERATED=\([^)]*data\/region-names\.json/m);
});

test('„/regio“ im Suchfeld schaltet um und behält die übrige Adresse', () => {
  assert.ok(isRegionCommand(' /Regio ') && !isRegionCommand('regio'));
  const go = search => { let to; toggleRegions({ pathname: '/', search, hash: '#/germany', assign: u => { to = u; } }); return to; };
  assert.equal(go(''), '/?regio=1#/germany');
  assert.equal(go('?regio=1'), '/#/germany');
});
