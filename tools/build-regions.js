// tools/build-regions.js — data/regions.json: zu welcher Region gehört eine PLZ, und wie heißt sie.
// Genormte Quellen: Kürzel nach ISO 3166-2 („DE-BE“ = Berlin, eindeutig neben „BE“ = Belgien), Namen aus Unicode CLDR (feste Ausgabe), PLZ → Region aus GeoNames.
// Von Hand bei Bedarf (selten): node tools/build-regions.js. Die Datei ist eingecheckt (Cache), damit das Veröffentlichen nicht an fremden Servern hängt.
import { writeFileSync } from 'node:fs';
import { SUPPORTED_LANGS } from '../js/shared/i18n.js';
import { readGeonames } from './lib/geonames.js';
import { isMain } from './lib/run.js';

export const CLDR_RELEASE = '48';
/** Länder mit Regionen-Ebene; GeoNames nennt die Region schon mit dem ISO-Kürzel, Österreich zählt „01“–„09“ in ISO-Reihenfolge */
export const REGION_COUNTRIES = ['DE', 'AT', 'CH'];

/** GeoNames-PLZ-Text → { PLZ: Regionskürzel }; liegt eine PLZ in zweien, gilt die mit den meisten Orten */
export function regionsByPlz(text) {
  const counts = new Map();
  for (const cell of text.split('\n').map(line => line.split('\t'))) {
    const plz = cell[1], region = cell[4]?.replace(/^0/, '');
    if (!plz || !region) continue;
    const here = counts.get(plz) ?? counts.set(plz, new Map()).get(plz);
    here.set(region, (here.get(region) ?? 0) + 1);
  }
  return Object.fromEntries([...counts].sort(([a], [b]) => a.localeCompare(b)).map(([plz, here]) => [plz, [...here].sort((a, b) => b[1] - a[1])[0][0]]));
}

/** CLDR-XML (common/subdivisions/<Sprache>.xml) → { „DE-BE“: Name } für die gewünschten Codes */
export function regionNames(xml, codes) {
  const all = new Map([...xml.matchAll(/<subdivision type="(\w+)"(?: draft="\w+")?>([^<]+)<\/subdivision>/g)].map(m => [m[1], m[2]]));
  return Object.fromEntries(codes.flatMap(code => { const name = all.get(code.replace('-', '').toLowerCase()); return name ? [[code, name]] : []; }));
}

async function main() {
  const plz = {};
  for (const country of REGION_COUNTRIES) plz[country] = regionsByPlz(await readGeonames(`zip/${country}.zip`, `${country}.txt`));
  const codes = REGION_COUNTRIES.flatMap(c => [...new Set(Object.values(plz[c]))].sort().map(region => `${c}-${region}`)), names = {};
  for (const lang of SUPPORTED_LANGS) {
    const res = await fetch(`https://raw.githubusercontent.com/unicode-org/cldr/release-${CLDR_RELEASE}/common/subdivisions/${lang}.xml`);
    if (!res.ok) throw new Error(`CLDR ${lang}: HTTP ${res.status}`);
    names[lang] = regionNames(await res.text(), codes);
    console.log(lang, Object.keys(names[lang]).length, 'von', codes.length, 'Namen');
  }
  writeFileSync(new URL('../data/regions.json', import.meta.url), JSON.stringify({ cldr: CLDR_RELEASE, names, plz }));
}

if (isMain(import.meta.url)) await main();
