// Wächter: Quelle aller Workshop-Typen ist workshop-types.js (WORKSHOP_TYPES, inkl. englischem Formular-Label).
// Daraus erzeugt `npm run sync:forms` die Checkboxen der
// Issue-Vorlage. Dieser Test schlägt an, wenn nach einer Ergänzung/Umbenennung nicht neu erzeugt wurde oder ein Typ an einer
// der übrigen, von Hand gepflegten Stellen (lang.json, Stichwörter, Typedef) fehlt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WORKSHOP_TYPES } from '../js/data/workshop-types.js';
import { WORKSHOP_KEYWORDS } from '../js/data/workshop-keywords.js';
import { renderTemplate, TEMPLATE_FILE } from '../tools/sync-workshop-forms.js';
import { SUPPORTED_LANGS } from '../js/shared/i18n.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf-8');
const KEYS = Object.keys(WORKSHOP_TYPES);
const LANGS = SUPPORTED_LANGS;
const HINT = ' — bitte "npm run sync:forms" ausführen und die Dateien mit committen';

test('lang.json: jeder Workshop-Typ ist in allen Sprachen übersetzt', () => {
  const ws = JSON.parse(read('lang.json')).workshops;
  for (const k of KEYS) for (const l of LANGS) assert.ok(ws[k]?.[l], `lang.json workshops.${k}.${l}`);
});

test('workshop-keywords.js und types.js kennen jeden Typ', () => {
  const typedef = read('js/shared/types.js').match(/@typedef \{([^}]*)\} WorkshopType/)[1];
  for (const k of KEYS) {
    assert.ok(WORKSHOP_KEYWORDS[k]?.length, `Stichwörter für ${k}`);
    assert.ok(typedef.includes(`'${k}'`), `types.js WorkshopType enthält ${k}`);
  }
});

test('jeder Typ hat ein eindeutiges englisches Formular-Label', () => {
  const labels = Object.values(WORKSHOP_TYPES).map(t => t.label);
  for (const [k, t] of Object.entries(WORKSHOP_TYPES)) assert.ok(t.label?.trim(), `label für ${k}`);
  assert.equal(new Set(labels.map(l => l.toLowerCase())).size, labels.length, 'Labels doppelt (Groß-/Kleinschreibung egal)');
  // „[X] Label“ wird per Teilstring gesucht: ein Label darf nicht Präfix eines anderen sein
  for (const a of labels) for (const b of labels) if (a !== b) assert.ok(!b.startsWith(a), `"${a}" ist Präfix von "${b}"`);
});

test('erzeugte Checkboxen der Issue-Vorlage sind aktuell', () => {
  assert.equal(read(TEMPLATE_FILE), renderTemplate(read(TEMPLATE_FILE)), `${TEMPLATE_FILE} veraltet${HINT}`);
});

test('Übernahme und Formular lesen die Typen aus der gemeinsamen Quelle (keine eigene Label-Liste)', () => {
  assert.match(read('tools/lib/submission.js'), /Object\.entries\(WORKSHOP_TYPES\)/);
  assert.match(read('js/overlay/space-form-view.js'), /Object\.entries\(WORKSHOP_TYPES\)/, 'space-form-view.js leitet die Liste aus WORKSHOP_TYPES ab');
});
