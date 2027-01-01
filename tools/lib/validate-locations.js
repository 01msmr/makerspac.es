// tools/lib/validate-locations.js
// Validiert locations.json gegen ein definiertes Schema (keine externen Abhängigkeiten).
// locations.json enthält NUR Grunddaten (ID, name, loc, style, link, dates); Zusatzdaten (Workshops, Kalender, SpaceAPI,
// Weekly) gehören in loc-enrichment.json und sind hier ein Fehler (siehe adr/008).
// Läuft mit: node tools/lib/validate-locations.js
// Oder als Teil von: npm run validate

import { POSTCODE_FORMATS, isHouseNumber, isPostcode } from '../../js/shared/place.js';
import { INIT_PLACEHOLDER } from '../../js/shared/space-fields.js';
import { LEGACY_STYLES, SPACE_STYLES } from '../../js/search/filter-config.js';
import { BOUNDS } from '../../js/shared/submission-check.js';
import { readFileSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const locationsPath = path.join(__dirname, '..', '..', 'locations.json');

// ─── Erlaubte Werte ───────────────────────────────────────────────────────

const VALID_STYLES = new Set([
  ...SPACE_STYLES,
  ...LEGACY_STYLES,   // Übergangs-Werte (akzeptiert, aber deprecated)
]);

// Erlaubte Top-Level-Felder (alles andere gehört ins Enrichment bzw. ist unbekannt)
const ALLOWED_FIELDS = new Set(['name', 'ID', 'loc', 'style', 'link', 'dates', 'disabled', 'sharesWith']);
const ENRICHMENT_FIELDS = new Set(['workshops', 'events', 'spaceapi', 'weekly']);
// dates: space.init (Gründung, optional, INIT_PLACEHOLDER = unbekannt) · space.edited.latest (zuletzt bearbeitet, Pflicht), beide YYYYMMDD
const LEGACY_DATE_KEYS = { 'datacheck.latest': 'space.edited.latest', init: 'space.init' };

/** YYYYMMDD als echtes Datum (ganze Zahl, 8 Ziffern) */
export function isValidDate(n) {
  if (!Number.isInteger(n) || String(n).length !== 8) return false;
  const s = String(n), y = +s.slice(0, 4), m = +s.slice(4, 6), d = +s.slice(6);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Grobe Bounding Box für Europa + Ukraine (dieselbe prüft schon das Formular)
const { latMin: LAT_MIN, latMax: LAT_MAX, longMin: LONG_MIN, longMax: LONG_MAX } = BOUNDS;

// ─── Validator ────────────────────────────────────────────────────────────

export function validateEntry(entry, index) {
  const errors = [];
  const loc = `[${index}] "${entry?.name ?? '(no name)'}" (ID: ${entry?.ID ?? '?'})`;

  // name
  if (typeof entry.name !== 'string' || !entry.name.trim()) {
    errors.push(`${loc}: "name" fehlt oder ist kein String`);
  }

  // ID
  if (!Number.isInteger(entry.ID) || entry.ID <= 0) {
    errors.push(`${loc}: "ID" muss eine positive ganze Zahl sein (ist: ${JSON.stringify(entry.ID)})`);
  }

  // loc
  if (!entry.loc || typeof entry.loc !== 'object') {
    errors.push(`${loc}: "loc" fehlt oder ist kein Objekt`);
  } else {
    const { lat, long, city, country, plz } = entry.loc;

    if (typeof lat !== 'number' || isNaN(lat)) {
      errors.push(`${loc}: "loc.lat" muss eine Zahl sein (ist: ${JSON.stringify(lat)})`);
    } else if (lat < LAT_MIN || lat > LAT_MAX) {
      errors.push(`${loc}: "loc.lat" außerhalb des gültigen Bereichs [${LAT_MIN}, ${LAT_MAX}] (ist: ${lat})`);
    }

    if (typeof long !== 'number' || isNaN(long)) {
      errors.push(`${loc}: "loc.long" muss eine Zahl sein (ist: ${JSON.stringify(long)})`);
    } else if (long < LONG_MIN || long > LONG_MAX) {
      errors.push(`${loc}: "loc.long" außerhalb des gültigen Bereichs [${LONG_MIN}, ${LONG_MAX}] (ist: ${long})`);
    }

    if (typeof city !== 'string' || !city.trim() || city === 'CITY_CITY') {
      errors.push(`${loc}: "loc.city" fehlt, ist leer oder ist ein Platzhalter`);
    }

    if (typeof country !== 'string' || !country.trim() || country === 'COUNTRY_COUNTRY') {
      errors.push(`${loc}: "loc.country" fehlt, ist leer oder ist ein Platzhalter`);
    }

    // PLZ und Hausnummer sind Text: Buchstaben („2312 PG“), führende Nullen („04155“) und Bereiche
    for (const [field, value] of [['loc.plz', plz], ['loc.street.number', entry.loc.street?.number]]) {
      if (value !== undefined && value !== null && typeof value !== 'string') errors.push(`${loc}: "${field}" muss ein String sein (ist: ${JSON.stringify(value)})`);
    }
    // nur landestypische Werte (shared/place.js)
    if (typeof plz === 'string' && plz && !isPostcode(plz, country)) errors.push(`${loc}: "loc.plz" passt nicht zu ${country} (Beispiel ${POSTCODE_FORMATS[country][1]}, ist: "${plz}")`);
    const number = entry.loc.street?.number;
    if (typeof number === 'string' && !isHouseNumber(number)) errors.push(`${loc}: "loc.street.number" nur Ziffern, Rest in "ext" (ist: "${number}")`);
  }

  // style
  if (typeof entry.style !== 'string' || !entry.style.trim()) {
    errors.push(`${loc}: "style" fehlt oder ist kein String`);
  } else if (!VALID_STYLES.has(entry.style)) {
    errors.push(`${loc}: "style" hat ungültigen Wert "${entry.style}"`);
  }

  // link (optional, aber wenn vorhanden muss url ein String sein)
  if (entry.link !== undefined) {
    if (typeof entry.link !== 'object' || entry.link === null) {
      errors.push(`${loc}: "link" muss ein Objekt sein`);
    } else if (entry.link.url && typeof entry.link.url !== 'string') {
      errors.push(`${loc}: "link.url" muss ein String sein`);
    } else if (entry.link.url && !/^https?:\/\//i.test(entry.link.url)) {
      errors.push(`${loc}: "link.url" muss mit http:// oder https:// beginnen`);
    }
  }

  // dates: space.edited.latest (Pflicht) · space.init (optional) — nur diese beiden Schlüssel
  if (!entry.dates || typeof entry.dates !== 'object' || Array.isArray(entry.dates)) {
    errors.push(`${loc}: "dates" fehlt oder ist kein Objekt`);
  } else {
    const d = entry.dates;
    if (!isValidDate(d['space.edited.latest'])) {
      errors.push(`${loc}: "dates.space.edited.latest" fehlt oder ist kein gültiges Datum YYYYMMDD (ist: ${JSON.stringify(d['space.edited.latest'])})`);
    }
    if (d['space.init'] !== undefined && d['space.init'] !== INIT_PLACEHOLDER && !isValidDate(d['space.init'])) {
      errors.push(`${loc}: "dates.space.init" ist kein gültiges Datum YYYYMMDD (ist: ${JSON.stringify(d['space.init'])}; ${INIT_PLACEHOLDER} = unbekannt)`);
    }
    for (const k of Object.keys(d)) {
      if (k === 'space.init' || k === 'space.edited.latest') continue;
      errors.push(LEGACY_DATE_KEYS[k]
        ? `${loc}: "dates.${k}" ist veraltet — verwende "dates.${LEGACY_DATE_KEYS[k]}"`
        : `${loc}: unbekannter Schlüssel "dates.${k}"`);
    }
  }

  // disabled (optional): nur `true`; aktive Spaces haben das Feld nicht
  if (entry.disabled !== undefined && entry.disabled !== true) errors.push(`${loc}: "disabled" darf nur true sein (aktiv = Feld weglassen)`);

  // Zusatzdaten gehören ins Enrichment, unbekannte Felder sind Fehler
  for (const k of Object.keys(entry)) {
    if (ALLOWED_FIELDS.has(k)) continue;
    errors.push(ENRICHMENT_FIELDS.has(k)
      ? `${loc}: "${k}" gehört in loc-enrichment.json (locations.json enthält nur Grunddaten)`
      : `${loc}: unbekanntes Feld "${k}"`);
  }

  return errors;
}

/** @returns {string[]} alle Fehler (leer = valide) */
export function validateLocations(locations) {
  if (!Array.isArray(locations)) return ['locations.json ist kein Array'];
  const allErrors = [];
  // Eindeutigkeit der IDs prüfen
  const idMap = new Map();
  for (let i = 0; i < locations.length; i++) {
    const id = locations[i]?.ID;
    if (id !== undefined) {
      if (idMap.has(id)) allErrors.push(`[${i}] Doppelte ID ${id} (erste Verwendung bei Index ${idMap.get(id)})`);
      else idMap.set(id, i);
    }
  }
  // Jedes Entry validieren
  for (let i = 0; i < locations.length; i++) allErrors.push(...validateEntry(locations[i], i));
  // sharesWith (optional): IDs, mit denen der Eintrag Räume teilt
  for (const [i, { ID, sharesWith: s }] of locations.entries()) {
    if (s !== undefined && !(Array.isArray(s) && s.length && s.every(id => id !== ID && idMap.has(id)))) allErrors.push(`[${i}] "sharesWith" braucht vorhandene andere IDs`);
  }
  return allErrors;
}

// ─── Hauptlogik (nur bei direktem Aufruf) ─────────────────────────────────

function main() {
  let locations;
  try {
    locations = JSON.parse(readFileSync(locationsPath, 'utf8'));
  } catch (e) {
    console.error(`❌ locations.json konnte nicht gelesen werden: ${e.message}`);
    process.exit(1);
  }
  const allErrors = validateLocations(locations);
  if (allErrors.length === 0) {
    console.log(`✅ locations.json ist valide (${locations.length} Einträge geprüft)`);
    process.exit(0);
  }
  console.error(`❌ ${allErrors.length} Fehler in locations.json gefunden:\n`);
  allErrors.forEach(e => console.error(`  • ${e}`));
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
