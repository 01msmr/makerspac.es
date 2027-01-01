// tests/_submission.js — eine Einsendung mit jedem Formularfeld, und wo jedes am Ende steht: für den Durchlauf in Node und im Browser
import assert from 'node:assert/strict';
import { buildIssueBody } from '../js/overlay/space-submit.js';
import { ISSUE_FIELDS } from '../js/shared/space-fields.js';
import { SPACE_STYLES } from '../js/search/filter-config.js';

export const TODAY = 20261201;
export const SENT = { name: 'Neue Werkstatt', country: 'Austria', plz: '1010', city: 'Wien', street_name: 'Ring', street_number: '7', street_ext: 'Hof 2',
  lat: '48.2100000', long: '16.3700000', style: SPACE_STYLES[1], url: 'https://neu.example', url_text: 'neu.example', weekly_weekday: 'Thursday', weekly_time: '19:30',
  spaceapi: 'https://neu.example/space.json', events_url: 'https://neu.example/termine', founded: '2015-03-01', closed: 'yes' };
export const OLD = { name: 'Alt', country: 'Germany', plz: '10115', city: 'Berlin', street_name: 'Weg', street_number: '1', street_ext: 'a', lat: '52.5000000', long: '13.4000000',
  style: 'for all', url: 'https://alt.example', url_text: 'alt.example', weekly_weekday: 'Monday', weekly_time: '18:00', spaceapi: '', events_url: '', founded: '', closed: '' };
/** Wo jedes Feld am Ende steht: [Wert aus Eintrag und Zusatzdaten, erwartet] */
export const RESULT = {
  name: [s => s.name, SENT.name], country: [s => s.loc.country, SENT.country], plz: [s => String(s.loc.plz), SENT.plz], city: [s => s.loc.city, SENT.city],
  street_name: [s => s.loc.street.name, SENT.street_name], street_number: [s => String(s.loc.street.number), SENT.street_number], street_ext: [s => s.loc.street.ext, SENT.street_ext],
  lat: [s => s.loc.lat, 48.21], long: [s => s.loc.long, 16.37], style: [s => s.style, SENT.style], url: [s => s.link.url, SENT.url], url_text: [s => s.link.text, SENT.url_text],
  weekly_weekday: [(s, m) => m.weekly.weekday, 4], weekly_time: [(s, m) => m.weekly.time, 1930], spaceapi: [(s, m) => m.spaceapi.endpoint, SENT.spaceapi],
  events_url: [(s, m) => m.events, SENT.events_url], founded: [s => s.dates['space.init'], 20150301], closed: [s => s.disabled, true],
};

export function assertArrived({ locations, enrichment, id }) {
  const space = locations.find(l => l.ID === id);
  for (const [field, [get, expected]] of Object.entries(RESULT)) assert.equal(get(space, enrichment[id] ?? {}), expected, field);
  assert.deepEqual(enrichment[id].workshops, ['laser']);
}
export const body = (id, old, sent = SENT) => buildIssueBody({ id, workshops: [{ name: 'laser cutting', checked: true }, { name: '3D printing', checked: false }], workshopsSubmitted: true,
  fields: ISSUE_FIELDS.map(([label, name]) => ({ label, value: sent[name], ...(old ? { old: old[name] } : {}) })) });

/** Der vorhandene Space zur Änderung (Stand OLD) */
export const ENTRY = { ID: 10, name: OLD.name, style: OLD.style, link: { url: OLD.url, text: OLD.url_text }, dates: {},
  loc: { country: OLD.country, plz: OLD.plz, city: OLD.city, lat: 52.5, long: 13.4, street: { name: OLD.street_name, number: OLD.street_number, ext: OLD.street_ext } } };
