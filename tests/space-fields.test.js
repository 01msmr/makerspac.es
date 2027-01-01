import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COUNTRIES, TIMES, WEEKDAYS, timeText } from '../js/shared/space-fields.js';
import { SPACE_STYLES } from '../js/search/filter-config.js';
import { COUNTRY } from '../js/shared/place.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const template = read('.github/ISSUE_TEMPLATE/add-makerspace.yml');
const options = id => [...template.match(new RegExp(`id: ${id}\\n[\\s\\S]*?options:\\n((?: +- .*\\n)+)`))[1].matchAll(/- "?([^"\n]+)"?/g)].map(m => m[1]);

test('GitHub-Vorlage: Länder, Art und Wochentage wie im Code', () => {
  assert.deepEqual(options('country'), [...COUNTRIES, 'other']);
  assert.deepEqual(options('style'), SPACE_STYLES);
  assert.deepEqual(options('weekly_time'), TIMES);
  assert.deepEqual(options('weekly_weekday').filter(d => WEEKDAYS.includes(d)), WEEKDAYS);
});

test('Länder: jedes aus den Daten ist wählbar, übersetzt und auf der Karte bekannt', () => {
  const used = new Set(JSON.parse(read('locations.json')).map(l => l.loc.country));
  const names = JSON.parse(read('lang.json')).countries;
  for (const c of used) assert.ok(COUNTRIES.includes(c), c);
  for (const c of COUNTRIES) { assert.ok(names[c], `lang.json countries.${c}`); assert.ok(COUNTRY[c].code && COUNTRY[c].center, c); }
});

test('Uhrzeit: 30-Minuten-Raster, eine Schreibweise', () => {
  assert.equal(TIMES.length, 48);
  assert.deepEqual([timeText(1900), timeText('900'), timeText('19:15'), timeText('abends')], ['19:00', '09:00', '19:15', 'abends']);
});
