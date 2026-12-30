// admin/admin-lib.js — pure Funktionen der Review-Seite (kein DOM, kein fetch → testbar)

import { submissionProblems, withScheme } from '../js/shared/submission-check.js';
import { SPACE_STYLES } from '../js/shared/space-fields.js';
import { WORKSHOP_TYPES } from '../js/data/workshop-types.js';
import { WEEKDAY_NAMES } from '../js/data/date-utils.js';
import { detectTypesLoose } from '../js/data/workshop-keywords.js';
import { calculateDistance, normalizePostcode, houseNumber } from '../js/shared/place.js';

export const REPO = '01msmr/makerspac.es';
export const OK_LABEL = 'ok';

/** YYYYMMDD (Zahl) → „YYYY-MM-DD“, sonst „–“ */
export function formatEditDate(n) {
  const s = String(n ?? '');
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : '–';
}
const editedRow = loc => ({ label: 'Zuletzt bearbeitet', ours: formatEditDate(loc?.dates?.['space.edited.latest']), proposed: '–', differs: false });
/** Logins der zugewiesenen Prüfer eines Issues (REST-Objekt) */
export const assigneesOf = issue => (issue?.assignees || []).map(a => a?.login).filter(Boolean);

export const PROBLEM_LABEL = 'problem'; // gesetzt von den Apply-Skripten, wenn ein Vorschlag nicht übernommen werden konnte

// Gleiche Regexe wie parseIssue() in tools/apply-spaceapi-issues.js
const RE_ID = /\*\*ID:\*\*\s*(\d+)/;
const RE_JSON = /```json\s*(\{[\s\S]*?\})\s*```/;

/** @returns {{ number:number, title:string, spaceId:number, endpoint:string, ok:boolean, url:string } | null} */
export function parseIssue(issue) {
  if (!issue?.title?.startsWith('SpaceAPI:') || issue.pull_request) return null;
  const body = issue.body || '';
  const id = body.match(RE_ID);
  const js = body.match(RE_JSON);
  if (!id || !js) return null;
  let endpoint;
  try { endpoint = JSON.parse(js[1]).spaceapi?.endpoint; } catch { return null; }
  if (typeof endpoint !== 'string' || !endpoint.startsWith('http')) return null;
  return {
    number: issue.number, title: issue.title, spaceId: parseInt(id[1], 10), endpoint,
    ok: (issue.labels || []).some(l => (typeof l === 'string' ? l : l?.name) === OK_LABEL),
    problem: (issue.labels || []).some(l => (typeof l === 'string' ? l : l?.name) === PROBLEM_LABEL),
    url: issue.html_url, assignees: assigneesOf(issue),
    updated: Date.parse(issue.updated_at) || 0,
  };
}

/** Schalter je Space (Häkchen im Admin): Issue mit JSON-Block {feld: wert}. SSOT, auch für tools/apply-disabled-issues.js */
const switchParser = (prefix, field, valid) => issue => {
  if (!issue?.title?.startsWith(prefix) || issue.pull_request) return null;
  const id = (issue.body || '').match(RE_ID), js = (issue.body || '').match(RE_JSON);
  if (!id || !js) return null;
  let value;
  try { value = JSON.parse(js[1])[field]; } catch { return null; }
  if (!valid(value)) return null;
  const has = n => (issue.labels || []).some(l => (typeof l === 'string' ? l : l?.name) === n);
  return {
    number: issue.number, title: issue.title, spaceId: parseInt(id[1], 10), [field]: value, reason: (issue.body.match(/^\*\*Grund:\*\* (.+)$/m) || [])[1] || '',
    ok: has(OK_LABEL), problem: has(PROBLEM_LABEL), url: issue.html_url, assignees: assigneesOf(issue), updated: Date.parse(issue.updated_at) || 0,
  };
};
export const parseDisabledIssue = switchParser('Deaktiviert:', 'disabled', v => typeof v === 'boolean');
export const parseSharesIssue = switchParser('Teilt Räume:', 'sharesWith', v => Array.isArray(v) && v.every(Number.isInteger));
/** Setzt den Wert im JSON-Block; null = kein Block */
const replaceSwitch = field => (body, value) => (RE_JSON.test(body) ? body.replace(RE_JSON, () => '```json\n' + JSON.stringify({ [field]: value }) + '\n```') : null);
export const replaceDisabled = replaceSwitch('disabled');
export const replaceShares = replaceSwitch('sharesWith');

// ─── Neue Spaces („Neuer Space:“-Issues, Label new-space) — Reiter „Kandidaten“, übernommen von tools/apply-newspace-issues.js ───
export const NEW_PREFIX = 'Neuer Space:';
export const NEW_LABEL = 'new-space';
export { SPACE_STYLES };
/** [Wert in loc-enrichment, deutsch]: Montag zuerst, Sonntag = 0 */
export const WEEKDAY_CHOICES = [['1', 'Montag'], ['2', 'Dienstag'], ['3', 'Mittwoch'], ['4', 'Donnerstag'], ['5', 'Freitag'], ['6', 'Samstag'], ['0', 'Sonntag']];
const NEAR_M = 50;   // näher als das: dasselbe Haus — derselbe Space nur, wenn auch die Website (oder der Name) passt

/** „Neuer Space:“-Issue: JSON-Block mit den Angaben (flach). Eine ID gibt es erst beim Übernehmen. */
export function parseNewSpaceIssue(issue) {
  if (!issue?.title?.startsWith(NEW_PREFIX) || issue.pull_request) return null;
  const js = (issue.body || '').match(RE_JSON);
  if (!js) return null;
  let data;
  try { data = JSON.parse(js[1]); } catch { return null; }
  if (!data || typeof data.name !== 'string') return null;
  const has = n => (issue.labels || []).some(l => (typeof l === 'string' ? l : l?.name) === n);
  return {
    number: issue.number, title: issue.title, data, labelled: has(NEW_LABEL),
    ok: has(OK_LABEL), problem: has(PROBLEM_LABEL), url: issue.html_url, assignees: assigneesOf(issue), updated: Date.parse(issue.updated_at) || 0,
  };
}

const oneLine = v => String(v ?? '').replace(/[\s`]+/g, ' ').trim();
const plainMarkdown = v => oneLine(v).replace(/([\\*_[\]()<>|~])/g, '\\$1').replace(/([@#])/g, '$1\u200b');

const EXTRA_TEXT = ['linkText', 'init', 'weekday', 'time', 'events', 'spaceapi'];   // „auch später“
const RE_STREET_NUMBER = /^(.*[^\d\s])\s+(\d+)(\s?[a-zA-Z]?(?:\s?[-/]\s?\d+[a-zA-Z]?)?|\s(?:bis|ter))$/;

/** Angaben säubern: nur bekannte Felder, einzeilig; lat/long als Zahl */
export function cleanSpaceData(d) {
  const out = Object.fromEntries(['name', 'style', 'website', 'country', 'city', 'plz', 'street', 'number', 'ext', 'osm', ...EXTRA_TEXT].map(k => [k, oneLine(d?.[k])]));
  out.style ||= 'for all';
  for (const k of ['website', 'events', 'spaceapi']) out[k] = withScheme(out[k]);
  const wanted = [d?.workshops ?? []].flat();
  out.workshops = Object.keys(WORKSHOP_TYPES).filter(k => wanted.includes(k));
  out.found = [d?.found ?? []].flat().map(oneLine).filter(Boolean);   // automatisch ausgefüllt (tools/enrich-newspace-issues.js)
  out.checked = oneLine(d?.checked);
  if (d?.disabled === true) out.disabled = true;   // nur true oder Feld weglassen
  for (const k of ['lat', 'long']) out[k] = Number(String(d?.[k] ?? '').replace(',', '.') || NaN);
  const split = !out.number && RE_STREET_NUMBER.exec(out.street);   // „Zielona 30a“ → Straße, Hausnummer, Zusatz
  if (split) Object.assign(out, { street: split[1].replace(/,$/, ''), number: split[2], ext: split[3].trim() || out.ext });
  return out;
}

/** Text des Issues: lesbar oben, maschinenlesbar im JSON-Block */
export function newSpaceBody(data) {
  const d = cleanSpaceData(data);
  return [
    `**Neuer Space:** ${plainMarkdown(d.name)}`,
    `**Adresse:** ${plainMarkdown(`${d.street} ${houseNumber(d.number, d.ext)}, ${d.plz} ${d.city}, ${d.country}`)}`,
    /^https?:\/\/[^\s<>]+$/.test(d.website) ? `**Website:** <${d.website}>` : '**Website:** fehlt',
    /^https:\/\/www\.openstreetmap\.org\/[\w/]+$/.test(d.osm) ? `**Quelle:** [OpenStreetMap](${d.osm}), © OpenStreetMap-Mitwirkende (ODbL)` : '',
    d.found.length ? `**Automatisch gefunden (bitte prüfen):** ${plainMarkdown(d.found.join(', '))}` : '',
    '', '```json', JSON.stringify(Object.fromEntries(Object.entries(d).filter(([k, v]) => ![...EXTRA_TEXT, 'workshops', 'found', 'checked'].includes(k) || v.length)), null, 2), '```',
  ].join('\n');
}

const sameText = (a, b) => oneLine(a).toLocaleLowerCase('de') === oneLine(b).toLocaleLowerCase('de');

const isNear = (d, l) => calculateDistance(d.lat, d.long, l.loc?.lat, l.loc?.long) * 1000 < NEAR_M;
const siteOf = url => String(url || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/[/?#].*$/, '').toLowerCase();

/** Andere Spaces im selben Haus: nur ein Hinweis (Vereine teilen sich oft eine Adresse) */
export function newSpaceNeighbours(data, locations) {
  const d = cleanSpaceData(data);
  return [...locations].filter(l => isNear(d, l)).map(l => `#${l.ID} ${l.name}`);
}

/** „30a“ im Nummernfeld → Nummer 30, Zusatz a */
function splitNumber(text) {
  const house = /^(\d+)\s*(\D.*)$/.exec(text);
  return house ? { number: house[1], ext: house[2] } : { number: text, ext: '' };
}

/** @returns {string[]} warum dieser Space so nicht übernommen werden kann ([] = in Ordnung) */
export function newSpaceErrors(data, locations) {
  const d = cleanSpaceData(data), errors = [];
  // Pflicht: Name, Website und die vollständige Adresse. Koordinaten bringt der Vorschlag mit.
  for (const [k, label] of [['name', 'Name'], ['website', 'Website'], ['street', 'Straße'], ['number', 'Hausnummer'], ['plz', 'PLZ'], ['city', 'Ort'], ['country', 'Land']]) if (!d[k]) errors.push(`${label} fehlt`);
  if (!SPACE_STYLES.includes(d.style)) errors.push(`Stil „${d.style}“ gibt es nicht`);
  // dieselbe Vorprüfung wie im Formular („30a“ teilt sich beim Übernehmen in Nummer und Zusatz, geprüft wird die Nummer)
  const bad = submissionProblems({ country: d.country, plz: normalizePostcode(d.plz, d.country), lat: d.lat ? String(d.lat) : '', long: d.long ? String(d.long) : '',
    url: d.website, events: d.events, spaceapi: d.spaceapi, number: splitNumber(d.number).number, founded: initNumber(d.init) ? String(initNumber(d.init)) : '' });
  if (bad.includes('number')) errors.push('Hausnummer: nur Ziffern, Buchstaben in den Zusatz');
  if (!d.lat || !d.long || bad.includes('lat') || bad.includes('long')) errors.push('Koordinaten fehlen oder liegen außerhalb Europas');
  if (bad.includes('plz')) errors.push(`PLZ passt nicht zu ${d.country}`);
  for (const [k, label] of [['url', 'Website'], ['events', 'Kalender-URL'], ['spaceapi', 'SpaceAPI-URL']]) if (bad.includes(k)) errors.push(`${label} ist keine Adresse mit http:// oder https://`);
  if (d.init && (!initNumber(d.init) || bad.includes('founded'))) errors.push('Gründung: Jahr („2015“) oder Datum („2015-03-01“)');
  if ((d.weekday !== '') !== (d.time !== '')) errors.push('Treffen: Wochentag und Uhrzeit gehören zusammen');
  else if (d.time && (!/^[0-6]$/.test(d.weekday) || !/^([01]?\d|2[0-3]):[0-5]\d$/.test(d.time))) errors.push('Treffen: Uhrzeit als „19:00“');
  const twin = !errors.length && [...locations].find(l => (sameText(l.name, d.name) && (sameText(l.loc?.city, d.city) || isNear(d, l)))
    || (isNear(d, l) && siteOf(d.website) !== '' && siteOf(d.website) === siteOf(l.link?.url)));
  if (twin) errors.push(`gibt es schon: #${twin.ID} ${twin.name}`);
  return errors;
}

/** „2015“, „2015-03-01“ oder „20150301“ → 20150301; sonst 0 */
export function initNumber(text) {
  const m = /^(19\d\d|20\d\d)(?:-?(0[1-9]|1[0-2])(?:-?(0[1-9]|[12]\d|3[01]))?)?$/.exec(oneLine(text));
  return m ? Number(`${m[1]}${m[2] || '01'}${m[3] || '01'}`) : 0;
}

/** Was nach loc-enrichment.json gehört (Werkstätten, Treffen, Kalender, SpaceAPI) — nur Ausgefülltes */
export function newSpaceEnrichment(data) {
  const d = cleanSpaceData(data);
  return {
    ...(d.workshops.length ? { workshops: d.workshops } : {}),
    ...(d.events ? { events: d.events } : {}),
    ...(d.spaceapi ? { spaceapi: { endpoint: d.spaceapi } } : {}),
    ...(d.weekday !== '' && d.time ? { weekly: { weekday: Number(d.weekday), time: Number(d.time.replace(':', '')) } } : {}),
  };
}


/** Eintrag für locations.json; today = YYYYMMDD als Zahl */
export function newSpaceEntry(data, id, today) {
  const d = cleanSpaceData(data);
  d.plz = normalizePostcode(d.plz, d.country);
  const house = splitNumber(d.number);
  Object.assign(d, { number: house.number, ext: house.ext + d.ext });
  return {
    name: d.name, ID: id,
    loc: { lat: d.lat, long: d.long, plz: d.plz, city: d.city, street: { name: d.street, number: d.number, ext: d.ext }, country: d.country },
    style: d.style,
    ...(d.disabled ? { disabled: true } : {}),
    ...(d.website ? { link: { url: d.website, text: d.linkText || d.website.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] } } : {}),
    dates: { 'space.init': initNumber(d.init) || 20010000, 'space.edited.latest': today },
  };
}

/** Anschrift aus einem Photon-Treffer (Umkehrsuche zu den Koordinaten); nur Gefundenes */
export function addressFromPhoton(properties = {}) {
  const p = /** @type {Record<string, string>} */ (properties);
  const found = { city: p.city || p.town || p.village || p.locality || '', plz: p.postcode || '', street: p.street || '', number: p.housenumber || '' };
  return Object.fromEntries(Object.entries(found).filter(([, v]) => v));
}

/** Webseite zu einem Listen-Eintrag: die des genannten Space („ID: 158“), sonst der erste fremde Link im Text (GitHub & Co. lassen sich nicht einbetten) */
export function itemPage(item, locations) {
  const id = /\bID:?\*{0,2}\s*(\d+)/.exec(`${item.title}\n${item.body || ''}`)?.[1];
  const known = id && locations.get(Number(id))?.link?.url;
  if (known) return known;
  return (item.body || '').match(/https?:\/\/[^\s<>()[\]"'`|]+/g)?.find(u => !/\/\/([\w-]+\.)*(github\.com|claude\.ai|claude\.com|openstreetmap\.org)(\/|$)/.test(u)) || '';
}

export const AUTO_APPLY_COUNT = 10;          // so viele ok-Vorschläge → sofort übernehmen
export const AUTO_APPLY_IDLE_MS = 60 * 60 * 1000; // oder 1 h ohne neuen ok-Vorschlag
// Frühestens so lange nach einem Start wieder: Scheitert der Lauf, bleiben die Vorschläge „ok“ und lösten sonst sofort den nächsten aus
export const AUTO_APPLY_RETRY_MS = 15 * 60 * 1000;

/**
 * Wann soll automatisch übernommen werden?
 * @param {number} okCount  Anzahl Issues mit Label ok
 * @param {number} lastOkAt Zeitpunkt (ms) des letzten neuen ok-Vorschlags
 * @param {number} now
 * @returns {number|null} null = nichts zu übernehmen, sonst Wartezeit in ms (0 = jetzt)
 */
export function autoApplyDelay(okCount, lastOkAt, now, lastStartAt = 0) {
  if (okCount <= 0) return null;
  const wanted = okCount >= AUTO_APPLY_COUNT ? 0 : Math.max(0, lastOkAt + AUTO_APPLY_IDLE_MS - now);
  return lastStartAt ? Math.max(wanted, lastStartAt + AUTO_APPLY_RETRY_MS - now) : wanted;   // nie dicht nacheinander starten
}

/** Ersetzt spaceapi.endpoint im JSON-Block des Bodys; null wenn kein Block / ungültige URL. */
export function replaceEndpoint(body, endpoint) {
  if (!/^https?:\/\/\S+$/.test(endpoint)) return null;
  const m = body.match(RE_JSON);
  if (!m) return null;
  let obj;
  try { obj = JSON.parse(m[1]); } catch { return null; }
  obj.spaceapi = { ...(obj.spaceapi || {}), endpoint };
  return body.replace(RE_JSON, () => '```json\n' + JSON.stringify(obj, null, 2) + '\n```');
}

export function distanceMeters(lat1, lon1, lat2, lon2) {
  const rad = x => x * Math.PI / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

const host = u => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };

/**
 * Vergleichszeilen „Aktuell“ vs. „Vorschlag“.
 * @param {object|undefined} loc      Eintrag aus locations.json
 * @param {object|undefined} current  loc-enrichment[ID].spaceapi
 * @param {object|null} data          live geladenes SpaceAPI-JSON (null = nicht ladbar)
 * @param {string} endpoint           vorgeschlagener Endpoint
 * @returns {{label:string, ours:string, proposed:string, differs:boolean}[]}
 */
export function buildComparison(loc, current, data, endpoint) {
  const dash = '–';
  const lat = data?.location?.lat, lon = data?.location?.lon;
  const dist = loc?.loc && typeof lat === 'number' && typeof lon === 'number'
    ? Math.round(distanceMeters(loc.loc.lat, loc.loc.long, lat, lon)) : null;
  const lc = data?.state?.lastchange;
  const rows = [
    { label: 'Name', ours: loc?.name ?? dash, proposed: data?.space ?? dash,
      differs: !!data && (loc?.name ?? '').toLowerCase() !== String(data.space ?? '').toLowerCase() },
    { label: 'Stadt', ours: loc?.loc?.city ?? dash, proposed: data?.location?.address ?? dash, differs: false },
    editedRow(loc),
    { label: 'Website', ours: loc?.link?.url ?? dash, proposed: data?.url ?? dash,
      differs: !!data?.url && host(data.url) !== host(loc?.link?.url ?? '') },
    { label: 'Koordinaten', ours: loc?.loc ? `${loc.loc.lat}, ${loc.loc.long}` : dash,
      proposed: lat != null ? `${lat}, ${lon}${dist != null ? ` (${dist} m)` : ''}` : dash,
      differs: dist != null && dist > 300 },
    { label: 'Endpoint', ours: current?.endpoint ?? dash, proposed: endpoint,
      differs: (current?.endpoint ?? '') !== endpoint },
    { label: 'Letzte Änderung', ours: dash,
      proposed: typeof lc === 'number' ? new Date(lc * 1000).toISOString().slice(0, 10) : dash, differs: false },
  ];
  // verdächtige Abweichungen (gelb) vs. normale Änderungen (rot→grün)
  return rows.map(r => ['Name', 'Website', 'Koordinaten'].includes(r.label) ? { ...r, warn: r.differs } : r);
}

/**
 * Was die vorgeschlagene SpaceAPI-Adresse über den Space meldet, neben unseren Einträgen (die unverändert bleiben).
 * Ohne die Adresse selbst (sie ist der Vorschlag) und ohne Zeilen ohne gemeldeten Wert: ein „–“ sah aus wie „wird gelöscht“.
 */
export function liveCompareRows(loc, current, data, endpoint) {
  return buildComparison(loc, current, data, endpoint).filter(r => r.label !== 'Endpoint' && r.proposed !== '–');
}

// ─── Workshop-Daten ([Workshop-Daten]-Issues, Label workshop-data) ───────────

const RE_WORKSHOPS = /```json\s*"workshops":\s*(\[[^\]]*\])\s*```/s;
const RE_APPROVED = /- \[x\] Freigegeben/i;
const RE_REPLACE = /\*\*Modus:\*\*\s*ersetzen/i; // vom Admin geschrieben: bestehende Workshops ersetzen/entfernen (siehe tools/apply-workshop-issues.js)
const RE_WEBSITE = /\*\*Website:\*\*\s*(\S+)/;
const RE_ROW = /^\|\s*`([^`]+)`\s*\|\s*(.*?)\s*\|\s*\*\*(\w+)\*\*\s*\|\s*(.*?)\s*\|\s*$/;

const RE_EVENT_PAGE = /vortr[aä]e?g|talks?\b|termin|event|veranstalt|kalender|calendar|blog|news|aktuell|archiv/i;
const RE_COURSE_PAGE = /kurs|course|workshop|regelm/i;   // laufende Angebote stehen oft auch unter „Veranstaltungen“
const RE_DATES = /\b(\d{1,2})\.\s?(\d{1,2})\.\s?(20\d\d|\d\d)\b|\b(20\d\d)-(\d\d)-(\d\d)\b/g;
const OLD_MS = 2 * 365 * 24 * 3600e3;

/**
 * Schwache Fundstelle? Stichwort nur auf Vortrags-/Termin-/Blogseiten, oder nur EINE Quelle mit altem Datum daneben
 * (Vortrag über VR ≠ VR-Werkstatt). Solche Typen werden im Admin gezeigt, aber nicht vorab angehakt.
 * @returns {string} Grund oder ''
 */
export function weakEvidence(row, quote, now = Date.now()) {
  const src = String(row?.sources || '').split(',').map(s => s.trim()).filter(Boolean);
  if (src.length && src.every(s => RE_EVENT_PAGE.test(s) && !RE_COURSE_PAGE.test(s))) return 'nur auf einer Vortrags-, Termin- oder Blogseite gefunden';
  const dates = [...String(quote || '').matchAll(RE_DATES)]
    .map(m => (m[4] ? Date.UTC(+m[4], m[5] - 1, +m[6]) : Date.UTC(m[3].length === 2 ? 2000 + +m[3] : +m[3], m[2] - 1, +m[1])));
  if (src.length === 1 && dates.length && now - Math.max(...dates) > OLD_MS) return `alter Termin (${new Date(Math.max(...dates)).getUTCFullYear()})`;
  return '';
}

/** Quellen einer Fundstelle („/pfad, homepage, wiki.example.org/x“) → Links; nur http(s). @returns {{label:string,url:string}[]} */
export function sourceLinks(sources, website) {
  return String(sources || '').split(',').map(s => s.trim()).filter(Boolean).flatMap(label => {
    try {
      const url = label === 'homepage' ? new URL(website)
        : /^https?:/i.test(label) || label.startsWith('/') ? new URL(label, website) : new URL(`https://${label}`);
      return /^https?:$/.test(url.protocol) ? [{ label: label === 'homepage' ? 'Startseite' : label, url: url.href }] : [];
    } catch { return []; }
  });
}

/** Evidenz-Block („**typ:** "…Textstelle…"“ je Absatz) → Textstelle je Typ. @returns {Record<string,string>} */
export function evidenceByType(evidence) {
  return Object.fromEntries([...String(evidence || '').matchAll(/\*\*([\w-]+):\*\*\s*([\s\S]*?)(?=\s*\*\*[\w-]+:\*\*|\s*$)/g)]
    .map(m => [m[1], m[2].replace(/\s+/g, ' ').replace(/^"|"$/g, '')]));
}

/** @returns {{number:number,title:string,spaceId:number,workshops:string[],ok:boolean,url:string,updated:number,website:string,rows:object[],evidence:string}|null} */
export function parseWorkshopIssue(issue) {
  if (!issue?.title?.startsWith('[Workshop-Daten]') || issue.pull_request) return null;
  const body = issue.body || '';
  const id = body.match(RE_ID);
  const js = body.match(RE_WORKSHOPS);
  if (!id || !js) return null;
  let workshops;
  try { workshops = JSON.parse(js[1]); } catch { return null; }
  const replace = RE_REPLACE.test(body);
  if (!Array.isArray(workshops) || (workshops.length === 0 && !replace) || workshops.some(w => typeof w !== 'string')) return null;
  const rows = body.split('\n').map(l => l.match(RE_ROW)).filter(Boolean)
    .map(m => ({ type: m[1], keywords: m[2], confidence: m[3], sources: m[4] }));
  const ev = body.match(/### Evidenz\s*([\s\S]*?)(?=\n### |\n```|$)/);
  return {
    number: issue.number, title: issue.title, spaceId: parseInt(id[1], 10), workshops, replace,
    ok: RE_APPROVED.test(body) || (issue.labels || []).some(l => (typeof l === 'string' ? l : l?.name) === OK_LABEL),
    problem: (issue.labels || []).some(l => (typeof l === 'string' ? l : l?.name) === PROBLEM_LABEL),
    url: issue.html_url, assignees: assigneesOf(issue), updated: Date.parse(issue.updated_at) || 0,
    website: body.match(RE_WEBSITE)?.[1] ?? '', rows, evidence: ev ? ev[1].trim() : '',
  };
}

/** "3d, laser;wood" → {list, invalid}; list nur mit gültigen, eindeutigen Typen */
export function parseWorkshopList(text) {
  const parts = [...new Set(String(text).toLowerCase().split(/[\s,;]+/).filter(Boolean))];
  return { list: parts.filter(p => p in WORKSHOP_TYPES), invalid: parts.filter(p => !(p in WORKSHOP_TYPES)) };
}

/**
 * Freitext → Workshop-Typen: gültige Typ-Kürzel (z. B. "3d, laser"), Stichwörter ("Lasercutter", "Nähmaschine") UND lockere Begriffe ("HOLZ", "FABLAB").
 * @returns {string[]} eindeutig, in der Reihenfolge von WORKSHOP_TYPES
 */
export function detectFromText(text) {
  const found = new Set([...parseWorkshopList(text).list, ...detectTypesLoose(text)]);
  return Object.keys(WORKSHOP_TYPES).filter(t => found.has(t));
}

/**
 * Ersetzt die Workshop-Liste im JSON-Block; null wenn Liste ungültig oder Block fehlt.
 * replace=true: schreibt zusätzlich „**Modus:** ersetzen“ (bestehende Workshops ersetzen; leere Liste = entfernen),
 * replace=false entfernt die Zeile wieder. Eine leere Liste ist nur mit replace=true erlaubt.
 */
export function replaceWorkshops(body, list, replace = false) {
  if (!Array.isArray(list) || (list.length === 0 && !replace) || list.some(w => !(w in WORKSHOP_TYPES))) return null;
  if (!RE_WORKSHOPS.test(body)) return null;
  return setModeMarker(body.replace(RE_WORKSHOPS, () => '```json\n"workshops": ' + JSON.stringify(list) + '\n```'), replace);
}

/** Zeile „**Modus:** ersetzen“ direkt unter die ID-Zeile schreiben (replace=true) bzw. entfernen (false) — idempotent */
export function setModeMarker(body, replace) {
  const out = body.replace(/\n\*\*Modus:\*\*[^\n]*/gi, '');
  return replace ? out.replace(RE_ID, m => `${m}\n**Modus:** ersetzen`) : out;
}

// ─── URL-Scan (Workflow scan-workshop-url.yml → Kommentar am Issue) ───────────

/** true, wenn der Text nur aus einer http(s)-URL besteht */
export function looksLikeUrl(text) {
  return /^https?:\/\/\S+$/i.test(String(text).trim());
}

/** Kommentar-Text, den der Scan-Workflow ans Issue schreibt (Marker + JSON-Block). */
export function buildScanComment(scanId, url, result) {
  const scan = result.error
    ? { id: scanId, url, error: String(result.error) }
    : { id: scanId, url, types: result.types, evidence: result.evidence ?? {}, pages: result.pages ?? 0 };
  return `<!-- scan:${scanId} -->\nURL-Scan: ${url}\n\n\`\`\`json\n${JSON.stringify({ scan }, null, 2)}\n\`\`\`\n`;
}

/** @returns {{types?:string[], evidence?:object, pages?:number, error?:string}|null} null = Kommentar gehört nicht zu scanId */
export function parseScanComment(body, scanId) {
  if (!String(body).includes(`<!-- scan:${scanId} -->`)) return null;
  const m = body.match(RE_JSON);
  if (!m) return { error: 'Scan-Ergebnis nicht lesbar' };
  try {
    const scan = JSON.parse(m[1]).scan;
    if (scan.error) return { error: scan.error };
    return { types: (scan.types || []).filter(t => t in WORKSHOP_TYPES), evidence: scan.evidence || {}, pages: scan.pages || 0 };
  } catch { return { error: 'Scan-Ergebnis nicht lesbar' }; }
}

// ─── Kalenderlink ("Kalenderlink:"-Issues, Label data-update) ───────────────

const RE_EVENTS = /```json\s*\{\s*"events":\s*"([^"]*)"\s*\}\s*```/s;
const RE_CONFIDENCE = /\|\s*(high|medium|low)\s*\|/i;

/** @returns {{number:number,title:string,spaceId:number,events:string,ok:boolean,url:string,updated:number,website:string,confidence:string}|null} */
export function parseCalendarIssue(issue) {
  if (!issue?.title?.startsWith('Kalenderlink:') || issue.pull_request) return null;
  const body = issue.body || '';
  const id = body.match(RE_ID);
  const ev = body.match(RE_EVENTS);
  const replace = RE_REPLACE.test(body);
  // leere URL ist nur im Modus „ersetzen“ gültig (= Kalenderlink entfernen); ohne Fund (null) → Listen-Reiter
  if (!id || !ev || (ev[1] === '' ? !replace : !/^https?:\/\//.test(ev[1]))) return null;
  return {
    number: issue.number, title: issue.title, spaceId: parseInt(id[1], 10), events: ev[1], replace,
    ok: (issue.labels || []).some(l => (typeof l === 'string' ? l : l?.name) === OK_LABEL),
    problem: (issue.labels || []).some(l => (typeof l === 'string' ? l : l?.name) === PROBLEM_LABEL),
    url: issue.html_url, assignees: assigneesOf(issue), updated: Date.parse(issue.updated_at) || 0,
    website: body.match(RE_WEBSITE)?.[1] ?? '', confidence: body.match(RE_CONFIDENCE)?.[1]?.toLowerCase() ?? '',
  };
}

/**
 * Ersetzt die events-URL im JSON-Block; null bei ungültiger URL / fehlendem Block.
 * replace=true: schreibt zusätzlich „**Modus:** ersetzen“ (vorhandenen Kalenderlink ersetzen; leere URL = entfernen),
 * replace=false entfernt die Zeile wieder. Eine leere URL ist nur mit replace=true erlaubt.
 */
export function replaceEvents(body, url, replace = false) {
  if (url === '' ? !replace : (!/^https?:\/\/\S+$/.test(url) || url.includes('"'))) return null;
  if (!RE_EVENTS.test(body)) return null;
  return setModeMarker(body.replace(RE_EVENTS, () => '```json\n{\n  "events": "' + url + '"\n}\n```'), replace);
}

// ─── Treffen (Weekly + Gründung) ─────────────────────────────────────────

const WEEKDAY_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];   // Index = Wochentag (0 = Sonntag, wie date-utils.js)
const RE_WEEKLY_BLOCK = /```json\s*(\{[\s\S]*?\})\s*```/;

/** 1900 → "19:00" */
export const formatTime = t => String(t).padStart(4, '0').replace(/(\d\d)(\d\d)/, '$1:$2');

/** Weekly als Text: "Di 19:00" (kein Wert / Platzhalter → "–") */
export function formatWeekly(w) {
  return w && w.weekday >= 0 && w.weekday <= 6 && w.time ? `${WEEKDAY_SHORT[w.weekday]} ${formatTime(w.time)}` : '–';
}

/** @returns {{number,title,spaceId,weekly?,init?,ok,problem,url,updated,website}|null} */
export function parseWeeklyIssue(issue) {
  if (!issue?.title?.startsWith('Treffen-Daten:') || issue.pull_request) return null;
  const body = issue.body || '';
  const id = body.match(RE_ID), js = body.match(RE_WEEKLY_BLOCK);
  if (!id || !js) return null;
  let v;
  try { v = JSON.parse(js[1]); } catch { return null; }
  // `"weekly": null` = Treffen entfernen (vom Admin geschrieben: „kein weekly“)
  const weekly = v.weekly === null ? null : (v.weekly && Number.isInteger(v.weekly.weekday) ? { weekday: v.weekly.weekday, time: v.weekly.time } : undefined);
  const init = Number.isInteger(v['space.init']) ? v['space.init'] : undefined;
  if (weekly === undefined && init === undefined) return null;
  return {
    number: issue.number, title: issue.title, spaceId: parseInt(id[1], 10), weekly, init,
    ok: (issue.labels || []).some(l => (typeof l === 'string' ? l : l?.name) === OK_LABEL),
    problem: (issue.labels || []).some(l => (typeof l === 'string' ? l : l?.name) === PROBLEM_LABEL),
    url: issue.html_url, assignees: assigneesOf(issue), updated: Date.parse(issue.updated_at) || 0, website: body.match(RE_WEBSITE)?.[1] ?? '',
    evidence: weeklyEvidence(body),
  };
}

/** Zeilen der „Gefunden“-Tabelle (| Was | Wert | Confidence | Quelle |) → [{what, value, confidence, source}] */
export function weeklyEvidence(body) {
  return String(body).split('\n').map(l => l.match(/^\|\s*(Weekly|Gründung)\s*\|\s*(.*?)\s*\|\s*(high|medium|low)\s*\|\s*(.*?)\s*\|\s*$/))
    .filter(Boolean).map(m => ({ what: m[1], value: m[2], confidence: m[3], source: m[4] }));
}

/**
 * "Di 19:00, 2015" → {weekly?, init?}; null bei Unlesbarem. Wochentag: So/Mo/…/Sa bzw. ausgeschrieben;
 * Gründung: YYYY (→ YYYY0101), YYYY-MM (→ YYYYMM01), YYYY-MM-DD oder YYYYMMDD.
 */
export function parseWeeklyInput(text) {
  const out = {};
  for (const part of String(text).split(/[,;|]/).map(x => x.trim()).filter(Boolean)) {
    let m;
    if (/^kein\s+weekly$/i.test(part)) { out.weekly = null; continue; }   // Treffen entfernen
    if ((m = part.match(/^([A-Za-zäöü]{2,10})\.?\s+(\d{1,2})[:.](\d{2})$/))) {
      const w = WEEKDAY_SHORT.findIndex(d => d.toLowerCase() === m[1].toLowerCase().slice(0, 2)) ;
      const long = WEEKDAY_NAMES.findIndex(d => d.toLowerCase() === m[1].toLowerCase());
      const de = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'].indexOf(m[1].toLowerCase());
      const weekday = de >= 0 ? de : long >= 0 ? long : (m[1].length === 2 ? w : -1);
      const h = parseInt(m[2], 10), min = parseInt(m[3], 10);
      if (weekday < 0 || h > 23 || min > 59) return null;
      out.weekly = { weekday, time: h * 100 + min };
    } else if ((m = part.match(/^((?:19|20)\d{2})(?:-?(\d{2}))?(?:-?(\d{2}))?$/))) {
      const mo = m[2] ? parseInt(m[2], 10) : 1, d = m[3] ? parseInt(m[3], 10) : 1;
      if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
      out.init = parseInt(m[1], 10) * 10000 + mo * 100 + d;
    } else return null;
  }
  return out.weekly || out.weekly === null || out.init !== undefined ? out : null;
}

/** Ersetzt den JSON-Block durch den geparsten Text; null bei ungültiger Eingabe / fehlendem Block. */
export function replaceWeekly(body, text) {
  const v = parseWeeklyInput(text);
  if (!v || !RE_WEEKLY_BLOCK.test(body)) return null;
  const block = {};
  if (v.weekly !== undefined) block.weekly = v.weekly;   // null = Treffen entfernen
  if (v.init !== undefined) block['space.init'] = v.init;
  return body.replace(RE_WEEKLY_BLOCK, () => '```json\n' + JSON.stringify(block, null, 2) + '\n```');
}

// ─── Listen-Reiter (alles ohne eigenen Review-Ablauf; nur Anzeige + Link zu GitHub) ─

/** [Schlüssel, Reiter-Name, Überschrift] */
export const INBOX_GROUPS = [
  ['candidate', 'Kandidaten', 'Neue Spaces prüfen'],
  ['pr', 'PRs', 'Pull Requests'],
  ['add', 'Neu', 'Neuer Space (Formular)'],
  ['update', 'Änderung', 'Änderung an Space (Formular)'],
  ['calendar0', 'Kalender ohne Fund', 'Kalenderlink ohne gefundene URL'],
  ['data', 'Daten', 'Datenvorschläge (Weekly / Gründung)'],
  ['other', 'Sonstige', 'Sonstige Issues'],
];

const hasLabel = (item, name) => (item.labels || []).some(l => (typeof l === 'string' ? l : l?.name) === name);

// ─── Fremde Absender: nie mit eigenen Vorschlägen verwechseln ───

export const ANON_LABEL = 'anonym';   // setzt submit/issue.php (Einsendung ohne GitHub-Konto; Autor ist dann formal der Schlüssel-Inhaber)
const INSIDERS = ['OWNER', 'MEMBER', 'COLLABORATOR'];
const FORM_TITLE = /^(neuer Makerspace|update makerspace):/i;

/** Kommt das von außen? → Kennzeichen für die Anzeige, sonst null */
export function senderOf(item) {
  if (hasLabel(item, ANON_LABEL)) return 'Fremd: ohne Konto';
  const from = item.author_association;
  return from && !INSIDERS.includes(from) && item.user?.type !== 'Bot' ? `Fremd: ${item.user?.login ?? '?'}` : null;
}

/** Einsendung über das Formular (auch eine eigene) */
export const isFormIssue = item => hasLabel(item, ANON_LABEL) || FORM_TITLE.test(item?.title || '');

/** Noch nicht angenommene Formular-Änderung an einem vorhandenen Space → Space-ID, sonst null */
export function externalUpdate(item) {
  if (item.pull_request || hasLabel(item, 'update-space')) return null;
  const m = /^update makerspace:.*\(ID (\d+)\)$/i.exec(item.title || '');
  return m ? Number(m[1]) : null;
}

/** Die Werkstatt-Häkchen einer Einsendung (alle, angehakt oder nicht) */
export const formBoxes = body => [...String(body ?? '').matchAll(/^- \[([ x])\] (.+)$/gim)].map(m => ({ name: m[2].trim(), checked: m[1] !== ' ' }));

/** Werkstätten als Checkbox-Liste, wie das Formular sie schreibt */
const boxLines = on => Object.values(WORKSHOP_TYPES).map(({ label }) => `- [${on.has(label) ? 'x' : ' '}] ${label}`).join('\n');

/**
 * Geprüfte Werte in den Text zurückschreiben. `values`: Feld → Text, Set (Werkstätten) oder null (nicht übernehmen).
 * Felder, die nicht vorkommen, bleiben unberührt.
 */
export function rewriteFormBody(body, values) {
  const isNew = !/^### Existing ID$/m.test(body);
  const clean = v => String(v).replace(/[\r\n]+/g, ' ').replace(/~~|\*\*|→/g, '').trim();
  const [intro, ...parts] = String(body ?? '').split(/^(?=### )/m);
  const present = new Set();
  const text = intro + parts.map(part => {
    const head = part.split('\n', 1)[0];
    const name = head.slice(4).trim().replace(/ \(optional\)$/, ''), label = name === 'Workshop types' ? 'Workshops' : name;
    present.add(label);
    if (!values.has(label)) return part;
    const value = values.get(label), text = part.slice(head.length).trim();
    if (value === null) return isNew ? `${head}\n\n_No response_\n\n` : '';
    if (label === 'Workshops') { const on = new Set([...value].map(n => n.toLowerCase())); return `${head}\n\n${formBoxes(text).map(b => `- [${on.has(b.name.toLowerCase()) ? 'x' : ' '}] ${b.name}`).join('\n')}\n\n`; }
    const diff = text.match(/^~~[\s\S]*?~~ → /);
    return `${head}\n\n${diff ? `${diff[0]}**${clean(value) || '_empty_'}**` : clean(value) || '_No response_'}\n\n`;
  }).join('').trimEnd();
  // Im Admin ergänzt (fehlende Adressteile eines Eintrags): Abschnitt anhängen
  const added = [...values].filter(([label, value]) => !present.has(label) && (value instanceof Set || (typeof value === 'string' && (clean(value) || !isNew))))
    .map(([label, value]) => (value instanceof Set ? `### Workshop types (optional)\n\n${boxLines(value)}` : `### ${label}\n\n${isNew ? clean(value) : `~~_empty_~~ → **${clean(value) || '_empty_'}**`}`));
  return [text, ...added].join('\n\n');
}

/** Angaben aus dem Text einer Formular-Einsendung; `old` = null bei einem neuen Space @returns {{label:string, old:string|null, value:string}[]} */
export function formEdits(body) {
  return String(body ?? '').split(/^### /m).slice(1).flatMap(part => {
    const [head, ...rest] = part.split('\n');
    const label = head.trim().replace(/ \(optional\)$/, ''), text = rest.join('\n').trim();
    if (!text || text === '_No response_' || label === 'Existing ID' || label === 'Workshops submitted') return [];
    if (label === 'Workshop types') {
      const on = [...text.matchAll(/^- \[x\] (.+)$/gim)].map(m => m[1].trim());
      return [{ label: 'Workshops', old: null, value: on.join(', ') || '(keine)' }];
    }
    const diff = text.match(/^~~([\s\S]*?)~~ → \*\*([\s\S]*?)\*\*$/);
    const plain = v => (v === '_empty_' ? '(leer)' : v);
    return [diff ? { label, old: plain(diff[1]), value: plain(diff[2]) } : { label, old: null, value: text }];
  });
}

/** Gruppe eines offenen Issues/PRs; null = hat einen eigenen Review-Reiter (SpaceAPI / Workshops / Kalender). */
export function classifyItem(item) {
  const title = item?.title || '';
  if (item.pull_request) return 'pr';
  // vor allen Titel-Regeln: Fremdes landet nie bei den eigenen Vorschlägen. Offene Änderungen stehen beim Space (Reiter „Spaces“)
  if (externalUpdate(item)) return null;
  if (isFormIssue(item)) return hasLabel(item, 'update-space') ? 'update' : 'add';
  if (title.startsWith('SpaceAPI:') || title.startsWith('[Workshop-Daten]')) return null;
  if (title.startsWith(NEW_PREFIX)) {   // nur mit Label (setzen kann es nur, wer Schreibrechte hat)
    const p = parseNewSpaceIssue(item);
    return !p ? 'data' : !p.labelled ? 'other' : p.ok ? null : 'candidate';
  }
  if (title.startsWith('Deaktiviert:')) return parseDisabledIssue(item) ? null : 'data';
  if (title.startsWith('Kalenderlink:')) return parseCalendarIssue(item) ? null : 'calendar0';
  if (title.startsWith('Treffen-Daten:')) return parseWeeklyIssue(item) ? null : 'data';
  if (title.startsWith('Datenvorschlag:')) return 'data';
  if (hasLabel(item, 'add-space')) return 'add';
  if (hasLabel(item, 'update-space')) return 'update';
  return 'other';
}

/** @returns {Record<string, object[]>} Gruppe → Einträge (leere fehlen); nur echte GitHub-Links */
export function groupInbox(items) {
  const out = {};
  for (const item of items) {
    const g = classifyItem(item);
    if (!g || !/^https:\/\/github\.com\//.test(item.html_url || '')) continue;
    (out[g] ??= []).push(item);
  }
  return out;
}

// ─── Probleme (nicht lösbar durch y/n: fehlgeschlagene Läufe, hängende ok-Issues, Grund zurückgekehrter Vorschläge) ───

const BAD_CONCLUSIONS = new Set(['failure', 'timed_out', 'startup_failure']);

/**
 * Ungelöste Workflow-Fehler: je Workflow zählt nur der NEUESTE abgeschlossene Lauf der letzten `hours` Stunden —
 * ein späterer grüner Lauf löst den Fehler auf. Bekanntes Rauschen (Bot-PR-Check, ADR-007) wird ausgeblendet.
 * @returns {{name:string,url:string,at:string,title:string,branch:string}[]}
 */
export function failedRuns(runs, now, hours = 24) {
  const since = now - hours * 3600e3;
  const latest = new Map();
  for (const r of runs) {
    if (r.status !== 'completed' || Date.parse(r.created_at) < since) continue;
    if (r.event === 'pull_request' && /^(update|add)-space-id-/.test(r.head_branch || '')) continue;
    const key = r.path || r.name;
    const cur = latest.get(key);
    if (!cur || Date.parse(r.created_at) > Date.parse(cur.created_at)) latest.set(key, r);
  }
  return [...latest.values()].filter(r => BAD_CONCLUSIONS.has(r.conclusion))
    .map(r => ({ name: r.name, url: r.html_url, at: r.created_at, title: r.display_title || '', branch: r.head_branch || '' }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** Offene Issues mit Label ok, die seit über `hours` Stunden nicht übernommen wurden (Cron/Workflow hängt?) */
export function stuckOk(items, now, hours = 2) {
  return items.filter(i => !i.pull_request && hasLabel(i, OK_LABEL) && now - Date.parse(i.updated_at) > hours * 3600e3)
    .map(i => ({ number: i.number, title: i.title, url: i.html_url, hours: Math.floor((now - Date.parse(i.updated_at)) / 3600e3) }));
}

/** Grund, warum ein Vorschlag zurückkam: letzter Bot-Kommentar („Nicht übernommen …“ / „Endpoint nicht erreichbar …“) */
export function problemReason(comments) {
  const bot = (comments || []).filter(c => c.user?.type === 'Bot' || /\[bot\]$/.test(c.user?.login || ''));
  const hit = [...bot].reverse().find(c => /^(Nicht übernommen|Endpoint nicht erreichbar)/.test(c.body || ''));
  return hit ? hit.body.trim().slice(0, 600) : '';
}

// ─── Prüfer (Identität, Rolle, Sperre, Prüfpfad) ─────────────────────────────────

/**
 * Rolle aus den Rechten des angemeldeten Nutzers (GET /repos/{repo} → permissions):
 * Admin = Schreibrecht oder mehr (darf „Übernehmen“/Workflow starten); Reviewer = Triage/Lesen (ok, verwerfen, korrigieren;
 * übernommen wird dann automatisch durch den Cron).
 * @param {{admin?:boolean, maintain?:boolean, push?:boolean, triage?:boolean, pull?:boolean}|undefined} perms
 * @returns {{role:'admin'|'reviewer', canApply:boolean}}
 */
export function roleFromPermissions(perms) {
  const canApply = !!(perms?.admin || perms?.maintain || perms?.push);
  return { role: canApply ? 'admin' : 'reviewer', canApply };
}

export const LOCK_TTL_MS = 30 * 60 * 1000;   // „in Bearbeitung“ verfällt nach 30 min ohne Änderung (Tab zu, Rechner aus)

/**
 * Wer bearbeitet das Issue gerade? Zuweisung an einen ANDEREN Prüfer, jünger als LOCK_TTL_MS.
 * @param {{assignees?:string[], updated?:number}} p geparster Vorschlag
 * @returns {{by:string, minutes:number}|null}
 */
export function lockOf(p, me, now = Date.now(), ttl = LOCK_TTL_MS) {
  const other = (p?.assignees || []).find(a => a && a.toLowerCase() !== String(me || '').toLowerCase());
  if (!other || !p.updated || now - p.updated >= ttl) return null;
  return { by: other, minutes: Math.max(0, Math.round((now - p.updated) / 60000)) };
}

const AUDIT = { ok: '✓ ok (zur Übernahme freigegeben)', adjust: '✎ angepasst + ok', reject: '✗ verworfen', create: '➕ im Admin angelegt', undo: '↩ rückgängig gemacht', later: '' };
/** Kommentar für den Prüfpfad: „✓ ok … — @login (Admin-Review)“ */
export const auditComment = (login, type) => `${AUDIT[type] ?? type} — @${login} (Admin-Review)`;
