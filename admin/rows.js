// rows.js — die Zeilen eines Space: Eingaben, Lesen, Markieren. EINE Definition für eigene Vorschläge (spaces.js) und Einsendungen (external.js).

import { WORKSHOP_TYPES } from '../js/data/workshop-types.js';
import { TIMES } from '../js/shared/space-fields.js';
import { withScheme } from '../js/shared/submission-check.js';
import { WEEKDAY_CHOICES } from './admin-lib.js';

const URL_KEYS = new Set(['calendar', 'spaceapi', 'website']);

// „kein weekly“ (wöchentliches Treffen entfernen) steht zuerst; „–“ = keine Info (nichts ändern) bleibt die Vorauswahl
export const WEEKDAYS = [['none', 'kein weekly'], ['', '–'], ...WEEKDAY_CHOICES];
export const dayName = d => WEEKDAYS.find(([v]) => v === d)?.[1] ?? '–';
export function currentText(key, v) {
  if (key === 'workshops') return v.length ? v.join(', ') : '';
  if (key === 'weekly') return v.day !== '' && v.time ? `${dayName(v.day)} ${v.time}` : '';
  if (key === 'disabled') return v ? 'ja' : 'nein';
  return v;
}

export function buildInputs(key, value, options = null) {
  const wrap = document.createElement('div');
  if (key === 'workshops') {
    wrap.className = 'ws-checks';
    for (const type of Object.keys(WORKSHOP_TYPES)) {
      const label = document.createElement('label');
      const cb = Object.assign(document.createElement('input'), { type: 'checkbox', value: type, checked: value.includes(type) });
      label.append(cb, type);
      wrap.append(label);
    }
  } else if (key === 'weekly') {
    wrap.className = 'weekly-in';
    const sel = document.createElement('select'); sel.dataset.f = 'day'; sel.ariaLabel = 'Wochentag';
    for (const [v, l] of WEEKDAYS) sel.append(Object.assign(document.createElement('option'), { value: v, textContent: l }));
    sel.value = value.day;
    // Auswahlliste statt <input type="time">: iOS und Android ignorieren `step` im Zeit-Picker (Minutenrad), eine Liste erzwingt das Raster überall
    const time = document.createElement('select'); time.dataset.f = 'time'; time.ariaLabel = 'Uhrzeit (30-Minuten-Raster)'; time.title = 'Nur volle und halbe Stunden (:00 / :30)';
    time.append(new Option('– Uhrzeit', ''));
    for (const t of TIMES) time.append(new Option(t));
    if (value.time && ![...time.options].some(o => o.value === value.time)) time.append(new Option(`${value.time} (außerhalb des Rasters)`, value.time));   // vorhandener Wert bleibt sichtbar; „übernehmen“ verlangt eine Korrektur
    time.value = value.time;
    const line1 = document.createElement('div'); line1.className = 'line'; line1.append(sel, time);
    wrap.append(line1);
  } else if (key === 'init') {
    wrap.className = 'weekly-in';
    const init = Object.assign(document.createElement('input'), { type: 'date', value, min: '1900-01-01', max: new Date().toISOString().slice(0, 10) }); init.dataset.f = 'init'; init.ariaLabel = 'Vereinsgründung';
    wrap.append(init);
  } else if (key === 'disabled') {
    const label = document.createElement('label'); label.className = 'off-check';
    label.append(Object.assign(document.createElement('input'), { type: 'checkbox', checked: value }), 'deaktiviert (nicht auf der Karte und in der Liste, Daten bleiben gespeichert)');
    wrap.append(label);
  } else if (options) {   // feste Auswahl (Land, Art); ein unbekannter Wert bleibt sichtbar
    const select = document.createElement('select');
    for (const o of new Set([...options, value])) select.append(new Option(o, o));
    select.value = value;
    wrap.append(select);
  } else {
    const input = Object.assign(document.createElement('input'), { type: 'text', value });
    input.autocomplete = 'off'; input.spellcheck = false;
    if (URL_KEYS.has(key)) {
      input.inputMode = 'url';
      input.addEventListener('change', () => { input.value = withScheme(input.value); input.dispatchEvent(new Event('input', { bubbles: true })); });
    }
    wrap.append(input);
  }
  return wrap;
}

/** „kein weekly“: Uhrzeit leeren und sperren (sonst folgt die Sperre der Bearbeiten-Auswahl) */
export function syncWeeklyTime(tr) {
  const day = tr.querySelector('[data-f="day"]'), time = tr.querySelector('[data-f="time"]');
  if (!day || !time) return;
  if (day.value === 'none') { time.value = ''; time.disabled = true; } else time.disabled = tr.dataset.off === 'true';
}

export function readValue(tr) {
  const key = tr.dataset.key;
  if (key === 'workshops') return [...tr.querySelectorAll('.ws-checks input')].filter(b => b.checked).map(b => b.value);
  if (key === 'weekly') return { day: tr.querySelector('[data-f="day"]').value, time: tr.querySelector('[data-f="time"]').value };
  if (key === 'init') return tr.querySelector('[data-f="init"]').value;
  if (key === 'disabled') return tr.querySelector('.off-check input').checked;
  return tr.querySelector('.inp select, input[type="text"]').value.trim();
}
export function writeValue(tr, v) {
  const key = tr.dataset.key;
  if (key === 'workshops') tr.querySelectorAll('.ws-checks input').forEach(b => { b.checked = v.includes(b.value); });
  else if (key === 'weekly') { tr.querySelector('[data-f="day"]').value = v.day; tr.querySelector('[data-f="time"]').value = v.time; }
  else if (key === 'init') tr.querySelector('[data-f="init"]').value = v;
  else if (key === 'disabled') tr.querySelector('.off-check input').checked = v;
  else tr.querySelector('.inp select, input[type="text"]').value = v;
}

/** Eindeutige Optik: genau die Eingaben, die vom aktuellen Stand abweichen, bekommen einen grünen Rahmen (Wochentag/Uhrzeit einzeln) */
export function markChanged(tr, sp) {
  const key = tr.dataset.key, cur = sp.current[key], v = readValue(tr);
  const mark = (el, diff) => el?.classList.toggle('chg', diff);
  if (key === 'weekly') {
    for (const f of ['day', 'time']) mark(tr.querySelector(`[data-f="${f}"]`), v[f] !== cur[f]);
  } else if (key === 'init') {
    mark(tr.querySelector('[data-f="init"]'), v !== cur);
  } else if (key === 'disabled') {
    mark(tr.querySelector('.off-check'), v !== cur);
  } else if (key === 'workshops') {
    tr.querySelectorAll('.ws-checks label').forEach(l => {
      const box = l.querySelector('input'), was = cur.includes(box.value);
      mark(l, box.checked !== was);
      l.classList.toggle('add', box.checked && !was);    // neu hinzugefügt → grün
      l.classList.toggle('del', !box.checked && was);    // entfernt → rot
    });
  } else {
    mark(tr.querySelector('.inp select, input[type="text"]'), v !== cur);
  }
}
