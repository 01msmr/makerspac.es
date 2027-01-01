// external.js — Einsendungen von außen (ohne Konto oder fremdes GitHub-Konto) als änderbare Zeilen wie im Reiter „Spaces“.
// „Übernehmen“ schreibt die (geprüften, ggf. korrigierten) Werte in das Issue und setzt add-space/update-space: den Rest macht der
// vorhandene Workflow. Nichts Fremdes wird selbsttätig geladen; Links öffnen nur auf Klick in einem neuen Tab. Nur textContent.

import { WORKSHOP_TYPES } from '../js/data/workshop-types.js';
import { WEEKDAY_NAMES } from '../js/data/date-utils.js';
import { timeText } from '../js/shared/space-fields.js';
import { FIELD, currentValue } from './spaces-lib.js';
import { DAY_OPTIONS as DAY_CHOICES, ADDRESS, BASE, el, editRow, activeFirst, headRow, degrees } from './rows.js';
import { pairIncomplete, submissionProblems, withScheme, isoDate } from '../js/shared/submission-check.js';
import { formBoxes, formEdits, rewriteFormBody, PROBLEM_LABEL } from './admin-lib.js';
import { REPO } from '../js/shared/issue-patterns.js';
import { hasLabel } from '../js/shared/issue-patterns.js';
import { ISSUE_LABELS as L, ISSUE_SECTIONS as S } from '../js/shared/space-fields.js';


/** Beschriftung im Formular („laser cutting“) → Schlüssel in den Daten („laser“) */
const workshopKey = name => Object.keys(WORKSHOP_TYPES).find(key => WORKSHOP_TYPES[key].label.toLowerCase() === name.trim().toLowerCase()) ?? name;
const CHECK_TITLES = { plz: 'PLZ', number: 'Hausnummer', lat: 'Breite', long: 'Länge', url: 'Website', spaceapi: 'SpaceAPI', events: 'Kalender', time: 'Uhrzeit', founded: 'Gründung' };

/** Dieselben Zeilen wie die eigene Seite (spaces.js) → ihre Felder im Issue */
const PAGE = { workshops: ['Workshops'], calendar: [L.events_url], spaceapi: [L.spaceapi], weekly: [L.weekly_weekday, L.weekly_time], init: [L.founded], disabled: [L.closed] };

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
  return key === 'lat' || key === 'long' ? degrees(text(labels[0])) : text(labels[0]);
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
  const missing = result('disabled') && !isNew ? [] : BASE.filter(([key]) => ADDRESS.has(key) && !String(result(key)).trim()).map(([, , title]) => title);
  if (missing.length) return { values, error: `Adresse unvollständig: ${missing.join(', ')}` };
  if (isNew && !result('style')) return { values, error: 'Stil fehlt' };   // der Platzhalter ist keine Angabe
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
      return error ? { error } : { body: rewriteFormBody([`### ${S.id}\n\n${space.ID}`, ...before].join('\n\n'), values) };
    },
  };
}

/**
 * Eine Einsendung als Seite des Space: alt links, neu in der Eingabe, Änderungen wie bei eigenen Vorschlägen markiert, Unverändertes blass.
 * @param {object} item das Issue · @param {object|null} space heutiger, verschmolzener Stand (null = neuer Space)
 * @param {{ gh: Function, toast: Function, msg: Function, busy: Function, audit?: Function, done: Function }} ctx
 * @returns {{ trs: HTMLTableRowElement[], accept: Function, reject: Function }} Kopfzeile + eine Zeile je Angabe; die Knöpfe stellt die Seite (space-page.js)
 */
export function externalRows(item, space, ctx) {
  const edits = new Map(formEdits(item.body).map(e => [e.label, e]));
  const boxes = formBoxes(item.body);
  const full = headRow(item, !space);
  // Wiedervorlage: die Übernahme ist gescheitert → Grund direkt an der Einsendung
  const failed = hasLabel(item, PROBLEM_LABEL);
  if (failed) {
    const why = el('p', { className: 'ext-problem', textContent: '❌ Nicht übernommen – Grund wird geladen …' });
    full.firstChild.append(why);
    ctx.gh(`/repos/${REPO}/issues/${item.number}/comments?per_page=100`)
      .then(list => { why.textContent = list.map(c => c.body).filter(b => b.startsWith('❌')).pop() ?? '❌ Nicht übernommen (ohne Angabe eines Grunds)'; })
      .catch(err => { why.textContent = `❌ Nicht übernommen – Grund nicht lesbar: ${err.message}`; });
  }

  const fields = rowFields(space);
  for (const f of fields) {
    const sent = f.key === 'workshops' ? edits.has('Workshops') : edits.has(f.query);
    f.row = editRow({ ...f, space: !!space, check: !!space, sent,   // neuer Space: nichts abzuwählen, wie bei den Kandidaten
      value: sent ? submittedValue(f.key, f.labels, edits, boxes, f.today) : f.today,
      hint: space && ADDRESS.has(f.key) && !f.today ? 'Fehlt' : '' });
    f.row.tr.classList.add('extern');
  }
  const rows = fields.filter(f => f.row).map(f => f.row.tr);
  const result = resultOf(fields);

  const run = async (kind, work) => {
    ctx.busy(true);
    try { await work(); ctx.audit?.(item.number, kind); ctx.toast(`#${item.number} ${kind === 'ok' ? 'übernommen – der Workflow läuft' : 'abgelehnt'}`, kind === 'ok' ? 'ok' : 'no'); await ctx.done(item, kind); }
    catch (err) { ctx.msg(`Fehler: ${err.message}`); ctx.busy(false); }
  };
  const accept = () => {
    const { values, error } = collect(fields, { isNew: !space });
    if (error) { ctx.msg(error); return; }
    run('ok', async () => {
      if (failed) await ctx.gh(`/repos/${REPO}/issues/${item.number}/labels/${PROBLEM_LABEL}`, { method: 'DELETE' });
      await ctx.gh(`/repos/${REPO}/issues/${item.number}`, { method: 'PATCH', body: { body: rewriteFormBody(item.body, values) } });
      await ctx.gh(`/repos/${REPO}/issues/${item.number}/labels`, { method: 'POST', body: { labels: [space ? 'update-space' : 'add-space'] } });
    });
  };
  const reject = () => run('reject', () => ctx.gh(`/repos/${REPO}/issues/${item.number}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'not_planned' } }));
  return { trs: [full, ...activeFirst(rows)], accept, reject };
}
