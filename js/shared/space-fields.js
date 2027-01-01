// @ts-check
// space-fields.js — Auswahlwerte eines Space: EINE Definition für Formular, Admin und Prüfungen.
// Die GitHub-Vorlage kann nicht importieren; tests/space-fields.test.js hält sie gleich.

import { POSTCODE_FORMATS } from './place.js';
import { WEEKDAY_NAMES } from '../data/date-utils.js';

/** Länder = alle, für die es ein PLZ-Muster gibt (dazu im Formular „other“) */
export const COUNTRIES = Object.keys(POSTCODE_FORMATS);
/** Die EINE Reihenfolge der Felder für Formular, Admin und Issue-Vorlage (Wächter tests/field-order.test.js).
 *  Überschriften im Issue je Formularfeld: Formular, Übernahme und Admin nennen sie nur hierüber.
 *  submit/issue.php und die Issue-Vorlage können nicht importieren; tests/single-source.test.js hält sie gleich. */
export const ISSUE_LABELS = {
  name: 'Name', style: 'Style', url: 'Website (URL)', url_text: 'Link display text', country: 'Country', plz: 'Postal code', city: 'City', street_name: 'Street', street_number: 'Street number',
  street_ext: 'Address addition', lat: 'Latitude', long: 'Longitude',
  weekly_weekday: 'Weekly open day', weekly_time: 'Weekly open time',
  spaceapi: 'SpaceAPI Endpoint', events_url: 'Event calendar URL', founded: 'Founded', closed: 'Space closed',
};
/** Beschriftung je Feld (Schlüssel in lang.json): Formular und Admin zeigen denselben Text. Links das Formularfeld, im Admin auch die Zeile dazu */
export const FIELD_TEXT = {
  name: 'addMakerspace.labelName', style: 'filter.style', website: 'addMakerspace.labelWebsite', linkText: 'addMakerspace.labelLinkText',
  country: 'filter.country', plz: 'addMakerspace.labelPostalCode', city: 'addMakerspace.labelCity', street: 'addMakerspace.labelStreet',
  number: 'addMakerspace.labelStreetNo', ext: 'addMakerspace.labelAddressAddition', lat: 'addMakerspace.labelLatitude', long: 'addMakerspace.labelLongitude',
  workshops: 'filter.workshops', weekly: 'addMakerspace.sectionMeeting', time: 'addMakerspace.labelTime',
  spaceapi: 'addMakerspace.labelSpaceAPI', calendar: 'addMakerspace.labelEventsUrl', init: 'addMakerspace.labelFounded',
};
/** Pflichtangaben (Zeilenschlüssel wie FIELD_TEXT): im Formular `required`; im Admin nicht abwählbar, solange bisher nichts eingetragen ist */
export const REQUIRED_FIELDS = new Set(['name', 'style', 'website', 'linkText', 'country', 'plz', 'city', 'street', 'number', 'lat', 'long']);
/** Abschnitte ohne eigenes Formularfeld */
export const ISSUE_SECTIONS = { id: 'Existing ID', workshops: 'Workshop types', submitted: 'Workshops submitted' };
const OPTIONAL_FIELDS = new Set(['weekly_weekday', 'weekly_time', 'spaceapi', 'events_url', 'founded', 'closed']);
/** [Überschrift samt „(optional)“, Formularfeld] in der Reihenfolge der Vorlage */
export const ISSUE_FIELDS = Object.entries(ISSUE_LABELS).map(([name, label]) => [OPTIONAL_FIELDS.has(name) ? `${label} (optional)` : label, name]);

/** „keine Gründung bekannt“ in locations.json (`dates['space.init']`) */
export const INIT_PLACEHOLDER = 20010000;

/** Werte im Issue, Montag zuerst */
export const WEEKDAYS = [...WEEKDAY_NAMES.slice(1), WEEKDAY_NAMES[0]];

export const TIME_STEP_MINUTES = 30;   // Treffen-Uhrzeit nur im 30-Minuten-Raster (Auswahlliste: iOS/Android-Zeitwähler ignorieren `step`)
export const TIMES = Array.from({ length: 24 * 60 / TIME_STEP_MINUTES }, (_, i) => {
  const m = i * TIME_STEP_MINUTES;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
});

/** 1900, „900“ oder „19:00“ → „19:00“; Unlesbares bleibt */
export function timeText(/** @type {string|number} */ value) {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(String(value).trim());
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : String(value).trim();
}

/** Auswahlliste auf einen Wert setzen; steht er nicht darin (außerhalb des Rasters, alter Wert), bleibt er sichtbar */
export function selectValue(/** @type {HTMLSelectElement} */ select, /** @type {string} */ value) {
  if (value && ![...select.options].some(o => o.value === value)) select.append(new Option(value, value));
  select.value = value;
}
