// tools/build-plz.js — data/plz.json aus den GeoNames-PLZ-Dateien (CC BY 4.0, https://download.geonames.org/export/zip/) für das Feld „PLZ oder Ort“.
// Von Hand bei Bedarf (selten): node tools/build-plz.js   — braucht `unzip`. Die Datei ist eingecheckt, damit das Veröffentlichen nicht an GeoNames hängt.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const COUNTRIES = ['DE', 'AT', 'CH', 'NL'];

// Firmen- und Behördennamen („Commerzbank AG“, „Finanzamt“) stehen in GeoNames als Orte, ohne Genauigkeit [11]
const FIRM = /\d|&|\/|GmbH|mbH|\b(AG|KG|eG|SE|PF|OHG|GbR|Co)\b|e\.\s?V|bank|kasse|gericht|verwaltung|ministerium|amt\b|^Amts|Finanz|Deutsche|^Stadt |Versicherung|Verlag|Universität|Institut|Agentur|\b(AOK|IKK|BKK|DAK)\b|werke?\b|versand|zentrale|Gesellschaft|Kammer|Anstalt|Stiftung|Verband|Polizei|Gruppe|Group|Brauerei|Businesszentrum|Paraplegiker|Helsana|Sonderdienste|spéciaux|\bETH\b/i;

/**
 * GeoNames-Text (Tabulatoren: Land, PLZ, Ort, …, Gemeinde [7], …, Breite [9], Länge [10], Genauigkeit [11]) → [PLZ, Ort, Breite, Länge], je PLZ und Ort
 * eine Zeile. Zeilen ohne Genauigkeit zählen nur ohne Firmennamen; hat die ganze PLZ keine bewertete, nur mit dem Namen der Gemeinde (sonst Firmen-PLZ).
 */
export function rowsOf(text) {
  const rows = new Map();
  const cells = text.split('\n').map(line => line.trimEnd().split('\t')), rated = new Set(cells.filter(cell => cell[11]).map(cell => cell[1]));
  for (const cell of cells) {
    const [, plz, place] = cell, lat = Number(cell[9]), lng = Number(cell[10]);
    const real = cell[11] || (!FIRM.test(place ?? '') && (rated.has(plz) || cell[7] === place));
    if (real && plz && place && cell[9] && cell[10] && !rows.has(`${plz} ${place}`)) rows.set(`${plz} ${place}`, [plz, place, Math.round(lat * 1000) / 1000, Math.round(lng * 1000) / 1000]);
  }
  return [...rows.values()].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
}

async function main() {
  const dir = mkdtempSync(path.join(tmpdir(), 'plz-')), table = {};
  try {
    for (const code of COUNTRIES) {
      const res = await fetch(`https://download.geonames.org/export/zip/${code}.zip`);
      if (!res.ok) throw new Error(`${code}: HTTP ${res.status}`);
      const zip = path.join(dir, `${code}.zip`);
      writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
      table[code] = rowsOf(execFileSync('unzip', ['-p', zip, `${code}.txt`], { encoding: 'utf8', maxBuffer: 64 << 20 }));
      console.log(code, table[code].length, 'Zeilen');
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  writeFileSync(new URL('../data/plz.json', import.meta.url), JSON.stringify(table));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
