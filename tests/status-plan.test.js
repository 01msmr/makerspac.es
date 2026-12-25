// tests/status-plan.test.js — Takt der Statusabfragen und Fortschreiben dazwischen (ADR-012 A + B)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterQuery, isDue, shiftMinutes, shownStatus, plainHint } from '../tools/lib/status-plan.js';

const B = 'Europe/Berlin', MIN = 60e3;
const at = (hhmm, day = '2026-12-23') => Date.parse(`${day}T${hhmm}:30+01:00`);   // Winterzeit; 30 s nach dem Auslöser
const entry = (s, q, over = {}) => ({ s, ok: q, q, n: 2, f: 0, ...over });
/** Minuten bis zur nächsten Abfrage bei Auslösern alle 5 Min */
const next = (e, tz = B) => { for (let m = 5; m <= 120; m += 5) if (isDue(e, e.q + m * MIN, tz)) return m; return null; };

test('Schichten nach Status und Ortszeit', () => {
  for (const [s, h, want] of [[false, 7, 15], [false, 19.9, 15], [false, 20, 30], [false, 23.9, 30], [false, 0, 60], [false, 6.9, 60], [null, 12, 15], [null, 3, 60],
    [true, 19, 5], [true, 23.9, 5], [true, 0, 5], [true, 3.9, 5], [true, 4, 15], [true, 18.9, 15]]) assert.equal(shiftMinutes(s, h), want, `${s} ${h}`);
  assert.equal(next(entry(false, at('10:00'))), 15);
  assert.equal(next(entry(false, at('21:00'))), 30);
  assert.equal(next(entry(false, at('01:00'))), 60);
  assert.equal(next(entry(true, at('22:00'))), 5);
  assert.equal(next(entry(false, at('06:30'))), 30, 'ab 7 Uhr gilt der Tagestakt, nicht erst nach 60 Min');
});

test('Ortszeit: 19:30 in Berlin ist 20:30 in Kyiv; Sommerzeit wird beachtet', () => {
  assert.equal(next(entry(false, at('19:30'))), 15);
  assert.equal(next(entry(false, at('19:30')), 'Europe/Kyiv'), 30);
  assert.equal(next(entry(true, Date.parse('2026-07-01T17:10:30Z'))), 5);   // 19:10 Sommerzeit
  assert.equal(next(entry(true, Date.parse('2026-12-01T17:10:30Z'))), 15);  // 18:10 Winterzeit
});

test('Startschwankung und ausgelassene Läufe verschieben den Takt nicht', () => {
  const e = entry(true, at('22:00') + 25e3);                  // 22:00:55
  assert.equal(isDue(e, at('22:05') - 25e3, B), true);        // 22:05:05, also nur 4:10 später
  assert.equal(isDue(e, at('22:00') + 200e3, B), false);
  assert.equal(isDue(entry(false, at('10:00')), at('10:40'), B), true);
});

test('Auslöser alle 15 Min (Übergang): tagsüber jeder Lauf, nachts entsprechend seltener', () => {
  assert.equal(isDue(entry(false, at('10:00')), at('10:15'), B), true);
  assert.equal(isDue(entry(false, at('21:00')), at('21:15'), B), false);
  assert.equal(isDue(entry(false, at('21:00')), at('21:30'), B), true);
});

test('kein, kaputter oder in der Zukunft liegender Zustand → abfragen und „unbekannt“', () => {
  for (const e of [undefined, null, {}, { q: 'x' }]) { assert.equal(isDue(e, at('12:00'), B), true); assert.equal(shownStatus(e, at('12:00'), B), null); }
  assert.equal(isDue(entry(true, at('12:00')), at('11:00'), B), true);
});

test('Putzdienst: kurz auf und wieder zu wird nach 5 Min korrigiert; danach 10 Min, dann normaler Takt', () => {
  let e = entry(false, at('10:00'));
  e = afterQuery(e, { status: true }, at('10:15'));
  assert.equal(shownStatus(e, at('10:15'), B), true);
  assert.equal(next(e), 5);
  e = afterQuery(e, { status: false }, at('10:20'));
  assert.equal(shownStatus(e, at('10:20'), B), false);
  assert.equal(next(e), 5);
  e = afterQuery(e, { status: false }, at('10:25'));
  assert.equal(next(e), 10);
  e = afterQuery(e, { status: false }, at('10:35'));
  assert.equal(next(e), 15);
});

test('erste Abfrage ist kein Wechsel; ein Fehler auch nicht, und er zerstört den Stand nicht', () => {
  let e = afterQuery(undefined, { status: true }, at('10:00'));
  assert.equal(e.n, 2);
  e = afterQuery(e, { failed: true }, at('10:15'));
  assert.deepEqual([e.s, e.f, e.ok], [true, 1, at('10:00')]);
  e = afterQuery(e, { status: true }, at('10:20'));
  assert.deepEqual([e.f, e.n], [0, 2]);
  const first = afterQuery(undefined, { failed: true }, at('10:00'));
  assert.equal(shownStatus(first, at('10:00'), B), null);
  assert.equal(afterQuery(first, { status: true }, at('10:05')).n, 2);
});

test('Fehler: nächster Lauf, dann 15, 30, 60 Min', () => {
  let e = entry(false, at('10:00'));
  for (const want of [5, 15, 30, 60, 60]) { e = afterQuery(e, { failed: true }, e.q); assert.equal(next(e), want); }
});

test('„offen“ ohne Bestätigung: tags höchstens 30 Min, 19–4 Uhr nur bis zum zweiten Fehler; „geschlossen“ 24 Std.', () => {
  const day = entry(true, at('12:00'));
  assert.equal(shownStatus({ ...day, f: 2 }, at('12:20'), B), true);
  assert.equal(shownStatus({ ...day, f: 2 }, at('12:35'), B), null);
  const night = entry(true, at('22:00'));
  assert.equal(shownStatus({ ...night, f: 1 }, at('22:05'), B), true);
  assert.equal(shownStatus({ ...night, f: 2 }, at('22:10'), B), null);
  const shut = entry(false, at('12:00', '2026-12-22'), { f: 9 });
  assert.equal(shownStatus(shut, at('11:00'), B), false);
  assert.equal(shownStatus(shut, at('12:05'), B), null);
});

test('Hinweistext bleibt erhalten und verschwindet mit dem nächsten Status', () => {
  const e = afterQuery(undefined, { status: null, message: 'nur mittwochs' }, at('10:00'));
  assert.equal(afterQuery(e, { failed: true }, at('10:15')).m, 'nur mittwochs');
  assert.equal(afterQuery(e, { status: false }, at('10:15')).m, undefined);
});

test('Hinweistext: einzeilig, ohne Steuerzeichen, höchstens 80 Zeichen', () => {
  assert.equal(plainHint('  Open\n\tevery\u0000 Tuesday  '), 'Open every Tuesday');
  assert.equal(plainHint('x'.repeat(200)).length, 80);
  for (const v of ['', '   ', 5, null, undefined, {}]) assert.equal(plainHint(v), null);
});
