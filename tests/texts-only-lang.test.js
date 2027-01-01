// Texte nur aus lang.json: keine Ersatztexte im Code, und jeder wörtlich genannte Schlüssel existiert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const LANG = JSON.parse(fs.readFileSync(new URL('lang.json', root), 'utf8'));
const sources = fs.readdirSync(new URL('js', root), { recursive: true }).filter(f => f.endsWith('.js'))
  .map(f => [`js/${f}`, fs.readFileSync(new URL(`js/${f}`, root), 'utf8')]);
const exists = path => { const leaf = path.split('.').reduce((node, key) => node?.[key], LANG); return typeof leaf?.en === 'string' && typeof leaf.de === 'string'; };

test('kein Ersatztext neben tr()/t(): weder „|| \'…\'“ noch zweiter Parameter', () => {
  const fallback = /(\b(tr|t|_t|ti|ts)\(('[\w.]+'|`[^`]*`)\)\s*(\|\||\?\?)\s*['"`])|(\b(tr|t|_t|ti|ts)\('[\w.]+',\s*['"`])|(i18n\??\.(t|get)\([^)]*\)\s*(\|\||\?\?)\s*'[^']+')/;
  for (const [file, code] of sources) {
    code.split('\n').forEach((line, i) => assert.doesNotMatch(line, fallback, `${file}:${i + 1}`));
  }
});

test('jeder wörtliche Schlüssel von tr() steht in lang.json', () => {
  for (const [file, code] of sources) {
    for (const [, path] of code.matchAll(/\btr\('([\w.]+)'\)/g)) assert.ok(exists(path), `${file}: ${path}`);
  }
});

test('auch die Kurzformen im „+“-Fenster (t → addMakerspace, ts → settings) nennen nur vorhandene Schlüssel', () => {
  for (const [file, code] of sources.filter(([f]) => f.startsWith('js/overlay/'))) {
    for (const [, fn, key] of code.matchAll(/\b(t|ts)\('(\w+)'\)/g)) assert.ok(exists(`${fn === 'ts' ? 'settings' : 'addMakerspace'}.${key}`), `${file}: ${fn}('${key}')`);
  }
});
