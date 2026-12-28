// tools/build-plz.js — data/plz.json aus den GeoNames-PLZ-Dateien (CC BY 4.0, https://download.geonames.org/export/zip/) für das Feld „PLZ oder Ort“.
// Von Hand bei Bedarf (selten): node tools/build-plz.js   — braucht `unzip`. Die Datei ist eingecheckt, damit das Veröffentlichen nicht an GeoNames hängt.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const COUNTRIES = ['DE', 'AT', 'CH', 'NL'];

/** GeoNames-Text (Tabulatoren: Land, PLZ, Ort, …, Breite [9], Länge [10]) → [PLZ, Ort, Breite, Länge], je PLZ und Ort eine Zeile */
export function rowsOf(text) {
  const rows = new Map();
  for (const line of text.split('\n')) {
    const cell = line.split('\t'), [, plz, place] = cell, lat = Number(cell[9]), lng = Number(cell[10]);
    if (plz && place && cell[9] && cell[10] && !rows.has(`${plz} ${place}`)) rows.set(`${plz} ${place}`, [plz, place, Math.round(lat * 1000) / 1000, Math.round(lng * 1000) / 1000]);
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
