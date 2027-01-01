// tools/apply-all.js — Schritte von apply-all-issues.yml (1 Commit, 1 Deploy).
//   node tools/apply-all.js run      jede Art nacheinander; ein Fehler blockiert die anderen nicht (Ausgabe `failed`). MODE=apply übernimmt, sonst Vorschau.
//   node tools/apply-all.js publish  nach der Daten-Prüfung: committen, Deploy starten, erst DANN die vorgemerkten Issues schließen.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { APPLY_KINDS } from './lib/apply-kinds.js';
import { DATA_FILES, DEPLOY, commitAndPush, setOutput } from './lib/actions.js';
import { ROOT, gh, isMain } from './lib/run.js';

const node = (script, args) => execFileSync('node', [path.join(ROOT, 'tools', script), ...args], { cwd: ROOT, stdio: 'inherit' });

/** @returns {string[]} Namen der gescheiterten Arten */
export function runKinds(apply, exec = node) {
  const failed = [];
  for (const { name, script, args } of APPLY_KINDS) {
    console.log(`::group::${name}`);
    try { exec(script, apply ? args : []); } catch (err) { failed.push(name); console.log(`::error::${name}: ${String(err.message).split('\n')[0]}`); }
    console.log('::endgroup::');
  }
  return failed;
}

export function publish({ commit = commitAndPush, cli = gh, exec = node, deferred = process.env.DEFERRED_CLOSE_FILE } = {}) {
  if (commit(DATA_FILES, 'data: apply reviewed proposals (spaceapi, workshops, calendar, weekly, disabled, new spaces)')) cli(...DEPLOY);
  if (deferred) exec('close-deferred.js', [deferred]);
}

if (isMain(import.meta.url)) {
  const step = process.argv[2];
  if (step === 'run') setOutput('failed', runKinds(process.env.MODE === 'apply').join(', '));
  else if (step === 'publish') publish();
  else { console.error('Aufruf: node tools/apply-all.js run|publish'); process.exit(1); }
}
