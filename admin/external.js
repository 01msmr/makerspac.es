// external.js — Einsendungen von außen (ohne Konto oder fremdes GitHub-Konto) als änderbare Zeilen wie im Reiter „Spaces“.
// „Übernehmen“ schreibt die (geprüften, ggf. korrigierten) Werte in das Issue und setzt add-space/update-space: den Rest macht der
// vorhandene Workflow. Nichts Fremdes wird selbsttätig geladen; Links öffnen nur auf Klick in einem neuen Tab. Nur textContent.

import { WORKSHOP_TYPES } from '../js/data/workshop-types.js';
import { WEEKDAY_NAMES } from '../js/data/date-utils.js';
import { COUNTRIES, SPACE_STYLES, timeText } from '../js/shared/space-fields.js';
import { actionBar } from './actions.js';
import { FIELD, currentValue } from './spaces-lib.js';
import { WEEKDAYS as DAY_CHOICES, buildInputs, currentText, markChanged, readValue, syncWeeklyTime } from './rows.js';
import { pairIncomplete, submissionProblems, withScheme, isoDate } from '../js/shared/submission-check.js';
import { formBoxes, formEdits, rewriteFormBody, senderOf, PROBLEM_LABEL } from './admin-lib.js';

const REPO = '01msmr/makerspac.es';

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
/** Beschriftung im Formular („laser cutting“) → Schlüssel in den Daten („laser“) */
const workshopKey = name => Object.keys(WORKSHOP_TYPES).find(key => WORKSHOP_TYPES[key].label.toLowerCase() === name.trim().toLowerCase()) ?? name;
const CHECK_TITLES = { plz: 'PLZ', number: 'Hausnummer', lat: 'Breite', long: 'Länge', url: 'Website', spaceapi: 'SpaceAPI', events: 'Kalender', time: 'Uhrzeit', founded: 'Gründung' };
const isHttp = u => /^https?:\/\/\S+$/.test(u || '');
const openLink = (url, text = 'öffnen ↗︎') => el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: text, className: 'ext-open' });
const mapUrl = q => `https://www.openstreetmap.org/search?query=${encodeURIComponent(q)}`;

/** Grunddaten: [Zeile, Feld im Issue, Beschriftung, heutiger Wert, Auswahl] — nur gezeigt, wenn eingesendet oder an der Adresse etwas fehlt */
const BASE = [
  ['name', 'Name', 'Name', s => s.name],
  ['website', 'Website (URL)', 'Website', s => s.link?.url],
  ['linkText', 'Link display text', 'Linktext', s => s.link?.text],
  ['street', 'Street', 'Straße', s => s.loc?.street?.name],
  ['number', 'Street number', 'Hausnr.', s => s.loc?.street?.number],
  ['ext', 'Address addition', 'Zusatz', s => s.loc?.street?.ext],
  ['plz', 'Postal code', 'PLZ', s => s.loc?.plz],
  ['city', 'City', 'Ort', s => s.loc?.city],
  ['country', 'Country', 'Land', s => s.loc?.country, [...COUNTRIES, 'other']],
  ['lat', 'Latitude', 'Breite', s => s.loc?.lat],
  ['long', 'Longitude', 'Länge', s => s.loc?.long],
  ['style', 'Style', 'Art', s => s.style, SPACE_STYLES],
];
/** Dieselben Zeilen wie die eigene Seite (spaces.js) → ihre Felder im Issue */
const PAGE = { workshops: ['Workshops'], calendar: ['Event calendar URL'], spaceapi: ['SpaceAPI Endpoint'], weekly: ['Weekly open day', 'Weekly open time'], init: ['Founded'], disabled: ['Space closed'] };
const ADDRESS = new Set(['street', 'number', 'plz', 'city', 'country']);

/** Eingesendeter Wert in der Form der Zeile (`today` füllt, was beim Treffen nicht eingesendet wurde) */
function submittedValue(key, labels, edits, boxes, today) {
  const text = label => { const v = edits.get(label)?.value ?? ''; return v === '(leer)' || v === '(keine)' ? '' : v; };
  if (key === 'workshops') return boxes.filter(b => b.checked).map(b => workshopKey(b.name));
  if (key === 'calendar' || key === 'spaceapi' || key === 'website') return withScheme(text(labels[0]));
  if (key === 'init') return isoDate(text(labels[0]));
  if (key === 'disabled') return text(labels[0]) === 'yes';
  if (key === 'weekly') {
    const [day, time] = labels, code = DAY_CHOICES.find(([c]) => c !== 'none' && WEEKDAY_NAMES[c] === text(day))?.[0] ?? '';
    if (edits.has(day) && !code) return { day: 'none', time: '' };
    return { day: edits.has(day) ? code : today.day, time: edits.has(time) ? timeText(text(time)) : today.time };
  }
  return text(labels[0]);
}

/** Zeilenwert → [Feld im Issue, Wert] */
function bodyValues(key, labels, value) {
  if (key === 'workshops') return [[labels[0], new Set(value.map(k => WORKSHOP_TYPES[k]?.label ?? k))]];
  if (key === 'weekly') return [[labels[0], value.day === 'none' || !value.day ? '' : WEEKDAY_NAMES[value.day]], [labels[1], value.day === 'none' ? '' : value.time]];
  if (key === 'disabled') return [[labels[0], value ? 'yes' : '']];
  return [[labels[0], value]];
}

const isEmpty = (key, v) => (key === 'workshops' ? !v.length : key === 'weekly' ? v.day === 'none' : key === 'disabled' ? v === true : v === '');

/**
 * Eine Einsendung als Seite des Space: alt links, neu in der Eingabe, Änderungen wie bei eigenen Vorschlägen markiert, Unverändertes blass.
 * @param {object} item das Issue · @param {object|null} space heutiger, verschmolzener Stand (null = neuer Space)
 * @param {{ gh: Function, toast: Function, audit?: Function, done: Function }} ctx
 * @returns {HTMLTableRowElement[]} Kopfzeile, eine Zeile je Angabe, Zeile mit den Knöpfen
 */
export function externalRows(item, space, ctx) {
  const edits = new Map(formEdits(item.body).map(e => [e.label, e]));
  const boxes = formBoxes(item.body);
  const full = el('tr', { className: 'extern extern-head' }, el('td', { colSpan: 4 },
    el('strong', { className: 'sender', textContent: senderOf(item) || 'Eigene Einsendung' }), space ? ' Änderungsvorschlag ' : ' Neuer Space ',
    openLink(item.html_url, `#${item.number} ↗︎`), ' · ungeprüft – Links erst ansehen, dann öffnen'));
  // Wiedervorlage: die Übernahme ist gescheitert → Grund direkt an der Einsendung
  const failed = (item.labels || []).some(l => (l?.name ?? l) === PROBLEM_LABEL);
  if (failed) {
    const why = el('p', { className: 'ext-problem', textContent: '❌ Nicht übernommen – Grund wird geladen …' });
    full.firstChild.append(why);
    ctx.gh(`/repos/${REPO}/issues/${item.number}/comments?per_page=100`)
      .then(list => { why.textContent = list.map(c => c.body).filter(b => b.startsWith('❌')).pop() ?? '❌ Nicht übernommen (ohne Angabe eines Grunds)'; })
      .catch(err => { why.textContent = `❌ Nicht übernommen – Grund nicht lesbar: ${err.message}`; });
  }

  const fields = [
    ...BASE.map(([key, label, title, get, options]) => ({ key, labels: [label], title, options, today: String(space ? get(space) ?? '' : '') })),
    ...Object.entries(PAGE).map(([key, labels]) => ({ key, labels, title: FIELD[key].label, today: currentValue(key, space ?? {}), page: true })),
  ];
  const rows = [];
  for (const f of fields) {
    const { key, labels, title, today } = f;
    const sent = key === 'workshops' ? edits.has('Workshops') : labels.some(l => edits.has(l));
    const absent = !!space && ADDRESS.has(key) && !today;   // unvollständiger Eintrag: hier ergänzen
    if (!sent && !absent && !(space && f.page)) continue;
    const tr = el('tr', { className: 'extern' });
    tr.dataset.key = key;
    const shown = currentText(key, today);
    const cur = el('td', { className: 'cur' }, ...(space ? [el('small', { className: 'cur-label', textContent: 'Bisher' }), shown || '–'] : []));
    if (space && (key === 'website' || key === 'calendar' || key === 'spaceapi') && isHttp(today)) cur.append(' ', openLink(today));
    const hint = el('small', { className: 'row-hint' });
    const inp = el('td', { className: 'inp' }, hint, buildInputs(key, sent ? submittedValue(key, labels, edits, boxes, today) : today, f.options));
    const check = el('input', { type: 'checkbox', checked: true, ariaLabel: `${title} übernehmen` }), word = el('span');
    const box = el('label', {}, check, word);
    tr.append(el('th', { textContent: title }), cur, inp, el('td', { className: 'inc' }, box));
    if (key === 'website' || key === 'calendar' || key === 'spaceapi') {
      const link = openLink('');
      const sync = () => { const u = readValue(tr); link.hidden = !isHttp(u); if (!link.hidden) link.href = u; };
      tr.addEventListener('input', sync); inp.append(link); sync();
    }
    const paint = () => {
      if (key === 'weekly') syncWeeklyTime(tr);
      const value = readValue(tr), changed = JSON.stringify(value) !== JSON.stringify(today);
      const removed = changed && !!space && isEmpty(key, value);
      if (space) {
        markChanged(tr, { current: { [key]: today } });
        tr.classList.toggle('differs', changed);
        tr.classList.toggle('removed', removed);
        tr.classList.toggle('same', !changed);
      }
      hint.textContent = removed ? (key === 'disabled' ? 'Wird deaktiviert' : 'Wird entfernt') : sent ? 'Neu' : absent ? 'Fehlt' : '';
      box.hidden = !sent && !changed;
      word.textContent = check.checked ? 'übernehmen' : 'verwerfen';
    };
    tr.addEventListener('input', paint); tr.addEventListener('change', paint);
    paint();
    rows.push(tr);
    f.row = { sent, value: () => readValue(tr), include: check, changed: () => JSON.stringify(readValue(tr)) !== JSON.stringify(today) };
  }

  /** Stand nach der Übernahme, je Zeile */
  const result = key => { const f = fields.find(x => x.key === key); return f.row && f.row.include.checked ? f.row.value() : f.today; };
  const map = openLink('', 'Adresse auf der Karte ↗︎');
  const syncMap = () => { map.href = mapUrl([`${result('street')} ${result('number')}`.trim(), `${result('plz')} ${result('city')}`.trim(), result('country')].filter(Boolean).join(', ')); };
  for (const tr of rows) tr.addEventListener('input', syncMap);
  syncMap();

  const message = el('span', { className: 'ext-msg' });
  // dieselbe Leiste wie überall
  const bar = actionBar({ ok: () => accept(), reject: () => reject(), later: ctx.later, undo: ctx.undo });
  bar.enable('undo', !!ctx.canUndo);
  const busy = on => { bar.button.ok.disabled = bar.button.reject.disabled = on; };
  const run = async (kind, work) => {
    busy(true);
    try { await work(); ctx.audit?.(item.number, kind); ctx.toast(`#${item.number} ${kind === 'ok' ? 'übernommen – der Workflow läuft' : 'abgelehnt'}`, kind === 'ok' ? 'ok' : 'no'); await ctx.done(item, kind); }
    catch (err) { message.textContent = `Fehler: ${err.message}`; busy(false); }
  };
  const accept = () => {
    // Eingesendetes (abgewählt = null) und was der Admin selbst geändert hat
    const values = new Map(), used = new Set();
    for (const f of fields) {
      if (!f.row || !(f.row.sent || (f.row.include.checked && f.row.changed()))) continue;
      const pairs = bodyValues(f.key, f.labels, f.row.value());
      for (const [label, value] of pairs) values.set(label, f.row.include.checked ? value : null);
      if (f.row.include.checked) used.add(f.key);
    }
    if (!used.size) { message.textContent = 'Nichts ausgewählt.'; return; }
    // dieselbe Prüfung wie im Formular: lieber hier anhalten als später abgewiesen werden
    const changed = key => (used.has(key) ? result(key) : '') || undefined;
    const bad = submissionProblems({ country: result('country'), plz: changed('plz'), number: changed('number'), lat: changed('lat'), long: changed('long'),
      url: changed('website'), spaceapi: changed('spaceapi'), events: changed('calendar'), founded: changed('init') });
    const missing = result('disabled') ? [] : BASE.filter(([key]) => ADDRESS.has(key) && !String(result(key)).trim()).map(([, , title]) => title);
    if (missing.length) { message.textContent = `Adresse unvollständig: ${missing.join(', ')}`; return; }
    const week = result('weekly');
    if (used.has('weekly') && week.day !== 'none' && pairIncomplete(week.day, week.time)) { message.textContent = 'Treffen: Wochentag und Uhrzeit nur zusammen'; return; }
    if ((used.has('website') || used.has('linkText') || !space) && pairIncomplete(result('website'), result('linkText'))) { message.textContent = 'Website und Anzeigetext nur zusammen'; return; }
    if (bad.length) { message.textContent = `Bitte prüfen: ${bad.map(k => CHECK_TITLES[k]).join(', ')}`; return; }
    run('ok', async () => {
      if (failed) await ctx.gh(`/repos/${REPO}/issues/${item.number}/labels/${PROBLEM_LABEL}`, { method: 'DELETE' });
      await ctx.gh(`/repos/${REPO}/issues/${item.number}`, { method: 'PATCH', body: { body: rewriteFormBody(item.body, values) } });
      await ctx.gh(`/repos/${REPO}/issues/${item.number}/labels`, { method: 'POST', body: { labels: [space ? 'update-space' : 'add-space'] } });
    });
  };
  const reject = () => run('reject', () => ctx.gh(`/repos/${REPO}/issues/${item.number}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'not_planned' } }));
  const actions = el('tr', { className: 'extern extern-actions' }, el('td', { colSpan: 4 }, map, ' ', message, bar.el));
  return [full, ...rows, actions];
}
