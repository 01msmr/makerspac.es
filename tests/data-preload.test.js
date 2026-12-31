// tests/data-preload.test.js
// Tests für data-preload.js: Übernahme früh gestarteter Fetches (fetchEarly)
// und der Gleichlauf mit dem Inline-Skript in index.html (das die Fetches beim Parsen startet).
// Läuft mit: node --test tests/data-preload.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SUPPORTED_LANGS } from '../js/shared/i18n.js';
import vm from 'node:vm';
import { earlyUrls, fetchEarly } from '../js/data/data-preload.js';
import { langFileUrl, resolveLanguage } from '../js/shared/i18n.js';

test('1: EIN Datensatz, früh gestartet — auch mit Länder-Link; kein Nachladen in map.js', () => {
  assert.deepEqual(earlyUrls('uk'), ['data/spaces-all.json', 'data/lang.uk.json']);
  const map = readFileSync(new URL('../js/map.js', import.meta.url), 'utf8');
  assert.match(map, /fetchEarly\('\.\/data\/spaces-all\.json'\)/);
  assert.equal(map.match(/data\/(?:spaces|markers)[^']*\.json'/g).length, 1, 'keine zweite Datenstufe (Liste würde springen)');
});

test('2: Straßenzeile steht auch ohne Straße (Stadt springt nicht, Phone-CSS blendet die erste Zeile aus)', () => {
  assert.match(readFileSync(new URL('../js/search/listing-core.js', import.meta.url), 'utf8'), /\$\{streetText \|\| '&nbsp;'\}/);
});

test('3: fetchEarly übernimmt den früh gestarteten Fetch genau einmal, danach normaler fetch()', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u) => { calls.push(u); return { ok: true, tag: 'normal' }; };
  globalThis.__early = { 'data/spaces-all.json': Promise.resolve({ ok: true, tag: 'früh' }) };
  assert.equal((await fetchEarly('./data/spaces-all.json')).tag, 'früh');
  assert.equal(calls.length, 0, 'kein zweiter Request');
  assert.equal((await fetchEarly('./data/spaces-all.json')).tag, 'normal', 'ein zweiter Aufruf holt normal');
  assert.equal((await fetchEarly('./data/lang.de.json')).tag, 'normal', 'andere URL: normal');
  globalThis.__early = { 'data/spaces-all.json': Promise.reject(new Error('Netz')) };
  assert.equal((await fetchEarly('./data/spaces-all.json')).tag, 'normal', 'schlug der frühe Fetch fehl: Rückfall auf normalen fetch()');
  globalThis.fetch = realFetch;
  delete globalThis.__early;
});

// ─── Inline-Skript in index.html: gleiche Dateien und Sprachwahl wie data-preload.js / i18n.js ──────────────────────────────────
function runInline({ hash, saved, languages, texts = null }) {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const code = html.match(/<script>\s*\/\/ Startdaten \+ Sprachdatei SOFORT[\s\S]*?<\/script>/)[0].replace(/^<script>|<\/script>$/g, '');
  const fetched = [];
  const win = {};
  vm.runInNewContext(code, {
    window: win,
    document: { documentElement: { getAttribute: () => texts } },
    location: { hash },
    localStorage: { getItem: () => saved ?? null },
    navigator: { languages, language: languages[0] || '' },
    fetch: (u, init) => { fetched.push([u, init]); return Promise.resolve({}); },
  });
  return { fetched, early: win.__early };
}

test('Prüfsumme der Texte (gebaute Fassung): Inline-Skript, earlyUrls() und I18n fragen dieselbe Adresse an', () => {
  globalThis.document = /** @type {any} */ ({ documentElement: { dataset: { texts: 'ab12cd34' } } });
  try {
    assert.deepEqual(earlyUrls('de'), ['data/spaces-all.json', 'data/lang.de.json?v=ab12cd34']);
    assert.deepEqual(runInline({ hash: '', saved: 'de', languages: [], texts: 'ab12cd34' }).fetched.map(f => f[0]), earlyUrls('de'));
    assert.equal(langFileUrl('de'), './data/lang.de.json?v=ab12cd34');
  } finally { delete globalThis.document; }
});

test('4: Inline-Skript startet dieselben Dateien wie earlyUrls() — mit hoher Priorität, Promises unter window.__early', () => {
  const cases = [
    { hash: '', saved: null, languages: ['de-DE'] },
    { hash: '#/germany', saved: 'fr', languages: ['en-US'] },
    { hash: '#/austria+switzerland/wien', saved: null, languages: ['xx', 'it-IT', 'de'] },
    { hash: '#/for-all', saved: 'zz', languages: ['uk-UA'] },
    { hash: '#s=0de-1.2', saved: null, languages: ['zh-CN'] },
    { hash: '#/ukraine', saved: 'da', languages: [] },
  ];
  for (const c of cases) {
    const { fetched, early } = runInline(c);
    const lang = resolveLanguage(c.saved, c.languages.length ? c.languages : ['']);
    const expected = earlyUrls(lang);
    assert.deepEqual(fetched.map(f => f[0]), expected, JSON.stringify(c));
    assert.ok(fetched.every(f => f[1]?.priority === 'high'));
    assert.deepEqual(Object.keys(early), expected);
  }
});

test('5: Inline-Skript steht GANZ OBEN im <head> (vor allen Stylesheets/Preloads) und die Roboto-Schrift hat keinen Preload mehr', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const head = html.slice(html.indexOf('<head>'), html.indexOf('</head>'));
  const first = head.indexOf('window.__early');
  assert.ok(first > 0 && first < head.indexOf('rel="preload"') && first < head.indexOf('rel="stylesheet"'));
  assert.ok(!/preload"[^>]*Roboto-SemiBold/.test(head), 'kein Preload der 55-KB-Schrift (font-display: swap)');
  assert.match(readFileSync(new URL('../css/main-layout.css', import.meta.url), 'utf8'), /Roboto[\s\S]{0,160}font-display: swap/);
  assert.ok(!/qrcode\.min\.js"><\/script>/.test(head), 'QR-Bibliothek wird nicht mehr bei jedem Start geladen');
});

test('6: die Sprachliste im Inline-Skript ist SUPPORTED_LANGS (dort kann es nicht importieren)', () => {
  const list = readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/var langs = (\[[^\]]*\])/)[1];
  assert.deepEqual(JSON.parse(list.replaceAll("'", '"')), SUPPORTED_LANGS);
});
