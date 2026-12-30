// @ts-check
// space-fields.js — Auswahlwerte eines Space: EINE Definition für Formular, Admin und Prüfungen.
// Die GitHub-Vorlage kann nicht importieren; tests/space-fields.test.js hält sie gleich.

import { POSTCODE_FORMATS } from './place.js';
import { WEEKDAY_NAMES } from '../data/date-utils.js';

/** Länder = alle, für die es ein PLZ-Muster gibt (dazu im Formular „other“) */
export const COUNTRIES = Object.keys(POSTCODE_FORMATS);
export const SPACE_STYLES = ['for all', 'for youth', 'for students', 'commercial'];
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
