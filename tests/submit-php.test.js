// tests/submit-php.test.js — submit/issue.php gegen den eingebauten PHP-Server mit nachgebautem GitHub (übersprungen, wenn php fehlt)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { externalUpdate, formEdits } from '../admin/admin-lib.js';
import { WORKSHOPS } from '../js/overlay/space-form-view.js';   // der Server muss jeden Namen annehmen, den das Formular schickt

const hasPhp = spawnSync('php', ['-v']).status === 0;
const PORT = 19000 + Math.floor(Math.random() * 1000);
const url = `http://127.0.0.1:${PORT}/issue.php`;
const created = [];
let dir, server, github;

const data = (over = {}) => ({ id: 5, name: 'X', elapsed: 5000, hp: '', workshops: WORKSHOPS.map(([name]) => ({ name, checked: false })), workshopsSubmitted: true,
  fields: [{ label: 'Name', value: 'Y <b> @jemand', old: 'X' }], ...over });
const post = (body, headers = {}) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

before(async () => {
  if (!hasPhp) return;
  github = createServer((req, res) => {
    let raw = '';
    req.on('data', d => { raw += d; });
    req.on('end', () => {
      if (raw.includes('Kaputt')) { res.writeHead(422); return res.end('{}'); }
      created.push(JSON.parse(raw)); res.writeHead(201, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ number: created.length }));
    });
  });
  await new Promise(r => github.listen(0, '127.0.0.1', r));
  dir = mkdtempSync(join(tmpdir(), 'submitphp-'));
  copyFileSync(new URL('../submit/issue.php', import.meta.url), join(dir, 'issue.php'));
  mkdirSync(join(dir, 'private'));
  server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', dir], { stdio: 'ignore', env: { ...process.env, SUBMIT_API_URL: `http://127.0.0.1:${github.address().port}`, NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' } });
  for (let i = 0; i < 50; i++) { try { await fetch(url); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
});
after(() => { server?.kill(); github?.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });

test('ohne Schlüssel: angenommen und vorgemerkt, noch kein Issue', { skip: !hasPhp }, async () => {
  assert.equal((await post(data())).status, 202);
  assert.deepEqual(await (await fetch(url)).json(), { waiting: 1 });
  assert.equal(created.length, 0);
});

test('mit Schlüssel: Issue nur mit Label „anonym“, Eingaben entschärft, im Admin unter „Von außen“', { skip: !hasPhp }, async () => {
  writeFileSync(join(dir, 'private', 'token.php'), "<?php return 'github_pat_abcdefghij1234567890';\n");
  assert.deepEqual(await (await fetch(url)).json(), { waiting: 0 }, 'mit Schlüssel wird das Vorgemerkte nachgereicht');
  assert.equal(created.length, 1);
  assert.equal((await post(data())).status, 201);
  const issue = created[1];
  assert.deepEqual(issue.labels, ['anonym']);
  assert.equal(issue.title, 'update makerspace: X (ID 5)');
  assert.ok(!issue.body.includes('<b>') && !issue.body.includes('@jemand'));
  assert.equal(externalUpdate(issue), 5);
  assert.equal(formEdits(issue.body)[0].old, 'X');
});

test('abgelehnt: Fallenfeld, zu schnell, fremdes Feld, fremde Herkunft, nichts geändert; höchstens 5 je Stunde', { skip: !hasPhp }, async () => {
  assert.equal((await post(data({ hp: 'bot' }))).status, 400);
  assert.equal((await post(data({ elapsed: 100 }))).status, 400);
  assert.equal((await post(data({ fields: [{ label: 'Evil', value: 'x' }] }))).status, 400);
  assert.equal((await post(data({ workshops: null, fields: [{ label: 'Name', value: 'X', old: 'X' }] }))).status, 400);
  assert.equal((await post(data(), { Origin: 'https://evil.example' })).status, 403);
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await post(data())).status);
  assert.deepEqual(codes, [201, 201, 201, 429, 429, 429]);
});

test('ein von GitHub abgelehnter Eintrag hält die anderen nicht auf', { skip: !hasPhp }, async () => {
  rmSync(join(dir, 'private', 'rate.json'));
  rmSync(join(dir, 'private', 'token.php'));
  assert.equal((await post(data({ name: 'Kaputt' }))).status, 202);
  await new Promise(r => setTimeout(r, 1100));   // eigene Sekunde: sicher hinter dem ersten
  assert.equal((await post(data())).status, 202);
  writeFileSync(join(dir, 'private', 'token.php'), "<?php return 'github_pat_abcdefghij1234567890';\n");
  const before = created.length;
  assert.deepEqual(await (await fetch(url)).json(), { waiting: 1 });
  assert.equal(created.length, before + 1);
});
