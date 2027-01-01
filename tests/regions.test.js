// Regionen: Kürzel nach ISO 3166-2, Namen aus CLDR, eingecheckt in data/regions.json (tools/build-regions.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { REGION_COUNTRIES, regionNames, regionsByPlz } from '../tools/build-regions.js';
import { SUPPORTED_LANGS } from '../js/shared/i18n.js';

test('PLZ → Region: führende Null weg (Österreich), bei zwei Regionen die häufigere', () => {
  const line = (plz, region) => ['XX', plz, 'Ort', 'Name', region].join('\t');
  assert.deepEqual(regionsByPlz([line('1010', '09'), line('2000', 'BE'), line('2000', 'BB'), line('2000', 'BB'), line('3000', '')].join('\n')), { 1010: '9', 2000: 'BB' });
});

test('Namen aus dem CLDR-XML: Varianten (alt=) zählen nicht', () => {
  const xml = '<subdivision type="debe">Berlin</subdivision><subdivision type="deby" draft="provisional">Bayern</subdivision><subdivision type="deby" alt="variant">Baiern</subdivision>';
  assert.deepEqual(regionNames(xml, ['DE-BE', 'DE-BY', 'DE-XX']), { 'DE-BE': 'Berlin', 'DE-BY': 'Bayern' });
});

test('data/regions.json: jede Region der PLZ-Tabelle hat in jeder Sprache einen Namen', () => {
  const { plz, names } = JSON.parse(fs.readFileSync(new URL('../data/regions.json', import.meta.url), 'utf8'));
  const codes = REGION_COUNTRIES.flatMap(c => [...new Set(Object.values(plz[c]))].map(r => `${c}-${r}`));
  assert.equal(codes.length, 16 + 9 + 26);
  for (const lang of SUPPORTED_LANGS) assert.deepEqual(codes.filter(code => !names[lang]?.[code]), [], lang);
  assert.equal(names.de['DE-BE'], 'Berlin');
});
