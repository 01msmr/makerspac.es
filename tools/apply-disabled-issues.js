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
import { parseDisabledIssue, parseSharesIssue } from '../admin/admin-lib.js';
import { stampLocationsFile } from './lib/edit-stamp.js';
import { closeOrDefer } from './lib/issue-close.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const gh = (...a) => execFileSync('gh', a, { cwd: ROOT, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });

/** Freigegebene Issues → { changes: Map id → true|false (neuestes Issue gewinnt), numbers } ; unbekannte IDs werden gemeldet */
export function collectDisabled(issues, knownIds, parse = parseDisabledIssue, field = 'disabled') {
  const ok = issues.map(parse).filter(p => p?.ok).sort((a, b) => a.number - b.number);
  const known = ok.filter(p => knownIds.has(p.spaceId));
  return { changes: new Map(known.map(p => [p.spaceId, p[field]])), numbers: known.map(p => p.number), unknown: ok.filter(p => !knownIds.has(p.spaceId)) };
}

function main() {
  const applyMode = process.argv.includes('--apply');
  console.log(`=== Apply Deaktiviert ===\nModus: ${applyMode ? 'APPLY' : 'Dry-Run (--apply zum Anwenden)'}\n`);
  let issues;
  try { issues = JSON.parse(gh('issue', 'list', '--label', 'data-update', '--label', 'ok', '--state', 'open', '--json', 'number,title,body,labels', '--limit', '200')); }
  catch (err) { console.error('Fehler beim Laden der Issues (gh CLI verfügbar?):', err.message); process.exit(1); }
  const file = path.join(ROOT, 'locations.json');
  const ids = new Set(JSON.parse(fs.readFileSync(file, 'utf8')).map(l => l.ID));
  const off = collectDisabled(issues, ids), rooms = collectDisabled(issues, ids, parseSharesIssue, 'sharesWith');
  const changes = off.changes, shares = rooms.changes, numbers = [...off.numbers, ...rooms.numbers], unknown = [...off.unknown, ...rooms.unknown];
  for (const p of unknown) console.log(`⚠️  #${p.number}: ID ${p.spaceId} nicht in locations.json — übersprungen`);
  for (const [id, off] of changes) console.log(`ID ${id}: ${off ? 'deaktivieren' : 'wieder aktivieren'}`);
  for (const [id, partners] of shares) console.log(`ID ${id}: teilt Räume mit ${partners.join(', ') || '–'}`);
  if (!numbers.length) { console.log('Keine passenden Issues.'); return; }
  if (!applyMode) return;
  stampLocationsFile(file, [], undefined, { disabled: changes, shares });
  for (const n of numbers) closeOrDefer(n, 'Angewendet auf locations.json');
  console.log(`\n✅ ${new Set([...changes.keys(), ...shares.keys()]).size} Space(s) geändert`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
