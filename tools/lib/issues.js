// tools/lib/issues.js — Issue anlegen: ein Weg für alle Crawler (Text über die Standardeingabe, keine Zwischendatei)
import { execFileSync } from 'node:child_process';
import { ROOT } from './run.js';

/** @returns {number|boolean} Nummer des neuen Issues, true ohne erkennbare Nummer, false bei Fehler */
export function createIssue(title, body, label) {
  try {
    const out = execFileSync('gh', ['issue', 'create', '--title', title, '--body-file', '-', '--label', label], { cwd: ROOT, encoding: 'utf8', input: body, stdio: ['pipe', 'pipe', 'pipe'] });
    const m = out.match(/issues\/(\d+)/);
    return m ? Number(m[1]) : true;
  } catch (error) {
    console.error(`   Fehler beim Issue-Erstellen: ${error.message.split('\n')[0]}`);
    return false;
  }
}
