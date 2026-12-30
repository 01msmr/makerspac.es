// external.js — Einsendungen von außen (ohne Konto oder fremdes GitHub-Konto) als änderbare Zeilen wie im Reiter „Spaces“.
// „Übernehmen“ schreibt die (geprüften, ggf. korrigierten) Werte in das Issue und setzt add-space/update-space: den Rest macht der
// vorhandene Workflow. Nichts Fremdes wird selbsttätig geladen; Links öffnen nur auf Klick in einem neuen Tab. Nur textContent.

import { WEEKDAY_NAMES } from '../js/data/date-utils.js';
import { COUNTRIES, SPACE_STYLES, TIMES, WEEKDAYS, timeText } from '../js/shared/space-fields.js';
import { actionBar } from './actions.js';
import { pairIncomplete, submissionProblems, withScheme, isoDate } from '../js/shared/submission-check.js';
import { WEEKDAY_CHOICES, formBoxes, formEdits, rewriteFormBody, senderOf, PROBLEM_LABEL } from './admin-lib.js';

const REPO = '01msmr/makerspac.es';
const WEEKDAY_DE = { ...Object.fromEntries(WEEKDAY_CHOICES.map(([code, name]) => [WEEKDAY_NAMES[code], name])), '— none —': '— keins —' };

/** Feld im Issue → Beschriftung, Art, heutiger Wert aus unseren Daten */
const FIELDS = [
  ['Name', 'Name', 'text', s => s.name],
  ['Website (URL)', 'Website', 'url', s => s.link?.url],
  ['Link display text', 'Linktext', 'text', s => s.link?.text],
  ['Street', 'Straße', 'text', s => s.loc?.street?.name],
  ['Street number', 'Hausnr.', 'text', s => s.loc?.street?.number],
  ['Address addition', 'Zusatz', 'text', s => s.loc?.street?.ext],
  ['Postal code', 'PLZ', 'text', s => s.loc?.plz],
  ['City', 'Ort', 'text', s => s.loc?.city],
  ['Country', 'Land', [...COUNTRIES, 'other'], s => s.loc?.country],
  ['Latitude', 'Breite', 'text', s => s.loc?.lat],
  ['Longitude', 'Länge', 'text', s => s.loc?.long],
  ['Style', 'Art', SPACE_STYLES, s => s.style],
  ['Weekly open day', 'Treffen: Tag', ['— none —', ...WEEKDAYS], s => (s.weekly?.time ? WEEKDAY_NAMES[s.weekly.weekday] : '')],
  ['Weekly open time', 'Treffen: Zeit', ['', ...TIMES], s => (s.weekly?.time ? timeText(s.weekly.time) : '')],
  ['SpaceAPI Endpoint', 'SpaceAPI', 'url', s => s.spaceapi?.endpoint],
  ['Event calendar URL', 'Kalender', 'url', s => s.events],
  ['Founded', 'Gründung', 'date', s => (s.dates?.['space.init'] && s.dates['space.init'] !== 20010000 ? isoDate(String(s.dates['space.init'])) : '')],
  ['Space closed', 'Gibt es nicht mehr', ['', 'yes'], () => ''],
  ['Workshops', 'Workshops', 'boxes', s => (s.workshops || []).join(', ')],
];
/** Immer zeigen (auch unverändert), damit man sie öffnen und vergleichen kann */
const ADDRESS_PARTS = new Set(['Street', 'Street number', 'Postal code', 'City', 'Country']);
const ALWAYS = new Set(['Website (URL)', 'SpaceAPI Endpoint', 'Event calendar URL']);

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const CHECK_TITLES = { plz: 'PLZ', number: 'Hausnummer', lat: 'Breite', long: 'Länge', url: 'Website', spaceapi: 'SpaceAPI', events: 'Kalender', time: 'Uhrzeit', founded: 'Gründung' };
const isHttp = u => /^https?:\/\/\S+$/.test(u || '');
const openLink = (url, text = 'öffnen ↗︎') => el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: text, className: 'ext-open' });
const mapUrl = q => `https://www.openstreetmap.org/search?query=${encodeURIComponent(q)}`;

/**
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
  const rows = [], readers = [];
  // Wiedervorlage: die Übernahme ist gescheitert → Grund direkt an der Einsendung
  const failed = (item.labels || []).some(l => (l?.name ?? l) === PROBLEM_LABEL);
  if (failed) {
    const why = el('p', { className: 'ext-problem', textContent: '❌ Nicht übernommen – Grund wird geladen …' });
    full.firstChild.append(why);
    ctx.gh(`/repos/${REPO}/issues/${item.number}/comments?per_page=100`)
      .then(list => { why.textContent = list.map(c => c.body).filter(b => b.startsWith('❌')).pop() ?? '❌ Nicht übernommen (ohne Angabe eines Grunds)'; })
      .catch(err => { why.textContent = `❌ Nicht übernommen – Grund nicht lesbar: ${err.message}`; });
  }
  for (const [label, title, kind, currentOf] of FIELDS) {
    const edit = edits.get(label), current = space ? String(currentOf(space) ?? '') : '';
    const absent = !!space && ADDRESS_PARTS.has(label) && !current;   // unvollständiger Eintrag: hier ergänzen
    if (!edit && !absent && !(space && ALWAYS.has(label) && current)) continue;
    let value = edit ? (edit.value === '(leer)' ? '' : edit.value) : current;
    if (kind === 'url') value = withScheme(value);
    if (label === 'Weekly open time') value = timeText(value);
    if (kind === 'date') value = isoDate(value);   // ältere Einsendungen nennen nur das Jahr
    const cur = el('td', { className: 'cur' }, space ? el('small', { className: 'cur-label', textContent: 'Bisher' }) : '', space ? (current || '–') : '');
    if (space && kind === 'url' && isHttp(current)) cur.append(' ', openLink(current));
    let input, read;
    if (kind === 'boxes') {
      input = el('div', { className: 'ws-checks' }, ...boxes.map(b => el('label', {}, el('input', { type: 'checkbox', value: b.name, checked: b.checked }), b.name)));
      read = () => new Set([...input.querySelectorAll('input:checked')].map(c => c.value));
    } else if (Array.isArray(kind)) {
      const options = [...new Set([...kind, value])];
      input = el('select', { ariaLabel: title }, ...options.map(o => new Option(o === 'yes' ? 'ja – deaktivieren' : WEEKDAY_DE[o] ?? o, o)));
      input.value = value;
      read = () => input.value;
    } else {
      input = el('input', { type: kind === 'date' ? 'date' : 'text', value, ariaLabel: title, autocomplete: 'off', spellcheck: false });
      read = () => input.value.trim();
    }
    const inp = el('td', { className: 'inp' }, edit ? el('small', { className: 'row-hint', textContent: 'Neu' }) : el('small', { className: 'row-hint', textContent: absent ? 'Fehlt' : 'unverändert' }), input);
    if (kind === 'url') {
      const link = openLink('');
      const sync = () => { const u = input.value.trim(); link.hidden = !isHttp(u); if (!link.hidden) link.href = u; };
      input.addEventListener('input', sync); sync();
      input.addEventListener('change', () => { input.value = withScheme(input.value); sync(); });
      inp.append(link);
    }
    const include = el('input', { type: 'checkbox', checked: true, ariaLabel: `${title} übernehmen` });
    const tr = el('tr', { className: `extern${edit ? ' changed' : ''}` }, el('th', { textContent: title }), cur, inp, el('td', { className: 'inc' }, edit || absent ? el('label', {}, include) : ''));
    tr.dataset.key = `x-${label}`;
    rows.push(tr);
    if (edit || absent) readers.push({ label, kind, include, read });
  }

  const valueOf = label => readers.find(r => r.label === label)?.read() ?? String(space ? FIELDS.find(f => f[0] === label)[3](space) ?? '' : edits.get(label)?.value ?? '');
  const map = openLink('', 'Adresse auf der Karte ↗︎');
  const syncMap = () => { map.href = mapUrl([`${valueOf('Street')} ${valueOf('Street number')}`.trim(), `${valueOf('Postal code')} ${valueOf('City')}`.trim(), valueOf('Country')].filter(Boolean).join(', ')); };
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
    const values = new Map();
    for (const r of readers) {
      const v = r.include.checked ? r.read() : null;
      if (typeof v === 'string' && r.kind === 'url' && v && !isHttp(v)) { message.textContent = `${r.label}: keine gültige Adresse`; return; }
      values.set(r.label, v);
    }
    if (![...values.values()].some(v => v !== null)) { message.textContent = 'Nichts ausgewählt.'; return; }
    // dieselbe Prüfung wie im Formular: lieber hier anhalten als später abgewiesen werden
    const changed = label => (values.get(label) ?? undefined) || undefined;
    const bad = submissionProblems({ country: valueOf('Country'), plz: changed('Postal code'), number: changed('Street number'), lat: changed('Latitude'),
      long: changed('Longitude'), url: changed('Website (URL)'), spaceapi: changed('SpaceAPI Endpoint'), events: changed('Event calendar URL'),
      time: changed('Weekly open time'), founded: changed('Founded') });
    const missing = valueOf('Space closed') === 'yes' ? [] : [['Street', 'Straße'], ['Street number', 'Hausnummer'], ['Postal code', 'PLZ'], ['City', 'Ort'], ['Country', 'Land']].filter(([l]) => !valueOf(l).trim()).map(([, title]) => title);
    if (missing.length) { message.textContent = `Adresse unvollständig: ${missing.join(', ')}`; return; }
    const day = valueOf('Weekly open day').replace('— none —', '');
    if ((values.get('Weekly open day') != null || values.get('Weekly open time') != null) && pairIncomplete(day, day ? valueOf('Weekly open time') : changed('Weekly open time') ?? '')) { message.textContent = 'Treffen: Wochentag und Uhrzeit nur zusammen'; return; }
    if ((values.get('Website (URL)') != null || values.get('Link display text') != null || !space) && pairIncomplete(valueOf('Website (URL)').trim(), valueOf('Link display text').trim())) { message.textContent = 'Website und Anzeigetext nur zusammen'; return; }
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
