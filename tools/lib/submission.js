// tools/lib/submission.js — Formular-Einsendung (Issue-Text) → neue Daten. Pur und getestet; Dateien liest tools/apply-submission.js.
// Regeln und Aufbau eines Eintrags kommen aus denselben Modulen wie Formular und Admin — hier steht nur, was der Ablauf selbst braucht.

import { cleanSpaceData, formBoxes, newSpaceEnrichment, newSpaceEntry, newSpaceErrors } from '../../admin/admin-lib.js';
import { WEEKDAY_NAMES } from '../../js/data/date-utils.js';
import { WORKSHOP_TYPES } from '../../js/data/workshop-types.js';
import { normalizePostcode } from '../../js/shared/place.js';
import { timeText } from '../../js/shared/space-fields.js';
import { isoDate, pairIncomplete, submissionProblems, withScheme } from '../../js/shared/submission-check.js';

const PROBLEM_TITLES = { plz: 'PLZ', number: 'Hausnummer', lat: 'Breite', long: 'Länge', url: 'Website', spaceapi: 'SpaceAPI', events: 'Kalender-URL', time: 'Uhrzeit', founded: 'Gründung' };

const LINK_PAIR = 'Website und Anzeigetext gehören zusammen — beide sind Pflicht';

/** Reihenfolge in locations.json: Land, PLZ, Name */
export const locationOrder = (a, b) => (a.loc?.country || '').localeCompare(b.loc?.country || '')
  || String(a.loc?.plz ?? '').localeCompare(String(b.loc?.plz ?? ''), undefined, { numeric: true }) || (a.name || '').localeCompare(b.name || '');

/** „### Feld\n\nWert“ → Feld (ohne „(optional)“) → neuer Wert. Änderungen stehen als „~~alt~~ → **neu**“. Geleert oder ohne Antwort = „“. */
export function submittedValues(body) {
  const values = new Map();
  for (const part of String(body ?? '').split(/^### /m).slice(1)) {
    const [head, ...rest] = part.split('\n');
    const raw = rest.join('\n').trim(), diff = /~~[\s\S]*?~~\s*→\s*\*\*([\s\S]*?)\*\*\s*$/.exec(raw);
    const value = diff ? diff[1].trim() : raw;
    values.set(head.trim().replace(/ \(optional\)$/, ''), ['_empty_', '_No response_', 'None'].includes(value) ? '' : value);
  }
  return values;
}

/** Angehakte Werkstätten → Schlüssel (ohne Groß-/Kleinschreibung: ältere Issues mit „Bike repair“) */
function workshopKeys(text) {
  const on = new Set(formBoxes(text).filter(b => b.checked).map(b => b.name.toLowerCase()));
  return Object.entries(WORKSHOP_TYPES).filter(([, type]) => on.has(type.label.toLowerCase())).map(([key]) => key);
}

const weekdayCode = name => { const i = WEEKDAY_NAMES.indexOf(name); return i < 0 ? '' : String(i); };
const sortById = enrichment => Object.fromEntries(Object.entries(enrichment).sort((a, b) => Number(a[0]) - Number(b[0])));
const fail = message => { throw new Error(message); };

/** Neuer Space. @returns {{locations: object[], enrichment: object, id: number, name: string}} — wirft mit dem Grund */
export function planAdd(body, locations, enrichment, { today }) {
  const v = submittedValues(body), get = label => v.get(label) ?? '';
  const data = cleanSpaceData({
    name: get('Name'), country: get('Country'), city: get('City'), plz: get('Postal code'), street: get('Street'), number: get('Street number'),
    ext: get('Address addition'), lat: get('Latitude'), long: get('Longitude'), style: get('Style'), website: get('Website (URL)'),
    linkText: get('Link display text'), init: get('Founded') && isoDate(get('Founded')), weekday: weekdayCode(get('Weekly open day')),
    time: get('Weekly open time') && timeText(get('Weekly open time')), events: get('Event calendar URL'), spaceapi: get('SpaceAPI Endpoint'),
    workshops: workshopKeys(get('Workshop types')), disabled: get('Space closed') === 'yes',
  });
  data.plz = normalizePostcode(data.plz, data.country);
  const errors = newSpaceErrors(data, locations);
  if (pairIncomplete(data.website, data.linkText)) errors.push(LINK_PAIR);
  if (errors.length) fail(errors.join('\n'));
  const id = Math.max(0, ...locations.map(l => Number(l.ID) || 0)) + 1;
  const entry = newSpaceEntry(data, id, today), more = newSpaceEnrichment(data);
  const list = [...locations], at = list.findIndex(l => locationOrder(l, entry) > 0);
  list.splice(at < 0 ? list.length : at, 0, entry);
  return { locations: list, enrichment: Object.keys(more).length ? sortById({ ...enrichment, [id]: more }) : enrichment, id, name: entry.name };
}

/** Änderung: nur eingesendete Felder. @returns {{locations: object[], enrichment: object, id: number, name: string}} — wirft mit dem Grund */
export function planUpdate(body, locations, enrichment, { today }) {
  const v = submittedValues(body), get = label => v.get(label) ?? '';
  const id = Number.parseInt(get('Existing ID'), 10);
  if (!id) fail('ID des Space fehlt oder ist ungültig');
  const index = locations.findIndex(l => l.ID === id);
  if (index < 0) fail(`Einen Space mit ID ${id} gibt es nicht`);
  // ein eingesendetes, aber leeres Feld des Paars wäre sonst still ignoriert
  if (['Website (URL)', 'Link display text'].some(label => v.has(label) && !v.get(label))) fail(LINK_PAIR);
  const space = structuredClone(locations[index]);
  const closing = get('Space closed') === 'yes';
  space.loc.street ??= {};
  space.link ??= {};

  const country = get('Country') || space.loc.country;
  const changed = {
    country, plz: get('Postal code') && normalizePostcode(get('Postal code'), country), number: get('Street number'),
    lat: get('Latitude'), long: get('Longitude'), url: withScheme(get('Website (URL)')), spaceapi: withScheme(get('SpaceAPI Endpoint')),
    events: withScheme(get('Event calendar URL')), time: get('Weekly open time'), founded: get('Founded') && isoDate(get('Founded')),
  };
  const bad = submissionProblems(changed);
  if (bad.length) fail(`Bitte prüfen: ${bad.map(k => PROBLEM_TITLES[k]).join(', ')}`);

  // Grunddaten: Leeres überschreibt nichts — außer beim Adresszusatz, den man entfernen können muss
  space.name = get('Name') || space.name;
  space.style = get('Style') || space.style;
  Object.assign(space.link, changed.url && { url: changed.url }, get('Link display text') && { text: get('Link display text') });
  Object.assign(space.loc, { country }, get('City') && { city: get('City') }, changed.plz && { plz: changed.plz },
    changed.lat && { lat: Number(changed.lat.replace(',', '.')) }, changed.long && { long: Number(changed.long.replace(',', '.')) });
  Object.assign(space.loc.street, get('Street') && { name: get('Street') }, changed.number && { number: changed.number }, v.has('Address addition') && { ext: get('Address addition') });
  space.dates = { ...space.dates, 'space.edited.latest': today, ...(v.has('Founded') && { 'space.init': changed.founded ? Number(changed.founded.replaceAll('-', '')) : 20010000 }) };
  if (closing) space.disabled = true;   // deaktivieren, nicht löschen
  else if (v.has('Space closed')) delete space.disabled;   // im Admin wieder aktiviert

  // Vollständige Adresse ist Pflicht (eine reine Schließungs-Meldung braucht keine)
  const missing = [['Straße', space.loc.street.name], ['Hausnummer', space.loc.street.number], ['PLZ', space.loc.plz], ['Ort', space.loc.city], ['Land', space.loc.country]]
    .filter(([, value]) => !value).map(([name]) => name);
  if (missing.length && !closing) fail(`Adresse unvollständig: ${missing.join(', ')}`);

  // Zusatzdaten: ein eingesendetes, leeres Feld entfernt die Angabe
  const more = structuredClone(enrichment[id] ?? {});
  if (v.has('Workshop types')) { const keys = workshopKeys(get('Workshop types')); if (keys.length) more.workshops = keys; else delete more.workshops; }
  if (v.has('SpaceAPI Endpoint')) { if (changed.spaceapi) more.spaceapi = { endpoint: changed.spaceapi }; else delete more.spaceapi; }
  if (v.has('Event calendar URL')) { if (changed.events) more.events = changed.events; else delete more.events; }
  if (v.has('Weekly open day') || v.has('Weekly open time')) {
    const day = v.has('Weekly open day') ? weekdayCode(get('Weekly open day')) : (more.weekly ? String(more.weekly.weekday) : '');
    const time = v.has('Weekly open time') ? Number(timeText(get('Weekly open time')).replace(':', '')) : (more.weekly?.time ?? 0);
    if (v.has('Weekly open day') && !day) delete more.weekly;   // „keins“
    else if (!day || !time) fail('Treffen: Wochentag und Uhrzeit gehören zusammen');
    else more.weekly = { weekday: Number(day), time };
  }
  const next = { ...enrichment, [id]: more };
  if (!Object.keys(more).length) delete next[id];

  const list = [...locations];
  list[index] = space;
  return { locations: list, enrichment: sortById(next), id, name: space.name };
}
