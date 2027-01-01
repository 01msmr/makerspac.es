// tests/single-source.test.js — Wächter „einmal definieren, überall aufrufen“: diese Dinge haben genau eine Stelle
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { ISSUE_FIELDS } from '../js/shared/space-fields.js';
import { LEGACY_STYLES, SPACE_STYLES, STUDENTS_YOUTH, styleTextKey } from '../js/search/filter-config.js';
import { TEXTS } from '../tools/pages/texts.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const sources = ['js', 'admin', 'tools'].flatMap(dir => readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true })
  .filter(f => f.endsWith('.js')).map(f => `${dir}/${f}`));

/** [was, Muster, erlaubte Dateien] */
const RULES = [
  ['Muster der GitHub-Issues (issue-patterns.js)', /const RE_(ID|JSON|WORKSHOPS|EVENTS|WEBSITE|APPROVED|REPLACE|CONFIDENCE)\b/, ['js/shared/issue-patterns.js']],
  ['Titel und Labels der Vorschläge (issue-patterns.js → ISSUE_KINDS)', /^(?!\s*(\/\/|\*|\/\*)).*(['"`](\[Workshop-Daten\]|Kalenderlink:|SpaceAPI:|Treffen-Daten:|Deaktiviert:|Teilt Räume:|Neuer Space:|Datenvorschlag:)['"`]|['"](data-update|workshop-data|weekly-data|new-space)['"])/m, ['js/shared/issue-patterns.js']],
  ['Label prüfen (issue-patterns.js → hasLabel/isOk)', /\.labels(\s*\|\|\s*\[\])?\)?\??\.some\(\s*\(?(\w+)\)?\s*=>\s*\(?\2\??\.name/, ['js/shared/issue-patterns.js']],
  ['Domain ohne www (host.js)', /replace\(\/\^www\\\.\//, ['js/shared/host.js', 'js/data/enrichment-merge.js']],
  ['Vorschlag zurückgeben (issue-close.js → rejectIssue)', /labels\[\]=problem/, ['tools/lib/issue-close.js']],
  ['Name des Repositorys (issue-patterns.js → REPO)', /['"]01msmr\/makerspac\.es['"]/, ['js/shared/issue-patterns.js']],
  ['Türstatus (colours.js → spaceState)', /isOpen === true\)\s*(\{|return ['"{])/, ['js/shared/colours.js', 'js/shared/config.js']],
  ['Ländertabelle (place.js → COUNTRY)', /['"]?(DE|de|Germany)['"]?\s*:\s*(['"](Germany|de)['"]|\{\s*name:)/, ['js/shared/place.js', 'js/shared/i18n.js']],
  ['Sprachen mit Flaggen (i18n.js → LANGUAGES)', /code: 'uk', flag: 'ua'/, ['js/shared/i18n.js']],
  ['HTML → Text (tools/lib/web.js)', /function htmlToText\b/, ['tools/lib/web.js']],
  ['gh-Aufruf (tools/lib/run.js)', /execFileSync\('gh', (a|args)\b/, ['tools/lib/run.js']],
  ['Doppeltipp-Zeit (layout-mode.js)', /const DOUBLE_TAP_MS\b/, ['js/shared/layout-mode.js']],
  ['Überschriften im Issue (space-fields.js → ISSUE_LABELS/ISSUE_SECTIONS)', /^(?!\s*(\/\/|\*|\/\*)).*(['"]|### )(Postal code|Street number|Address addition|Link display text|Weekly open day|Weekly open time|SpaceAPI Endpoint|Event calendar URL|Founded|Space closed|Existing ID|Workshop types|Workshops submitted)( \(optional\))?(['"]|\\n)/m,
    ['js/shared/space-fields.js', 'js/overlay/space-form-view.js', 'tools/pages/texts.js']],   // die letzten zwei: sichtbare Beschriftungen, keine Feldnamen
  ['„Gründung unbekannt“ (space-fields.js → INIT_PLACEHOLDER)', /^(?!\s*(\/\/|\*|\/\*)).*\b20010000\b/m, ['js/shared/space-fields.js']],
  ['Zusammengesetzte Stile (filter-config.js)', /^(?!\s*(\/\/|\*|\/\*)).*['"]for students (& youth|\/\/ commercial)['"]/m, ['js/search/filter-config.js', 'tools/pages/texts.js']],
  ['Wenig Bewegung (layout-mode.js → reducedMotion)', /matchMedia\(\s*['"]\(prefers-reduced-motion/, ['js/shared/layout-mode.js']],
  ['Übernahme-Workflow (issue-patterns.js → APPLY_WORKFLOW)', /^(?!\s*(\/\/|\*|\/\*)).*['"]apply-all-issues\.yml['"]/m, ['js/shared/issue-patterns.js']],
];

for (const [what, pattern, allowed] of RULES) {
  test(`nur eine Stelle: ${what}`, () => {
    assert.deepEqual(sources.filter(f => !allowed.includes(f) && pattern.test(read(f))), []);
  });
}

// Wo nicht importiert werden kann (PHP, Issue-Vorlage) oder je Sprache ein Text nötig ist: gleich halten
test('Feldnamen im Issue: submit/issue.php führt dieselbe Liste', () => {
  const list = read('submit/issue.php').match(/const LABELS = \[([\s\S]*?)\];/)[1];
  assert.deepEqual([...list.matchAll(/'([^']+)'/g)].map(m => m[1]).sort(), ISSUE_FIELDS.map(([label]) => label).sort());
});

test('Feldnamen im Issue: die Issue-Vorlage kennt jedes Feld (außer „Space closed“: nur bei Änderungen)', () => {
  const inTemplate = new Set([...read('.github/ISSUE_TEMPLATE/add-makerspace.yml').matchAll(/^\s+label: "?(.*?)"?$/gm)].map(m => m[1]));
  assert.deepEqual(ISSUE_FIELDS.filter(([label, name]) => name !== 'closed' && !inTemplate.has(label)), []);
});

test('Jeder Stil hat einen Text: in lang.json (Karte, Formular) und auf den erzeugten Seiten', () => {
  const lang = JSON.parse(read('lang.json'));
  for (const style of [...SPACE_STYLES, STUDENTS_YOUTH]) assert.ok(lang.style[styleTextKey(style).slice('style.'.length)], style);
  for (const [code, texts] of Object.entries(TEXTS)) {
    assert.deepEqual([...SPACE_STYLES, ...LEGACY_STYLES].filter(s => s !== 'unknown' && !texts.style[s]), [], code);
  }
});
