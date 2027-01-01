// tests/publish-live.test.js — Branch `live` (tools/publish-live.sh, ADR-013): alles, was die Website braucht, nichts Internes
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const tmp = mkdtempSync(path.join(tmpdir(), 'live-'));
const work = path.join(tmp, 'work'), remote = path.join(tmp, 'remote.git');
const git = (...a) => execFileSync('git', a, { cwd: work, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const publish = (env = {}) => execFileSync('bash', ['tools/publish-live.sh'], { cwd: work, encoding: 'utf8', env: { ...process.env, NO_BUILD: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
const write = (f, text) => { mkdirSync(path.dirname(path.join(work, f)), { recursive: true }); writeFileSync(path.join(work, f), text); };
const commit = msg => { git('add', '-A'); git('commit', '-qm', msg); };
/** Ein Space genügt: Übersicht und seine Seite entstehen (tools/build-pages.js) */
const SPACE = { ID: 1, name: 'Testlabor', loc: { lat: 52, long: 13, plz: 10115, city: 'Berlin', street: { name: 'Weg', number: 1, ext: '' }, country: 'Germany' }, style: 'for all', link: { url: 'https://example.org' }, dates: {} };
let files;

before(() => {
  // Kopie der getrackten Dateien als eigenes Repo: der Test berührt weder Index noch Remote des echten Repos
  const tracked = execFileSync('git', ['-c', 'core.quotePath=false', 'ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n');
  for (const f of tracked) {
    if (/^(images|libs|fonts|icons|_OLD)\//.test(f) || !existsSync(path.join(ROOT, f))) continue;
    mkdirSync(path.dirname(path.join(work, f)), { recursive: true });
    cpSync(path.join(ROOT, f), path.join(work, f));
  }
  execFileSync('git', ['init', '-q', '--bare', remote]);
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 't'); git('config', 'user.email', 't@example.org'); git('config', 'commit.gpgsign', 'false');
  git('remote', 'add', 'origin', remote);
  commit('erster');
  for (const f of ['changes', 'push-plan', 'lang.de']) write(`data/${f}.json`, '{}');
  write('data/spaces-all.json', JSON.stringify([SPACE]));
  write('data/region-names.json', '{}');
  write('data/plz/index.json', '[]');
  files = new Set(publish({ DRY_RUN: '1' }).trim().split('\n'));
});
after(() => rmSync(tmp, { recursive: true, force: true }));

test('live enthält erzeugte Daten, SW-Precache und alle Module, die Browser-Code importiert', () => {
  for (const f of ['index.html', '.htaccess', 'push/data/.htaccess', 'push/subscribe.php', 'locations.json', 'sitemap.xml', 'de/index.html', 'en/germany/berlin/1-testlabor/index.html', 'data/spaces-all.json', 'data/region-names.json', 'data/lang.de.json', 'data/changes.json']) assert.ok(files.has(f), `${f} fehlt`);
  for (const [, f] of readFileSync(path.join(ROOT, 'sw.js'), 'utf8').matchAll(/^\s*'\/([^']+)'/gm)) {
    if (f === 'status.json' || /^(images|libs|fonts|icons|data)\//.test(f)) continue;
    assert.ok(files.has(f), `sw.js braucht ${f}`);
  }
  for (const f of files) {
    if (!f.endsWith('.js')) continue;
    for (const [, dep] of readFileSync(path.join(ROOT, f), 'utf8').matchAll(/(?:from|import\()\s*['"](\.[^'"?]+)/g)) {
      const p = path.posix.join(path.posix.dirname(f), dep);
      if (!/^libs\//.test(p)) assert.ok(files.has(p), `${f} importiert ${p}, das in live fehlt (BROWSER_TOOLS ergänzen?)`);
    }
  }
});

test('live enthält nichts Internes und keine Serverdateien', () => {
  const allowed = new Set(['tools/lib/weekly-extract.js', 'tools/lib/months.js', 'tools/lib/crawl-original.js']);
  const bad = [...files].filter(f => (/^(tests|tools|adr|docs|\.github|AI logs)\//.test(f) || /\.(md|py)$/.test(f) || /^(status|status-memory|package)\.json$/.test(f)) && !allowed.has(f));
  assert.deepEqual(bad, []);
});

test('Veröffentlichen: Folge-Commit ohne Force-Push, unverändert → kein Commit, alter Lauf überschreibt nichts, Arbeitskopie bleibt sauber', () => {
  const live = () => execFileSync('git', ['--git-dir', remote, 'rev-parse', 'live'], { encoding: 'utf8' }).trim();
  const old = git('rev-parse', 'HEAD');
  publish();
  const first = live();
  assert.match(publish(), /schon aktuell/);
  assert.equal(live(), first);
  write('README.md', 'nur Doku'); commit('Doku');
  assert.match(publish(), /schon aktuell/);          // version.txt allein löst keinen Commit aus
  assert.equal(live(), first);
  write('index.html', 'neu'); commit('zweiter');
  publish();
  const second = live();
  assert.equal(git('rev-parse', `${second}^`), first);
  assert.equal(git('show', `${second}:index.html`), 'neu');
  assert.equal(git('show', `${second}:version.txt`).split('\n')[0], git('rev-parse', 'HEAD'));
  git('checkout', '-q', old);
  assert.match(publish(), /neueren Stand/);
  assert.equal(live(), second);
  assert.equal(git('status', '--porcelain'), '');
});

test('gebauter Stand: neuer Inhalt = neuer Name, die alte Fassung und die Quelldateien gehen nicht mit online', { skip: !existsSync(path.join(ROOT, 'node_modules/esbuild')) && 'esbuild nicht installiert (npm install)' }, () => {
  // build-site.js holt esbuild aus node_modules des echten Repos
  symlinkSync(path.join(ROOT, 'node_modules'), path.join(work, 'node_modules'), 'dir');
  const build = msg => { commit(msg); publish({ NO_BUILD: '' }); return execFileSync('git', ['--git-dir', remote, 'ls-tree', '-r', '--name-only', 'live'], { encoding: 'utf8' }).trim().split('\n'); };
  const map = list => list.filter(f => /^js\/map(-\w+)?\.js$/.test(f));
  git('checkout', '-q', 'main');
  write('index.html', readFileSync(path.join(ROOT, 'index.html'), 'utf8'));
  const [first, ...rest] = map(build('gebaut 1'));
  assert.match(first, /^js\/map-[A-Z0-9]{8}\.js$/);
  assert.deepEqual(rest, []);
  write('js/map.js', `${readFileSync(path.join(work, 'js/map.js'), 'utf8')}\nwindow.__neu = 1;\n`);
  const online = build('gebaut 2');
  const [second, ...others] = map(online);
  assert.ok(second !== first && !others.length);
  assert.deepEqual(online.filter(f => f.startsWith('tools/')), []);
  assert.ok(execFileSync('git', ['--git-dir', remote, 'show', 'live:index.html'], { encoding: 'utf8' }).includes(second));
});

test('fehlende erzeugte Dateien brechen ab', () => {
  rmSync(path.join(work, 'data/spaces-all.json'));
  assert.throws(() => publish({ DRY_RUN: '1' }));
});

test('deploy.yml: live nach Generatoren und SW-Bump; nie Force-Push auf live', () => {
  const y = readFileSync(path.join(ROOT, '.github/workflows/deploy.yml'), 'utf8');
  const at = s => { const i = y.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at('build-changelog.js') < at('deploy-steps.js bump-sw') && at('deploy-steps.js bump-sw') < at('run: tools/publish-live.sh'));
  assert.doesNotMatch(readFileSync(path.join(ROOT, 'tools/publish-live.sh'), 'utf8'), /git push[^\n]*(--force|-f\b|\+)/);
});
