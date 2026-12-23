// tests/status-receive-php.test.js — status/receive.php + tools/send-status.js gegen den eingebauten PHP-Server (übersprungen, wenn php fehlt)
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sendStatus, sign } from '../tools/send-status.js';

const hasPhp = spawnSync('php', ['-v']).status === 0;
const ROOT = new URL('../', import.meta.url);
const PORT = 19000 + Math.floor(Math.random() * 1000);
const url = `http://127.0.0.1:${PORT}/status/receive.php`;
const KEY = 'k'.repeat(64);
let dir, web, server;

const iso = (sec = 0) => new Date(Date.now() + sec * 1000).toISOString();
const make = (sec = 0, n = 4, over = {}) => JSON.stringify({ stats: { lastUpdate: iso(sec) }, spaces: Object.fromEntries(Array.from({ length: n }, (_, i) => [`https://s${i}.example/api`, { status: [true, false, null][i % 3], name: `Späce ${i}` }])), ...over });
const send = (body, o = {}) => sendStatus({ body, key: KEY, url, attempts: 1, log: () => {}, ...o });
const now = () => String(Math.floor(Date.now() / 1000));
const raw = (body, time = now(), sig = sign(KEY, time, body)) => fetch(url, { method: 'POST', body, headers: { 'X-Status-Time': time, 'X-Status-Signature': sig } });
const setKey = text => writeFileSync(join(web, 'status/private/key.php'), text);
const target = () => join(web, 'status.json');
const stored = () => readFileSync(target(), 'utf8');

before(async () => {
  if (!hasPhp) return;
  dir = mkdtempSync(join(tmpdir(), 'statusphp-'));
  web = join(dir, 'httpdocs');
  mkdirSync(join(web, 'status/private'), { recursive: true });
  copyFileSync(new URL('status/receive.php', ROOT), join(web, 'status/receive.php'));
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', web], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(url); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
});
beforeEach(() => { if (!hasPhp) return; setKey(`<?php return '${KEY}';\n`); rmSync(target(), { recursive: true, force: true }); });
after(() => { server?.kill(); if (dir) rmSync(dir, { recursive: true, force: true }); });

test('gültiger Stand wird unverändert geschrieben (lesbar für den Webserver), keine Reste; Wiederholung ist unschädlich', { skip: !hasPhp }, async () => {
  const body = make();
  assert.equal((await send(body)).ok, true);
  assert.equal(stored(), body);
  assert.equal(statSync(target()).mode & 0o777, 0o644);
  assert.match((await send(body)).text, /"written":false/);
  assert.deepEqual(readdirSync(web).sort(), ['status', 'status.json']);
});

test('falsche Signatur, veränderter Inhalt, abgelaufene Zeit, fehlende Header, GET → abgelehnt, nichts geschrieben', { skip: !hasPhp }, async () => {
  const body = make(), t = now(), late = String(Number(t) - 400);
  assert.equal((await raw(body, t, sign('x'.repeat(64), t, body))).status, 401);
  assert.equal((await raw(body + ' ', t, sign(KEY, t, body))).status, 401);
  assert.equal((await raw(body, String(Number(t) + 1), sign(KEY, t, body))).status, 401);
  assert.equal((await raw(body, late)).status, 401);
  assert.equal((await fetch(url, { method: 'POST', body })).status, 401);
  assert.equal((await fetch(url)).status, 405);
  assert.equal(existsSync(target()), false);
});

test('ohne oder mit zu kurzem Schlüssel → 503, nie offen für alle', { skip: !hasPhp }, async () => {
  const body = make(), t = now();
  for (const [text, key] of [["<?php return '';", ''], ['', '1'], [KEY, KEY], ['<?php', '1']]) {   // [KEY] = „<?php return“ vergessen: Schlüssel darf nicht in der Antwort stehen
    setKey(text);
    const r = await raw(body, t, sign(key, t, body));
    assert.equal(r.status, 503, text);
    assert.ok(!(await r.text()).includes(KEY));
  }
  rmSync(join(web, 'status/private/key.php'));
  assert.equal((await raw(body)).status, 503);
  assert.equal(existsSync(target()), false);
});

test('älterer Stand überschreibt keinen neueren; neuerer ersetzt', { skip: !hasPhp }, async () => {
  const a = make(0), b = make(5);
  await send(a);
  const old = await raw(make(-60));
  assert.equal(old.status, 409);
  assert.equal(stored(), a);
  assert.equal((await send(b)).ok, true);
  assert.equal(stored(), b);
});

test('unbrauchbarer Inhalt wird trotz gültiger Signatur abgelehnt; kaputter Bestand blockiert nicht', { skip: !hasPhp }, async () => {
  const good = make(0, 10);
  await send(good);
  for (const bad of ['', 'kein json', '[]', '{}', make(5, 0), make(5, 4), make(3600, 10), make(5, 10, { stats: {} }), make(5, 1, { spaces: { 'https://x.example': { status: 'ja', name: 'x' } } }), make(5, 1, { spaces: { x: { status: true, name: 'x' } } })]) {
    assert.equal((await raw(bad)).status, 422, bad.slice(0, 80));
  }
  assert.equal((await raw(make(5, 5000))).status, 413);
  assert.equal(stored(), good);
  writeFileSync(target(), '{ kaputt');
  assert.equal((await send(make(1, 3))).ok, true);
});

test('Schreibfehler → 500 ohne Serverpfade, keine Temp-Datei bleibt liegen', { skip: !hasPhp }, async () => {
  mkdirSync(target());
  const r = await raw(make());
  assert.equal(r.status, 500);
  assert.ok(!(await r.text()).includes(dir));
  assert.deepEqual(readdirSync(web).filter(f => f.endsWith('.tmp')), []);
});

test('Sender: wiederholt bei Netzfehlern, nicht bei abgelehnter Signatur', async () => {
  let n = 0;
  const log = () => n++;
  assert.equal((await sendStatus({ body: '{}', key: KEY, url: 'http://127.0.0.1:1/', attempts: 3, delayMs: 1, log })).ok, false);
  assert.equal(n, 3);
  if (!hasPhp) return;
  n = 0;
  assert.equal((await sendStatus({ body: make(), key: 'y'.repeat(64), url, attempts: 3, delayMs: 1, log })).ok, false);
  assert.equal(n, 1);
});

test('PHP nur bis 7.1; Schlüssel-Ordner gesperrt, Schlüssel nicht im Git und nicht in live', () => {
  const code = readFileSync(new URL('status/receive.php', ROOT), 'utf8').replace(/\/\/.*$/gm, '');
  for (const re of [/:\s*(mixed|never|static)\b/, /\bmixed\s+\$/, /\bmatch\s*\(/, /\bstr_(contains|starts_with|ends_with)\s*\(/, /\?->/, /#\[/, /\b(int|string|array|bool|float)\s*\|\s*\w+\s+\$/, /fn\s*\(/]) assert.ok(!re.test(code), `PHP-8-Syntax gefunden: ${re}`);
  assert.match(readFileSync(new URL('status/private/.htaccess', ROOT), 'utf8'), /Require all denied[\s\S]*Deny from all/);
  assert.match(readFileSync(new URL('.gitignore', ROOT), 'utf8'), /^status\/private\/key\.php$/m);
});

test('update-status.yml: HTTPS zuerst, FTP nur als Reserve; Läufe überholen sich nicht', () => {
  const y = readFileSync(new URL('.github/workflows/update-status.yml', ROOT), 'utf8');
  assert.match(y, /id: https\n\s+continue-on-error: true\n[\s\S]*?run: node tools\/send-status\.js/);
  assert.match(y, /FTP als Reserve\)\n\s+if: steps\.https\.outcome == 'failure'/);
  assert.match(y, /concurrency:\n\s+group: update-status[^\n]*\n\s+cancel-in-progress: false/);
});
