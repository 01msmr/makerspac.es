// Die Skripte hinter den Workflows: was früher als Shell im YAML stand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { commitAndPush, setOutput } from '../tools/lib/actions.js';
import { CRAWLERS } from '../tools/run-crawler.js';
import { finish } from '../tools/finish-submission.js';
import { reject, rejectionReason } from '../tools/reject-submission.js';
import { SKIP_MARK, baseCommit, browserTestsNeeded, nextServiceWorker, waitForLive } from '../tools/deploy-steps.js';

const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
/** git-Attrappe: Antworten je Unterbefehl, protokolliert die Aufrufe */
const fakeGit = answers => { const calls = []; return Object.assign((...args) => {
  const command = args.find(a => !a.startsWith('-') && !a.startsWith('user.'));
  calls.push(command);
  const answer = answers[command] ?? '';
  if (answer instanceof Error) throw answer;
  return answer;
}, { calls }); };

test('Commit: ohne Änderung kein Commit, sonst holen, pushen, Commit zurück', () => {
  const nothing = fakeGit({ diff: '' });
  assert.equal(commitAndPush(['a'], 'm', nothing), '');
  assert.deepEqual(nothing.calls, ['add', 'diff']);
  const some = fakeGit({ diff: 'a\n', 'rev-parse': 'abc\n' });
  assert.equal(commitAndPush(['a'], 'm', some), 'abc');
  assert.deepEqual(some.calls, ['add', 'diff', 'commit', 'pull', 'push', 'rev-parse']);
});

test('Schritt-Ausgabe: ein Wert aus einem Issue kann keine weitere Ausgabe setzen', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'out-')), 'o');
  setOutput('name', 'x\nok=true', file);
  assert.match(fs.readFileSync(file, 'utf8'), /^name<<(EOF_\w+)\nx\nok=true\n\1\n$/);
});

test('Crawler: Eingaben werden zu Aufrufparametern; von Hand legt nur „create-issues“ an, der Cron immer', () => {
  const args = (name, env) => CRAWLERS[name].args(env).join(' ');
  assert.equal(args('weekly', { EVENT: 'schedule' }), '--create-issues');
  assert.equal(args('weekly', { EVENT: 'workflow_dispatch', MODE: 'dry-run', LIMIT: '0', SPACE_ID: '7' }), '--id 7');
  assert.equal(args('workshop', { MODE: 'research', MISSING: 'true', LIMIT: '3' }), '--research --missing --limit 3');
  assert.equal(args('enrich-newspace', { MODE: 'apply', LIMIT: '0', FORCE: 'false' }), '--apply');
  for (const [name, { script }] of Object.entries(CRAWLERS)) {
    assert.ok(read(`tools/${script}`), script);
    assert.ok(fs.readdirSync(new URL('../.github/workflows', import.meta.url)).some(f => read(`.github/workflows/${f}`).includes(`crawler: ${name}\n`)), `${name}: kein Workflow`);
  }
});

test('Einsendung abschließen: Commit → Deploy → Bericht → Schließen; ohne Änderung kein Deploy', () => {
  const env = { ISSUE: '5', SPACE_ID: '7', SPACE_NAME: 'Neu', GITHUB_REPOSITORY: 'o/r' };
  const run = sha => { const done = []; finish('add', env, { commit: () => sha, cli: (...a) => done.push(a) }); return done; };
  const done = run('abc');
  assert.deepEqual(done.map(a => a.slice(0, 2).join(' ')), ['workflow run', 'issue comment', 'issue close']);
  assert.match(done[1][4], /Neuer Space \*\*Neu\*\*.*commit\/abc/);
  assert.deepEqual(run('').map(a => a[1]), ['comment', 'close']);
});

test('Ablehnen: Grund aus dem Schritt, sonst aus dem Prüf-Log; Freigabe weg, „problem“ dran', () => {
  assert.equal(rejectionReason('PLZ', '  • x'), 'PLZ');
  assert.equal(rejectionReason('', 'ok 1\n  • a\nnot ok 2 - b'), '• a\nnot ok 2 - b');
  assert.match(rejectionReason(''), /Probleme/);
  const done = [];
  reject({ ISSUE: '5', LABEL: 'add-space', REASON: 'PLZ' }, (...a) => done.push(a.join(' ')));
  assert.match(done[0], /^issue comment 5 --body ❌ Nicht übernommen:\n\nPLZ/);
  assert.equal(done.at(-1), 'issue edit 5 --add-label problem --remove-label add-space');
});

test('Deploy: Vergleichsbasis, Browser-Tests, Service-Worker-Version, Online-Prüfung', async () => {
  assert.equal(baseCommit(fakeGit({ log: 'abc\n' })), 'abc');
  assert.equal(baseCommit(fakeGit({ fetch: new Error('kein live'), 'rev-parse': 'def\n' })), 'def');
  assert.equal(browserTestsNeeded('abc', fakeGit({ log: `Text ${SKIP_MARK}` }), () => 'js geändert'), '');
  assert.equal(browserTestsNeeded('abc', fakeGit({ log: 'Text' }), () => 'js geändert'), 'js geändert');
  assert.deepEqual(nextServiceWorker(read('sw.js')).to, `v${Number(read('sw.js').match(/VERSION = 'v(\d+)'/)[1]) + 1}`);
  const pause = async () => {}, answers = list => async () => list.shift() ?? '';
  assert.equal(await waitForLive('b', answers(['a', 'b\nx']), { pause }), 'online');
  assert.equal(await waitForLive('b', answers([]), { pause }), 'unreachable');
  assert.equal(await waitForLive('b', async () => 'a', { tries: 2, pause }), 'a');
});
