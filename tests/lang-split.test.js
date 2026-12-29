// tests/lang-split.test.js — Sprachdateien data/lang.<L>.json werden aus lang.json ERZEUGT (tools/split-lang.js, `npm run split:lang`/`npm run generate`;
// im Deploy-Workflow wie die Karten-Splits) und nicht eingecheckt (.gitignore). i18n.js lädt beim Start nur die Datei der gewählten Sprache.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildLangFiles, pickLanguage, BUNDLES, SERVER_ONLY } from '../tools/split-lang.js';
import { SUPPORTED_LANGS } from '../js/shared/i18n.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const source = JSON.parse(read('lang.json'));
const files = buildLangFiles(source);

test('1: pro unterstützter Sprache eine Kern-Datei data/lang.<L>.json und je Bundle eine data/lang.<L>.<bundle>.json', () => {
  const expected = SUPPORTED_LANGS.flatMap(l => [`data/lang.${l}.json`, ...Object.keys(BUNDLES).map(b => `data/lang.${l}.${b}.json`)]);
  assert.deepEqual(Object.keys(files).sort(), expected.sort());
});

test('2: Kern + Bundles enthalten zusammen jedes Blatt von lang.json (außer SERVER_ONLY), aber NUR den Wert ihrer Sprache', () => {
  const bundled = Object.entries(BUNDLES);
  for (const lang of SUPPORTED_LANGS) {
    const merged = {};
    for (const f of [`data/lang.${lang}.json`, ...bundled.map(([b]) => `data/lang.${lang}.${b}.json`)]) Object.assign(merged, JSON.parse(files[f]));
    assert.deepEqual(Object.keys(merged).sort(), Object.keys(source).filter(k => !SERVER_ONLY.includes(k)).sort(), `${lang}: Schlüssel`);
    let leaves = 0;
    (function walk(src, got) {
      for (const [k, v] of Object.entries(src)) {
        if (Object.keys(v).every(x => SUPPORTED_LANGS.includes(x))) {
          leaves++;
          assert.deepEqual(Object.keys(got[k]), [lang], `${lang}: ${k}`);
          assert.deepEqual(got[k][lang], v[lang]);
        } else walk(v, got[k]);
      }
    })(Object.fromEntries(Object.entries(source).filter(([k]) => !SERVER_ONLY.includes(k))), merged);
    assert.ok(leaves > 170, 'es gibt gut 170 Blätter');
  }
});

test('3: Kern-Datei ist deutlich kleiner als lang.json (Ladepfad): höchstens ein Sechstel; das Overlay-Bundle trennt about/embedGuide/changes ab', () => {
  for (const lang of SUPPORTED_LANGS) {
    assert.ok(files[`data/lang.${lang}.json`].length < read('lang.json').length / 6, lang);
    const core = JSON.parse(files[`data/lang.${lang}.json`]);
    for (const k of BUNDLES.overlay) assert.ok(!(k in core), `${k} gehört ins Bundle`);
    assert.ok(!('push' in core), 'push (Serverseitig) nie im Browser');
    assert.deepEqual(Object.keys(JSON.parse(files[`data/lang.${lang}.overlay.json`])).sort(), [...BUNDLES.overlay].sort());
  }
});

test('4: fehlt ein Text in einer Sprache, bricht der Generator ab', () => {
  assert.throws(() => pickLanguage({ a: { de: 'x', en: 'y' } }, 'fr'), /keinen Text für "fr"/);
});

test('5: Deploy erzeugt die Sprachdateien und liefert sie über live aus; sie sind nicht eingecheckt; Service Worker/.htaccess: Netz zuerst bzw. no-cache (auch für Bundles)', () => {
  const deploy = read('.github/workflows/deploy.yml');
  assert.match(deploy, /validate-data/);   // erzeugt sie über npm run validate:ci → npm run generate
  assert.match(read('tools/publish-live.sh'), /GENERATED=\([^)]*data\/lang\.\*\.json/);
  assert.match(read('.gitignore'), /^data\/lang\.\*\.json$/m);
  assert.match(read('package.json'), /"generate": "node tools\/build-spaces\.js && node tools\/split-lang\.js && /);
  const re = /^\/data\/lang(?:\.[a-z]+){1,2}\.json$/;
  assert.ok(read('sw.js').includes(re.source.replace(/\\\//g, '\\/')) || /lang\(\?:\\\.\[a-z\]\+\)\{1,2\}/.test(read('sw.js')));
  for (const p of ['/data/lang.de.json', '/data/lang.de.overlay.json']) assert.ok(re.test(p), p);
  assert.match(read('.htaccess'), /lang\(\\\.\[a-z\]\+\)\+/);
});
