// tests/group-place.test.js — Name einer Gruppe von Spaces (Chip nach dem Klick auf einen Kreis)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupPlace } from '../js/shared/place.js';

const at = (city, lat, long) => ({ loc: { city, lat, long } });
const times = (n, space) => Array(n).fill(space);
const KOELN = at('Köln', 50.94, 6.96), AACHEN = at('Aachen', 50.78, 6.08), MUENCHEN = at('München', 48.14, 11.58), KIRCHSEEON = at('Kirchseeon', 48.07, 11.88);

test('alle in einer Stadt: „in“, ohne Zusatz im Namen', () => {
  assert.deepEqual(groupPlace(times(2, at('Frankfurt am Main', 50.11, 8.68))), { city: 'Frankfurt', isWhole: true });
  assert.deepEqual(groupPlace([at('Leer (Ostfriesland)', 53.23, 7.45)]), { city: 'Leer', isWhole: true });
});

test('mehrere Städte: die mittendrin, nicht die mit den meisten eigenen am Rand', () => {
  const around = [at('Bonn', 50.73, 7.1), at('Leverkusen', 51.03, 6.98), at('Düsseldorf', 51.22, 6.78)];
  assert.deepEqual(groupPlace([...times(5, AACHEN), ...times(4, KOELN), ...around]), { city: 'Köln', isWhole: false });
});

test('… aber nie ein kleiner Nachbarort statt der großen Stadt', () => {
  assert.equal(groupPlace([...times(4, MUENCHEN), KIRCHSEEON, at('Rosenheim', 47.86, 12.12)]).city, 'München');
});
