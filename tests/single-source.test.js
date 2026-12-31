// tests/single-source.test.js — Wächter „einmal definieren, überall aufrufen“: diese Dinge haben genau eine Stelle
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const sources = ['js', 'admin', 'tools'].flatMap(dir => readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true })
  .filter(f => f.endsWith('.js') && !f.startsWith('css-debt')).map(f => `${dir}/${f}`));

/** [was, Muster, erlaubte Dateien] */
const RULES = [
  ['Muster der GitHub-Issues (issue-patterns.js)', /const RE_(ID|JSON|WORKSHOPS|EVENTS|WEBSITE|APPROVED|REPLACE|CONFIDENCE)\b/, ['js/shared/issue-patterns.js']],
  ['Titel und Labels der Vorschläge (issue-patterns.js → ISSUE_KINDS)', /^(?!\s*(\/\/|\*|\/\*)).*(['"`](\[Workshop-Daten\]|Kalenderlink:|SpaceAPI:|Treffen-Daten:|Deaktiviert:|Teilt Räume:|Neuer Space:|Datenvorschlag:)['"`]|['"](data-update|workshop-data|weekly-data|new-space)['"])/m, ['js/shared/issue-patterns.js']],
  ['Label prüfen (issue-patterns.js → hasLabel/isOk)', /\.labels(\s*\|\|\s*\[\])?\)?\.some\(/, ['js/shared/issue-patterns.js']],
  ['Domain ohne www (host.js)', /replace\(\/\^www\\\.\//, ['js/shared/host.js', 'js/data/enrichment-merge.js']],
  ['Vorschlag zurückgeben (issue-close.js → rejectIssue)', /labels\[\]=problem/, ['tools/lib/issue-close.js']],
  ['Name des Repositorys (issue-patterns.js → REPO)', /['"]01msmr\/makerspac\.es['"]/, ['js/shared/issue-patterns.js']],
  ['Türstatus (colours.js → spaceState)', /isOpen === true\)\s*(\{|return ['"{])/, ['js/shared/colours.js', 'js/shared/config.js']],
  ['Ländertabelle (place.js → COUNTRY)', /['"]?(DE|de|Germany)['"]?\s*:\s*(['"](Germany|de)['"]|\{\s*name:)/, ['js/shared/place.js', 'js/shared/i18n.js']],
  ['Sprachen mit Flaggen (i18n.js → LANGUAGES)', /code: 'uk', flag: 'ua'/, ['js/shared/i18n.js']],
  ['HTML → Text (tools/lib/web.js)', /function htmlToText\b/, ['tools/lib/web.js']],
  ['gh-Aufruf (tools/lib/run.js)', /execFileSync\('gh', (a|args)\b/, ['tools/lib/run.js']],
  ['Doppeltipp-Zeit (layout-mode.js)', /const DOUBLE_TAP_MS\b/, ['js/shared/layout-mode.js']],
];

for (const [what, pattern, allowed] of RULES) {
  test(`nur eine Stelle: ${what}`, () => {
    assert.deepEqual(sources.filter(f => !allowed.includes(f) && pattern.test(read(f))), []);
  });
}
