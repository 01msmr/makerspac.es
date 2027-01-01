// rows.js — die Zeilen eines Space: Eingaben, Lesen, Markieren. EINE Definition für eigene Vorschläge (spaces.js) und Einsendungen (external.js).

import { candidateMap, addressPinButton } from './candidate-map.js';
import { countryCode, citiesOfPostcode } from '../js/overlay/address-lookup.js';
import { linkTextOf } from '../js/shared/submission-check.js';
import { WORKSHOP_TYPES } from '../js/data/workshop-types.js';
import { REQUIRED_FIELDS, TIMES } from '../js/shared/space-fields.js';
import { withScheme } from '../js/shared/submission-check.js';
import { WEEKDAY_CHOICES, senderOf, degrees } from './admin-lib.js';
import { pageLink } from './pane.js';
import { isImportantEmpty, sameValue } from './spaces-lib.js';

const URL_KEYS = new Set(['calendar', 'spaceapi', 'website']);

// „kein weekly“ (wöchentliches Treffen entfernen) steht zuerst; „–“ = keine Info (nichts ändern) bleibt die Vorauswahl
export const DAY_OPTIONS = [['none', 'kein weekly'], ['', 'Wochentag'], ...WEEKDAY_CHOICES];   // '' = Platzhalter, keine gültige Angabe
export const dayName = d => DAY_OPTIONS.find(([v]) => v === d)?.[1] ?? '–';
export function currentText(key, v) {
  if (key === 'workshops') return v.length ? v.join(', ') : '';
  if (key === 'weekly') return v.day !== '' && v.time ? `${dayName(v.day)} ${v.time}` : '';
  if (key === 'disabled') return v ? 'nein' : 'ja';   // Zeile „Aktiv“
  if (key === 'sharesWith') return v.map(id => `#${id}`).join(', ');
  return v;
}

let switches = 0;   // je Umschalter ein eigener Name, sonst hingen sie zusammen

// Adressen brechen um statt abgeschnitten zu werden: einzeiliges Textfeld, das in der Höhe mitwächst (Zeilenumbrüche bleiben draußen)
const grow = t => { t.style.height = 'auto'; if (t.scrollHeight) t.style.height = `${t.scrollHeight + t.offsetHeight - t.clientHeight}px`; };
const resized = typeof ResizeObserver === 'function' ? new ResizeObserver(list => list.forEach(e => { if (e.target._w !== e.contentRect.width) { e.target._w = e.contentRect.width; grow(e.target); } })) : null;
function wrapUrl(t) {
  t.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); t.blur(); } });
  t.addEventListener('input', () => { t.value = t.value.replace(/[\r\n]+/g, ''); grow(t); });
  resized?.observe(t);
}

export function buildInputs(key, value, options = null, title = '') {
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
    for (const [v, l] of DAY_OPTIONS) sel.append(Object.assign(document.createElement('option'), { value: v, textContent: l }));
    sel.value = value.day;
    // Auswahlliste statt <input type="time">: iOS und Android ignorieren `step` im Zeit-Picker (Minutenrad), eine Liste erzwingt das Raster überall
    const time = document.createElement('select'); time.dataset.f = 'time'; time.ariaLabel = 'Uhrzeit (30-Minuten-Raster)'; time.title = 'Nur volle und halbe Stunden (:00 / :30)';
    time.append(new Option('Uhrzeit', ''));
    for (const t of TIMES) time.append(new Option(t));
    if (value.time && ![...time.options].some(o => o.value === value.time)) time.append(new Option(`${value.time} (außerhalb des Rasters)`, value.time));   // vorhandener Wert bleibt sichtbar; „übernehmen“ verlangt eine Korrektur
    time.value = value.time;
    const line1 = document.createElement('div'); line1.className = 'line'; line1.append(sel, time);
    wrap.append(line1);
  } else if (key === 'init') {
    wrap.className = 'weekly-in';
    const init = Object.assign(document.createElement('input'), { type: 'date', value, min: '1900-01-01', max: new Date().toISOString().slice(0, 10) }); init.dataset.f = 'init'; init.ariaLabel = 'Vereinsgründung';
    wrap.append(init);
  } else if (key === 'disabled') {   // Umschalter aktiv/inaktiv; der Wert heißt wie in den Daten „disabled“
    const group = Object.assign(document.createElement('div'), { className: 'off-check', role: 'radiogroup', ariaLabel: 'Aktiv' });
    const name = `aktiv-${switches++}`;
    for (const [state, off, title] of [['aktiv', false, 'auf der Karte und in der Liste'], ['inaktiv', true, 'ausgeblendet; die Daten bleiben gespeichert']]) {
      group.append(el('label', { title }, el('input', { type: 'radio', name, value: state, checked: value === off }), state));
    }
    wrap.append(group);
  } else if (key === 'sharesWith') {   // je Eintrag am selben Pin ein Häkchen; options = [[ID, Beschriftung]]
    wrap.className = 'off-check';
    for (const [id, label] of options ?? []) wrap.append(el('label', {}, el('input', { type: 'checkbox', value: String(id), checked: value.includes(id) }), label));
  } else if (options) {   // feste Auswahl (Land, Art); ein unbekannter Wert bleibt sichtbar
    const select = document.createElement('select');
    for (const o of new Set([...options, value].filter(Boolean))) select.append(new Option(o, o));
    if (!value) select.prepend(Object.assign(new Option(title, ''), { disabled: true }));   // Platzhalter: nennt das Feld, lässt sich nicht wählen
    select.value = value;
    wrap.append(select);
  } else {
    const url = URL_KEYS.has(key);
    const input = url ? Object.assign(document.createElement('textarea'), { rows: 1, className: 'url', value }) : Object.assign(document.createElement('input'), { type: 'text', value });
    input.autocomplete = 'off'; input.spellcheck = false; input.placeholder = title.replace('\u00AD', '');
    if (key === 'lat' || key === 'long') input.addEventListener('change', () => { input.value = degrees(input.value); input.dispatchEvent(new Event('input', { bubbles: true })); });
    if (url) {
      wrapUrl(input);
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
  if (key === 'disabled') return tr.querySelector('.off-check input[value="inaktiv"]').checked;
  if (key === 'sharesWith') return [...tr.querySelectorAll('.off-check input:checked')].map(b => Number(b.value));
  return tr.querySelector('.inp select, .inp textarea, input[type="text"]').value.trim();
}
export function writeValue(tr, v) {
  const key = tr.dataset.key;
  if (key === 'workshops') tr.querySelectorAll('.ws-checks input').forEach(b => { b.checked = v.includes(b.value); });
  else if (key === 'weekly') { tr.querySelector('[data-f="day"]').value = v.day; tr.querySelector('[data-f="time"]').value = v.time; }
  else if (key === 'init') tr.querySelector('[data-f="init"]').value = v;
  else if (key === 'sharesWith') tr.querySelectorAll('.off-check input').forEach(b => { b.checked = v.includes(Number(b.value)); });
  else if (key === 'disabled') tr.querySelector(`.off-check input[value="${v ? 'inaktiv' : 'aktiv'}"]`).checked = true;
  else { const field = tr.querySelector('.inp select, .inp textarea, input[type="text"]'); field.value = v; if (field.matches('textarea')) grow(field); }
}

/** Eindeutige Optik: genau die Eingaben, die vom aktuellen Stand abweichen, bekommen einen grünen Rahmen (Wochentag/Uhrzeit einzeln) */
export function markChanged(tr, sp) {
  const key = tr.dataset.key, cur = sp.current[key], v = readValue(tr);
  const mark = (el, diff) => el?.classList.toggle('chg', diff);
  if (key === 'weekly') {
    for (const f of ['day', 'time']) mark(tr.querySelector(`[data-f="${f}"]`), v[f] !== cur[f]);
  } else if (key === 'init') {
    mark(tr.querySelector('[data-f="init"]'), v !== cur);
  } else if (key === 'workshops' || key === 'sharesWith') {
    tr.querySelectorAll('.ws-checks label, .off-check label').forEach(l => {
      const box = l.querySelector('input'), was = cur.includes(key === 'sharesWith' ? Number(box.value) : box.value);
      mark(l, box.checked !== was);
      l.classList.toggle('add', box.checked && !was);    // neu hinzugefügt → grün
      l.classList.toggle('del', !box.checked && was);    // entfernt → rot
    });
  } else {
    mark(tr.querySelector('.inp select, .inp textarea, input[type="text"]'), v !== cur);
  }
}

// ─── Die Seite eines Space: eine Reihenfolge, ein Aufbau ─────────────────
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export const isHttp = u => /^https?:\/\/\S+$/.test(u || '');
export const openLink = (url, text = '') => el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: text, className: 'ext-open' });
/** Häkchen, die selbst die Entscheidung sind: ohne „übernehmen“ daneben */
export const isSwitch = key => key === 'disabled' || key === 'sharesWith';
export const isRemoval = (key, v) => (key === 'workshops' || key === 'sharesWith' ? !v.length : key === 'weekly' ? v.day === 'none' : key === 'disabled' ? v === true : v === '');
/** Dieselbe Seite im Seitenfenster; steht hinter dem eigentlichen Link (ohne Seitenfenster blendet CSS ihn aus) */
const inlineLink = (url, title) => pageLink('inline', url, title, 'pane-link inline-open');

/** Bisheriger Wert; eine Adresse ist selbst anklickbar */
export function curValue(key, today, shown, title = '') {
  if (!URL_KEYS.has(key) || !isHttp(today)) return shown || el('span', { className: 'none', textContent: '–' });
  const both = document.createDocumentFragment();
  both.append(openLink(today, shown), inlineLink(today, title));
  return both;
}

/** Bei Adressen ist die Überschrift der Öffnen-Link, dahinter „inline“: zum Wert in der Eingabe, sonst zur festen Quelle */
export function linkHeading(tr, key, source = '') {
  if (!URL_KEYS.has(key) && !source) return;
  const th = tr.querySelector('th'), title = th.textContent, link = openLink('', title), inline = inlineLink('', title);
  th.replaceChildren(link, ' ', inline);
  const sync = () => {
    const url = source || readValue(tr), ok = isHttp(url);
    for (const a of [link, inline]) if (ok) a.href = url; else a.removeAttribute('href');
  };
  tr.addEventListener('input', sync); tr.addEventListener('change', sync); sync();
}

/** „Aktiv“ entscheidet über alles darunter: erste Zeile jeder Space-Seite */
export const activeFirst = trs => [...trs].sort((a, b) => (b.dataset.key === 'disabled') - (a.dataset.key === 'disabled'));

const PROPS = new Set(['workshops', 'calendar', 'spaceapi', 'weekly', 'init']);
/** Die eingetragene oder vorgeschlagene Lage als Karte unter Breite/Länge; Ziehen oder Klicken setzt die Koordinaten (wie bei den Kandidaten) */
export function withMap(trs, { before = null, toast } = {}) {
  const at = trs.findIndex(tr => tr.dataset.key === 'long'), field = key => trs.find(tr => tr.dataset.key === key)?.querySelector('.inp :is(input, select)');
  const lat = field('lat'), long = field('long');   // .inp input, bei Listen das select
  if (at < 0 || !lat || !long) return trs;
  const box = el('div', { className: 'sp-mapbox' });
  const changed = () => { for (const i of [lat, long]) i.dispatchEvent(new Event('input', { bubbles: true })); };
  const show = candidateMap(box, lat, long, changed, before);
  const address = () => Object.fromEntries(['street', 'number', 'plz', 'city', 'country'].map(key => [key, field(key)?.value.trim() ?? '']));
  const fromAddress = addressPinButton(address, ([la, lo]) => {
    if (lat.disabled) return;   // Feld gesperrt (Bearbeiten-Auswahl)
    lat.value = la.toFixed(7); long.value = lo.toFixed(7);
    show(); changed();
  }, toast);
  for (const i of [lat, long]) i.closest('tr').addEventListener('input', show);
  const row = el('tr', { className: trs[at].classList.contains('extern') ? 'extern sp-map' : 'sp-map' }, el('td', { colSpan: 4 }, fromAddress, box));
  if (trs[at].dataset.off) row.dataset.off = trs[at].dataset.off;
  const out = [...trs.slice(0, at + 1), row, ...trs.slice(at + 1)];
  const rooms = out.find(tr => tr.dataset.key === 'sharesWith');   // hängt am Pin: steht unter der Karte
  if (rooms) { out.splice(out.indexOf(rooms), 1); out.splice(out.indexOf(row) + 1, 0, rooms); }
  return out;
}

/** Kopfzeile eines Eintrags von außen: Absender, was es ist, Issue */
export function headRow(item, isNew, ...more) {
  return el('tr', { className: 'extern extern-head' }, el('td', { colSpan: 4 },
    senderOf(item) ? el('strong', { className: 'sender', textContent: senderOf(item) }) : '', isNew ? ' Neuer Space ' : ' Änderungsvorschlag ',
    openLink(item.html_url || item.url, `#${item.number}`), ...more));
}

/** „aus … übernehmen“: ein Feld aus einem anderen ableiten (Ort aus der PLZ, Linktext aus der URL), in jeder Ansicht gleich */
export function withDerived(trs, { toast }) {
  const row = key => trs.find(tr => tr.dataset.key === key), field = key => row(key)?.querySelector('.inp :is(input, textarea, select)');
  const offer = (key, label, find) => {
    const target = field(key);
    if (!target || row(key).querySelector('.derive')) return;
    const button = el('button', { type: 'button', className: 'derive', textContent: label });
    button.addEventListener('click', async () => {
      const [value, ...more] = await find();
      if (!button.isConnected || target.disabled) return;   // schon beim nächsten bzw. Feld gesperrt
      if (!value) { toast(`${label}: nichts gefunden`, 'warn'); return; }
      target.value = value; target.dispatchEvent(new Event('input', { bubbles: true }));
      if (more.length) toast(`Zur PLZ gehören auch: ${more.join(', ')}`, 'warn');
    });
    row(key).querySelector('.inp').append(button);
  };
  offer('city', 'aus PLZ übernehmen', async () => {
    const plz = field('plz')?.value.trim();
    return plz ? citiesOfPostcode(plz, countryCode(field('country')?.value)) : [];
  });
  offer('linkText', 'aus URL übernehmen', async () => [linkTextOf(field('website')?.value.trim() ?? '')].filter(Boolean));
}

/** Leere Eigenschaften, die sonst meist gefüllt sind, hervorheben (in jeder Ansicht gleich) */
export function markGaps(trs, rates) {
  for (const tr of trs) {
    if (!tr.dataset.key) continue;
    const gap = !tr.classList.contains('differs') && (tr.dataset.missing === 'true' ? !readValue(tr) : isImportantEmpty(tr.dataset.key, readValue(tr), rates));
    tr.classList.toggle('gap', gap);
    if (gap) tr.classList.remove('same');
  }
}

/** Zeilen in Spaltengruppen: Kopf über beide, Grunddaten links, Eigenschaften rechts, Entscheider-Zeile unten. Schmal stehen sie untereinander */
export function columns(trs) {
  const part = tr => (tr.classList.contains('sp-map') ? 'col-a' : tr.dataset.key ? (PROPS.has(tr.dataset.key) ? 'col-b' : 'col-a') : tr.classList.contains('extern-actions') ? 'col-full col-end' : 'col-full');
  return ['col-full', 'col-a', 'col-b', 'col-full col-end'].map(name => el('tbody', { className: name }, ...trs.filter(tr => part(tr) === name))).filter(b => b.childElementCount);
}

/** „übernehmen“ ist nur das Häkchen vor der Zeile (ohne Wort); abgewählt ist die Zeile sehr blass, jede Eingabe setzt das Häkchen wieder */
export function includeBox(title, checked = true) {
  const include = el('input', { type: 'checkbox', checked, title: 'übernehmen', ariaLabel: `${title} übernehmen` });
  return { include, box: el('label', {}, include) };
}
export function syncInclude(tr) {
  const group = tr.pair ?? [tr], [lead] = group, box = lead.querySelector('td.inc input');
  if (!box) return;
  const needs = t => t.classList.contains('differs') || t.dataset.proposal === '1';
  if (group.length > 1) box.closest('label').hidden = !group.some(needs);
  const skipped = !box.closest('label').hidden && !box.checked;
  for (const t of group) {
    const own = t.querySelector('td.inc input');
    if (own) own.checked = box.checked;
    t.classList.toggle('skipped', skipped);
    t.classList.toggle('dropped', skipped && group.some(g => g.dataset.proposal === '1'));   // Eingesendetes bzw. Vorgeschlagenes ginge verloren
  }
}

/** Felder, die nebeneinander in einer Zeile stehen: EIN Häkchen ganz vorn (beim ersten) entscheidet für beide */
const PAIRS = [['plz', 'city'], ['street', 'number'], ['lat', 'long']];
export function withPairs(trs) {
  for (const keys of PAIRS) {
    const group = keys.map(key => trs.find(tr => tr.dataset.key === key));
    if (group.some(tr => !tr?.querySelector('td.inc input'))) continue;
    group[1].classList.add('follows');
    for (const tr of group) tr.pair = group;
    syncInclude(group[0]);
  }
  return trs;
}

/** Gerüst jeder Zeile: Name · bisher · Eingabe · Häkchen */
export function rowShell(key, title) {
  const tr = el('tr'), cur = el('td', { className: 'cur' }), inp = el('td', { className: 'inp' }), inc = el('td', { className: 'inc' });
  tr.dataset.key = key;
  tr.append(el('th', { textContent: title }), cur, inp, inc);
  tr.addEventListener('input', e => {   // zuerst angemeldet: wer danach liest, sieht das gesetzte Häkchen
    const box = inp.contains(/** @type {Node} */ (e.target)) && (tr.pair?.[0] ?? tr).querySelector('td.inc input');
    if (box) box.checked = true;
  });
  return { tr, cur, inp, inc };
}

/**
 * Eine änderbare Zeile: alt links, neu in der Eingabe; Änderung grün/alt rot, Löschung ganz rot, Unverändertes blass.
 * `space: false` = neuer Space (nichts zu vergleichen). `sent` = kommt aus einer Einsendung („Neu“, immer mit Häkchen).
 */
export function editRow({ key, title, options = null, today, value = today, space = true, sent = false, hint = '', check = true }) {
  const { tr, cur, inp, inc } = rowShell(key, title);
  Object.assign(tr.dataset, { proposal: sent ? '1' : '0', off: 'false' });
  if (space) cur.append(el('small', { className: 'cur-label', textContent: 'Bisher' }), ' ', curValue(key, today, currentText(key, today), title));
  const note = el('small', { className: 'row-hint' });
  inp.append(buildInputs(key, value, options, title), note);   // die Eingabe ist immer die erste Zeile (auf Höhe der Überschrift)
  const { include, box } = includeBox(title);
  if (check && !isSwitch(key)) inc.append(box);   // „aktiv“ ist selbst die Entscheidung; „übernehmen“ daneben widerspräche ihm
  linkHeading(tr, key);
  const changed = () => !sameValue(key, readValue(tr), today);   // Listen ohne Reihenfolge
  const paint = () => {
    if (key === 'weekly') syncWeeklyTime(tr);
    const diff = changed(), removed = diff && space && isRemoval(key, readValue(tr));
    if (space) {
      markChanged(tr, { current: { [key]: today } });
      for (const [name, on] of [['differs', diff], ['removed', removed], ['same', !diff]]) tr.classList.toggle(name, on);
    }
    note.textContent = removed ? (key === 'disabled' ? 'Wird deaktiviert' : 'Wird entfernt') : hint;
    box.hidden = !sent && !diff;
    syncInclude(tr);
  };
  // Pflichtfeld geleert und verlassen → der bisherige Wert steht wieder da (vor `paint`, das sieht den Stand danach)
  if (REQUIRED_FIELDS.has(key)) tr.addEventListener('change', () => { if (today && !readValue(tr)) writeValue(tr, today); });
  tr.addEventListener('input', paint); tr.addEventListener('change', paint);
  paint();
  /** Nach dem Setzen von außen (Ausfüllen aus den Koordinaten) */
  return { key, tr, sent, include, changed, paint, value: () => readValue(tr), set: v => { writeValue(tr, v); paint(); tr.dispatchEvent(new Event('input', { bubbles: true })); } };   // Karte und Prüfung ziehen nach
}

