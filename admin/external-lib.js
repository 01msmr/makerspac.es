// admin/external-lib.js — Formular-Einsendung ⇄ Zeilen der Admin-Seite (kein DOM, kein fetch → testbar; Durchlauf: tests/submission-roundtrip.test.js)
// Zeigen tun die Zeilen external.js (Einsendungen), spaces.js und candidates.js.

import { WORKSHOP_TYPES } from '../js/data/workshop-types.js';
import { WEEKDAY_NAMES } from '../js/data/date-utils.js';
import { FIELD, currentValue } from './spaces-lib.js';
import { degrees, formBoxes, formEdits, sentValue } from './admin-lib.js';
import { pairIncomplete, submissionProblems } from '../js/shared/submission-check.js';
import { COUNTRIES, ISSUE_LABELS as L } from '../js/shared/space-fields.js';
import { SPACE_STYLES } from '../js/search/filter-config.js';

/** Grunddaten: [Zeile, Feld im Issue, Beschriftung, heutiger Wert, Auswahl]. Danach folgen die Eigenschaften (spaces-lib FIELDS). */
export const BASE = [
  ['name', L.name, 'Name', s => s.name],
  ['website', L.url, 'Website', s => s.link?.url],
  ['linkText', L.url_text, 'Linktext', s => s.link?.text],
  ['country', L.country, 'Land', s => s.loc?.country, [...COUNTRIES, 'other']],   // Adresse in der Reihenfolge des Formulars: vom Groben zum Genauen
  ['plz', L.plz, 'PLZ', s => s.loc?.plz],
  ['city', L.city, 'Ort', s => s.loc?.city],
  ['street', L.street_name, 'Straße', s => s.loc?.street?.name],
  ['number', L.street_number, 'Nr.', s => s.loc?.street?.number],
  ['ext', L.street_ext, 'Adress\u00ADzusatz', s => s.loc?.street?.ext],
  ['lat', L.lat, 'Breite', s => degrees(s.loc?.lat)],
  ['long', L.long, 'Länge', s => degrees(s.loc?.long)],
  ['style', L.style, 'Stil', s => s.style, SPACE_STYLES],
];
export const ADDRESS = new Set(['street', 'number', 'plz', 'city', 'country']);

const CHECK_TITLES = { plz: 'PLZ', number: 'Hausnummer', lat: 'Breite', long: 'Länge', url: 'Website', spaceapi: 'SpaceAPI', events: 'Kalender', time: 'Uhrzeit', founded: 'Gründung' };

/** Dieselben Zeilen wie die eigene Seite (spaces.js) → ihre Felder im Issue */
const PAGE = { workshops: ['Workshops'], calendar: [L.events_url], spaceapi: [L.spaceapi], weekly: [L.weekly_weekday, L.weekly_time], init: [L.founded], disabled: [L.closed] };

/** Zeilenwert → [Feld im Issue, Wert] */
function bodyValues(key, headings, value) {
  if (key === 'workshops') return [[headings[0], new Set(value.map(k => WORKSHOP_TYPES[k]?.label ?? k))]];
  if (key === 'weekly') return [[headings[0], value.day === 'none' || !value.day ? '' : WEEKDAY_NAMES[value.day]], [headings[1], value.day === 'none' ? '' : value.time]];
  if (key === 'disabled') return [[headings[0], value ? 'yes' : '']];
  return [[headings[0], value]];
}

/** Alle Zeilen der Seite in fester Reihenfolge: Grunddaten, dann die Eigenschaften */
export const rowFields = space => [
  ...BASE.map(([key, label, title, get, options]) => ({ key, headings: [label], title, options, today: String(space ? get(space) ?? '' : '') })),
  ...Object.entries(PAGE).map(([key, headings]) => ({ key, headings, title: FIELD[key].label, today: currentValue(key, space ?? {}), page: true })),
];

/** Stand nach der Übernahme, je Zeile */
const resultOf = fields => key => { const row = fields.find(f => f.key === key)?.row; return row && row.include.checked ? row.value() : fields.find(f => f.key === key)?.today; };

/** Was geht ins Issue (Eingesendetes, abgewählt = null, und selbst Geändertes) — oder warum noch nicht. */
export function collect(fields, { isNew }) {
  const values = new Map(), used = new Set(), result = resultOf(fields);
  for (const { key, headings, row } of fields) {
    if (!row || !(row.sent || (row.include.checked && row.changed()))) continue;
    for (const [label, value] of bodyValues(key, headings, row.value())) values.set(label, row.include.checked ? value : null);
    if (row.include.checked) used.add(key);
  }
  if (!used.size) return { values, error: 'Nichts ausgewählt.' };
  // dieselbe Prüfung wie im Formular: lieber hier anhalten als später abgewiesen werden
  const changed = key => (used.has(key) ? result(key) : '') || undefined;
  const missing = result('disabled') && !isNew ? [] : BASE.filter(([key]) => ADDRESS.has(key) && !String(result(key)).trim()).map(([, , title]) => title);
  if (missing.length) return { values, error: `Adresse unvollständig: ${missing.join(', ')}` };
  if (isNew && !result('style')) return { values, error: 'Stil fehlt' };   // der Platzhalter ist keine Angabe
  const week = result('weekly');
  if (used.has('weekly') && week.day !== 'none' && pairIncomplete(week.day, week.time)) return { values, error: 'Treffen: Wochentag und Uhrzeit nur zusammen' };
  if ((used.has('website') || used.has('linkText') || isNew) && pairIncomplete(result('website'), result('linkText'))) return { values, error: 'Website und Anzeigetext nur zusammen' };
  const bad = submissionProblems({ country: result('country'), plz: changed('plz'), number: changed('number'), lat: changed('lat'), long: changed('long'),
    url: changed('website'), spaceapi: changed('spaceapi'), events: changed('calendar'), founded: changed('init') });
  return { values, error: bad.length ? `Bitte prüfen: ${bad.map(k => CHECK_TITLES[k]).join(', ')}` : '' };
}

/** Zeilen einer Einsendung: `sent` = eingesendet, `value` = was in der Zeile steht (sonst der heutige Wert) */
export function readFields(body, space) {
  const edits = new Map(formEdits(body).map(e => [e.label, e])), boxes = formBoxes(body);
  return rowFields(space).map(f => {
    const value = sentValue(f.key, f.headings, edits, boxes, f.today), sent = value !== undefined;
    return { ...f, sent, value: sent ? value : f.today };
  });
}
