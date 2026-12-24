// tests/status-run.test.js — tools/fetch-spaceapi-status.js als Ganzes gegen lokale Server: nur Fälliges abfragen, Rest fortschreiben
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('zwei Läufe: erst alle, dann nur Fälliges; Fehler behält den Stand; Zustand bleibt aus status.json heraus', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'statusrun-'));
  const hits = {}, open = { a: true, b: false, c: false }, broken = new Set();
  const srv = createServer((q, r) => { const k = q.url.slice(1); hits[k] = (hits[k] || 0) + 1; r.statusCode = broken.has(k) ? 404 : 200; r.end(JSON.stringify({ state: { open: open[k], lastchange: Math.floor(Date.now() / 1000) } })); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = k => `http://127.0.0.1:${srv.address().port}/${k}`;
  try {
    for (const f of ['tools/fetch-spaceapi-status.js', 'js/data/push-due.js', 'tools/lib']) cpSync(new URL(`../${f}`, import.meta.url), join(dir, f), { recursive: true });
    writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
    writeFileSync(join(dir, 'locations.json'), JSON.stringify(['a', 'b', 'c'].map((name, i) => ({ ID: i + 1, name, loc: { country: 'Germany' } }))));
    writeFileSync(join(dir, 'loc-enrichment.json'), JSON.stringify(Object.fromEntries(['a', 'b', 'c'].map((k, i) => [i + 1, { spaceapi: { endpoint: url(k) } }]))));
    const run = () => new Promise((ok, no) => { const p = spawn(process.execPath, ['tools/fetch-spaceapi-status.js'], { cwd: dir, env: { ...process.env, NODE_USE_ENV_PROXY: '' } }); let o = ''; p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('close', c => c ? no(new Error(o)) : ok(JSON.parse(readFileSync(join(dir, 'status.json'), 'utf8')))); });
    const memFile = join(dir, 'status-memory.json'), statuses = d => ['a', 'b', 'c'].map(k => d.spaces[url(k)].status);

    let d = await run();
    assert.deepEqual(statuses(d), [true, false, false]);
    assert.equal(d.stats.checked, 3);
    assert.ok(Math.abs(Date.parse(d.stats.lastOk) - Date.now()) < 60e3);
    assert.deepEqual(Object.keys(d.spaces[url('a')]).sort(), ['name', 'status']);

    // a und b zuletzt vor 65 Min abgefragt (in jeder Schicht fällig), c gerade eben; b antwortet jetzt mit einem Fehler
    const mem = JSON.parse(readFileSync(memFile, 'utf8'));
    for (const k of ['a', 'b']) { mem['#state'][url(k)].q -= 65 * 60e3; mem['#state'][url(k)].ok -= 65 * 60e3; }
    writeFileSync(memFile, JSON.stringify(mem));
    open.a = false; open.c = true; broken.add('b');
    d = await run();
    assert.equal(d.stats.checked, 2);
    assert.deepEqual(hits, { a: 2, b: 2, c: 1 });
    assert.deepEqual(statuses(d), [false, false, false], 'c ist noch nicht fällig, b behält „geschlossen“');
    const st = JSON.parse(readFileSync(memFile, 'utf8'))['#state'];
    assert.equal(st[url('a')].n, 0, 'Wechsel erkannt');
    assert.equal(st[url('b')].f, 1);
  } finally { srv.close(); rmSync(dir, { recursive: true, force: true }); }
});
