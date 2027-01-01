// tools/deploy-steps.js — die Entscheidungen von deploy.yml.
//   plan             Ausgaben `base` (Stand von main, der zuletzt in live ging) und `browser` (Browser-Tests nötig?)
//   bump-sw <base>   sw.js VERSION erhöhen, wenn sich ausgelieferte App-Dateien geändert haben (jedes neue sw.js → Geräte installieren neu)
//   check-live       prüfen, ob der Stand aus dem Branch live online ist
import fs from 'fs';
import path from 'path';
import { commitAndPush, git, setOutput } from './lib/actions.js';
import { ROOT, isMain, sleep } from './lib/run.js';
import { reasonAgainst } from './only-values.js';

/** Weiche in der Nachricht des obersten Commits: ohne Browser-Tests (Daten- und Unit-Tests laufen immer) */
export const SKIP_MARK = '[ohne-tests]';

export function baseCommit(run = git) {
  try {
    run('fetch', '--quiet', 'origin', 'live');
    const sha = run('log', '-1', '--format=%(trailers:key=Quelle,valueonly)', 'FETCH_HEAD').trim();
    if (sha) { run('cat-file', '-e', `${sha}^{commit}`); return sha; }
  } catch { /* noch kein live oder Commit unbekannt */ }
  return run('rev-parse', 'HEAD~1').trim();
}

export function browserTestsNeeded(base, run = git, why = reasonAgainst) {
  if (run('log', '-1', '--format=%B').includes(SKIP_MARK)) return '';
  return why(base, args => run(...args));
}

// was der Service Worker nicht ausliefert: Daten, Doku, Werkzeuge, Admin
const NOT_APP_DIR = /^(\.github|_OLD|data|tools|tests|docs|admin|adr|AI logs|images\/origin|\.claude|\.vscode|_design)\//;
const NOT_APP_FILE = /\.(md|py|afdesign)$|^(sw\.js|robots\.txt|locations\.json|loc-enrichment\.json|enrichment\.json|status\.json|package(-lock)?\.json)$/;
export const appFiles = files => files.filter(f => f && !NOT_APP_DIR.test(f) && !NOT_APP_FILE.test(f));

const SW_VERSION = /const VERSION = 'v(\d+)'/;
export function nextServiceWorker(text) {
  const current = text.match(SW_VERSION)?.[1];
  if (!current) throw new Error('sw.js: VERSION nicht gefunden');
  const next = Number(current) + 1;
  return { text: text.replace(SW_VERSION, `const VERSION = 'v${next}'`), from: `v${current}`, to: `v${next}` };
}

function bumpServiceWorker(base) {
  if (!appFiles(git('diff', '--name-only', base, 'HEAD').split('\n')).length) { console.log('ℹ️ Keine App-Dateien geändert — SW-Version bleibt'); return; }
  const file = path.join(ROOT, 'sw.js'), { text, from, to } = nextServiceWorker(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, text);
  commitAndPush(['sw.js'], `bump SW version ${from} → ${to} [skip ci]`);
  console.log(`✅ SW version bumped: ${from} → ${to}`);
}

const firstLine = text => text.split('\n')[0];

/** @returns {Promise<'online'|'unreachable'|string>} sonst das, was der Server stattdessen hat */
export async function waitForLive(want, ask, { tries = 24, pause = () => sleep(5000) } = {}) {
  let got = '', missed = 0;
  for (let i = 0; i < tries; i++) {
    got = firstLine(await ask().catch(() => ''));
    if (got === want) return 'online';
    // Netcup antwortet manchen Runnern gar nicht: nach 3 leeren Antworten in Folge aufhören (≤ 45 s statt 6 min)
    missed = got ? 0 : missed + 1;
    if (missed >= 3) break;
    await pause();
  }
  return got ? got.slice(0, 40) : 'unreachable';
}

async function checkLive() {
  git('fetch', '--quiet', 'origin', 'live');
  const want = firstLine(git('show', 'FETCH_HEAD:version.txt'));
  const result = await waitForLive(want, async () => (await fetch(`https://makerspac.es/version.txt?${Date.now()}`, { signal: AbortSignal.timeout(10000) })).text());
  if (result === 'online') console.log(`✅ online: ${want}`);
  else if (result === 'unreachable') console.log('::warning::Server vom Runner aus nicht erreichbar, Auslieferung ungeprüft');
  else {
    console.log(`::error::Nicht online: erwartet ${want}, Server hat ${result}. Webhook (GitHub → Settings → Webhooks) und Plesk → Git prüfen, dort „Jetzt Pull ausführen“.`);
    process.exit(1);
  }
}

if (isMain(import.meta.url)) {
  const [step, base] = process.argv.slice(2);
  if (step === 'plan') {
    const sha = baseCommit(), why = browserTestsNeeded(sha);
    console.log(`Basis: ${sha}\n${why ? `Browser-Tests nötig: ${why}` : 'Ohne Browser-Tests'}`);
    setOutput('base', sha);
    setOutput('browser', why ? 'true' : 'false');
  } else if (step === 'bump-sw') bumpServiceWorker(base);
  else if (step === 'check-live') await checkLive();
  else { console.error('Aufruf: node tools/deploy-steps.js plan|bump-sw <base>|check-live'); process.exit(1); }
}
