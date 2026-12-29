// tests/place-table.test.js — Orte zur Eingabe und das Umwandeln der GeoNames-Dateien
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuery, shardOf, suggest } from '../js/nearby/place-table.js';
import { aliasesOf, rowsOf } from '../tools/build-plz.js';

const table = {
  DE: [['01067', 'Dresden', 51, 13.7], ['80001', 'München', 48.1, 11.5], ['89231', 'Neu-Ulm', 48.4, 10], ['89073', 'Ulm', 48.4, 9.9], ['89075', 'Ulm', 48.4, 9.9], ['89290', 'Buch', 48.2, 10.1], ['89290', 'Gannertshofen', 48.2, 10.1]],
  CH: [['8000', 'Zürich', 47.3, 8.5]],
  AT: [['1020', 'Wien', 48.2, 16.4]],
};
const names = (query, preferred) => suggest(table, query, preferred).map(h => `${h.country} ${h.plz} ${h.place}`);

test('Eingabe: Länderkürzel, Ortsname hinter der PLZ, Buchstaben der Niederlande', () => {
  assert.deepEqual(parseQuery('D-89290 Buch'), { country: 'DE', digits: '89290', name: 'buch' });
  assert.deepEqual(parseQuery('ch 80'), { country: 'CH', digits: '80', name: '' });
  assert.deepEqual(parseQuery('1234 AB'), { country: '', digits: '1234', name: '' });
  assert.deepEqual(parseQuery('Aalen'), { country: '', digits: '', name: 'aalen' });
});

test('PLZ: ab 2 Ziffern, führende Null, vollständige zuerst, eine Zeile je PLZ', () => {
  assert.deepEqual(names('89'), []);
  assert.deepEqual(names('010'), ['DE 01067 Dresden']);
  assert.deepEqual(names('8000', ['DE']), ['CH 8000 Zürich', 'DE 80001 München']);
  assert.equal(suggest(table, '89290')[0].more, 1);
  assert.deepEqual(names('89290 Gann'), ['DE 89290 Gannertshofen']);
});

test('Land: bevorzugtes zuerst, Kürzel schließt die anderen aus', () => {
  assert.deepEqual(names('800', ['CH'])[0], 'CH 8000 Zürich');
  assert.deepEqual(names('800', ['DE'])[0], 'DE 80001 München');
  assert.deepEqual(names('CH 800'), ['CH 8000 Zürich']);
});

test('Ort: ohne Umlaute, genauer Name zuerst, ein Ort mit mehreren PLZ nur einmal', () => {
  assert.deepEqual(names('zur'), ['CH 8000 Zürich']);
  assert.deepEqual(names('ulm'), ['DE 89073 Ulm']);
  assert.equal(suggest(table, 'Ulm')[0].more, 1);
  assert.deepEqual(names('99998'), []);
  assert.deepEqual(names('Muenchen'), ['DE 80001 München']);
  assert.deepEqual(names('Zuerich'), names('Zurich'));
  assert.deepEqual(suggest({ CH: [['9000', 'St. Gallen', 47.4, 9.4]] }, 'Sankt Gallen').length, 1);
});

test('Ort: die zentralste PLZ; gleichnamige Orte weit auseinander bleiben getrennt', () => {
  const towns = { DE: [['10001', 'Stadt', 50, 10], ['10002', 'Stadt', 50, 10.05], ['10003', 'Stadt', 50, 10.1], ['90000', 'Stadt', 48, 12]] };
  assert.deepEqual(suggest(towns, 'Stadt').map(h => [h.plz, h.more]), [['10002', 2], ['90000', 0]]);
});

test('Andere Sprachen: Munich, Monaco di Baviera und Мюнхен finden München', () => {
  const rows = [['80335', 'München', 48.14, 11.56]];
  const cities = ['1', 'Munich', 'Munich', 'Muenchen,München', '48.137', '11.575', 'P', 'PPLA', 'DE'].join('\t');
  const name = (lang, text, historic = '') => ['9', '1', lang, text, '', '', '', historic].join('\t');
  const alias = aliasesOf('DE', rows, cities, [name('it', 'Monaco di Baviera'), name('uk', 'Мюнхен'), name('ja', 'ミュンヘン'), name('de', 'Alt', '1')].join('\n'));
  assert.deepEqual(alias, { 'DE München': ['Munich', 'Monaco di Baviera', 'Мюнхен'] });
  for (const query of ['Munich', 'Monaco di B', 'Мюнх']) assert.equal(suggest({ DE: rows, alias }, query)[0]?.place, 'München', query);
  assert.equal(suggest({ DE: rows, alias }, 'Munich')[0].alias, 'Munich');
  assert.equal(suggest({ DE: rows, alias }, 'Münch')[0].alias, '');
});

test('Kurz: ab 3 Zeichen; ein Ort mit zwei Buchstaben zählt erst vollständig', () => {
  const short = { DE: [['88000', 'Au', 48, 8], ['88001', 'Aulen', 48, 9]] };
  assert.deepEqual(suggest(short, 'Au').map(h => h.place), ['Au']);
  assert.deepEqual(suggest(short, 'Aul').map(h => h.place), ['Aulen']);
});

test('Teil der Tabelle nach den ersten 2 Zeichen', () => {
  assert.equal(shardOf('892'), '38-39');
  assert.equal(shardOf('мюн'), '43c-44e');
});

test('GeoNames-Zeilen: PLZ bleibt Text, je PLZ und Ort einmal, ohne Koordinate weg', () => {
  const line = (plz, place, lat, rated = '4', town = 'Dresden') => ['DE', plz, place, '', '', '', '', town, '', lat, '13.73725', rated].join('\t');
  assert.deepEqual(rowsOf([line('01053', 'Commerzbank AG', '51', ''), line('01054', 'Langeneß', '54', '', 'Langeneß'), line('01067', 'Finanzamt', '51', ''), line('01067', 'Löbtau', '51', ''), line('01067', 'Dresden', '51')].join('\n')).map(r => r[1]), ['Langeneß', 'Dresden', 'Löbtau']);
  assert.deepEqual(rowsOf([line('01067', 'Dresden', '51.05771'), line('01067', 'Dresden', '51.0'), line('01069', 'Dresden', '')].join('\n')), [['01067', 'Dresden', 51.058, 13.737]]);
});

test('Polnische und luxemburgische PLZ: Strich und Länderkürzel', () => {
  assert.deepEqual(parseQuery('59-700'), { country: '', digits: '59700', name: '' });
  assert.deepEqual(parseQuery('L-4968'), { country: 'LU', digits: '4968', name: '' });
  const table = { PL: [['59-700', 'Rakowice', 51.2, 15.5]] };
  assert.equal(suggest(table, '59700')[0].plz, '59-700');
});
