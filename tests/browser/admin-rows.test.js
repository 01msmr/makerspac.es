// tests/browser/admin-rows.test.js — der Durchlauf durch die ECHTEN Eingabefelder des Admin (ohne Anmeldung und GitHub: nur die Module der Seite)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, openPage, serve, DESKTOP, REPO } from './_site.js';
import { planAdd, planUpdate } from '../../tools/lib/submission.js';
import { COUNTRIES, WEEKDAYS, TIMES } from '../../js/shared/space-fields.js';
import { SPACE_STYLES } from '../../js/search/filter-config.js';
import { TODAY, SENT, OLD, ENTRY, body, assertArrived } from '../_submission.js';

let browser, site, page;
before(async () => {
  [browser, site] = await Promise.all([launch(), serve(REPO)]);   // immer die Quellen: die gebaute Fassung hat diese Module nur gebündelt
  page = await openPage(browser, site.url, DESKTOP, { hash: 'admin/' });
});
after(async () => { await browser?.close(); site?.close(); });

/** Wie external.js: Zeilen bauen, dann „Übernehmen“ → was in den Feldern steht und der neue Issue-Text */
const accept = (text, space) => page.evaluate(async ([text, space, base]) => {
  const [lib, rows, admin] = await Promise.all(['external-lib', 'rows', 'admin-lib'].map(m => import(`${base}/admin/${m}.js`)));
  const fields = lib.readFields(text, space);
  for (const f of fields) f.row = rows.editRow({ ...f, space: !!space, check: !!space });
  const { values, error } = lib.collect(fields, { isNew: !space });
  return { error, shown: Object.fromEntries(fields.map(f => [f.key, f.row.value()])), text: admin.rewriteFormBody(text, values) };
}, [text, space, site.url]);

test('neuer Space und Änderung kommen durch die Eingabefelder vollständig in den Daten an', async () => {
  const added = await accept(body(null), null), updated = await accept(body(10, OLD), ENTRY);
  assert.equal(added.error + updated.error, '');
  assertArrived(planAdd(added.text, [], {}, { today: TODAY }));
  assertArrived(planUpdate(updated.text, [ENTRY], {}, { today: TODAY }));
});

test('jeden Wert, den das Formular zur Auswahl stellt, nimmt das Admin-Feld an', async () => {
  const choices = [
    ['country', 'country', [...COUNTRIES, 'other'], v => v],
    ['style', 'style', SPACE_STYLES, v => v],
    ['weekly_weekday', 'weekly', WEEKDAYS, (v, shown) => (shown.day === '' ? '' : WEEKDAYS[(Number(shown.day) + 6) % 7])],
    ['weekly_time', 'weekly', TIMES, (v, shown) => shown.time],
  ];
  for (const [field, row, values, read] of choices) {
    for (const value of values) {
      const { shown } = await accept(body(null, null, { ...SENT, [field]: value }), null);
      assert.equal(read(shown[row], shown[row]), value, `${field} = ${value}`);
    }
  }
});

test('ein Häkchen je Zeile: Paare gemeinsam, abgewählt blass, rot nur wenn Eingesendetes wegfiele, auch an bisher leeren Feldern', async () => {
  const got = await page.evaluate(async base => {
    const rows = await import(`${base}/admin/rows.js`);
    const make = (key, today, value, sent = false) => rows.editRow({ key, title: key, today, value, sent });
    const list = [make('street', 'Am Kai', 'Am Kai'), make('number', '12', '14'), make('lat', '53', '54', true), make('long', '10', '10'), make('plz', '', '20457')];
    const trs = rows.withPairs(list.map(r => r.tr));
    document.body.appendChild(document.createElement("table")).append(...trs);   // nur eingehängt löst ein Klick `change` aus
    const state = () => Object.fromEntries(list.map(r => [r.key, { checked: r.include.checked, red: r.tr.classList.contains('dropped') }]));
    for (const i of [0, 2, 4]) trs[i].querySelector('.inc input').click();
    const off = state();
    // eine Eingabe, auch im zweiten Feld eines Paars, setzt das Häkchen der Zeile wieder
    const number = trs[1].querySelector('.inp input');
    number.value = '15'; number.dispatchEvent(new Event('input', { bubbles: true }));
    return { ...off, again: [state().street.checked, trs[0].classList.contains('skipped')] };
  }, site.url);
  assert.deepEqual(got.again, [true, false]);
  for (const key of ['street', 'number']) assert.deepEqual(got[key], { checked: false, red: false }, key);
  for (const key of ['lat', 'long']) assert.deepEqual(got[key], { checked: false, red: true }, key);
  assert.deepEqual(got.plz, { checked: false, red: false });   // bisher leer: die eine Änderung verneinen, alles andere übernehmen
});

test('neuer Space (Einsendung, Kandidat): gar keine Häkchen, auch nicht an leeren Pflichtfeldern', async () => {
  const boxes = await page.evaluate(async base => {
    const [lib, rows] = await Promise.all(['external-lib', 'rows'].map(m => import(`${base}/admin/${m}.js`)));
    const list = lib.rowFields(null).map(f => rows.editRow({ ...f, space: false, check: false }));
    return rows.withPairs(list.map(r => r.tr)).filter(tr => tr.querySelector('.inc input')).map(tr => tr.dataset.key);
  }, site.url);
  assert.deepEqual(boxes, []);
});

test('geleertes Pflichtfeld: der bisherige Wert kommt zurück, ein freiwilliges bleibt leer', async () => {
  const got = await page.evaluate(async base => {
    const rows = await import(`${base}/admin/rows.js`);
    return ['number', 'ext'].map(key => {
      const row = rows.editRow({ key, title: key, today: '12' }), input = row.tr.querySelector('.inp input');
      document.body.appendChild(document.createElement('table')).append(row.tr);
      input.value = ''; input.dispatchEvent(new Event('change', { bubbles: true }));
      return input.value;
    });
  }, site.url);
  assert.deepEqual(got, ['12', '']);
});
