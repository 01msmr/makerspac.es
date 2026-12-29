// tools/apply-newspace-issues.js
// Übernimmt offene „Neuer Space:“-Issues (Label new-space + ok, aus dem Admin-Reiter „Kandidaten“) in locations.json.
// IDs: höchste vergebene + 1, der Reihe nach, alle in einem Lauf. Offene Formular-Zweige add-space-id-N zählen als vergeben.
//
// Usage: node tools/apply-newspace-issues.js           # Dry-Run
//        node tools/apply-newspace-issues.js --apply   # schreiben + Issues schließen

import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import { parseNewSpaceIssue, newSpaceErrors, newSpaceEntry, newSpaceEnrichment, NEW_LABEL } from '../admin/admin-lib.js';
import { validateEntry } from '../tests/validate-locations.js';
import { rejectionComment, validateEnrichment } from '../tests/validate-enrichment.js';
import { closeOrDefer } from './lib/issue-close.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const gh = (...a) => execFileSync('gh', a, { cwd: ROOT, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });

/** Reihenfolge in locations.json: Land, PLZ, Name (wie add-makerspace-pr.yml) */
const order = (a, b) => (a.loc?.country || '').localeCompare(b.loc?.country || '')
  || String(a.loc?.plz ?? '').localeCompare(String(b.loc?.plz ?? ''), undefined, { numeric: true }) || (a.name || '').localeCompare(b.name || '');

/** @param {string[]} refs z. B. „refs/heads/add-space-id-279“ → [279] */
export const reservedIds = refs => refs.map(r => Number(/add-space-id-(\d+)$/.exec(r)?.[1])).filter(Boolean);

export function planNewSpaces(issues, locations, { today, reserved = [] }) {
  const list = [...locations], accepted = [], rejected = [], extra = {};
  let id = Math.max(0, ...list.map(l => Number(l.ID) || 0), ...reserved);
  for (const p of issues.map(parseNewSpaceIssue).filter(p => p?.ok && p.labelled).sort((a, b) => a.number - b.number)) {
    let errors = newSpaceErrors(p.data, list);
    const entry = errors.length ? null : newSpaceEntry(p.data, id + 1, today);
    if (entry) errors = validateEntry(entry, list.length);
    const more = errors.length ? {} : newSpaceEnrichment(p.data);
    if (Object.keys(more).length) errors = validateEnrichment({ [entry.ID]: more }, new Set([entry.ID]));
    if (errors.length) { rejected.push({ number: p.number, errors }); continue; }
    id += 1;
    if (Object.keys(more).length) extra[id] = more;
    const at = list.findIndex(l => order(l, entry) > 0);
    list.splice(at < 0 ? list.length : at, 0, entry);
    accepted.push({ number: p.number, id, name: entry.name });
  }
  return { locations: list, accepted, rejected, extra };
}

function main() {
  const applyMode = process.argv.includes('--apply');
  console.log(`=== Apply Neue Spaces ===\nModus: ${applyMode ? 'APPLY' : 'Dry-Run (--apply zum Anwenden)'}\n`);
  let issues, refs;
  try {
    issues = JSON.parse(gh('issue', 'list', '--label', NEW_LABEL, '--label', 'ok', '--state', 'open', '--json', 'number,title,body,labels', '--limit', '500'));
    refs = issues.length ? JSON.parse(gh('api', 'repos/{owner}/{repo}/git/matching-refs/heads/add-space-id-')).map(r => r.ref) : [];
  } catch (err) { console.error('Fehler beim Laden (gh CLI verfügbar?):', err.message); process.exit(1); }
  const file = path.join(ROOT, 'locations.json');
  const raw = fs.readFileSync(file, 'utf8');
  const today = Number(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date()).replaceAll('-', ''));
  const { locations, accepted, rejected, extra } = planNewSpaces(issues, JSON.parse(raw), { today, reserved: reservedIds(refs) });
  for (const r of rejected) {
    console.log(`❌ #${r.number}: ${r.errors.join('; ')} — übersprungen`);
    if (!applyMode) continue;
    try {
      gh('issue', 'comment', String(r.number), '--body', rejectionComment(r.errors));
      gh('issue', 'edit', String(r.number), '--remove-label', 'ok');
      gh('api', `repos/{owner}/{repo}/issues/${r.number}/labels`, '-X', 'POST', '-f', 'labels[]=problem');
    } catch (err) { console.error(`   Kommentar/Label fehlgeschlagen: ${err.message.split('\n')[0]}`); }
  }
  for (const a of accepted) console.log(`#${a.number} → ID ${a.id}: ${a.name}`);
  if (!accepted.length) { console.log('Keine passenden Issues.'); return; }
  if (!applyMode) return;
  fs.writeFileSync(file, JSON.stringify(locations, null, 2) + (raw.endsWith('\n') ? '\n' : ''), 'utf8');
  if (Object.keys(extra).length) {
    const enrichmentFile = path.join(ROOT, 'loc-enrichment.json');
    const merged = { ...JSON.parse(fs.readFileSync(enrichmentFile, 'utf8')), ...extra };   // Zahlen-Schlüssel bleiben nach ID sortiert
    fs.writeFileSync(enrichmentFile, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  }
  for (const a of accepted) closeOrDefer(a.number, `Übernommen als ID ${a.id}`);
  console.log(`\n✅ ${accepted.length} neue(r) Space(s)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
