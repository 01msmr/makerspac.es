// tools/lib/actions.js — was Skripte in GitHub Actions gemeinsam brauchen: Schritt-Ausgaben und Commit der Daten.
// Logik gehört in Skripte, nicht ins YAML (Wächter tests/workflow-guards.test.js): nur dort erreichen sie die Tests.
import fs from 'fs';
import { execFileSync } from 'node:child_process';
import { ROOT } from './run.js';

/** Werte stammen teils aus Issues: Begrenzer statt `name=wert`, damit nichts weitere Ausgaben setzt */
export function setOutput(name, value, file = process.env.GITHUB_OUTPUT) {
  const mark = `EOF_${Math.random().toString(36).slice(2)}`;
  if (file) fs.appendFileSync(file, `${name}<<${mark}\n${value}\n${mark}\n`);
}

export const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8, stdio: ['pipe', 'pipe', 'inherit'] });

const BOT = ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=github-actions[bot]@users.noreply.github.com'];

/** Genannte Dateien committen und auf main pushen. @returns {string} Commit, '' = nichts zu tun */
export function commitAndPush(files, message, run = git) {
  run('add', ...files);
  if (!run('diff', '--staged', '--name-only').trim()) return '';
  run(...BOT, 'commit', '-m', message);
  run(...BOT, 'pull', '--rebase', 'origin', 'main');
  run('push');
  return run('rev-parse', 'HEAD').trim();
}

/** GITHUB_TOKEN-Pushes lösen keinen Deploy aus → ausdrücklich starten */
export const DEPLOY = ['workflow', 'run', 'deploy.yml'];
export const DATA_FILES = ['locations.json', 'loc-enrichment.json'];
