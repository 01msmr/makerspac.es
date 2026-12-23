// tools/apply-disabled-issues.js
// Übernimmt offene „Deaktiviert:“-Issues (Label data-update + ok, aus dem Admin): Häkchen je Space → `disabled: true` in locations.json
// (Häkchen entfernt = Feld gelöscht). Die übrigen Daten des Space bleiben unverändert.
//
// Usage: node tools/apply-disabled-issues.js           # Dry-Run
//        node tools/apply-disabled-issues.js --apply   # schreiben + Issues schließen
// Es zählen immer nur Issues mit Label „ok“ (setzen kann es nur, wer Schreibrechte hat).

import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import { parseDisabledIssue } from '../admin/admin-lib.js';
import { stampLocationsFile } from './lib/edit-stamp.js';
import { closeOrDefer } from './lib/issue-close.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const gh = (...a) => execFileSync('gh', a, { cwd: ROOT, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });

/** Freigegebene Issues → { changes: Map id → true|false (neuestes Issue gewinnt), numbers } ; unbekannte IDs werden gemeldet */
export function collectDisabled(issues, knownIds) {
  const ok = issues.map(parseDisabledIssue).filter(p => p?.ok).sort((a, b) => a.number - b.number);
  const known = ok.filter(p => knownIds.has(p.spaceId));
  return { changes: new Map(known.map(p => [p.spaceId, p.disabled])), numbers: known.map(p => p.number), unknown: ok.filter(p => !knownIds.has(p.spaceId)) };
}

function main() {
  const applyMode = process.argv.includes('--apply');
  console.log(`=== Apply Deaktiviert ===\nModus: ${applyMode ? 'APPLY' : 'Dry-Run (--apply zum Anwenden)'}\n`);
  let issues;
  try { issues = JSON.parse(gh('issue', 'list', '--label', 'data-update', '--label', 'ok', '--state', 'open', '--json', 'number,title,body,labels', '--limit', '200')); }
  catch (err) { console.error('Fehler beim Laden der Issues (gh CLI verfügbar?):', err.message); process.exit(1); }
  const file = path.join(ROOT, 'locations.json');
  const { changes, numbers, unknown } = collectDisabled(issues, new Set(JSON.parse(fs.readFileSync(file, 'utf8')).map(l => l.ID)));
  for (const p of unknown) console.log(`⚠️  #${p.number}: ID ${p.spaceId} nicht in locations.json — übersprungen`);
  for (const [id, off] of changes) console.log(`ID ${id}: ${off ? 'deaktivieren' : 'wieder aktivieren'}`);
  if (!changes.size) { console.log('Keine passenden Issues.'); return; }
  if (!applyMode) return;
  stampLocationsFile(file, [], undefined, { disabled: changes });
  for (const n of numbers) closeOrDefer(n, 'Angewendet auf locations.json');
  console.log(`\n✅ ${changes.size} Space(s) geändert`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
