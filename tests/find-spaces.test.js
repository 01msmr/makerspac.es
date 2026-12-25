import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidate, known, report, unique } from '../tools/find-spaces.js';

const node = (tags, lat = 52.23, lon = 21.01) => ({ type: 'node', id: 1, lat, lon, tags });
const ours = [{ name: 'Hacklab Warszawa', loc: { lat: 52.23, long: 21.01 }, link: { url: 'https://www.hacklab.example' } }];

test('Kandidat: braucht Namen und Lage, Stillgelegtes und Haltestellen fallen weg', () => {
  assert.equal(candidate(node({ leisure: 'hackerspace' }), 'Poland'), null);
  assert.equal(candidate(node({ name: 'X', 'disused:leisure': 'hackerspace' }), 'Poland'), null);
  assert.equal(candidate(node({ name: 'FabLab', highway: 'bus_stop' }), 'Poland'), null);
  assert.equal(candidate(node({ name: 'X', leisure: 'hackerspace' }), 'Poland').tagged, true);
});

test('Schon auf der Karte: nah dran, gleiche Website oder gleicher Name in der Gegend', () => {
  const at = (name, lat, website = '') => candidate(node({ name, website }, lat), 'Poland');
  assert.ok(known(at('Anders', 52.2301), ours));
  assert.ok(known(at('Anders', 52.26, 'hacklab.example/kontakt'), ours));
  assert.ok(known(at('HackLab Warszawa', 52.26), ours));
  assert.ok(!known(at('Anders', 52.26), ours));
  assert.ok(!known(at('HackLab Warszawa', 53.5), ours));
});

test('Doppelte Einträge zusammenfassen; fremder Text sprengt die Tabelle nicht', () => {
  const list = unique([candidate(node({ name: 'FabLab A' }), 'Poland'), candidate(node({ name: 'FabLab A', website: 'https://a.example' }), 'Poland')]);
  assert.equal(list.length, 1);
  assert.equal(list[0].website, 'https://a.example');
  const text = report([{ ...list[0], name: 'A|B\n<img>' }], { Poland: 1 }, {});
  assert.match(text, /\| A B {2}img /);
});
