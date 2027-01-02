// build-region-shapes.js — Grenzen der Länder und Regionen auf der Karte (region-layer.js): data/region-shapes.json { "DE": Geometrie, "DE-BY": Geometrie, … }.
// Quelle: Natural Earth (gemeinfrei), vereinfacht mit mapshaper (npx, feste Version). Von Hand: node tools/build-region-shapes.js
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { COUNTRY } from '../js/shared/place.js';
import { loadTopLevel } from './lib/iso-regions.js';
import { placesOf } from './lib/region-places.js';
import { ROOT } from './lib/run.js';

const SOURCE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson';
const MAPSHAPER = 'mapshaper@0.8.41';
const STRAIGHT_M = 300;   // weniger Abweichung von der Geraden ist bis Zoom 8 unter einem halben Bildpunkt

const countries = new Set(Object.values(COUNTRY).map(c => c.code.toUpperCase()));
const dir = mkdtempSync(path.join(tmpdir(), 'shapes-'));

/** Datei laden, je Kürzel zusammenfassen und vereinfachen @param {string} name @param {string} percent @param {(p: any) => string | null} codeOf */
async function shapes(name, percent, codeOf) {
  const response = await fetch(`${SOURCE}/${name}.geojson`);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  const all = await response.json();
  all.features = all.features.filter(f => codeOf(f.properties)).map(f => ({ type: 'Feature', properties: { code: codeOf(f.properties) }, geometry: f.geometry }));
  const input = path.join(dir, `${name}.json`), output = path.join(dir, `${name}.out.json`);
  writeFileSync(input, JSON.stringify(all));
  const run = (from, to, ...args) => execFileSync('npx', ['-y', MAPSHAPER, from, ...args, 'keep-shapes', '-o', 'precision=0.001', 'format=geojson', to], { stdio: 'inherit' });
  run(input, output, '-dissolve', 'code', '-simplify', percent);
  // Zweiter Durchgang: Punkte auf fast geraden Kanten weg (gemeinsame Grenzen bleiben deckungsgleich)
  const thin = path.join(dir, `${name}.thin.json`);
  run(output, thin, '-simplify', 'dp', `interval=${STRAIGHT_M}`);
  return Object.fromEntries(JSON.parse(readFileSync(thin, 'utf8')).features.map(f => [f.properties.code, f.geometry]));
}

/** Länder aus ihren Regionen zusammensetzen: Landes- und Regionsgrenzen liegen dann genau aufeinander (keine doppelten Linien) @param {Record<string, any>} regions */
function merged(regions) {
  const input = path.join(dir, 'merge.json'), output = path.join(dir, 'merge.out.json');
  writeFileSync(input, JSON.stringify({ type: 'FeatureCollection', features: Object.entries(regions).map(([code, geometry]) => ({ type: 'Feature', properties: { code: code.split('-')[0] }, geometry })) }));
  execFileSync('npx', ['-y', MAPSHAPER, input, '-dissolve', 'code', '-o', 'precision=0.001', 'format=geojson', output], { stdio: 'inherit' });
  return Object.fromEntries(JSON.parse(readFileSync(output, 'utf8')).features.map(f => [f.properties.code, f.geometry]));
}

const topCode = await loadTopLevel();
// Krim und Sewastopol führt Natural Earth unter Russland; nach ISO 3166-2 und UN gehören sie zur Ukraine
const regionCode = p => (/^UA-(40|43)$/.test(p.iso_3166_2) || countries.has(p.iso_a2) ? topCode(p.iso_3166_2) : null);
const regions = await shapes('ne_10m_admin_1_states_provinces', '12%', regionCode);   // erste Ebene, Tieferes zusammengefasst
const result = {
  ...await shapes('ne_50m_admin_0_countries', '60%', p => (countries.has(p.ISO_A2_EH) ? p.ISO_A2_EH : null)),   // bleibt für Länder ohne Regionen
  ...merged(regions),
  ...regions,
};
for (const [code, place] of Object.entries(placesOf(result))) Object.assign(result[code], place);
writeFileSync(path.join(ROOT, 'data', 'region-shapes.json'), JSON.stringify(result));
console.log(`✅ data/region-shapes.json (${Object.keys(result).length} Grenzen)`);
