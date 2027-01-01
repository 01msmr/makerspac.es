// tools/lib/geonames.js — Textdatei aus einem GeoNames-Archiv holen (CC BY 4.0, https://download.geonames.org/export/); braucht `unzip`.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** @param {string} url Pfad unter /export/, z. B. „zip/DE.zip“ · @param {string} file Datei darin */
export async function readGeonames(url, file) {
  const res = await fetch(`https://download.geonames.org/export/${url}`);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const dir = mkdtempSync(path.join(tmpdir(), 'geonames-')), zip = path.join(dir, 'part.zip');
  try {
    writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
    return execFileSync('unzip', ['-p', zip, file], { encoding: 'utf8', maxBuffer: 256 << 20 });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
