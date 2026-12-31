// tools/lib/issue-close.js — Issue schließen (optional aufgeschoben, apply-all) oder zurückgeben
//
// Ohne DEFERRED_CLOSE_FILE: sofort per `gh issue close` (Einzel-Workflows, lokale Läufe).
// Mit DEFERRED_CLOSE_FILE (apply-all-issues.yml): nur vormerken (JSON-Zeile je Issue). Der Workflow schließt
// erst NACH Validierung + Push (tools/close-deferred.js) → ein Fehlschlag lässt die Issues offen statt Daten zu verlieren.

import fs from 'fs';
import { gh } from './run.js';
import { OK_LABEL, PROBLEM_LABEL } from '../../js/shared/issue-patterns.js';

/** @param {number|string} number @param {string} [comment] */
export function closeOrDefer(number, comment = 'Angewendet auf loc-enrichment.json') {
  const file = process.env.DEFERRED_CLOSE_FILE;
  if (file) { fs.appendFileSync(file, JSON.stringify({ number: Number(number), comment }) + '\n'); return; }
  gh('issue', 'close', String(number), '--comment', comment);
}

/** Vorschlag zurückgeben: Grund als Kommentar, „ok“ weg, „problem“ dran (/admin/ zeigt ihn damit wieder) */
export function rejectIssue(number, comment) {
  gh('issue', 'comment', String(number), '--body', comment);
  gh('issue', 'edit', String(number), '--remove-label', OK_LABEL);
  gh('api', `repos/{owner}/{repo}/issues/${number}/labels`, '-X', 'POST', '-f', `labels[]=${PROBLEM_LABEL}`);   // REST legt das Label beim ersten Mal an
}

/** @param {string} text JSON-Zeilen @returns {{number:number, comment:string}[]} (je Issue nur der letzte Eintrag) */
export function parseDeferred(text) {
  const byNumber = new Map();
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try { const e = JSON.parse(line); if (Number.isInteger(e.number)) byNumber.set(e.number, e); } catch { /* defekte Zeile ignorieren */ }
  }
  return [...byNumber.values()];
}
