// tests/group-place.test.js — Name einer Gruppe von Spaces (Chip nach dem Klick auf einen Kreis)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupLabel, groupPlace } from '../js/shared/place.js';

const at = (city, lat, long) => ({ loc: { city, lat, long } });
const times = (n, space) => Array(n).fill(space);
const KOELN = at('Köln', 50.94, 6.96), AACHEN = at('Aachen', 50.78, 6.08), MUENCHEN = at('München', 48.14, 11.58), KIRCHSEEON = at('Kirchseeon', 48.07, 11.88);

test('alle in einer Stadt: „in“, ohne Zusatz im Namen', () => {
  assert.deepEqual(groupPlace(times(2, at('Frankfurt am Main', 50.11, 8.68))), { city: 'Frankfurt', isWhole: true });
  assert.deepEqual(groupPlace([at('Leer (Ostfriesland)', 53.23, 7.45)]), { city: 'Leer', isWhole: true });
});

test('mehrere Städte: die größte, wenn sie mindestens halb so viele eigene hat wie der Spitzenreiter', () => {
  const around = [at('Bonn', 50.73, 7.1), at('Leverkusen', 51.03, 6.98), at('Düsseldorf', 51.22, 6.78)];
  assert.deepEqual(groupPlace([...times(5, AACHEN), ...times(4, KOELN), ...around]), { city: 'Köln', isWhole: false });
});

test('… aber nie ein kleiner Nachbarort statt der großen Stadt', () => {
  assert.equal(groupPlace([...times(4, MUENCHEN), KIRCHSEEON, at('Rosenheim', 47.86, 12.12)]).city, 'München');
});

test('je Ort nur ein Space: die größere Stadt, nicht zufällig die erste', () => {
  const BEGGEROW = at('Beggerow', 53.86, 12.95), BADBELZIG = at('Bad Belzig', 52.14, 12.6);
  assert.deepEqual(groupPlace([BEGGEROW, at('Neubrandenburg', 53.56, 13.26)]), { city: 'Neubrandenburg', isWhole: false });
  assert.equal(groupPlace([at('Schwerin', 53.63, 11.41), at('Rostock', 54.09, 12.14), BEGGEROW]).city, 'Rostock');
  assert.deepEqual(groupPlace([BEGGEROW, BADBELZIG]), { city: '', isWhole: false }, 'keine bekannte Stadt: „in dieser Gegend“');
});

test('größere Nachbarstadt mit weniger Spaces; ohne bekannte Stadt der Ort mit den meisten', () => {
  const FUERTH = at('Fürth', 49.48, 10.99), NUERNBERG = at('Nürnberg', 49.45, 11.08), RAHDEN = at('Rahden', 52.43, 8.61);
  assert.equal(groupPlace([...times(2, FUERTH), NUERNBERG]).city, 'Nürnberg');
  assert.equal(groupPlace([...times(3, FUERTH), NUERNBERG]).city, 'Fürth');
  assert.equal(groupPlace([...times(2, RAHDEN), at('Löbau', 51.09, 14.67)]).city, 'Rahden');
});

test('Stadtteile und Reste der Postleitzahl zählen zur Stadt', () => {
  assert.deepEqual(groupPlace([at('Berlin', 52.52, 13.4), at('Berlin-Moabit', 52.53, 13.34)]), { city: 'Berlin', isWhole: true });
  assert.deepEqual(groupPlace([at('Freiburg', 47.99, 7.85), at('Freiburg im Breisgau', 47.99, 7.84)]), { city: 'Freiburg', isWhole: true });
  assert.equal(groupPlace([at('JP Nijmegen', 51.84, 5.86)]).city, 'Nijmegen');
  assert.equal(groupPlace([at('Neu-Ulm', 48.39, 10.01)]).city, 'Neu-Ulm');
});

test('Beschriftung für Chip und Listentitel: Zahl und Ort, ohne bekannten Ort „in dieser Gegend“', () => {
  const t = key => ({ 'filter.circleIn': 'in {city}', 'filter.circleInOf': 'von {total} in {city}', 'filter.circleAround': 'um {city}', 'filter.circleArea': 'in dieser Gegend' })[key];
  assert.equal(groupLabel(times(9, at('Hamburg', 53.55, 9.99)), 9, t), '9 in Hamburg');
  const hamburg = times(12, at('Hamburg', 53.55, 9.99));
  assert.equal(groupLabel(hamburg.slice(0, 9), 9, t, undefined, hamburg), '9 von 12 in Hamburg', 'dort liegen noch weitere');
  assert.equal(groupLabel(hamburg, 12, t, undefined, hamburg), '12 in Hamburg');
  assert.equal(groupLabel([...times(4, MUENCHEN), KIRCHSEEON], 5, t), '5 um München');
  assert.equal(groupLabel([at('Beggerow', 53.8, 13.0), at('Anderswo', 1, 1)], 2, t), '2 in dieser Gegend');
});
