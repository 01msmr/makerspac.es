// @ts-check
// submission-check.js — dieselbe Vorprüfung für Formular und Admin-Karte: was hier durchgeht, soll der Übernahme-Ablauf nicht abweisen.
// Grenzen und Muster wie in tests/validate-locations.js (das die Grenzen von hier nimmt).

import { isHouseNumber, isPostcode, normalizePostcode } from './place.js';

/** Europa + Ukraine */
export const BOUNDS = { latMin: 34, latMax: 72, longMin: -11, longMax: 45 };

/** „miy.ch“ → „https://miy.ch“. Nur was wie eine Adresse aussieht (Name.Endung …); ein eigenes http(s):// und Unlesbares bleiben, wie sie sind */
export function withScheme(/** @type {string} */ text) {
  const t = text.trim();
  return /^(\/\/)?[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+(:\d+)?([/?#]|$)/u.test(t) ? `https://${t.replace(/^\/+/, '')}` : t;
}

const isUrl = text => /^https?:\/\/[^\s<>"]+\.[^\s<>"]+$/.test(text);
const inRange = (text, min, max) => { const n = Number(String(text).replace(',', '.')); return Number.isFinite(n) && n >= min && n <= max; };

/** „19:00“, „1900“ oder „900“ → gültige Uhrzeit? */
const isTime = text => { const m = /^(\d{1,2}):?(\d{2})$/.exec(text); return !!m && Number(m[1]) <= 23 && Number(m[2]) <= 59; };

/**
 * Leere Angaben werden nicht geprüft (Pflichtfelder prüft der Aufrufer).
 * @param {Record<string, string|undefined>} v country, plz, number, lat, long, url, spaceapi, events, time, founded
 * @returns {string[]} Namen der Felder, die so abgewiesen würden
 */
export function submissionProblems(v) {
  const bad = [];
  const check = (field, ok) => { if (v[field] && !ok(v[field])) bad.push(field); };
  check('lat', t => inRange(t, BOUNDS.latMin, BOUNDS.latMax));
  check('long', t => inRange(t, BOUNDS.longMin, BOUNDS.longMax));
  check('plz', t => isPostcode(normalizePostcode(t, v.country ?? ''), v.country ?? ''));
  check('number', isHouseNumber);
  for (const field of ['url', 'spaceapi', 'events']) check(field, isUrl);
  check('time', isTime);
  check('founded', t => /^(19|20)\d\d$/.test(t) && Number(t) <= new Date().getFullYear());
  return bad;
}
