// tools/apply-submission.js — eine freigegebene Formular-Einsendung in locations.json und loc-enrichment.json eintragen
// (aufgerufen von add-/update-makerspace-pr.yml). Der Issue-Text kommt aus der Umgebung, nie über die Befehlszeile.
//
//
// Usage: ISSUE_BODY="…" node tools/apply-submission.js add|update   (eintragen)
//        ISSUE_BODY="…" node tools/apply-submission.js check        (nur prüfen, validate-makerspace-issue.yml)

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { planAdd, planUpdate, submittedValues } from './lib/submission.js';
import { ISSUE_LABELS, ISSUE_SECTIONS } from '../js/shared/space-fields.js';
import { validateEntry } from './lib/validate-locations.js';
import { validateEnrichment } from './lib/validate-enrichment.js';
import { isMain } from './lib/run.js';

/** Nur Einsendungen aus dem Formular (Überschriften); mit ID = Änderung. @returns {''|'add'|'update'} */
export function submissionKind(body) {
  const v = submittedValues(body);
  return v.has(ISSUE_SECTIONS.id) ? 'update' : v.has(ISSUE_LABELS.name) ? 'add' : '';
}

/** Geprüfter neuer Stand, ohne zu schreiben — wirft mit dem Grund */
export function planSubmission(kind, body, root, today) {
  const plan = { add: planAdd, update: planUpdate }[kind];
  if (!plan) throw new Error(`Unbekannte Art „${kind}“ (add oder update)`);
  const file = name => path.join(root, name);
  const raw = fs.readFileSync(file('locations.json'), 'utf8');
  const result = plan(body, JSON.parse(raw), JSON.parse(fs.readFileSync(file('loc-enrichment.json'), 'utf8')), { today });
  // vor dem Schreiben: der betroffene Eintrag und seine Zusatzdaten müssen die Regeln erfüllen
  const entry = result.locations.find(l => l.ID === result.id), more = result.enrichment[result.id];
  const errors = [...validateEntry(entry, 0), ...validateEnrichment(more ? { [result.id]: more } : {}, new Set([result.id]))];
  if (errors.length) throw new Error(errors.join('\n'));
  return { ...result, newline: raw.endsWith('\n') ? '\n' : '' };
}

/** @returns {{id:number, name:string}} — wirft mit dem Grund, dann bleibt jede Datei unverändert */
export function applySubmission(kind, body, root, today) {
  const result = planSubmission(kind, body, root, today), file = name => path.join(root, name);
  fs.writeFileSync(file('locations.json'), JSON.stringify(result.locations, null, 2) + result.newline, 'utf8');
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
  const body = process.env.ISSUE_BODY ?? '';
  try {
    if (process.argv[2] === 'check') {
      const kind = submissionKind(body);
      if (kind) planSubmission(kind, body, root, today);
      output('kind', kind);
      console.log(kind ? `✅ Einsendung (${kind}) vollständig` : 'Keine Formular-Einsendung');
      return;
    }
    const { id, name } = applySubmission(process.argv[2], body, root, today);
    output('space_id', id);
    output('space_name', name.replace(/\s+/g, ' '));
    console.log(`✅ ID ${id} eingetragen`);
  } catch (err) {
    output('error', err.message);
    console.log(err.message);
    process.exit(1);
  }
}

if (isMain(import.meta.url)) main();
