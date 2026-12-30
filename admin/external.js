// external.js — Einsendungen von außen (ohne Konto oder fremdes GitHub-Konto) als änderbare Zeilen wie im Reiter „Spaces“.
// „Übernehmen“ schreibt die (geprüften, ggf. korrigierten) Werte in das Issue und setzt add-space/update-space: den Rest macht der
// vorhandene Workflow. Nichts Fremdes wird selbsttätig geladen; Links öffnen nur auf Klick in einem neuen Tab. Nur textContent.

import { WORKSHOP_TYPES } from '../js/data/workshop-types.js';
import { WEEKDAY_NAMES } from '../js/data/date-utils.js';
import { timeText } from '../js/shared/space-fields.js';
import { actionBar } from './actions.js';
import { FIELD, currentValue } from './spaces-lib.js';
import { WEEKDAYS as DAY_CHOICES, ADDRESS, BASE, el, openLink, editRow, grouped } from './rows.js';
import { pairIncomplete, submissionProblems, withScheme, isoDate } from '../js/shared/submission-check.js';
import { formBoxes, formEdits, rewriteFormBody, senderOf, PROBLEM_LABEL } from './admin-lib.js';

const REPO = '01msmr/makerspac.es';

/** Beschriftung im Formular („laser cutting“) → Schlüssel in den Daten („laser“) */
const workshopKey = name => Object.keys(WORKSHOP_TYPES).find(key => WORKSHOP_TYPES[key].label.toLowerCase() === name.trim().toLowerCase()) ?? name;
const CHECK_TITLES = { plz: 'PLZ', number: 'Hausnummer', lat: 'Breite', long: 'Länge', url: 'Website', spaceapi: 'SpaceAPI', events: 'Kalender', time: 'Uhrzeit', founded: 'Gründung' };
const mapUrl = q => `https://www.openstreetmap.org/search?query=${encodeURIComponent(q)}`;

/** Dieselben Zeilen wie die eigene Seite (spaces.js) → ihre Felder im Issue */
const PAGE = { workshops: ['Workshops'], calendar: ['Event calendar URL'], spaceapi: ['SpaceAPI Endpoint'], weekly: ['Weekly open day', 'Weekly open time'], init: ['Founded'], disabled: ['Space closed'] };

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

/** Alle Zeilen der Seite in fester Reihenfolge: Grunddaten, dann die Eigenschaften */
const rowFields = space => [
  ...BASE.map(([key, label, title, get, options]) => ({ key, labels: [label], title, options, today: String(space ? get(space) ?? '' : '') })),
  ...Object.entries(PAGE).map(([key, labels]) => ({ key, labels, title: FIELD[key].label, today: currentValue(key, space ?? {}), page: true })),
];

/** Stand nach der Übernahme, je Zeile */
const resultOf = fields => key => { const row = fields.find(f => f.key === key)?.row; return row && row.include.checked ? row.value() : fields.find(f => f.key === key)?.today; };

/** Was geht ins Issue (Eingesendetes, abgewählt = null, und selbst Geändertes) — oder warum noch nicht. */
function collect(fields, { isNew }) {
  const values = new Map(), used = new Set(), result = resultOf(fields);
  for (const { key, labels, row } of fields) {
    if (!row || !(row.sent || (row.include.checked && row.changed()))) continue;
    for (const [label, value] of bodyValues(key, labels, row.value())) values.set(label, row.include.checked ? value : null);
    if (row.include.checked) used.add(key);
  }
  if (!used.size) return { values, error: 'Nichts ausgewählt.' };
  // dieselbe Prüfung wie im Formular: lieber hier anhalten als später abgewiesen werden
  const changed = key => (used.has(key) ? result(key) : '') || undefined;
  const missing = result('disabled') ? [] : BASE.filter(([key]) => ADDRESS.has(key) && !String(result(key)).trim()).map(([, , title]) => title);
  if (missing.length) return { values, error: `Adresse unvollständig: ${missing.join(', ')}` };
  const week = result('weekly');
  if (used.has('weekly') && week.day !== 'none' && pairIncomplete(week.day, week.time)) return { values, error: 'Treffen: Wochentag und Uhrzeit nur zusammen' };
  if ((used.has('website') || used.has('linkText') || isNew) && pairIncomplete(result('website'), result('linkText'))) return { values, error: 'Website und Anzeigetext nur zusammen' };
  const bad = submissionProblems({ country: result('country'), plz: changed('plz'), number: changed('number'), lat: changed('lat'), long: changed('long'),
    url: changed('website'), spaceapi: changed('spaceapi'), events: changed('calendar'), founded: changed('init') });
  return { values, error: bad.length ? `Bitte prüfen: ${bad.map(k => CHECK_TITLES[k]).join(', ')}` : '' };
}

/**
 * Die Grunddaten-Zeilen der eigenen Seite (spaces.js): gleicher Aufbau wie in einer Einsendung.
 * `issueBody()` → null, wenn nichts geändert ist; sonst der Text eines Änderungs-Issues (oder der Grund, warum noch nicht).
 */
export function ownBaseRows(space) {
  const fields = rowFields(space);
  for (const f of fields) if (!f.page) f.row = editRow(f);
  const base = fields.filter(f => f.row);
  return {
    rows: base.map(f => f.row),
    issueBody() {
      if (!base.some(f => f.row.include.checked && f.row.changed())) return null;
      const { values, error } = collect(fields, { isNew: false });
      // bisherige Werte mitschreiben, damit das Issue „alt → neu“ zeigt
      const before = fields.filter(f => !f.page && values.has(f.labels[0])).map(f => `### ${f.labels[0]}\n\n~~${f.today || '_empty_'}~~ → **${f.today}**`);
      return error ? { error } : { body: rewriteFormBody([`### Existing ID\n\n${space.ID}`, ...before].join('\n\n'), values) };
    },
  };
}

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

  const fields = rowFields(space);
  for (const f of fields) {
    const sent = f.key === 'workshops' ? edits.has('Workshops') : f.labels.some(l => edits.has(l));
    if (!sent && f.key === 'disabled' && !space) continue;   // ein neuer Space ist nie „deaktiviert“
    f.row = editRow({ ...f, space: !!space, sent, value: sent ? submittedValue(f.key, f.labels, edits, boxes, f.today) : f.today,
      hint: space && ADDRESS.has(f.key) && !f.today ? 'Fehlt' : '' });
    f.row.tr.classList.add('extern');
  }
  const rows = fields.filter(f => f.row).map(f => f.row.tr);
  const result = resultOf(fields);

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
    const { values, error } = collect(fields, { isNew: !space });
    if (error) { message.textContent = error; return; }
    run('ok', async () => {
      if (failed) await ctx.gh(`/repos/${REPO}/issues/${item.number}/labels/${PROBLEM_LABEL}`, { method: 'DELETE' });
      await ctx.gh(`/repos/${REPO}/issues/${item.number}`, { method: 'PATCH', body: { body: rewriteFormBody(item.body, values) } });
      await ctx.gh(`/repos/${REPO}/issues/${item.number}/labels`, { method: 'POST', body: { labels: [space ? 'update-space' : 'add-space'] } });
    });
  };
  const reject = () => run('reject', () => ctx.gh(`/repos/${REPO}/issues/${item.number}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'not_planned' } }));
  const actions = el('tr', { className: 'extern extern-actions' }, el('td', { colSpan: 4 }, map, ' ', message, bar.el));
  return [full, ...grouped(rows), actions];
}
