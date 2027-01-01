// tests/external-values.test.js — jede Angabe einer Formular-Einsendung kommt im Wert ihrer Admin-Zeile an
import test from 'node:test';
import assert from 'node:assert/strict';
import { formEdits, formBoxes, sentValue } from '../admin/admin-lib.js';
import { ISSUE_LABELS as L } from '../js/shared/space-fields.js';

const read = (body, key, headings, today) => sentValue(key, headings, new Map(formEdits(body).map(e => [e.label, e])), formBoxes(body), today);
const section = (head, value) => `### ${head}\n\n${value}`;
const WEEKLY = [L.weekly_weekday, L.weekly_time];

test('neuer Space: Text, Koordinate, Adresse, Treffen, Gründung, Werkstätten', () => {
  const body = [section(L.name, 'Testwerkstatt'), section(L.lat, '53,5'), section(L.url, 'example.org'), section(`${L.weekly_weekday} (optional)`, 'Tuesday'),
    section(`${L.weekly_time} (optional)`, '18:00'), section(`${L.founded} (optional)`, '2015'), section('Workshop types (optional)', '- [x] Laser cutting\n- [ ] CNC')].join('\n\n');
  assert.equal(read(body, 'name', [L.name]), 'Testwerkstatt');
  assert.equal(read(body, 'lat', [L.lat]), '53.5000000');
  assert.equal(read(body, 'website', [L.url]), 'https://example.org');
  assert.deepEqual(read(body, 'weekly', WEEKLY, { day: '', time: '' }), { day: '2', time: '18:00' });
  assert.match(read(body, 'init', [L.founded]), /^2015/);
  assert.equal(read(body, 'workshops', ['Workshops']).length, 1);
  assert.equal(read(body, 'city', [L.city]), undefined, 'nicht eingesendet');
});

test('Änderung: der neue Wert zählt, Fehlendes beim Treffen bleibt wie heute', () => {
  const body = section(`${L.weekly_time} (optional)`, '~~18:00~~ → **19:30**');
  assert.deepEqual(read(body, 'weekly', WEEKLY, { day: '6', time: '18:00' }), { day: '6', time: '19:30' });
});
