// tools/reject-submission.js — nichts fällt still durch (.github/actions/reject-submission): Schlägt die Übernahme fehl, verliert die Einsendung
// ihre Freigabe, bekommt „problem“ und den Grund als Kommentar — so liegt sie wieder im Admin Review.
//   Umgebung: ISSUE, LABEL (add-space|update-space), REASON, LOG (Prüf-Log von validate-data)
import fs from 'fs';
import { PROBLEM_LABEL } from '../js/shared/issue-patterns.js';
import { gh, isMain } from './lib/run.js';

const FAILED_LINE = /^\s*(•|✖|not ok)/;

export function rejectionReason(reason, log = '') {
  return reason || log.split('\n').filter(l => FAILED_LINE.test(l)).slice(0, 8).map(l => l.trim()).join('\n')
    || 'Der Ablauf ist abgebrochen (siehe Reiter „Probleme“).';
}

export function reject({ ISSUE, LABEL, REASON, LOG }, cli = gh) {
  const log = LOG && fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8') : '';
  cli('issue', 'comment', ISSUE, '--body', `❌ Nicht übernommen:\n\n${rejectionReason(REASON, log)}\n`);
  try { cli('label', 'create', PROBLEM_LABEL, '--color', 'B60205'); } catch { /* gibt es schon */ }
  cli('issue', 'edit', ISSUE, '--add-label', PROBLEM_LABEL, '--remove-label', LABEL);
}

if (isMain(import.meta.url)) reject(process.env);
