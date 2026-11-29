// tests/lang-split.test.js — Sprachdateien data/lang.<L>.json werden aus lang.json ERZEUGT (tools/split-lang.js, `npm run split:lang`/`npm run generate`;
// im Deploy-Workflow wie die Karten-Splits) und nicht eingecheckt (.gitignore). i18n.js lädt beim Start nur die Datei der gewählten Sprache.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildLangFiles, pickLanguage } from '../tools/split-lang.js';
import { SUPPORTED_LANGS } from '../i18n.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const source = JSON.parse(read('lang.json'));
const files = buildLangFiles(source);

test('1: pro unterstützter Sprache eine Datei data/lang.<L>.json', () => {
  assert.deepEqual(Object.keys(files).sort(), SUPPORTED_LANGS.map(l => `data/lang.${l}.json`).sort());
});

test('2: jede Sprachdatei enthält jedes Blatt von lang.json, aber NUR den Text ihrer Sprache', () => {
  for (const lang of SUPPORTED_LANGS) {
    const part = JSON.parse(files[`data/lang.${lang}.json`]);
    let leaves = 0;
    (function walk(src, got) {
      for (const [k, v] of Object.entries(src)) {
        if (Object.keys(v).every(x => SUPPORTED_LANGS.includes(x))) {
          leaves++;
          assert.deepEqual(Object.keys(got[k]), [lang], `${lang}: ${k}`);
          assert.equal(got[k][lang], v[lang]);
        } else walk(v, got[k]);
      }
    })(source, part);
    assert.ok(leaves > 150, 'es gibt gut 200 Blätter');
  }
});

test('3: Sprachdatei ist deutlich kleiner als lang.json (Ladepfad): höchstens ein Viertel', () => {
  for (const [f, c] of Object.entries(files)) assert.ok(c.length < read('lang.json').length / 4, f);
});

test('4: fehlt ein Text in einer Sprache, bricht der Generator ab', () => {
  assert.throws(() => pickLanguage({ a: { de: 'x', en: 'y' } }, 'fr'), /keinen Text für "fr"/);
});

test('5: Deploy erzeugt und lädt die Sprachdateien hoch; sie sind nicht eingecheckt; Service Worker/.htaccess: Netz zuerst bzw. no-cache', () => {
  const deploy = read('.github/workflows/deploy.yml');
  assert.match(deploy, /run: node tools\/split-lang\.js/);
  assert.match(deploy, /for file in data\/markers\.json data\/spaces-\*\.json data\/lang\.\*\.json /);
  assert.match(read('.gitignore'), /^data\/lang\.\*\.json$/m);
  assert.match(read('package.json'), /"generate": "node generate-map-splits\.js && node tools\/split-lang\.js"/);
  assert.match(read('sw.js'), /\/\^\\\/data\\\/\(\?:spaces-\[a-z\]\+\|lang\\\.\[a-z\]\+\)\\\.json\$\/\.test\(path\)/);
  assert.match(read('.htaccess'), /\^\(markers\|spaces-\[a-z\]\+\|lang\\\.\[a-z\]\+\|splits-manifest\|changes\)\\\.json\$/);
});
