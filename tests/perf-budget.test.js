// tests/perf-budget.test.js — Leistungs-Grenze für den Startpfad: wächst das gebaute JavaScript, das blockierende CSS oder index.html unbemerkt, schlägt der Test an.
// Ziele = Stand 2026-11-29 + ~7 % Luft, dazu die Toleranz aus _limits.js. Wer ein Ziel bewusst anhebt, begründet es im Commit (und prüft, ob Neues nicht lazy per import()/ensureCss geladen werden kann).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { within } from './_limits.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url));
const html = read('index.html').toString('utf8');
const visible = html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '');     // <noscript> doppelt die Stylesheets ohne media=print

const BUDGET = {
  startRaw: 162_000,           // Stand 151 558 B (alle Skripte, die der Start der Karte online lädt)
  startBrotli: 49_500,         // Stand ~51 600 B (angehoben: Listen-Portionen, Zeitregel der Kartenfahrten, Filterleiste, Standort-Chip, aufleuchtende Filter) (so überträgt es der Server; +100: Pin-Klick zeigt den Eintrag, gehört zu marker-manager.js)
  blockingCssRaw: 91_000,      // Stand ~95 400 B (12/2026; mit Zustimmung für die Deckkraft-Stufen von 90 000 angehoben; Ziel mit Zustimmung von 87 000 angehoben: gemeinsame Maße für Regler und Pillen): nur <link rel=stylesheet> OHNE media=print (rendert-blockierend)
  indexHtml: 21_500,           // Stand 20 278 B (12/2026: Angaben für Suchmaschinen und Vorlese-Programme, ADR-017)
};

const blocking = [...visible.matchAll(/<link rel="stylesheet" href="([^"]+\.css)"([^>]*)>/g)].filter((m) => !/media="print"/.test(m[2])).map((m) => m[1]);

/** Was der Start der Karte online wirklich überträgt: gebaut wie tools/build-site.js, ohne die per import() nachgeladenen Teile */
async function startBundle() {
  const { outputFiles, metafile } = await build({
    entryPoints: ['js/map.js'], absWorkingDir: fileURLToPath(new URL('../', import.meta.url)), outdir: 'out',
    bundle: true, minify: true, splitting: true, format: 'esm', target: 'es2022', write: false, metafile: true, logLevel: 'error',
  });
  const needed = new Set([Object.keys(metafile.outputs).find(f => metafile.outputs[f].entryPoint === 'js/map.js')]);
  for (const f of needed) for (const i of metafile.outputs[f].imports) if (i.kind === 'import-statement') needed.add(i.path);
  const files = outputFiles.filter(o => [...needed].some(f => o.path.endsWith(`/${f}`)));
  assert.equal(files.length, needed.size);
  return { raw: files.reduce((a, o) => a + o.contents.length, 0), brotli: files.reduce((a, o) => a + zlib.brotliCompressSync(o.contents).length, 0) };
}

test('Startpfad: das ausgelieferte JavaScript bleibt unter der Grenze', async () => {
  const { raw, brotli } = await startBundle();
  within(raw, BUDGET.startRaw, 'Startpaket (B)');
  within(brotli, BUDGET.startBrotli, 'Startpaket brotli (B)');
});

test('Startpfad: blockierendes CSS (ohne media=print) bleibt unter der Grenze', () => {
  const raw = blocking.reduce((a, f) => a + read(f).length, 0);
  assert.ok(blocking.length >= 3, 'Erkennung der blockierenden Stylesheets prüfen');
  within(raw, BUDGET.blockingCssRaw, `blockierendes CSS (${blocking.join(', ')})`);
});

test('Startpfad: index.html bleibt klein', () => {
  within(read('index.html').length, BUDGET.indexHtml, 'index.html (B)');
});
