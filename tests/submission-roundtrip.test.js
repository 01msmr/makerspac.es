// tests/submission-roundtrip.test.js — jedes Formularfeld kommt an: Formular → Issue → Admin-Zeile → „Übernehmen“ → Daten
import test from 'node:test';
import assert from 'node:assert/strict';
import { ISSUE_LABELS } from '../js/shared/space-fields.js';
import { readFields, collect } from '../admin/external-lib.js';
import { rewriteFormBody } from '../admin/admin-lib.js';
import { planAdd, planUpdate } from '../tools/lib/submission.js';
import { TODAY, OLD, RESULT, ENTRY, body, assertArrived } from './_submission.js';

/** „Übernehmen“ ohne etwas zu ändern: dieselben Schritte wie external.js, die Zeilen zeigen den gelesenen Wert */
function accept(body, space) {
  const fields = readFields(body, space);
  for (const f of fields) f.row = { sent: f.sent, include: { checked: true }, changed: () => false, value: () => f.value };
  const { values, error } = collect(fields, { isNew: !space });
  assert.equal(error, '');
  return rewriteFormBody(body, values);
}
test('jedes Formularfeld wird hier geprüft', () => assert.deepEqual(Object.keys(RESULT).sort(), Object.keys(ISSUE_LABELS).sort()));

test('neuer Space: alle Angaben stehen nach dem Übernehmen in den Daten', () => {
  assertArrived(planAdd(accept(body(null), null), [], {}, { today: TODAY }));
});

test('Änderung: alle neuen Werte stehen nach dem Übernehmen in den Daten', () => {
  assertArrived(planUpdate(accept(body(10, OLD), ENTRY), [ENTRY], {}, { today: TODAY }));
});
