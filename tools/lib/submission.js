// tools/lib/submission.js — Formular-Einsendung (Issue-Text) → neue Daten. Pur und getestet; Dateien liest tools/apply-submission.js.
// Regeln und Aufbau eines Eintrags kommen aus denselben Modulen wie Formular und Admin — hier steht nur, was der Ablauf selbst braucht.

import { cleanSpaceData, formBoxes, newSpaceEnrichment, newSpaceEntry, newSpaceErrors } from '../../admin/admin-lib.js';
import { WEEKDAY_NAMES } from '../../js/data/date-utils.js';
import { WORKSHOP_TYPES } from '../../js/data/workshop-types.js';
import { normalizePostcode } from '../../js/shared/place.js';
import { INIT_PLACEHOLDER, ISSUE_LABELS as L, ISSUE_SECTIONS as S, timeText } from '../../js/shared/space-fields.js';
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
    name: get(L.name), country: get(L.country), city: get(L.city), plz: get(L.plz), street: get(L.street_name), number: get(L.street_number),
    ext: get(L.street_ext), lat: get(L.lat), long: get(L.long), style: get(L.style), website: get(L.url),
    linkText: get(L.url_text), init: get(L.founded) && isoDate(get(L.founded)), weekday: weekdayCode(get(L.weekly_weekday)),
    time: get(L.weekly_time) && timeText(get(L.weekly_time)), events: get(L.events_url), spaceapi: get(L.spaceapi),
    workshops: workshopKeys(get(S.workshops)), disabled: get(L.closed) === 'yes',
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
  const id = Number.parseInt(get(S.id), 10);
  if (!id) fail('ID des Space fehlt oder ist ungültig');
  const index = locations.findIndex(l => l.ID === id);
  if (index < 0) fail(`Einen Space mit ID ${id} gibt es nicht`);
  // ein eingesendetes, aber leeres Feld des Paars wäre sonst still ignoriert
  if ([L.url, L.url_text].some(label => v.has(label) && !v.get(label))) fail(LINK_PAIR);
  const space = structuredClone(locations[index]);
  const closing = get(L.closed) === 'yes';
  space.loc.street ??= {};
  space.link ??= {};

  const country = get(L.country) || space.loc.country;
  const changed = {
    country, plz: get(L.plz) && normalizePostcode(get(L.plz), country), number: get(L.street_number),
    lat: get(L.lat), long: get(L.long), url: withScheme(get(L.url)), spaceapi: withScheme(get(L.spaceapi)),
    events: withScheme(get(L.events_url)), time: get(L.weekly_time), founded: get(L.founded) && isoDate(get(L.founded)),
  };
  const bad = submissionProblems(changed);
  if (bad.length) fail(`Bitte prüfen: ${bad.map(k => PROBLEM_TITLES[k]).join(', ')}`);

  // Grunddaten: Leeres überschreibt nichts — außer beim Adresszusatz, den man entfernen können muss
  space.name = get(L.name) || space.name;
  space.style = get(L.style) || space.style;
  Object.assign(space.link, changed.url && { url: changed.url }, get(L.url_text) && { text: get(L.url_text) });
  Object.assign(space.loc, { country }, get(L.city) && { city: get(L.city) }, changed.plz && { plz: changed.plz },
    changed.lat && { lat: Number(changed.lat.replace(',', '.')) }, changed.long && { long: Number(changed.long.replace(',', '.')) });
  Object.assign(space.loc.street, get(L.street_name) && { name: get(L.street_name) }, changed.number && { number: changed.number }, v.has(L.street_ext) && { ext: get(L.street_ext) });
  space.dates = { ...space.dates, 'space.edited.latest': today, ...(v.has(L.founded) && { 'space.init': changed.founded ? Number(changed.founded.replaceAll('-', '')) : INIT_PLACEHOLDER }) };
  if (closing) space.disabled = true;   // deaktivieren, nicht löschen
  else if (v.has(L.closed)) delete space.disabled;   // im Admin wieder aktiviert

  // Vollständige Adresse ist Pflicht (eine reine Schließungs-Meldung braucht keine)
  const missing = [['Straße', space.loc.street.name], ['Hausnummer', space.loc.street.number], ['PLZ', space.loc.plz], ['Ort', space.loc.city], ['Land', space.loc.country]]
    .filter(([, value]) => !value).map(([name]) => name);
  if (missing.length && !closing) fail(`Adresse unvollständig: ${missing.join(', ')}`);

  // Zusatzdaten: ein eingesendetes, leeres Feld entfernt die Angabe
  const more = structuredClone(enrichment[id] ?? {});
  if (v.has(S.workshops)) { const keys = workshopKeys(get(S.workshops)); if (keys.length) more.workshops = keys; else delete more.workshops; }
  if (v.has(L.spaceapi)) { if (changed.spaceapi) more.spaceapi = { endpoint: changed.spaceapi }; else delete more.spaceapi; }
  if (v.has(L.events_url)) { if (changed.events) more.events = changed.events; else delete more.events; }
  if (v.has(L.weekly_weekday) || v.has(L.weekly_time)) {
    const day = v.has(L.weekly_weekday) ? weekdayCode(get(L.weekly_weekday)) : (more.weekly ? String(more.weekly.weekday) : '');
    const time = v.has(L.weekly_time) ? Number(timeText(get(L.weekly_time)).replace(':', '')) : (more.weekly?.time ?? 0);
    if (v.has(L.weekly_weekday) && !day) delete more.weekly;   // „keins“
    else if (!day || !time) fail('Treffen: Wochentag und Uhrzeit gehören zusammen');
    else more.weekly = { weekday: Number(day), time };
  }
  const next = { ...enrichment, [id]: more };
  if (!Object.keys(more).length) delete next[id];

  const list = [...locations];
  list[index] = space;
  return { locations: list, enrichment: sortById(next), id, name: space.name };
}
