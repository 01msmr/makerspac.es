// tools/lib/run.js — was jedes Werkzeug braucht: Projektordner, `gh`-Aufruf, Warten.
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** `gh …` im Projektordner; Ausgabe als Text, bei Fehler wirft es */
export const gh = (...args) => execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8, stdio: ['pipe', 'pipe', 'pipe'] });
/** offene Issues mit diesem Label */
export const openIssues = (label, limit) => JSON.parse(gh('issue', 'list', '--label', label, '--state', 'open', '--json', 'number,title,body,labels', '--limit', String(limit)));
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
