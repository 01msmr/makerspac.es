// Formular, Admin und Issue-Vorlage zeigen die Felder in EINER Reihenfolge (space-fields.js → ISSUE_LABELS): Stil in der Zeile vor dem Namen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { installI18n } from './_i18n.js';
import { ISSUE_LABELS, REQUIRED_FIELDS } from '../js/shared/space-fields.js';
import { spacePanel } from '../js/overlay/space-form-view.js';
import { rowFields, fieldTitle } from '../admin/external-lib.js';
import { FIELDS } from '../admin/spaces-lib.js';

const ORDER = Object.keys(ISSUE_LABELS);
const KEY_OF = Object.fromEntries(Object.entries(ISSUE_LABELS).map(([key, label]) => [label, key]));
const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('die Reihenfolge beginnt mit Stil, Name', () => assert.deepEqual(ORDER.slice(0, 2), ['style', 'name']));

test('öffentliches Formular', () => {
  installI18n();
  const shown = [...spacePanel().matchAll(/ name="(\w+)"/g)].map(m => m[1]).filter(name => name in ISSUE_LABELS);
  assert.deepEqual(shown, ORDER);
});

test('Admin: Grunddaten und Eigenschaften (nur „Aktiv“ steht dort zuerst statt am Ende: es entscheidet über alles darunter)', () => {
  const shown = rowFields(null).flatMap(f => f.headings).filter(label => label in KEY_OF).map(label => KEY_OF[label]);
  assert.deepEqual(shown, ORDER);
  const editable = rowFields(null).filter(f => f.page).map(f => f.key);
  assert.deepEqual(editable, FIELDS.map(f => f.key).filter(key => key !== 'sharesWith'), 'Reiter „Spaces“ wie Einsendungen');
  const candidates = [...read('admin/candidates.js').matchAll(/row\('(\w+)', fieldTitle\(/g)].map(m => m[1]);
  assert.deepEqual(candidates, ['disabled', ...editable.filter(key => key !== 'disabled')]);
});

test('Issue-Vorlage', () => {
  const ids = [...read('.github/ISSUE_TEMPLATE/add-makerspace.yml').matchAll(/^    id: (\w+)$/gm)].map(m => m[1]).filter(id => id in ISSUE_LABELS);
  assert.deepEqual(ids, ORDER.filter(key => key !== 'closed'));
});

test('Admin-Zeilen heißen wie im Formular (FIELD_TEXT → lang.json)', () => {
  installI18n();
  const form = spacePanel();
  for (const key of ['name', 'style', 'website', 'linkText', 'country', 'plz', 'city', 'street', 'number', 'ext', 'lat', 'long', 'spaceapi', 'calendar', 'init']) {
    assert.ok(rowFields(null).find(f => f.key === key).title, key);
    assert.ok(form.includes(`${fieldTitle(key)} `), `${key}: „${fieldTitle(key)}“ steht so nicht im Formular`);
  }
});

test('Pflichtangaben: dieselben wie im Formular (`required`)', () => {
  installI18n();
  const form = spacePanel(), name = { website: 'url', linkText: 'url_text', street: 'street_name', number: 'street_number' };
  const required = [...form.matchAll(/<(?:input|select)\b[^>]*?name="(\w+)"[^>]*?\brequired\b/g)].map(m => m[1]);
  assert.deepEqual([...REQUIRED_FIELDS].map(k => name[k] ?? k).filter(n => n !== 'country').sort(), required.sort());   // Land: Auswahl ohne leeren Eintrag
});
