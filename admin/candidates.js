// admin/candidates.js — Reiter „Kandidaten“: neue Spaces nacheinander prüfen (y übernehmen · n verwerfen · ä später).
// Pflicht: Name, Website, Adresse (Straße, PLZ, Ort) und Koordinaten (Pin auf der Karte); fehlt davon etwas, wird sie aus den Koordinaten vorgeschlagen (Photon/OpenStreetMap).
// Schreibt NUR Issues (Text + Label „ok“, oder schließen); die ID vergibt erst tools/apply-newspace-issues.js beim Übernehmen.
import { isoDate } from '../js/shared/submission-check.js';
import { BASE, el, isHttp, rowShell, editRow, columns } from './rows.js';
import { FIELD } from './spaces-lib.js';
import { candidateMap, coordsOfAddress } from './candidate-map.js';
import { actionBar, actionForKey } from './actions.js';
import { swap } from './swap.js';
import { freeText } from './free-text.js';
import { paneEnabled, loadPane, clearPane, pageLink } from './pane.js';
import { REPO, parseNewSpaceIssue, cleanSpaceData, newSpaceBody, newSpaceErrors, newSpaceNeighbours, addressFromPhoton, OK_LABEL } from './admin-lib.js';

const found = new Map();   // Issue-Nummer → Anschrift aus den Koordinaten (je Seitenaufruf nur eine Abfrage)

const HOLD_MS = 10 * 60e3;   // so lange gilt die eigene Entscheidung mehr als ein neu geladener Stand: ein Neuladen, das dabei noch lief, ist älter
const decided = new Map();   // Issue-Nummer → Zeitpunkt
const later = new Set();   // „später“: ans Ende, bis die Seite neu geladen wird
const history = [];   // eigene Entscheidungen für „zurück“: Issue-Nummer, Art, Stand davor
let view = null;           // { box, ctx, item, rows, busy }

const webLink = (url, text) => (isHttp(url) ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: text, className: 'ext-open' }) : '');

export function renderCandidates(box, ctx) {
  view = { box, ctx, item: null, rows: {}, busy: false };
  show();
}

/** Die Zeilen als Datensatz des Kandidaten */
function values() {
  const v = Object.fromEntries(Object.entries(view.rows).map(([key, row]) => [key, row.value()]));
  const { day, time } = v.weekly;
  return cleanSpaceData({ ...view.item.data, ...v, events: v.calendar, weekday: day === 'none' ? '' : day, time: day === 'none' ? '' : time });
}

/** Zeilen in derselben Reihenfolge wie auf jeder Space-Seite: Grunddaten, dann die Eigenschaften (spaces-lib) */
function candidateRows(d) {
  const hint = key => (d.found.includes(key) ? 'Automatisch gefunden' : '');
  const row = (key, title, value, options, found = key) => editRow({ key, title, options, value, today: value, space: false, check: false, hint: hint(found) });
  const number = n => (Number.isNaN(n) ? '' : String(n));
  return [
    row('disabled', FIELD.disabled.label, d.disabled === true),
    ...BASE.map(([key, , title, , options]) => row(key, title, typeof d[key] === 'number' ? number(d[key]) : String(d[key] ?? ''), options)),
    row('workshops', FIELD.workshops.label, d.workshops),
    row('calendar', FIELD.calendar.label, d.events, undefined, 'events'),
    row('spaceapi', FIELD.spaceapi.label, d.spaceapi),
    row('weekly', FIELD.weekly.label, { day: d.weekday || '', time: d.time || '' }, undefined, 'weekday'),
    row('init', FIELD.init.label, isoDate(String(d.init || ''))),
  ];
}

function show() {
  const { box, ctx } = view;
  if (!ctx.items()) return;   // inzwischen ein anderer Reiter
  const list = ctx.items().map(parseNewSpaceIssue).filter(p => !(Date.now() - decided.get(p.number) < HOLD_MS)).sort((a, b) => later.has(a.number) - later.has(b.number) || a.number - b.number);
  view.item = list[0] || null;
  box.replaceChildren(el('h2', { textContent: `Neue Spaces prüfen (${list.length})` }));
  if (!view.item) {
    const empty = actionBar({ undo });
    empty.enable('undo', history.length > 0);
    box.append(el('div', { className: 'card' }, el('p', { textContent: 'Nichts offen.' }), empty.el));
    clearPane(); return;
  }
  const d = cleanSpaceData(view.item.data), errors = el('p', { id: 'cand-errors', role: 'status' }), links = el('p', { id: 'cand-links' });
  const rows = candidateRows(d);
  view.rows = Object.fromEntries(rows.map(r => [r.key, r]));
  const input = key => view.rows[key].tr.querySelector('.inp :is(input, textarea)');
  const hint = el('p', { className: 'hint' }), neighbours = el('p', { className: 'hint' });
  // Der Pin ist die Eingabe zu Breite/Länge: eigene Zeile direkt darunter, sonst gleicher Aufbau
  const map = rowShell('pin', 'Pin'), mapBox = el('div', { id: 'cand-map' });
  const fromAddress = el('button', { type: 'button', textContent: 'Pin aus Adresse' });
  map.tr.dataset.proposal = '0';
  map.inp.append(el('small', { className: 'row-hint', textContent: 'ziehen, klicken oder ' }, fromAddress), mapBox);
  const trs = rows.map(r => r.tr);
  trs.splice(rows.findIndex(r => r.key === 'long') + 1, 0, map.tr);
  const form = el('form', { id: 'cand' }, el('table', { className: 'sp-rows' }, ...columns(trs)), el('button', { type: 'submit', hidden: true }));
  const check = () => {
    movePin();
    const v = values();
    errors.textContent = newSpaceErrors(v, ctx.locations()).join(' · ');
    const near = newSpaceNeighbours(v, ctx.locations());
    neighbours.textContent = near.length ? `Schon an dieser Adresse: ${near.join(', ')} — nur übernehmen, wenn es ein anderer Space ist.` : '';
    const inPane = (url, text, title) => (/^https?:\/\//.test(url) ? pageLink(text, url, title, 'pane-link ext-open') : '');
    links.replaceChildren(inPane(v.website, 'Website', 'Webseite'), ' ', inPane(v.events, 'Kalender', 'Kalender'), ' ', webLink(v.spaceapi, 'SpaceAPI'), ' ', webLink(v.osm, 'OpenStreetMap'), ' ',
      webLink(`https://www.openstreetmap.org/?mlat=${v.lat}&mlon=${v.long}#map=18/${v.lat}/${v.long}`, 'Pin'), ' ', webLink(view.item.url, `#${view.item.number}`));
  };
  const movePin = candidateMap(mapBox, input('lat'), input('long'), () => check());
  fromAddress.addEventListener('click', async () => {
    const v = values(), position = await coordsOfAddress([`${v.street} ${v.number}`, `${v.plz} ${v.city}`, v.country].join(', '));
    if (!mapBox.isConnected) return;
    if (!position) { ctx.toast('Adresse nicht gefunden', 'warn'); return; }
    position.forEach((n, i) => view.rows[i ? 'long' : 'lat'].set(String(n)));
    check();
  });
  form.addEventListener('input', check);
  form.addEventListener('change', check);
  const showSite = url => { if (!paneEnabled()) return; if (/^https?:\/\/\S+$/.test(url)) loadPane(url, 'Webseite'); else clearPane('Keine Website eingetragen'); };
  view.rows.website.tr.addEventListener('change', () => { showSite(values().website); check(); });
  form.addEventListener('submit', e => { e.preventDefault(); decide('ok'); });
  const bar = actionBar(HANDLERS);
  bar.enable('later', list.length > 1); bar.enable('undo', history.length > 0);
  const free = freeText({ rowEl: key => view.rows[key]?.tr, id: view.item.number, website: d.website, gh: ctx.gh, toast: ctx.toast });
  box.append(el('div', { className: 'card' }, links, form, hint, neighbours, errors, free, bar.el));
  showSite(d.website);
  check();
  complete(view.item, hint, check);
}

/** Leere Felder der Anschrift aus den Koordinaten ergänzen (Eingetipptes bleibt) */
async function complete(item, hint, check) {
  const d = cleanSpaceData(item.data);
  if ((d.city && d.street && d.number && d.plz) || Number.isNaN(d.lat) || Number.isNaN(d.long)) return;
  if (!found.has(item.number)) {
    found.set(item.number, fetch(`https://photon.komoot.io/reverse?${new URLSearchParams({ lat: String(d.lat), lon: String(d.long), lang: 'de' })}`)
      .then(res => (res.ok ? res.json() : {})).then(json => addressFromPhoton(json.features?.[0]?.properties)).catch(() => ({})));
  }
  const address = await found.get(item.number);
  if (view.item !== item) return;   // schon beim nächsten
  // Hausnummer nur zur selben Straße: die Umkehrsuche trifft auch mal das Nachbarhaus
  if (view.rows.street.value() && address.street !== view.rows.street.value()) delete address.number;
  const filled = Object.entries(address).filter(([key]) => view.rows[key] && !view.rows[key].value());
  for (const [key, value] of filled) view.rows[key].set(value);
  if (filled.length) hint.textContent = `Aus den Koordinaten ergänzt: ${filled.map(([key]) => BASE.find(f => f[0] === key)[2]).join(', ')} — bitte kurz prüfen.`;
  check();
}

const HANDLERS = { ok: () => decide('ok'), later: () => decide('later'), reject: () => decide('reject'), undo };

/** Letzte Entscheidung zurücknehmen: „ok“-Label entfernen und den Text zurücksetzen bzw. das Issue wieder öffnen */
async function undo() {
  const { ctx } = view;
  if (view.busy || !history.length) return;
  view.busy = true;
  const last = history.pop(), path = `/repos/${REPO}/issues/${last.number}`;
  try {
    if (last.kind === 'ok') {
      if ((await ctx.gh(path)).state === 'closed') { ctx.toast(`#${last.number} wurde schon übernommen`, 'warn'); await swap(show); return; }
      await ctx.gh(`${path}/labels/${OK_LABEL}`, { method: 'DELETE' });
      await ctx.gh(path, { method: 'PATCH', body: { body: last.body } });
    } else await ctx.gh(path, { method: 'PATCH', body: { state: 'open' } });
    Object.assign(last.issue, { title: last.title, body: last.body, labels: last.labels });
    decided.delete(last.number);
    ctx.audit(last.number, 'undo');
    if (last.kind === 'ok') ctx.undone();
    await swap(show);
  } catch (err) { history.push(last); ctx.toast(`Rückgängig fehlgeschlagen: ${err.message}`, 'no'); }
  finally { view.busy = false; }
}

async function decide(kind) {
  const { ctx, item } = view;
  if (view.busy || !item) return;
  if (kind === 'later') {
    view.busy = true;
    later.delete(item.number); later.add(item.number);
    await swap(show);
    view.busy = false;
    return;
  }
  const data = values(), errors = kind === 'ok' ? newSpaceErrors(data, ctx.locations()) : [];
  if (errors.length) { ctx.toast(errors[0], 'warn'); return; }
  const issue = ctx.items()?.find(i => i.number === item.number) || { labels: [] }, path = `/repos/${REPO}/issues/${item.number}`;
  view.busy = true;
  const before = { number: item.number, kind, issue, title: issue.title, body: issue.body, labels: issue.labels };
  try {
    if (kind === 'ok') {
      const body = newSpaceBody(data);
      await ctx.gh(path, { method: 'PATCH', body: { body } });
      await ctx.gh(`${path}/labels`, { method: 'POST', body: { labels: [OK_LABEL] } });
      Object.assign(issue, { body, labels: [...issue.labels, { name: OK_LABEL }] });
    } else {
      await ctx.gh(path, { method: 'PATCH', body: { state: 'closed', state_reason: 'not_planned' } });
      issue.title = '';   // fällt damit aus der Liste, bis sie neu geladen wird
    }
    decided.set(item.number, Date.now());
    history.push(before);
    ctx.audit(item.number, kind);
    ctx.toast(`${data.name}: ${kind === 'ok' ? 'freigegeben' : 'verworfen'}`, 'ok', { withUndo: true, onUndo: undo });
    ctx.decided(kind === 'ok');
    await swap(show);
  } catch (err) { ctx.toast(`Fehler: ${err.message}`, 'no'); }
  finally { view.busy = false; }
}

document.addEventListener('keydown', e => {
  if (!view || !view.ctx.items() || view.box.hidden) return;
  const action = actionForKey(e);
  if (!action || (!view.item && action !== 'undo')) return;
  e.preventDefault();
  HANDLERS[action]();
});
