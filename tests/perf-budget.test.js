// tests/perf-budget.test.js — Leistungs-Grenze für den Startpfad: wächst der Import-Graph (modulepreload), das blockierende CSS oder index.html unbemerkt, schlägt der Test an.
// Grenzen = Stand 2026-11-29 + ~7 % Luft. Wer sie bewusst anhebt, begründet es im Commit (und prüft, ob Neues nicht lazy per import()/ensureCss geladen werden kann).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import zlib from 'node:zlib';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url));
const html = read('index.html').toString('utf8');
const visible = html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '');     // <noscript> doppelt die Stylesheets ohne media=print

const BUDGET = {
  preloadCount: 32,            // Stand 30
  preloadRaw: 440_000,         // Stand 409 173 B
  preloadBrotli: 115_000,      // Stand 105 773 B (so überträgt es der Server)
  blockingCssRaw: 102_000,     // Stand ~94 600 B: nur <link rel=stylesheet> OHNE media=print (rendert-blockierend)
  indexHtml: 20_000,           // Stand 17 569 B
};

const preload = [...visible.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]);
const blocking = [...visible.matchAll(/<link rel="stylesheet" href="([^"]+\.css)"([^>]*)>/g)].filter((m) => !/media="print"/.test(m[2])).map((m) => m[1]);

test('Startpfad: Anzahl und Größe der vorgeladenen Module bleiben unter der Grenze', () => {
  const sizes = preload.map((f) => { const b = read(f); return { f, raw: b.length, br: zlib.brotliCompressSync(b).length }; });
  const raw = sizes.reduce((a, s) => a + s.raw, 0), br = sizes.reduce((a, s) => a + s.br, 0);
  const top = [...sizes].sort((a, b) => b.raw - a.raw).slice(0, 3).map((s) => `${s.f} ${s.raw}`).join(', ');
  assert.ok(preload.length <= BUDGET.preloadCount, `${preload.length} Module vorgeladen (Grenze ${BUDGET.preloadCount})`);
  assert.ok(raw <= BUDGET.preloadRaw, `modulepreload ${raw} B > ${BUDGET.preloadRaw} (größte: ${top})`);
  assert.ok(br <= BUDGET.preloadBrotli, `modulepreload brotli ${br} B > ${BUDGET.preloadBrotli}`);
});

test('Startpfad: blockierendes CSS (ohne media=print) bleibt unter der Grenze', () => {
  const raw = blocking.reduce((a, f) => a + read(f).length, 0);
  assert.ok(blocking.length >= 3, 'Erkennung der blockierenden Stylesheets prüfen');
  assert.ok(raw <= BUDGET.blockingCssRaw, `blockierendes CSS ${raw} B > ${BUDGET.blockingCssRaw}: ${blocking.join(', ')}`);
});

test('Startpfad: index.html bleibt klein', () => {
  assert.ok(read('index.html').length <= BUDGET.indexHtml, `index.html ${read('index.html').length} B > ${BUDGET.indexHtml}`);
});
