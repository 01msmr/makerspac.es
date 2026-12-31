// tools/build-plz.js — data/plz.json aus den GeoNames-PLZ-Dateien (CC BY 4.0, https://download.geonames.org/export/zip/) für das Feld „PLZ oder Ort“.
// Von Hand bei Bedarf (selten): node tools/build-plz.js   — braucht `unzip`. Die Datei ist eingecheckt, damit das Veröffentlichen nicht an GeoNames hängt.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fold } from '../js/nearby/place-table.js';
import { SUPPORTED_LANGS } from '../js/shared/i18n.js';
import { COUNTRY } from '../js/shared/place.js';

/** jedes Land mit einem Space (Kürzel wie bei GeoNames) */
export const countriesOf = locations => [...new Set(locations.map(l => COUNTRY[l.loc?.country]?.code.toUpperCase()).filter(Boolean))];
const LANGUAGES = SUPPORTED_LANGS;
const NEAR_KM = 20;

// Firmen- und Behördennamen („Commerzbank AG“, „Finanzamt“) stehen in GeoNames als Orte, ohne Genauigkeit [11]
const FIRM = /\d|&|\/|GmbH|mbH|\b(AG|KG|eG|SE|PF|OHG|GbR|Co)\b|e\.\s?V|bank|kasse|gericht|verwaltung|ministerium|amt\b|^Amts|Finanz|Deutsche|^Stadt |Versicherung|Verlag|Universität|Institut|Agentur|\b(AOK|IKK|BKK|DAK)\b|werke?\b|versand|zentrale|Gesellschaft|Kammer|Anstalt|Stiftung|Verband|Polizei|Gruppe|Group|Brauerei|Businesszentrum|Paraplegiker|Helsana|Sonderdienste|spéciaux|\bETH\b/i;

/**
 * GeoNames-Text (Tabulatoren: Land, PLZ, Ort, …, Gemeinde [7], …, Breite [9], Länge [10], Genauigkeit [11]) → [PLZ, Ort, Breite, Länge], je PLZ und Ort
 * eine Zeile. Zeilen ohne Genauigkeit zählen nur ohne Firmennamen; hat die ganze PLZ keine bewertete, nur mit dem Namen der Gemeinde (sonst Firmen-PLZ).
 */
export function rowsOf(text) {
  const rows = new Map();
  const cells = text.split('\n').map(line => line.trimEnd().split('\t')), rated = new Set(cells.filter(cell => cell[11]).map(cell => cell[1]?.replace(/^L-/, '')));
  for (const cell of cells) {
    const plz = cell[1]?.replace(/^L-/, ''), place = cell[2], lat = Number(cell[9]), lng = Number(cell[10]);
    const real = cell[11] || (!FIRM.test(place ?? '') && (rated.has(plz) || cell[7] === place));
    if (real && plz && place && cell[9] && cell[10] && !rows.has(`${plz} ${place}`)) rows.set(`${plz} ${place}`, [plz, place, Math.round(lat * 1000) / 1000, Math.round(lng * 1000) / 1000]);
  }
  return [...rows.values()].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
}

/**
 * Andere Schreibweisen je Ort der PLZ-Tabelle. `cities` = GeoNames cities15000 (Tabulatoren: Id, Name, …, alle Namen [3], Breite [4], Länge [5], …, Land [8]),
 * `names` = alternatenames je Land (Id, Ort-Id, Sprache [2], Name [3], …, umgangssprachlich [6], historisch [7]).
 * @returns {Record<string, string[]>} „DE München“ → ['Munich', …]
 */
export function aliasesOf(code, rows, cities, names) {
  const foreign = new Map();
  for (const line of names.split('\n')) {
    const [, id, language, name, , , colloquial, historic] = line.trimEnd().split('\t');
    if (LANGUAGES.includes(language) && !colloquial && !historic) foreign.set(id, [...foreign.get(id) ?? [], name]);
  }
  const byName = Map.groupBy(rows, row => fold(row[1])), result = {};
  for (const cell of cities.split('\n').map(line => line.split('\t'))) {
    const [id, name, , all] = cell, lat = Number(cell[4]), lng = Number(cell[5]);
    if (cell[8] !== code) continue;
    const spellings = [name, ...foreign.get(id) ?? []];
    const near = row => 111 * Math.hypot(row[2] - lat, (row[3] - lng) * Math.cos(lat * Math.PI / 180)) <= NEAR_KM;
    const local = new Set([...spellings, ...all.split(',')].flatMap(spelling => byName.get(fold(spelling)) ?? []).filter(near).map(row => row[1]));
    for (const place of local) {
      const other = new Map(spellings.map(spelling => [fold(spelling), spelling]));
      other.delete(fold(place));
      if (other.size) result[`${code} ${place}`] = [...other.values()];
    }
  }
  return result;
}

async function main() {
  const dir = mkdtempSync(path.join(tmpdir(), 'plz-')), table = { alias: {} };
  /** Datei aus einem GeoNames-Archiv */
  const read = async (url, file) => {
    const res = await fetch(`https://download.geonames.org/export/${url}`);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const zip = path.join(dir, 'part.zip');
    writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
    return execFileSync('unzip', ['-p', zip, file], { encoding: 'utf8', maxBuffer: 256 << 20 });
  };
  try {
    const cities = await read('dump/cities15000.zip', 'cities15000.txt');
    for (const code of countriesOf(JSON.parse(readFileSync(new URL('../locations.json', import.meta.url), 'utf8')))) {
      table[code] = rowsOf(await read(`zip/${code}.zip`, `${code}.txt`));
      const aliases = aliasesOf(code, table[code], cities, await read(`dump/alternatenames/${code}.zip`, `${code}.txt`));
      Object.assign(table.alias, aliases);
      console.log(code, table[code].length, 'Zeilen,', Object.keys(aliases).length, 'Orte mit anderen Schreibweisen');
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  writeFileSync(new URL('../data/plz.json', import.meta.url), JSON.stringify(table));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
