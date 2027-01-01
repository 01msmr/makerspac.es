// admin/external-lib.js — Formular-Einsendung ⇄ Zeilen der Admin-Seite (kein DOM, kein fetch → testbar; Durchlauf: tests/submission-roundtrip.test.js)
// Zeigen tun die Zeilen external.js (Einsendungen), spaces.js und candidates.js.

import { WORKSHOP_TYPES } from '../js/data/workshop-types.js';
import { WEEKDAY_NAMES } from '../js/data/date-utils.js';
import { FIELD, currentValue } from './spaces-lib.js';
import { degrees, formBoxes, formEdits, sentValue } from './admin-lib.js';
import { pairIncomplete, submissionProblems } from '../js/shared/submission-check.js';
import { COUNTRIES, FIELD_TEXT, ISSUE_LABELS as L } from '../js/shared/space-fields.js';
import { tr } from '../js/shared/app-context.js';
import { SPACE_STYLES } from '../js/search/filter-config.js';

/** Name einer Zeile: derselbe Text wie im Formular; was es dort nicht gibt („Aktiv“, „teilt Räume“), heißt wie in spaces-lib */
export const fieldTitle = key => (FIELD_TEXT[key] ? tr(FIELD_TEXT[key]) : FIELD[key].label);

/** Grunddaten: [Zeile, Feld im Issue, heutiger Wert, Auswahl]. Danach folgen die Eigenschaften (spaces-lib FIELDS). */
export const BASE = [
  ['style', L.style, s => s.style, SPACE_STYLES],
  ['name', L.name, s => s.name],
  ['website', L.url, s => s.link?.url],
  ['linkText', L.url_text, s => s.link?.text],
  ['country', L.country, s => s.loc?.country, [...COUNTRIES, 'other']],   // Adresse in der Reihenfolge des Formulars: vom Groben zum Genauen
  ['plz', L.plz, s => s.loc?.plz],
  ['city', L.city, s => s.loc?.city],
  ['street', L.street_name, s => s.loc?.street?.name],
  ['number', L.street_number, s => s.loc?.street?.number],
  ['ext', L.street_ext, s => s.loc?.street?.ext],
  ['lat', L.lat, s => degrees(s.loc?.lat)],
  ['long', L.long, s => degrees(s.loc?.long)],
];
export const ADDRESS = new Set(['street', 'number', 'plz', 'city', 'country']);
/** Zeilen der Adresse, die bei einem Space leer sind (ohne sie weist die Übernahme jede Änderung ab) → er steht unter „Spaces“ zum Bearbeiten an */
export const missingAddress = space => BASE.filter(([key, , get]) => ADDRESS.has(key) && !String(get(space) ?? '').trim()).map(([key]) => key);

/** Schlüssel der Formularprüfung → Zeile, deren Name genannt wird */
const CHECK_ROW = { url: 'website', events: 'calendar', founded: 'init' };

/** Dieselben Zeilen wie die eigene Seite (spaces.js) → ihre Felder im Issue */
const PAGE = { workshops: ['Workshops'], weekly: [L.weekly_weekday, L.weekly_time], spaceapi: [L.spaceapi], calendar: [L.events_url], init: [L.founded], disabled: [L.closed] };

/** Zeilenwert → [Feld im Issue, Wert] */
function bodyValues(key, headings, value) {
  if (key === 'workshops') return [[headings[0], new Set(value.map(k => WORKSHOP_TYPES[k]?.label ?? k))]];
  if (key === 'weekly') return [[headings[0], value.day === 'none' || !value.day ? '' : WEEKDAY_NAMES[value.day]], [headings[1], value.day === 'none' ? '' : value.time]];
  if (key === 'disabled') return [[headings[0], value ? 'yes' : '']];
  return [[headings[0], value]];
}

/** Alle Zeilen der Seite in fester Reihenfolge: Grunddaten, dann die Eigenschaften */
export const rowFields = space => [
  ...BASE.map(([key, label, get, options]) => ({ key, headings: [label], title: fieldTitle(key), options, today: String(space ? get(space) ?? '' : '') })),
  ...Object.entries(PAGE).map(([key, headings]) => ({ key, headings, title: fieldTitle(key), today: currentValue(key, space ?? {}), page: true })),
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
  const missing = result('disabled') && !isNew ? [] : BASE.filter(([key]) => ADDRESS.has(key) && !String(result(key)).trim()).map(([key]) => fieldTitle(key));
  if (missing.length) return { values, error: `Adresse unvollständig: ${missing.join(', ')}` };
  if (isNew && !result('style')) return { values, error: 'Stil fehlt' };   // der Platzhalter ist keine Angabe
  const week = result('weekly');
  if (used.has('weekly') && week.day !== 'none' && pairIncomplete(week.day, week.time)) return { values, error: 'Treffen: Wochentag und Uhrzeit nur zusammen' };
  if ((used.has('website') || used.has('linkText') || isNew) && pairIncomplete(result('website'), result('linkText'))) return { values, error: 'Website und Anzeigetext nur zusammen' };
  const bad = submissionProblems({ country: result('country'), plz: changed('plz'), number: changed('number'), lat: changed('lat'), long: changed('long'),
    url: changed('website'), spaceapi: changed('spaceapi'), events: changed('calendar'), founded: changed('init') });
  return { values, error: bad.length ? `Bitte prüfen: ${bad.map(k => fieldTitle(CHECK_ROW[k] ?? k)).join(', ')}` : '' };
}

/** Zeilen einer Einsendung: `sent` = eingesendet, `value` = was in der Zeile steht (sonst der heutige Wert) */
export function readFields(body, space) {
  const edits = new Map(formEdits(body).map(e => [e.label, e])), boxes = formBoxes(body);
  return rowFields(space).map(f => {
    const value = sentValue(f.key, f.headings, edits, boxes, f.today), sent = value !== undefined;
    return { ...f, sent, value: sent ? value : f.today };
  });
}
