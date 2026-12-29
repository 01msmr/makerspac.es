// tools/split-plz.js — teilt data/plz.json in data/plz/<erste 2 Zeichen>.json (npm run generate): eine Eingabe lädt nur ihren Teil.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { shardOf, spellingsOf } from '../js/nearby/place-field.js';

/** @param {Record<string, any>} table @returns {Map<string, Record<string, any>>} Teil → Tabelle derselben Form */
export function split({ alias = {}, ...countries }) {
  const parts = new Map();
  for (const [code, rows] of Object.entries(countries)) {
    for (const row of rows) {
      const [plz, place] = row, name = `${code} ${place}`;
      for (const key of new Set([plz, ...spellingsOf(place, alias[name])].map(shardOf))) {
        let part = parts.get(key);
        if (!part) parts.set(key, part = { alias: {} });
        (part[code] ??= []).push(row);
        if (alias[name]) part.alias[name] = alias[name];
      }
    }
  }
  return parts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = new URL('../data/plz/', import.meta.url), parts = split(JSON.parse(readFileSync(new URL('../data/plz.json', import.meta.url), 'utf8')));
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out);
  for (const [key, part] of parts) writeFileSync(new URL(`${key}.json`, out), JSON.stringify(part));
  writeFileSync(new URL('index.json', out), JSON.stringify([...parts.keys()].filter(Boolean)));
  console.log(`✅ PLZ-Tabelle: ${parts.size} Teile`);
}
