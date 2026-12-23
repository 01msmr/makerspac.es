// tests/status-trigger-php.test.js — status/trigger.php (Netcup-Cron startet GitHub-Läufe) gegen eine lokale API
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const skip = spawnSync('php', ['-r', 'exit(function_exists("curl_init") ? 0 : 1);']).status !== 0;
const ROOT = new URL('../', import.meta.url);
const TOKEN = 'github_pat_' + 'a1B2'.repeat(10);
let dir, api, calls = [], code = 204;
const setToken = t => writeFileSync(join(dir, 'private/token.php'), t);
const env = minute => ({ ...process.env, TRIGGER_API_URL: `http://127.0.0.1:${api.address().port}`, TRIGGER_MINUTE: String(minute), NO_PROXY: '*', no_proxy: '*' });
const run = minute => new Promise(ok => {
  calls = [];
  const p = spawn('php', [join(dir, 'trigger.php')], { env: env(minute) });
  let out = '', err = '';
  p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
  p.on('close', () => ok({ out, err }));
});

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'trigger-'));
  mkdirSync(join(dir, 'private'));
  copyFileSync(new URL('status/trigger.php', ROOT), join(dir, 'trigger.php'));
  api = createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { calls.push([q.method, q.url.split('/workflows/')[1], b, q.headers.authorization]); r.statusCode = code; r.end(); }); });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
});
after(() => { api?.close(); rmSync(dir, { recursive: true, force: true }); });

test('Status bei jedem Aufruf, Push jede Viertelstunde', { skip }, async () => {
  setToken(`<?php return '${TOKEN}';`);
  await run(5);
  assert.deepEqual(calls, [['POST', 'update-status.yml/dispatches', '{"ref":"main"}', `Bearer ${TOKEN}`]]);
  for (const m of [15, 31, 46]) { await run(m); assert.deepEqual(calls.map(c => c[1]), ['update-status.yml/dispatches', 'send-push.yml/dispatches'], String(m)); }
});

test('Fehler: nur in der Ausgabe, keine Mail; Token steht nie in der Ausgabe', { skip }, async () => {
  setToken(`<?php return '${TOKEN}';`);
  code = 401;
  const denied = await run(1);
  assert.match(denied.out, /HTTP 401/);
  assert.equal(denied.err, '');
  code = 204;
  for (const bad of ['', "<?php return '';", TOKEN, `<?php return '${TOKEN}`, "<?php return 'mit Leerzeichen und so weiter';"]) {
    setToken(bad);
    const r = await run(1);
    assert.equal(r.err, '');
    assert.match(r.out, /token\.php fehlt oder ist ungültig/);
    assert.ok(!(r.out + r.err).includes(TOKEN));
    assert.equal(calls.length, 0);
  }
});

test('über das Web nicht auslösbar', { skip }, async () => {
  setToken(`<?php return '${TOKEN}';`);
  calls = [];
  const port = 21000 + Math.floor(Math.random() * 1000);
  const web = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', dir], { env: env(0), stdio: 'ignore' });
  try {
    let r;
    for (let i = 0; i < 50 && !r; i++) r = await fetch(`http://127.0.0.1:${port}/trigger.php`).catch(() => new Promise(ok => setTimeout(ok, 100)));
    assert.equal(r.status, 404);
    assert.equal(calls.length, 0);
  } finally { web.kill(); }
});

test('Token wird nie eingecheckt', () => {
  assert.match(readFileSync(new URL('.gitignore', ROOT), 'utf8'), /^status\/private\/token\.php$/m);
});
