// tools/build-regions.js — data/regions.json: zu welcher Region gehört eine PLZ, und wie heißt sie.
// Genormte Quellen: Kürzel nach ISO 3166-2 („DE-BE“ = Berlin, eindeutig neben „BE“ = Belgien), Namen aus Unicode CLDR (feste Ausgabe), PLZ → Region aus GeoNames.
// Von Hand bei Bedarf (selten): node tools/build-regions.js. Die Datei ist eingecheckt (Cache), damit das Veröffentlichen nicht an fremden Servern hängt.
import { readFileSync, writeFileSync } from 'node:fs';
import { SUPPORTED_LANGS } from '../js/shared/i18n.js';
import { readGeonames } from './lib/geonames.js';
import { CLDR_RELEASE, cldr } from './lib/iso-regions.js';
import { isMain } from './lib/run.js';

export { CLDR_RELEASE };
/** Länder, deren Region aus der PLZ kommt (genauer als die vereinfachten Grenzen); GeoNames nennt sie mit dem ISO-Kürzel, Österreich „01“–„09“ in ISO-Reihenfolge.
 *  Alle übrigen Länder ordnet build-spaces.js nach der Lage in den Grenzen zu */
export const PLZ_COUNTRIES = ['DE', 'AT', 'CH'];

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
  for (const country of PLZ_COUNTRIES) plz[country] = regionsByPlz(await readGeonames(`zip/${country}.zip`, `${country}.txt`));
  // Namen für alles, was eine Grenze hat (vorher: node tools/build-region-shapes.js) oder aus der PLZ kommt
  const shapes = Object.keys(JSON.parse(readFileSync(new URL('../data/region-shapes.json', import.meta.url), 'utf8'))).filter(code => code.includes('-'));
  const codes = [...new Set([...shapes, ...PLZ_COUNTRIES.flatMap(c => Object.values(plz[c]).map(region => `${c}-${region}`))])].sort(), names = {};
  for (const lang of SUPPORTED_LANGS) {
    names[lang] = regionNames(await cldr(`subdivisions/${lang}.xml`), codes);
    console.log(lang, Object.keys(names[lang]).length, 'von', codes.length, 'Namen');
  }
  writeFileSync(new URL('../data/regions.json', import.meta.url), JSON.stringify({ cldr: CLDR_RELEASE, names, plz }));
}

if (isMain(import.meta.url)) await main();
