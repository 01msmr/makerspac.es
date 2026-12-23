// tests/fetch-pool.test.js — Abfragen mit Limit, Zeitlimit und Abbruch (tools/lib/fetch-pool.js, ADR-012)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { mapLimit, fetchText, errorText } from '../tools/lib/fetch-pool.js';

let server, base;
const hits = {};
let aborted = 0;
before(async () => {
  server = http.createServer((req, res) => {
    hits[req.url] = (hits[req.url] || 0) + 1;
    if (req.url === '/ok') return res.end('1');
    if (req.url === '/500') { res.statusCode = 500; return res.end('kaputt'); }
    if (req.url === '/flaky' && hits[req.url] === 1) return req.socket.destroy();
    if (req.url === '/flaky') return res.end('0');
    res.on('close', () => { aborted++; });
    if (req.url === '/slow-body') res.write('{');   // Kopf kommt, Text endet nie
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); });

const opts = { timeoutMs: 150, attempts: 2, retryDelayMs: 5 };

test('mapLimit: nie mehr als das Limit gleichzeitig, Reihenfolge bleibt, alle Einträge', async () => {
  let running = 0, peak = 0;
  const out = await mapLimit([...Array(40).keys()], 7, async n => {
    peak = Math.max(peak, ++running);
    await new Promise(r => setTimeout(r, n % 3));
    running--;
    return n * 2;
  });
  assert.equal(peak, 7);
  assert.deepEqual(out, [...Array(40).keys()].map(n => n * 2));
  assert.deepEqual(await mapLimit([], 7, async () => 1), []);
});

test('fetchText: Antwort und Text; HTTP-Fehler werden nicht wiederholt, Netzfehler schon', async () => {
  const ok = await fetchText(`${base}/ok`, { ...opts, timeoutMs: 5000 });
  assert.deepEqual([ok.ok, ok.status, ok.text], [true, 200, '1']);
  const bad = await fetchText(`${base}/500`, { ...opts, timeoutMs: 5000 });
  assert.deepEqual([bad.ok, bad.status, hits['/500']], [false, 500, 1]);
  const retries = [];
  const flaky = await fetchText(`${base}/flaky`, { ...opts, timeoutMs: 5000, onRetry: n => retries.push(n) });
  assert.deepEqual([flaky.text, hits['/flaky'], retries], ['0', 2, [1]]);
});

test('fetchText: Zeitlimit gilt auch für den Antworttext und trennt die Verbindung', async () => {
  await assert.rejects(fetchText(`${base}/slow-body`, opts), e => errorText(e) === 'Timeout');
  await new Promise(r => setTimeout(r, 100));
  assert.equal(hits['/slow-body'], 2);
  assert.equal(aborted, 2);
});

test('fetchText: abgelaufenes Laufbudget bricht ab, ohne weiteren Versuch', async () => {
  const t0 = Date.now();
  await assert.rejects(fetchText(`${base}/hang`, { timeoutMs: 5000, attempts: 3, retryDelayMs: 5, budget: AbortSignal.timeout(150) }));
  assert.ok(Date.now() - t0 < 2000);
  assert.equal(hits['/hang'], 1);
  await assert.rejects(fetchText(`${base}/nie`, { ...opts, budget: AbortSignal.abort() }), /Zeitbudget/);
  assert.equal(hits['/nie'], undefined);
});

test('errorText nennt die Ursache hinter „fetch failed“', () => {
  assert.equal(errorText(new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } })), 'fetch failed (ENOTFOUND)');
  assert.equal(errorText(new Error('x')), 'x');
});

test('tools/fetch-spaceapi-status.js: nutzt das Limit und bricht den Workflow bei Fehlern vor dem Upload ab', () => {
  const js = readFileSync(new URL('../tools/fetch-spaceapi-status.js', import.meta.url), 'utf8');
  assert.match(js, /mapLimit\(due, MAX_PARALLEL,/);
  assert.match(js, /process\.exitCode = 1/);
  const guard = js.indexOf('queried.every(r => r.unreachable)) throw');
  assert.ok(guard > 0 && guard < js.indexOf("'status.json')"), 'Prüfung steht vor dem Schreiben');
});
