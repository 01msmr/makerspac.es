// tests/push-due.test.js — Push-Meldungen: Auswahl (3 Std. vorher, einmal pro Tag, Ruhezeit), Texte (Versand: push-send-php.test.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueSpaces, markSent, buildPayload, clockEmoji, localParts, weeklyStartMinutes, tzForCountry, LEAD_MINUTES } from '../tools/lib/push-due.js';
import { SUPPORTED_LANGS } from '../js/shared/i18n.js';

// 2026-07-01 ist ein Mittwoch (weekday 3); Sommerzeit: Berlin = UTC+2
const at = (hhmmBerlin, day = '2026-07-01') => new Date(`${day}T${hhmmBerlin}:00+02:00`);
const spaces = new Map([
  [1, { ID: 1, name: 'Abendlab', loc: { country: 'Germany' }, weekly: { weekday: 3, time: 1900 } }],
  [2, { ID: 2, name: 'Frühlab', loc: { country: 'Germany' }, weekly: { weekday: 3, time: 730 } }],
  [3, { ID: 3, name: 'Kyiv Hub', loc: { country: 'Ukraine' }, weekly: { weekday: 3, time: 1900 } }],
  [4, { ID: 4, name: 'Ohne Termin', loc: { country: 'Germany' } }],
  [5, { ID: 5, name: 'Platzhalter', loc: { country: 'Germany' }, weekly: { weekday: 9, time: 1900 } }],
  [6, { ID: 6, name: 'Altformat', loc: { country: 'Germany' }, weekly: { weekday: 3, time: 19 } }],
]);

test('weeklyStartMinutes: HHMM, Altformat „19“, ungültig → null', () => {
  assert.equal(weeklyStartMinutes(1900), 1140);
  assert.equal(weeklyStartMinutes(1330), 810);
  assert.equal(weeklyStartMinutes(19), 1140);
  assert.equal(weeklyStartMinutes(0), null);
  assert.equal(weeklyStartMinutes(2575), null);
  assert.equal(weeklyStartMinutes(undefined), null);
});

test('localParts: Ortszeit je Zeitzone (Datum, Wochentag, Minuten); Ukraine +1 h gegenüber Berlin', () => {
  const now = at('16:00');
  assert.deepEqual(localParts(now, 'Europe/Berlin'), { date: '2026-07-01', weekday: 3, minutes: 960 });
  assert.equal(localParts(now, 'Europe/Kyiv').minutes, 1020);
  assert.equal(tzForCountry('Ukraine'), 'Europe/Kyiv');
  assert.equal(tzForCountry('Germany'), 'Europe/Berlin');
});

test('dueSpaces: genau im Fenster der letzten 3 Std. vor Beginn', () => {
  assert.equal(LEAD_MINUTES, 180);
  assert.deepEqual(dueSpaces([1], spaces, {}, at('15:59')), [], 'noch > 3 Std. hin');
  assert.equal(dueSpaces([1], spaces, {}, at('16:00'))[0].inMinutes, 180, 'Grenze: genau 3 Std.');
  assert.equal(dueSpaces([1], spaces, {}, at('18:45'))[0].inMinutes, 15);
  assert.equal(dueSpaces([1], spaces, {}, at('19:00'))[0].inMinutes, 0, 'Beginn jetzt');
  assert.deepEqual(dueSpaces([1], spaces, {}, at('19:01')), [], 'schon begonnen');
});

test('dueSpaces: anderer Wochentag, kein Termin, Platzhalter 9, unbekannte ID → nichts; Altformat „19“ zählt', () => {
  assert.deepEqual(dueSpaces([1], spaces, {}, at('17:00', '2026-07-02')), []);
  assert.deepEqual(dueSpaces([4, 5, 99], spaces, {}, at('17:00')), []);
  assert.equal(dueSpaces([6], spaces, {}, at('17:00'))[0].id, 6);
});

test('dueSpaces: Zeitzone des Space — Kyiv-Termin 19:00 Ortszeit = 18:00 Berlin; 16:00 Berlin → noch 2 Std.', () => {
  const d = dueSpaces([3], spaces, {}, at('16:00'));
  assert.equal(d[0].inMinutes, 120);
});

test('dueSpaces: Ruhezeit — nichts vor 07:00 und ab 22:00; Termin 07:30 wird ab 07:00 gemeldet', () => {
  assert.deepEqual(dueSpaces([2], spaces, {}, at('04:30')), [], 'Termin 07:30, 3 Std. vorher = 04:30: Ruhezeit');
  assert.deepEqual(dueSpaces([2], spaces, {}, at('06:59')), []);
  assert.equal(dueSpaces([2], spaces, {}, at('07:00'))[0].inMinutes, 30);
});

test('dueSpaces: einmal pro Space und Tag (sent), anderer Tag zählt neu; Ergebnis nach Nähe sortiert', () => {
  const now = at('17:30');
  assert.deepEqual(dueSpaces([1], spaces, { 1: '2026-07-01' }, now), []);
  assert.equal(dueSpaces([1], spaces, { 1: '2026-06-24' }, now).length, 1);
  const two = dueSpaces([1, 6], spaces, {}, at('17:00'));
  assert.equal(two.length, 2);
  assert.ok(two[0].inMinutes <= two[1].inMinutes);
});

test('markSent: schreibt heutige Meldungen, entfernt alte Tage', () => {
  const next = markSent({ 7: '2026-06-24', 8: '2026-07-01' }, [{ id: 1, date: '2026-07-01' }], new Set(['2026-07-01']));
  assert.deepEqual(next, { 8: '2026-07-01', 1: '2026-07-01' });
});

test('buildPayload: Titel = Name des Spaces (eine Zeile, sofort sichtbar), Text = „<Uhr-Emoji> <Uhrzeit> Treffen⏎Kommst Du auch?“ — je Sprache, Fallback en', () => {
  const due = { id: 1, name: 'Abendlab', weekday: 3, startMinutes: 1140, inMinutes: 120, date: 'x' };
  assert.deepEqual(buildPayload(due, 'de'), { title: 'Abendlab', body: '🕖 19:00 Treffen\nKommst Du auch?', tag: 'space-1', url: '/#/1' });
  assert.equal(buildPayload(due, 'en').body, '🕖 19:00 meetup\nAre you coming too?');
  assert.deepEqual(buildPayload(due, 'xx'), buildPayload(due, 'en'));
  assert.equal(buildPayload({ ...due, startMinutes: 485 }, 'de').body, '🕗 08:05 Treffen\nKommst Du auch?');
  for (const l of SUPPORTED_LANGS.filter(x => x !== 'de' && x !== 'en')) {
    const p = buildPayload(due, l);
    assert.equal(p.title, 'Abendlab', `${l}: Titel = Name`);
    assert.ok(p.body.includes('19:00') && p.body.split('\n').length === 2 && !p.body.includes('{'), `${l}: Uhrzeit in Zeile 1, Frage in Zeile 2, keine offenen Platzhalter`);
  }
  assert.ok(!buildPayload(due, 'de').title.includes('makerspac.es'), 'kein eigener Titel „makerspac.es“ (Absender zeigt das Gerät)');
});

test('buildPayload: die erste Textzeile ist in jeder Sprache so kurz, dass sie auch auf der Watch in eine Zeile passt (≤ 18 Zeichen, Emoji = 1)', () => {
  const due = { id: 1, name: 'X', weekday: 3, startMinutes: 1140, inMinutes: 5, date: 'd' };
  for (const l of SUPPORTED_LANGS) {
    const first = buildPayload(due, l).body.split('\n')[0];
    assert.ok([...first].length <= 18, `${l}: „${first}“ (${[...first].length})`);
  }
});

test('clockEmoji: Uhr zur Terminzeit (auf die nächste halbe Stunde, 12-Stunden-Zeiger)', () => {
  assert.equal(clockEmoji(19 * 60), '🕖');           // 19:00
  assert.equal(clockEmoji(19 * 60 + 30), '🕢');      // 19:30
  assert.equal(clockEmoji(7 * 60), '🕖');            // 07:00 sieht gleich aus
  assert.equal(clockEmoji(0), '🕛');                 // 00:00 → 12 Uhr
  assert.equal(clockEmoji(12 * 60), '🕛');           // 12:00
  assert.equal(clockEmoji(12 * 60 + 30), '🕧');      // 12:30
  assert.equal(clockEmoji(23 * 60 + 50), '🕛');      // 23:50 → rundet auf 00:00 → 12 Uhr
  assert.equal(clockEmoji(19 * 60 + 14), '🕖');      // 19:14 → 19:00
  assert.equal(clockEmoji(19 * 60 + 16), '🕢');      // 19:16 → 19:30
});
