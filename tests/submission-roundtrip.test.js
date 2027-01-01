// tests/submission-roundtrip.test.js — jedes Formularfeld kommt an: Formular → Issue → Admin-Zeile → „Übernehmen“ → Daten
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIssueBody } from '../js/overlay/space-submit.js';
import { ISSUE_FIELDS, ISSUE_LABELS } from '../js/shared/space-fields.js';
import { SPACE_STYLES } from '../js/search/filter-config.js';
import { readFields, collect } from '../admin/external-lib.js';
import { rewriteFormBody } from '../admin/admin-lib.js';
import { planAdd, planUpdate } from '../tools/lib/submission.js';

const TODAY = 20261201;
const SENT = { name: 'Neue Werkstatt', country: 'Austria', plz: '1010', city: 'Wien', street_name: 'Ring', street_number: '7', street_ext: 'Hof 2',
  lat: '48.2100000', long: '16.3700000', style: SPACE_STYLES[1], url: 'https://neu.example', url_text: 'neu.example', weekly_weekday: 'Thursday', weekly_time: '19:30',
  spaceapi: 'https://neu.example/space.json', events_url: 'https://neu.example/termine', founded: '2015-03-01', closed: 'yes' };
const OLD = { name: 'Alt', country: 'Germany', plz: '10115', city: 'Berlin', street_name: 'Weg', street_number: '1', street_ext: 'a', lat: '52.5000000', long: '13.4000000',
  style: 'for all', url: 'https://alt.example', url_text: 'alt.example', weekly_weekday: 'Monday', weekly_time: '18:00', spaceapi: '', events_url: '', founded: '', closed: '' };
/** Wo jedes Feld am Ende steht: [Wert aus Eintrag und Zusatzdaten, erwartet] */
const RESULT = {
  name: [s => s.name, SENT.name], country: [s => s.loc.country, SENT.country], plz: [s => String(s.loc.plz), SENT.plz], city: [s => s.loc.city, SENT.city],
  street_name: [s => s.loc.street.name, SENT.street_name], street_number: [s => String(s.loc.street.number), SENT.street_number], street_ext: [s => s.loc.street.ext, SENT.street_ext],
  lat: [s => s.loc.lat, 48.21], long: [s => s.loc.long, 16.37], style: [s => s.style, SENT.style], url: [s => s.link.url, SENT.url], url_text: [s => s.link.text, SENT.url_text],
  weekly_weekday: [(s, m) => m.weekly.weekday, 4], weekly_time: [(s, m) => m.weekly.time, 1930], spaceapi: [(s, m) => m.spaceapi.endpoint, SENT.spaceapi],
  events_url: [(s, m) => m.events, SENT.events_url], founded: [s => s.dates['space.init'], 20150301], closed: [s => s.disabled, true],
};

/** „Übernehmen“ ohne etwas zu ändern: dieselben Schritte wie external.js, die Zeilen zeigen den gelesenen Wert */
function accept(body, space) {
  const fields = readFields(body, space);
  for (const f of fields) f.row = { sent: f.sent, include: { checked: true }, changed: () => false, value: () => f.value };
  const { values, error } = collect(fields, { isNew: !space });
  assert.equal(error, '');
  return rewriteFormBody(body, values);
}
function assertArrived({ locations, enrichment, id }) {
  const space = locations.find(l => l.ID === id);
  for (const [field, [get, expected]] of Object.entries(RESULT)) assert.equal(get(space, enrichment[id] ?? {}), expected, field);
  assert.deepEqual(enrichment[id].workshops, ['laser']);
}
const body = (id, old) => buildIssueBody({ id, workshops: [{ name: 'laser cutting', checked: true }, { name: '3D printing', checked: false }], workshopsSubmitted: true,
  fields: ISSUE_FIELDS.map(([label, name]) => ({ label, value: SENT[name], ...(old ? { old: old[name] } : {}) })) });

test('jedes Formularfeld wird hier geprüft', () => assert.deepEqual(Object.keys(RESULT).sort(), Object.keys(ISSUE_LABELS).sort()));

test('neuer Space: alle Angaben stehen nach dem Übernehmen in den Daten', () => {
  assertArrived(planAdd(accept(body(null), null), [], {}, { today: TODAY }));
});

test('Änderung: alle neuen Werte stehen nach dem Übernehmen in den Daten', () => {
  const entry = { ID: 10, name: OLD.name, style: OLD.style, link: { url: OLD.url, text: OLD.url_text }, dates: {},
    loc: { country: OLD.country, plz: OLD.plz, city: OLD.city, lat: 52.5, long: 13.4, street: { name: OLD.street_name, number: OLD.street_number, ext: OLD.street_ext } } };
  assertArrived(planUpdate(accept(body(10, OLD), entry), [entry], {}, { today: TODAY }));
});
