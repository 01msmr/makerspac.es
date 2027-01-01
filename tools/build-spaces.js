// tools/build-spaces.js
// Erzeugt data/spaces-all.json (alle aktiven Spaces, angereichert) aus locations.json + loc-enrichment.json.
// Läuft in CI (deploy.yml) und lokal via: npm run generate — die Datei ist nicht eingecheckt.
// Karte, Embed und Push-Plan lesen nur diese eine Datei (früher zusätzlich markers.json und Länder-Splits, ADR-005 Nachtrag 2026-12).

import { contains } from '../js/map/region-layer.js';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import path from 'path';
import { applyEnrichment, isActive } from '../js/data/enrichment-merge.js';
import { COUNTRY_CODES } from '../js/shared/place.js';
import { cityAltOf } from './lib/city-alt.js';
import { ROOT } from './lib/run.js';


// loc-enrichment.json einlesen (optional — Defaults für crawler-pflegbare Felder)
// Hinweis: Schlüssel in loc-enrichment.json sind Strings (JSON-Pflicht), IDs in locations.json
// sind Zahlen — String(loc.ID) ist die kanonische Konvertierung.
const enrichmentPath = path.join(ROOT, 'loc-enrichment.json');
const enrichment = existsSync(enrichmentPath)
  ? JSON.parse(readFileSync(enrichmentPath, 'utf8'))
  : {};


// Locations laden + anreichern
const locationsPath = path.join(ROOT, 'locations.json');
const rawLocations  = JSON.parse(readFileSync(locationsPath, 'utf8'));
const activeRaw     = rawLocations.filter(isActive);   // deaktivierte Spaces (Admin) erscheinen nirgends auf der Seite
const merged        = activeRaw.map(loc => applyEnrichment(loc, enrichment[String(loc.ID)]));

const enrichedCount = merged.filter((loc, i) => loc !== activeRaw[i]).length;
if (enrichedCount > 0) {
  console.log(`ℹ️  loc-enrichment.json: ${enrichedCount} Spaces angereichert`);
}

// Andere Schreibweisen des Orts für die Suche (GeoNames, aus der eingecheckten Ortstabelle): „PL Gdańsk“ → Danzig, Danzica …
const { alias } = JSON.parse(readFileSync(path.join(ROOT, 'data', 'plz.json'), 'utf8'));
// Region nach ISO 3166-2: aus der PLZ (eingecheckte Tabelle, tools/build-regions.js), sonst nach der Lage in den Grenzen (tools/build-region-shapes.js)
const { plz: regionOf, names: regionNames } = JSON.parse(readFileSync(path.join(ROOT, 'data', 'regions.json'), 'utf8'));
const shapes = Object.entries(JSON.parse(readFileSync(path.join(ROOT, 'data', 'region-shapes.json'), 'utf8'))).filter(([code]) => code.includes('-'));
/** @param {string} country @param {{ lat?: number, long?: number }} at */
const regionAt = (country, { lat, long }) => shapes.find(([code, shape]) => code.startsWith(`${country}-`) && contains(shape, { lat, lng: long }))?.[0];
const locations = merged.map(loc => {
  const code = COUNTRY_CODES[loc.loc?.country]?.toUpperCase();
  const cityAlt = code && loc.loc.city ? cityAltOf(alias, code, loc.loc.city) : [];
  const byPlz = regionOf[code]?.[loc.loc?.plz];
  const region = byPlz ? `${code}-${byPlz}` : code && regionAt(code, loc.loc);
  return { ...loc, ...(cityAlt.length && { cityAlt }), ...(region && { region }) };
});

// Output-Verzeichnis anlegen
const outDir = path.join(ROOT, 'data');
mkdirSync(outDir, { recursive: true });

writeFileSync(path.join(outDir, 'spaces-all.json'), JSON.stringify(locations));
console.log(`✅ data/spaces-all.json      (${locations.length} Spaces)`);
writeFileSync(path.join(outDir, 'region-names.json'), JSON.stringify(regionNames));   // lange Namen für die Karte (ohne die PLZ-Tabelle)

// Orphan-Erkennung: IDs in loc-enrichment.json die keine locations.json-Entsprechung haben
const locationIds = new Set(rawLocations.map(l => String(l.ID)));
const orphans = Object.keys(enrichment).filter(id => !locationIds.has(id));
if (orphans.length > 0) {
  console.warn(`⚠️  loc-enrichment.json: ${orphans.length} IDs ohne locations.json-Eintrag: ${orphans.join(', ')}`);
}
