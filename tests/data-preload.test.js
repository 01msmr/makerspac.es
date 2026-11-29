// tests/data-preload.test.js
// Tests für data-preload.js: Länder-Erkennung aus dem URL-Hash, Übernahme früh gestarteter Fetches (fetchEarly)
// und der Gleichlauf mit dem Inline-Skript in index.html (das die Fetches beim Parsen startet).
// Läuft mit: node --test tests/data-preload.test.js

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { detectCountryCodeFromURL, earlyUrls, fetchEarly } from '../data-preload.js';
import { resolveLanguage } from '../i18n.js';

test('1: Hash mit Länder-Slug → ISO-Code', () => {
  assert.equal(detectCountryCodeFromURL('#/germany'), 'de');
  assert.equal(detectCountryCodeFromURL('#/germany/berlin/1,2'), 'de');
  assert.equal(detectCountryCodeFromURL('#/austria+switzerland'), 'at');
});

test('2: kein Hash / unbekannter Slug / for-all → null', () => {
  assert.equal(detectCountryCodeFromURL(''), null);
  assert.equal(detectCountryCodeFromURL('#/for-all'), null);
  assert.equal(detectCountryCodeFromURL('#about'), null);
});

test('3: earlyUrls: ohne Land markers.json, mit Land spaces-{cc}.json; dazu die Sprachdatei', () => {
  assert.deepEqual(earlyUrls('', 'de'), ['data/markers.json', 'data/lang.de.json']);
  assert.deepEqual(earlyUrls('#/germany', 'uk'), ['data/spaces-de.json', 'data/lang.uk.json']);
});

test('4: fetchEarly übernimmt den früh gestarteten Fetch genau einmal, danach normaler fetch()', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u) => { calls.push(u); return { ok: true, tag: 'normal' }; };
  globalThis.__early = { 'data/markers.json': Promise.resolve({ ok: true, tag: 'früh' }) };
  assert.equal((await fetchEarly('./data/markers.json')).tag, 'früh');
  assert.equal(calls.length, 0, 'kein zweiter Request');
  assert.equal((await fetchEarly('./data/markers.json')).tag, 'normal', 'ein zweiter Aufruf holt normal');
  assert.equal((await fetchEarly('./data/lang.de.json')).tag, 'normal', 'andere URL: normal');
  globalThis.__early = { 'data/markers.json': Promise.reject(new Error('Netz')) };
  assert.equal((await fetchEarly('./data/markers.json')).tag, 'normal', 'schlug der frühe Fetch fehl: Rückfall auf normalen fetch()');
  globalThis.fetch = realFetch;
  delete globalThis.__early;
});

// ─── Inline-Skript in index.html: gleiche Länder- und Sprachwahl wie data-preload.js / i18n.js ──────────────────────────────────
function runInline({ hash, saved, languages }) {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const code = html.match(/<script>\s*\/\/ Startdaten \+ Sprachdatei SOFORT[\s\S]*?<\/script>/)[0].replace(/^<script>|<\/script>$/g, '');
  const fetched = [];
  const win = {};
  vm.runInNewContext(code, {
    window: win,
    location: { hash },
    localStorage: { getItem: () => saved ?? null },
    navigator: { languages, language: languages[0] || '' },
    fetch: (u, init) => { fetched.push([u, init]); return Promise.resolve({}); },
  });
  return { fetched, early: win.__early };
}

test('5: Inline-Skript startet dieselben Dateien wie earlyUrls() — mit hoher Priorität, Promises unter window.__early', () => {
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
    const expected = earlyUrls(c.hash, lang);
    assert.deepEqual(fetched.map(f => f[0]), expected, JSON.stringify(c));
    assert.ok(fetched.every(f => f[1]?.priority === 'high'));
    assert.deepEqual(Object.keys(early), expected);
  }
});

test('6: Inline-Skript steht GANZ OBEN im <head> (vor allen Stylesheets/Preloads) und die Roboto-Schrift hat keinen Preload mehr', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const head = html.slice(html.indexOf('<head>'), html.indexOf('</head>'));
  const first = head.indexOf('window.__early');
  assert.ok(first > 0 && first < head.indexOf('rel="preload"') && first < head.indexOf('rel="stylesheet"'));
  assert.ok(!/preload"[^>]*Roboto-SemiBold/.test(head), 'kein Preload der 55-KB-Schrift (font-display: swap)');
  assert.match(readFileSync(new URL('../main-layout.css', import.meta.url), 'utf8'), /Roboto[\s\S]{0,160}font-display: swap/);
  assert.ok(!/qrcode\.min\.js"><\/script>/.test(head), 'QR-Bibliothek wird nicht mehr bei jedem Start geladen');
});
