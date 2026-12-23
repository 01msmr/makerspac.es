// tests/status-pull-php.test.js — status/pull.php (Abholen + Wächter) gegen eine lokale Quelle (übersprungen, wenn php oder php-curl fehlt)
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const skip = spawnSync('php', ['-r', 'exit(function_exists("curl_init") ? 0 : 1);']).status !== 0;
const ROOT = new URL('../', import.meta.url);
let dir, source, sourceUrl, reply;

const make = (min = 0, n = 6, over = {}) => JSON.stringify({ stats: { open: 2, unknown: 2, lastUpdate: new Date(Date.now() - min * 60000).toISOString() }, spaces: Object.fromEntries(Array.from({ length: n }, (_, i) => [`https://s${i}.example/api`, { status: [true, false, null][i % 3], name: `Späce ${i}` }])), ...over });
const target = () => join(dir, 'status.json');
const stored = () => readFileSync(target(), 'utf8');
const env = () => ({ ...process.env, STATUS_SOURCE_URL: sourceUrl, NO_PROXY: '*', no_proxy: '*' });
const cron = () => new Promise(res => {
  const p = spawn('php', [join(dir, 'status/pull.php')], { env: env() });
  let out = '', err = '';
  p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
  p.on('close', () => res({ ...JSON.parse(out), err }));
});

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'statuspull-'));
  mkdirSync(join(dir, 'status/private'), { recursive: true });
  copyFileSync(new URL('status/pull.php', ROOT), join(dir, 'status/pull.php'));
  source = createServer((req, res) => {
    if (req.url === '/a') { res.writeHead(302, { Location: '/b' }); return res.end(); }   // GitHub leitet auf den Dateispeicher um
    res.writeHead(reply.code || 200); res.end(reply.body);
  });
  await new Promise(r => source.listen(0, '127.0.0.1', r));
  sourceUrl = `http://127.0.0.1:${source.address().port}/a`;
});
beforeEach(() => { rmSync(target(), { recursive: true, force: true }); rmSync(join(dir, 'status/private/pull.json'), { force: true }); });
after(() => { source?.close(); rmSync(dir, { recursive: true, force: true }); });

test('holt über die Umleitung, schreibt unverändert und lesbar, ohne Reste; gleicher oder älterer Stand ändert nichts', { skip }, async () => {
  const body = make(2);
  reply = { body };
  const r = await cron();
  assert.equal(r.result, 'neu');
  assert.equal(r.err, '');
  assert.equal(stored(), body);
  assert.equal(statSync(target()).mode & 0o777, 0o644);
  assert.equal((await cron()).result, 'unverändert');
  reply = { body: make(10) };
  assert.equal((await cron()).result, 'unverändert');
  assert.equal(stored(), body);
  assert.deepEqual(readdirSync(dir).sort(), ['status', 'status.json']);
});

test('fehlende, kaputte, zu große oder stark geschrumpfte Datei: Bestand bleibt, keine Mail solange er frisch ist', { skip }, async () => {
  const good = make(3, 10);
  writeFileSync(target(), good);
  for (const bad of [{ code: 404, body: 'x' }, { body: '' }, { body: '<html>' }, { body: '{}' }, { body: make(0, 0) }, { body: make(0, 4) }, { body: make(-60, 10) }, { body: make(0, 5000) },
    { body: make(0, 1, { spaces: { 'https://x.example': { status: 'ja', name: 'x' } } }) }, { body: make(0, 1, { spaces: { x: { status: true, name: 'x' } } }) }]) {
    reply = bad;
    const r = await cron();
    assert.match(r.result, /^Fehler: /, bad.body.slice(0, 60));
    assert.equal(r.err, '');
    assert.equal(stored(), good);
  }
});

test('Wächter: über 45 Min genau eine Meldung je Ausfall; nach der Erholung wieder scharf', { skip }, async () => {
  reply = { code: 404, body: '' };
  writeFileSync(target(), make(50));
  assert.match((await cron()).err, /50 Min alt.*HTTP 404/);
  assert.equal((await cron()).err, '');
  assert.ok(JSON.parse(stored()).spaces['https://s0.example/api'].status, 'unter 2 Std. bleibt „offen“ stehen');
  reply = { body: make(0) };
  assert.equal((await cron()).cronAlert, false);
  reply = { code: 404, body: '' };
  writeFileSync(target(), make(60));
  assert.match((await cron()).err, /60 Min alt/);
});

test('Wächter: Datei frisch, aber lange kein einziger Space erreichbar → eine Meldung; bis 90 Min keine', { skip }, async () => {
  const body = okMin => { const t = m => new Date(Date.now() - m * 60000).toISOString(); return make(1, 6, { stats: { open: 0, unknown: 6, lastUpdate: t(1), lastOk: t(okMin) } }); };
  reply = { code: 404, body: '' };
  writeFileSync(target(), body(80));
  assert.equal((await cron()).err, '');
  writeFileSync(target(), body(95));
  assert.match((await cron()).err, /seit 95 Min war kein einziger Space erreichbar/);
  assert.equal((await cron()).err, '');
});

test('Wächter: über 2 Std. wird „offen“ zu „unbekannt“, „geschlossen“ bleibt; der nächste echte Stand ersetzt das', { skip }, async () => {
  reply = { code: 500, body: '' };
  writeFileSync(target(), make(130));
  await cron();
  const d = JSON.parse(stored());
  assert.deepEqual(Object.values(d.spaces).map(s => s.status), [null, false, null, null, false, null]);
  assert.equal(d.stats.open, 0);
  assert.equal(d.stats.unknown, 4);
  assert.equal(d.spaces['https://s1.example/api'].name, 'Späce 1');
  const fresh = make(1);
  reply = { body: fresh };
  assert.equal((await cron()).result, 'neu');
  assert.equal(stored(), fresh);
});

test('Web-Aufruf: gedrosselt auf einmal je Minute, meldet nichts und verbraucht die Meldung des Crons nicht', { skip }, async () => {
  const port = 20000 + Math.floor(Math.random() * 1000);
  const web = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', dir], { env: env(), stdio: 'ignore' });
  try {
    reply = { code: 404, body: '' };
    writeFileSync(target(), make(50));
    let r;
    for (let i = 0; i < 50 && !r; i++) r = await fetch(`http://127.0.0.1:${port}/status/pull.php`).catch(() => new Promise(ok => setTimeout(ok, 100)));
    assert.deepEqual([(await r.json()).cronAlert, r.headers.get('cache-control')], [false, 'no-store']);
    assert.equal((await (await fetch(`http://127.0.0.1:${port}/status/pull.php`)).json()).result, 'gerade erst geholt');
    assert.match((await cron()).err, /Min alt/);
  } finally { web.kill(); }
});

test('Repo: PHP nur bis 7.1, Ordner gesperrt, Zustand nicht im Git; Workflow legt status.json am Release ab', () => {
  const read = f => readFileSync(new URL(f, ROOT), 'utf8');
  const code = read('status/pull.php').replace(/\/\/.*$/gm, '');
  for (const re of [/:\s*(mixed|never|static)\b/, /\bmixed\s+\$/, /\bmatch\s*\(/, /\bstr_(contains|starts_with|ends_with)\s*\(/, /\?->/, /#\[/, /\b(int|string|array|bool|float)\s*\|\s*\w+\s+\$/, /fn\s*\(/]) assert.ok(!re.test(code), `PHP-8-Syntax gefunden: ${re}`);
  assert.match(read('status/private/.htaccess'), /Require all denied[\s\S]*Deny from all/);
  assert.match(read('.gitignore'), /^status\/private\/pull\.json$/m);
  const y = read('.github/workflows/update-status.yml');
  assert.match(y, /gh release upload status-data status\.json --clobber/);
  assert.match(y, /concurrency:\n\s+group: update-status[^\n]*\n\s+cancel-in-progress: false/);
  assert.ok(!/status-memory\.json --clobber/.test(y), 'Gedächtnis bleibt privat');
  assert.doesNotMatch(y, /ftp/i);
  assert.match(y, /^    continue-on-error: true/m, 'einzelne Fehlläufe lösen keine GitHub-Mail aus');
  assert.ok(!existsSync(new URL('status/receive.php', ROOT)));
});
