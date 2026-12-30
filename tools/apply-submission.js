// tools/apply-submission.js — eine freigegebene Formular-Einsendung in locations.json und loc-enrichment.json eintragen
// (aufgerufen von add-/update-makerspace-pr.yml). Der Issue-Text kommt aus der Umgebung, nie über die Befehlszeile.
//
// Usage: ISSUE_BODY="…" node tools/apply-submission.js add|update

import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { planAdd, planUpdate } from './lib/submission.js';
import { validateEntry } from '../tests/validate-locations.js';
import { validateEnrichment } from '../tests/validate-enrichment.js';

/** @returns {{id:number, name:string}} — wirft mit dem Grund, dann bleibt jede Datei unverändert */
export function applySubmission(kind, body, root, today) {
  const plan = { add: planAdd, update: planUpdate }[kind];
  if (!plan) throw new Error(`Unbekannte Art „${kind}“ (add oder update)`);
  const file = name => path.join(root, name);
  const raw = fs.readFileSync(file('locations.json'), 'utf8');
  const result = plan(body, JSON.parse(raw), JSON.parse(fs.readFileSync(file('loc-enrichment.json'), 'utf8')), { today });
  // vor dem Schreiben: der betroffene Eintrag und seine Zusatzdaten müssen die Regeln erfüllen
  const entry = result.locations.find(l => l.ID === result.id), more = result.enrichment[result.id];
  const errors = [...validateEntry(entry, 0), ...validateEnrichment(more ? { [result.id]: more } : {}, new Set([result.id]))];
  if (errors.length) throw new Error(errors.join('\n'));
  fs.writeFileSync(file('locations.json'), JSON.stringify(result.locations, null, 2) + (raw.endsWith('\n') ? '\n' : ''), 'utf8');
  fs.writeFileSync(file('loc-enrichment.json'), JSON.stringify(result.enrichment, null, 2) + '\n', 'utf8');
  return { id: result.id, name: result.name };
}

/** Schritt-Ausgabe für GitHub Actions; der Wert stammt aus dem Issue: Begrenzer statt `name=wert`, damit nichts weitere Ausgaben setzt */
function output(name, value) {
  const mark = `EOF_${Math.random().toString(36).slice(2)}`;
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${name}<<${mark}\n${value}\n${mark}\n`);
}

function main() {
  const today = Number(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date()).replaceAll('-', ''));
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const { id, name } = applySubmission(process.argv[2], process.env.ISSUE_BODY ?? '', root, today);
    output('space_id', id);
    output('space_name', name.replace(/\s+/g, ' '));
    console.log(`✅ ID ${id} eingetragen`);
  } catch (err) {
    output('error', err.message);
    console.log(err.message);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
