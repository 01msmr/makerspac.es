// admin/spaces.js — Reiter „Spaces“ der Review-Seite: ein Space = eine Karte mit allen Eigenschaften (adr/009).
// Läuft IM Admin (admin.js: Login/Token, Daten, Toasts, Übernehmen). Schreibt NUR Issues (Label/Body/Status/neu anlegen);
// Daten schreibt ausschließlich der Apply-Workflow (adr/006).
import { withScheme } from '../js/shared/submission-check.js';
import { TIMES } from '../js/shared/space-fields.js';
import { WEEKDAY_CHOICES } from './admin-lib.js';
import { actionBar, actionForKey } from './actions.js';
import { externalRows } from './external.js';
import { externalUpdate } from './admin-lib.js';
import { applyEnrichment } from '../js/data/enrichment-merge.js';
import { swap } from './swap.js';
import { paneEnabled, loadPane, clearPane, movePane, initPane } from './pane.js';
import { REPO, formatEditDate, detectFromText, looksLikeUrl, parseScanComment, problemReason, liveCompareRows, evidenceByType, weakEvidence, sourceLinks } from './admin-lib.js';
import { WORKSHOP_TYPES } from '../js/data/workshop-types.js';
import {
  FIELDS, currentValue, proposalValue, displayValue, isEmptyValue, sameValue, isImportantEmpty, fillRates,
  groupBySpace, buildQueue, planDecision, lockedSpaces, spaceLock, analyzeFreeText, spaceLabel, findSpaceId,
} from './spaces-lib.js';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privater Modus */ } },
};

/** Vom Admin übergeben: { gh, toast, me: () => ({login, role, canApply})|null, audit(nr, typ), data: () => ({ locations: Map, enrichment }), bumpOk(delta), onChange } */
let ctx = null;
const gh = (...a) => ctx.gh(...a);
const toast = (...a) => ctx.toast(...a);
const me = () => ctx.me?.() ?? null;
const audit = (n, type) => ctx.audit?.(n, type);

const state = {
  rates: {}, bodies: {}, groups: new Map(), queue: [], current: null,
  mode: store.get('spaces-mode', 'all'), later: store.get('spaces-later', []),
  undo: [], busy: false, active: false, loaded: false, claimed: null, pinned: null,   // pinned = über die Suche geöffneter Space (auch ohne Vorschlag)
  rows: new Map(), decidedExtern: new Set(),
};
Object.defineProperties(state, {
  locations: { get: () => ctx.data().locations },
  enrichment: { get: () => ctx.data().enrichment },
});

async function listIssues(label) {
  const all = [];
  for (let page = 1; page <= 5; page++) {
    const batch = await gh(`/repos/${REPO}/issues?${label ? `labels=${label}&` : ''}state=open&per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}
const msg = text => { $('sp-msg').textContent = text || ''; };

// ─── In Bearbeitung (Zuweisung) ───────────────────────────────────────────
// Wer einen Space öffnet, wird den offenen Vorschlägen als Bearbeiter zugewiesen; andere Prüfer sehen „in Bearbeitung von @x“
// und der Space rutscht in ihrer Warteschlange nach hinten. Verfällt nach 30 min ohne Änderung (Tab zu), siehe admin-lib lockOf.
function claim(id) {
  const m = me();
  if (!m || state.claimed?.id === id) return;
  const g = state.groups.get(id);
  if (!g || spaceLock(g, m.login)) return;   // andere bearbeiten ihn bereits → nicht mitzeichnen
  const numbers = Object.values(g.proposals).filter(p => !(p.assignees || []).includes(m.login)).map(p => p.number);
  state.claimed = { id, numbers };
  for (const n of numbers) gh(`/repos/${REPO}/issues/${n}/assignees`, { method: 'POST', body: { assignees: [m.login] } }).catch(() => { /* nur Zusatz */ });
}
function release() {
  const c = state.claimed, m = me();
  state.claimed = null;
  if (!c || !m) return;
  for (const n of c.numbers) gh(`/repos/${REPO}/issues/${n}/assignees`, { method: 'DELETE', body: { assignees: [m.login] } }).catch(() => { /* nur Zusatz */ });
}

/** Eine Einsendung von außen ist entschieden: Bleibt beim Space nichts offen, geht es zum nächsten (nie festhalten) */
const finishExtern = id => async (done, kind) => {
  state.decidedExtern.add(done.number);
  const name = state.locations.get(id)?.name;
  state.undo.push({ spaceId: id, name, extern: done, records: [{ type: kind, number: done.number }] });
  if (state.undo.length > 12) state.undo.shift();
  const g = state.groups.get(id);
  g.extern = g.extern.filter(i => i.number !== done.number);
  const next = g.extern.length || Object.keys(g.proposals).length ? id : state.queue[state.queue.indexOf(id) + 1];
  state.pinned = null;
  if (kind === 'reject') toast(`${name}: Einsendung #${done.number} verworfen`, 'ok', { withUndo: true, onUndo: undo });
  await swap(() => { rebuild(next); ctx.onChange?.(); show(); });
};

// ─── Entscheider-Leiste: was gerade nicht geht, ist grau ─────────────────
let bar = null;
/** Übernommenes von außen läuft schon im Workflow und lässt sich nicht zurücknehmen */
const canUndo = () => { const top = state.undo.at(-1); return !!top && !(top.extern && top.records[0].type === 'ok'); };
function syncBar() {
  if (!bar) return;
  const g = state.groups.get(state.current), open = !!g && (Object.keys(g.proposals).length > 0 || !!g.extern?.length);
  bar.enable('later', open); bar.enable('reject', open); bar.enable('undo', canUndo());
}

// ─── Laden ───────────────────────────────────────────────────────────────
async function loadIssues() {
  const [upd, wsd, wkd] = await Promise.all([listIssues('data-update'), listIssues('workshop-data'), listIssues('weekly-data')]);
  const byKind = { workshops: wsd, calendar: upd, spaceapi: upd, weekly: wkd, disabled: upd };
  state.bodies = {};
  for (const i of [...upd, ...wsd, ...wkd]) state.bodies[i.number] = i.body || '';
  state.groups = groupBySpace(byKind);
  // Änderungen von außen (ohne Label, daher unter allen offenen Issues) stehen beim betroffenen Space, ganz vorn
  for (const issue of await listIssues('')) {
    const id = externalUpdate(issue);
    // GitHubs Liste hinkt manchmal nach: eben Entschiedenes nicht wieder anzeigen
    if (id == null || !state.locations.has(id) || (state.decidedExtern.has(issue.number) && !issue.labels?.some(l => l.name === 'problem'))) continue;
    const g = state.groups.get(id) ?? { spaceId: id, proposals: {} };
    (g.extern ??= []).push(issue);
    state.groups.set(id, g);
  }
}

function rebuild(keepId = state.current) {
  state.queue = buildQueue(state.groups, state.later, state.mode, lockedSpaces(state.groups, me()?.login));
  if (state.pinned != null && !state.queue.includes(state.pinned)) state.queue.unshift(state.pinned);
  state.current = state.queue.includes(keepId) ? keepId : (state.queue[0] ?? null);
}

/** Issues neu laden (Daten: locations/enrichment kommen vom Admin) und anzeigen */
async function reload({ quiet = false, rerender = true } = {}) {
  if (state.busy) return;
  state.busy = true;
  try {
    state.rates = fillRates([...state.locations.values()], state.enrichment);
    await loadIssues();
    fillFinder();
    state.loaded = true;
    rebuild();
  } catch (err) { toast(`Spaces laden fehlgeschlagen: ${err.message}`, 'no'); }
  finally { state.busy = false; }
  if (state.active && rerender) show();
  if (!quiet) ctx.onChange?.();
}

// ─── Bearbeiten-Auswahl (Radio) ──────────────────────────────────────────
/** Kurzwörter der Auswahlzeile, damit sie in eine Zeile passt (der volle Name steht im Tooltip) */
const MODE_SHORT = { all: 'all', workshops: 'shops', calendar: 'cal', spaceapi: 'API', weekly: 'meet', init: 'init' };

function buildModeBar() {
  const bar = $('sp-mode');
  bar.querySelectorAll('label').forEach(l => l.remove());
  [{ key: 'all', label: 'Alles' }, ...FIELDS.filter(f => !f.noMode)].forEach(f => {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'sp-mode', value: f.key, checked: state.mode === f.key });
    input.addEventListener('change', () => setMode(f.key));
    label.append(input, ` ${MODE_SHORT[f.key] ?? f.label}`);
    label.title = `${f.label} — Pfeiltasten ← →`;
    bar.append(label);
  });
  bar.hidden = false;
}
/** ← / →: Alles ⇄ Workshops ⇄ Kalender ⇄ SpaceAPI ⇄ Wöchentliches Treffen ⇄ Gründung — ohne Umbruch (an den Enden passiert nichts) */
function stepMode(step) {
  const keys = ['all', ...FIELDS.filter(f => !f.noMode).map(f => f.key)];
  const next = keys.indexOf(state.mode) + step;
  if (next >= 0 && next < keys.length) setMode(keys[next]);
}
function setMode(mode) {
  state.mode = mode; store.set('spaces-mode', mode);
  const r = document.querySelector(`#sp-mode input[value="${mode}"]`); if (r) r.checked = true;
  rebuild(); show();
}

// ─── Space öffnen (auch ohne offenen Vorschlag) ──────────────────────────
function fillFinder() {
  $('sp-find-list').replaceChildren(...[...state.locations.values()].filter(l => l.name !== 'TEMPLATE').map(l => Object.assign(document.createElement('option'), { value: spaceLabel(l) })));
}
export function openSpace(text) {
  if (!text.trim() || state.busy || !state.loaded) return;
  const id = findSpaceId(text, [...state.locations.values()]);
  if (id == null) { toast('Kein eindeutiger Space — Name aus der Liste wählen oder ID eingeben', 'warn'); return; }
  $('sp-find').value = ''; $('sp-find').blur();
  state.pinned = id; state.mode = 'all'; store.set('spaces-mode', 'all'); buildModeBar();
  rebuild(id); show();
}

// ─── Anzeige ─────────────────────────────────────────────────────────────
const svgGlobe = () => {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18' }]]) {
    const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); s.append(e);
  }
  return s;
};
const isHttp = u => /^https?:\/\/\S+$/.test(u || '');

function spaceModel(id = state.current) {
  const loc = state.locations.get(id) ?? { ID: id, name: `ID ${id}` };
  const enr = state.enrichment[String(id)];
  const current = Object.fromEntries(FIELDS.map(f => [f.key, currentValue(f.key, loc, enr)]));
  const proposals = state.groups.get(id)?.proposals ?? {};
  const website = proposals.workshops?.website || proposals.calendar?.website || proposals.weekly?.website || loc.link?.url || '';
  return { id, loc, name: loc.name, website, proposals, current };
}

/** Link, der im Seitenfenster öffnet (ohne Seitenfenster: neuer Tab) */
function pageLink(content, url, title, className, guess = false) {
  const a = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener noreferrer', title: `${title}${guess ? ' (vermutet)' : ''}: ${url} — im Seitenfenster öffnen`, className });
  a.addEventListener('click', e => { if (paneEnabled()) { e.preventDefault(); loadPane(url, title); } });
  a.append(content);
  return a;
}

function renderSources(sp) {
  const box = $('sp-sources'); box.replaceChildren();
  const add = (content, url, title, guess, short) => {
    if (!isHttp(url)) return;
    const a = pageLink(content, url, title, `src${guess ? ' guess' : ''}`, guess);
    if (short) a.append(Object.assign(document.createElement('span'), { textContent: short }));
    box.append(a);
  };
  add(svgGlobe(), sp.loc.link?.url, 'Website', false, 'Web');
  const cal = document.createElement('i'); cal.className = 'fas fa-calendar-day';
  add(cal, sp.current.calendar || sp.proposals.calendar?.events, 'Kalender', !sp.current.calendar, 'Cal');
  add('W', sp.proposals.weekly?.website, 'Wöchentliches Treffen (Quelle)', true);
  const door = document.createElement('i'); door.className = 'fas fa-door-open';
  add(door, sp.current.spaceapi || sp.proposals.spaceapi?.endpoint, 'SpaceAPI', !sp.current.spaceapi, 'API');
}

// ─── Belege & Prüfhinweise (je Eigenschaft, unter deren Zeile) ───────────
// Zeigt, WARUM ein Wert vorgeschlagen wurde (Fundstellen), warum ein Vorschlag zuvor nicht übernommen wurde (Bot-Kommentar)
// und den Live-Vergleich des SpaceAPI-Endpoints mit unseren Daten. Nur textContent; async-Teile prüfen, ob der Space noch aktuell ist.
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const evBox = (title, ...kids) => { const d = el('details', { open: true }, el('summary', { textContent: title })); d.append(...kids); return d; };

/** Einheitliche Begriffe für „heutiger Stand“ und „neuer Wert“ in allen Zeilen */
const NOW = 'Bisher', PROPOSED = 'Neu';

/** Belege/Prüfhinweise EINER Eigenschaft (key) — erscheinen direkt unter deren Eingabe in der Tabelle. @returns {HTMLElement[]} */
function evidenceFor(key, sp) {
  const out = [], p = sp.proposals[key];
  if (!p) return out;
  const id = state.current, still = () => state.current === id;
  if (key === 'workshops' && (p.rows?.length || p.evidence)) {
    const kids = [], quotes = evidenceByType(p.evidence);
    if (p.rows.length) {
      // je Typ eine Zeile: Typ + Sicherheit · Stichwörter · Textstelle (nutzt die Breite statt eines Textblocks darunter)
      const t = el('table', { className: 'ev-table ev-ws' });
      for (const r of p.rows) {
        const tr = t.insertRow();
        tr.insertCell().append(el('strong', { textContent: r.type }), el('small', { textContent: r.confidence }));
        tr.insertCell().textContent = r.keywords;
        const why = weakEvidence(r, quotes[r.type]), cell = tr.insertCell();
        if (why) { tr.className = 'warn'; cell.append(el('strong', { className: 'ev-weak', textContent: `⚠ ${why} — bitte prüfen` })); }
        cell.append(quotes[r.type] ?? '');
        for (const { label, url } of sourceLinks(r.sources, sp.website)) cell.append(pageLink(`${label} ↗︎`, url, 'Fundstelle', 'ev-src'));
      }
      kids.push(t);
    }
    if (p.evidence && !(p.rows.length && Object.keys(quotes).length)) kids.push(el('blockquote', { textContent: p.evidence }));
    out.push(evBox('Fundstellen', ...kids));
  }
  if (key === 'weekly' || key === 'init') {
    const what = key === 'init' ? 'Gründung' : 'Weekly';
    const ev = (p.evidence ?? []).filter(e => e.what === what);
    if (ev.length) out.push(evBox('Fundstellen', ...ev.map(e => el('blockquote', { textContent: `${e.value} (${e.confidence}): „${e.source}“` }))));
  }
  if (key === 'calendar' && p.confidence) out.push(evBox('Confidence', el('p', { textContent: p.confidence })));
  if (p.problem) {
    const reason = el('span', { textContent: 'Grund wird geladen …' });
    out.push(el('div', { className: 'ev-problem' }, el('strong', { textContent: '⚠ Zuvor nicht übernommen' }), el('br'), reason));
    gh(`/repos/${REPO}/issues/${p.number}/comments?per_page=100`).then(cs => {
      if (still()) reason.textContent = problemReason(cs) || 'Kein Kommentar des Bots gefunden — siehe Issue auf GitHub.';
    }).catch(() => { if (still()) reason.textContent = 'Grund konnte nicht geladen werden.'; });
  }
  if (key === 'disabled' && p.reason) out.push(evBox('Grund', el('blockquote', { textContent: p.reason })));
  if (key === 'spaceapi' && p.endpoint) {
    // oben der Vorschlag selbst (alt → neu), darunter abgesetzt: was die neue Adresse meldet (unsere Einträge bleiben)
    const change = el('table', { className: 'ev-table ev-change' });
    for (const [cls, label, v] of [['old', NOW, sp.current.spaceapi || 'noch nichts eingetragen'], ['new', PROPOSED, p.endpoint]]) {
      const tr = change.insertRow(); tr.className = cls;
      for (const x of [label, v]) tr.insertCell().textContent = x;
    }
    const t = el('table', { className: 'ev-table' }), hint = el('p', { className: 'ev-hint', textContent: 'Neue Adresse wird geladen …' });
    const draw = data => {
      t.replaceChildren();
      const rows = liveCompareRows(sp.loc, undefined, data, p.endpoint);
      if (!rows.length) return;
      const head = t.insertRow(); head.className = 'ev-head';
      for (const v of ['', 'Bei uns eingetragen (bleibt unverändert)', 'Neue Adresse meldet']) head.insertCell().textContent = v;
      for (const r of rows) {
        const tr = t.insertRow(); if (r.warn) tr.className = 'warn';
        for (const v of [r.label, r.ours, r.proposed]) tr.insertCell().textContent = v;
      }
    };
    out.push(change, evBox('Gehört die neue Adresse zu diesem Space?', t, hint));
    fetch(p.endpoint, { signal: AbortSignal.timeout(8000) }).then(r => r.json()).then(data => {
      if (!still()) return;
      draw(data);
      hint.textContent = typeof data.space === 'string' ? '' : '⚠ Kein gültiges SpaceAPI-JSON (space fehlt)';
    }).catch(() => { if (still()) hint.textContent = '⚠ Die neue Adresse ließ sich im Browser nicht laden (CORS/Timeout/Fehler). Zum Prüfen das „Tür“-Symbol oben öffnen.'; });
  }
  return out;
}

// „kein weekly“ (wöchentliches Treffen entfernen) steht zuerst; „–“ = keine Info (nichts ändern) bleibt die Vorauswahl
const WEEKDAYS = [['none', 'kein weekly'], ['', '–'], ...WEEKDAY_CHOICES];
const dayName = d => WEEKDAYS.find(([v]) => v === d)?.[1] ?? '–';
function currentText(key, v) {
  if (key === 'workshops') return v.length ? v.join(', ') : '';
  if (key === 'weekly') return v.day !== '' && v.time ? `${dayName(v.day)} ${v.time}` : '';
  if (key === 'disabled') return v ? 'ja' : 'nein';
  return v;
}

function buildInputs(key, value) {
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
  } else {
    const input = Object.assign(document.createElement('input'), { type: 'text', value });
    input.inputMode = 'url'; input.autocomplete = 'off'; input.spellcheck = false;
    input.addEventListener('change', () => { input.value = withScheme(input.value); input.dispatchEvent(new Event('input', { bubbles: true })); });
    wrap.append(input);
  }
  return wrap;
}

/** „kein weekly“: Uhrzeit leeren und sperren (sonst folgt die Sperre der Bearbeiten-Auswahl) */
function syncWeeklyTime(tr) {
  const day = tr.querySelector('[data-f="day"]'), time = tr.querySelector('[data-f="time"]');
  if (!day || !time) return;
  if (day.value === 'none') { time.value = ''; time.disabled = true; } else time.disabled = tr.dataset.off === 'true';
}

function readValue(tr) {
  const key = tr.dataset.key;
  if (key === 'workshops') return [...tr.querySelectorAll('.ws-checks input')].filter(b => b.checked).map(b => b.value);
  if (key === 'weekly') return { day: tr.querySelector('[data-f="day"]').value, time: tr.querySelector('[data-f="time"]').value };
  if (key === 'init') return tr.querySelector('[data-f="init"]').value;
  if (key === 'disabled') return tr.querySelector('.off-check input').checked;
  return tr.querySelector('input[type="text"]').value.trim();
}
function writeValue(tr, v) {
  const key = tr.dataset.key;
  if (key === 'workshops') tr.querySelectorAll('.ws-checks input').forEach(b => { b.checked = v.includes(b.value); });
  else if (key === 'weekly') { tr.querySelector('[data-f="day"]').value = v.day; tr.querySelector('[data-f="time"]').value = v.time; }
  else if (key === 'init') tr.querySelector('[data-f="init"]').value = v;
  else if (key === 'disabled') tr.querySelector('.off-check input').checked = v;
  else tr.querySelector('input[type="text"]').value = v;
}

/** Eindeutige Optik: genau die Eingaben, die vom aktuellen Stand abweichen, bekommen einen grünen Rahmen (Wochentag/Uhrzeit einzeln) */
function markChanged(tr, sp) {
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
    mark(tr.querySelector('input[type="text"]'), v !== cur);
  }
}

/** Zeile aktualisieren: geändert? Häkchen-Text, gelbe Lücke */
function updateRow(tr, sp) {
  const key = tr.dataset.key, hasProposal = tr.dataset.proposal === '1';
  if (key === 'weekly') syncWeeklyTime(tr);
  const value = readValue(tr), cb = tr.querySelector('.inc input'), label = tr.querySelector('.inc label'), txt = label.querySelector('span');
  const base = hasProposal ? displayValue(key, sp.proposals[key]) : sp.current[key];
  const changed = !sameValue(key, value, base);
  // Handy: eine eingetragene Adresse bekommt die ganze Breite statt abgeschnitten neben dem Namen zu stehen
  tr.dataset.wide = String((key === 'calendar' || key === 'spaceapi') && !!value);
  tr.classList.toggle('differs', changed || (hasProposal && !sameValue(key, displayValue(key, sp.proposals[key]), sp.current[key])));
  markChanged(tr, sp);
  if (hasProposal) {
    const removing = key === 'weekly' && value.day === 'none';
    txt.textContent = !cb.checked ? 'verwerfen' : removing ? 'Weekly wird entfernt' : (key === 'workshops' && !value.length ? 'nichts über\u00ADnehmen' : 'über\u00ADnehmen');   // \u00AD = Trennstelle für die schmale linke Spalte
    label.classList.toggle('rej', !cb.checked || removing);
  } else if (key === 'disabled') {   // das Häkchen ist selbst die Eingabe → kein zweites „übernehmen“-Häkchen
    label.hidden = true; cb.checked = changed;
  } else {
    const diff = !sameValue(key, value, sp.current[key]);
    label.hidden = !diff;
    if (diff && !tr._wasDiff) cb.checked = true;   // neu angefangene Änderung: Häkchen automatisch an
    tr._wasDiff = diff;
    const removing = key === 'weekly' && value.day === 'none';
    txt.textContent = removing ? 'Weekly wird entfernt' : isEmptyValue(key, value) ? 'entfernen' : 'neu anlegen';
    label.classList.toggle('rej', removing);
    tr.classList.toggle('gap', !diff && isImportantEmpty(key, value, state.rates));
  }
}

/** Vorauswahl ohne schwach belegte Workshop-Typen (bereits eingetragene bleiben) */
function withoutWeak(key, value, sp) {
  if (key !== 'workshops') return value;
  const p = sp.proposals.workshops, quotes = evidenceByType(p.evidence);
  const weak = new Set((p.rows ?? []).filter(r => weakEvidence(r, quotes[r.type])).map(r => r.type));
  return value.filter(t => !weak.has(t) || sp.current.workshops.includes(t));
}

function buildRow(f, sp, restore) {
  const tr = document.createElement('tr');
  tr.dataset.key = f.key;
  const p = sp.proposals[f.key];
  tr.dataset.proposal = p ? '1' : '0';
  tr.dataset.number = p ? String(p.number) : '';
  const th = Object.assign(document.createElement('th'), { textContent: f.label.replace('Wöchentliches', 'Wöchent\u00ADliches') });
  const cur = document.createElement('td'); cur.className = 'cur';
  const ct = currentText(f.key, sp.current[f.key]);
  if (ct) cur.textContent = ct; else cur.append(Object.assign(document.createElement('span'), { className: 'none', textContent: '–' }));
  const inp = document.createElement('td'); inp.className = 'inp';
  const initial = restore?.[f.key]?.value ?? (p ? withoutWeak(f.key, displayValue(f.key, p), sp) : sp.current[f.key]);
  const inputs = buildInputs(f.key, initial);
  if (p) {
    const hint = document.createElement('small'); hint.className = 'row-hint';
    const a = Object.assign(document.createElement('a'), { href: p.url, target: '_blank', rel: 'noopener noreferrer', textContent: `#${p.number} ↗︎` });
    hint.append(el('strong', { textContent: PROPOSED }), ' · Vorschlag ', a, p.confidence ? ` · ${p.confidence}` : '');
    inp.append(hint);   // Überschrift über dem neuen Wert; links steht „Bisher“
    cur.prepend(el('small', { className: 'cur-label', textContent: NOW }));
  }
  inp.append(inputs);
  inp.append(...evidenceFor(f.key, sp));   // Belege direkt unter dem jeweiligen Vorschlag
  const inc = document.createElement('td'); inc.className = 'inc';
  const label = document.createElement('label');
  const cb = Object.assign(document.createElement('input'), { type: 'checkbox', checked: restore?.[f.key] ? restore[f.key].include : !!p });
  label.append(cb, Object.assign(document.createElement('span'), { textContent: '' }));
  inc.append(label);
  tr.append(th, cur, inp, inc);
  const off = state.mode !== 'all' && state.mode !== f.key;
  tr.dataset.off = String(off);
  tr.querySelectorAll('input, select, textarea, button').forEach(el => { el.disabled = off; });
  if (f.key === 'weekly') syncWeeklyTime(tr);
  tr.addEventListener('input', () => updateRow(tr, sp));
  tr.addEventListener('change', () => updateRow(tr, sp));
  if (!p) { tr._wasDiff = restore?.[f.key] ? true : false; label.hidden = true; }
  updateRow(tr, sp);
  return tr;
}

function show(restore = null) {
  const id = state.current;
  syncBar();
  const pos = state.queue.indexOf(id);
  $('counter').textContent = id == null ? '' : `${pos + 1} /${state.queue.length}`;
  if (id == null) {
    $('sp-card').hidden = true; $('sp-title').hidden = true; $('sp-done').hidden = false;
    $('sp-done').textContent = state.mode === 'all' ? 'Alles geprüft — keine offenen Vorschläge.' : `Keine offenen Vorschläge für „${FIELDS.find(f => f.key === state.mode)?.label}“.`;
    return;
  }
  $('sp-done').hidden = true; $('sp-card').hidden = false; $('sp-title').hidden = false;
  if (state.claimed && state.claimed.id !== id) release();
  const sp = spaceModel(id);
  const a = $('sp-link'); a.textContent = `#${id} ${sp.name}${sp.current.disabled ? ' (deaktiviert)' : ''}`;
  if (isHttp(sp.website)) a.href = sp.website; else a.removeAttribute('href');
  const l = sp.loc;
  $('sp-meta').textContent = [l.loc?.city, l.loc?.country, `Stand ${formatEditDate(l.dates?.['space.edited.latest'])}`].filter(Boolean).join(' · ');
  renderSources(sp);
  if (paneEnabled() && isHttp(sp.website)) loadPane(sp.website, 'Webseite');   // Standard: Webseite des Space im Seitenfenster
  // Zeilen beim Aufbau MERKEN (statt später per DOM-Abfrage suchen): immun gegen verschachtelte <tr> (Beleg-Tabellen) u. Ä.
  const trs = FIELDS.map(f => buildRow(f, sp, restore));
  state.rows = new Map(FIELDS.map((f, i) => [f.key, { tr: trs[i], number: sp.proposals[f.key]?.number ?? null }]));
  const outside = (state.groups.get(id)?.extern ?? []).flatMap(item => externalRows(item, applyEnrichment(state.locations.get(id), state.enrichment[String(id)]), {
    gh, audit, later, undo, canUndo: canUndo(),
    toast: (text, tone) => { if (tone !== 'no') toast(text, tone); },   // Verworfenes meldet finishExtern selbst, mit „Rückgängig“
    done: finishExtern(id),
  }));
  $('sp-rows').replaceChildren(...outside, ...trs);
  $('sp-card').classList.toggle('has-extern', outside.length > 0);
  // Ohne eigene Vorschläge gilt die Leiste unten der Einsendung – dann keine zweite darüber
  $('sp-card').classList.toggle('only-extern', outside.length > 0 && !Object.keys(sp.proposals).length);
  syncBar();
  $('sp-free').replaceChildren(buildFreeText(sp));
  // Am Handy stehen die Angaben vor dem Freitext (sie sind der Anlass), sonst darüber
  $('sp-rows')[window.matchMedia('(max-width: 767px)').matches ? 'after' : 'before']($('sp-free'));
  msg('');
  const lock = spaceLock(state.groups.get(id), me()?.login);
  if (lock) msg(`⚠ @${lock.by} bearbeitet diesen Space gerade (seit ${lock.minutes} min) — abstimmen oder „später“ nehmen.`);
  else claim(id);
  window.scrollTo?.(0, 0);
}

// ─── Freitext (alle Eigenschaften) ───────────────────────────────────────
// Text/URLs einfügen → beim Verlassen des Feldes ausgewertet: Workshops angehakt, Wöchentliches Treffen (30-min-Raster) + Gründung gesetzt, Kalender-/SpaceAPI-URL
// erkannt (spaces-lib analyzeFreeText). Eine einzelne Website-URL löst per Server-Scan die Workshop-Erkennung aus (braucht ein
// Workshop-Issue zum Kommentieren). Die Zwischenablage wird nur über den Knopf „Einfügen“ gelesen.
const SCAN_POLL_MS = 5000, SCAN_MAX_POLLS = 36;   // ≈ 3 min
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Auswertungsfeld: Text + je erkanntem Element EINE eigene Zeile (Name: Wert bzw. Pillen), mit vertikalem Abstand. lines: {label, text?, chips?}[] */
function setIndicator(box, stateName, text, lines = []) {
  box.dataset.state = stateName;
  box.replaceChildren(text);
  for (const l of lines) {
    const row = Object.assign(document.createElement('div'), { className: 'det-line' });
    row.append(Object.assign(document.createElement('strong'), { textContent: `${l.label}: ` }));
    if (l.text) row.append(l.text);
    for (const c of l.chips ?? []) row.append(Object.assign(document.createElement('span'), { className: 'chip', textContent: c }));
    box.append(row);
  }
}
const rowEl = key => state.rows.get(key)?.tr;
const rowOn = tr => !!tr && tr.dataset.off !== 'true';
/** Zeile neu bewerten (geändert? Häkchen-Text, Auto-Häkchen) */
const touch = tr => tr.dispatchEvent(new Event('change'));

function checkTypes(types) {
  const tr = rowEl('workshops');
  if (!rowOn(tr)) return false;
  let any = false;
  for (const box of tr.querySelectorAll('.ws-checks input')) if (types.includes(box.value) && !box.checked) { box.checked = true; any = true; }
  if (any) touch(tr);
  return types.length > 0;
}

/** Erkanntes in die Zeilen schreiben. onlyEmpty: nur leere Felder (Zwischenablage-Automatik), sonst überschreiben (bewusstes Einfügen/Tippen). */
/** Erkanntes in die Zeilen schreiben. @returns {{label:string,text?:string,chips?:string[]}[]} je gesetzter Eigenschaft eine Zeile für das Auswertungsfeld */
function applyAnalysis(a, { onlyEmpty = false } = {}) {
  const rows = [];
  if (a.workshops.length && checkTypes(a.workshops)) rows.push({ label: 'Workshops übernommen', chips: a.workshops });   // jeder erkannte Workshop als eigene Pille
  const wk = rowEl('weekly');
  if (rowOn(wk) && a.weekly) {
    const day = wk.querySelector('[data-f="day"]'), time = wk.querySelector('[data-f="time"]');
    if (!(onlyEmpty && (day.value || time.value))) { day.value = a.weekly.day; time.value = a.weekly.time; rows.push({ label: 'Wöchentliches Treffen', chips: [`${dayName(a.weekly.day)} ${a.weekly.time}${a.weekly.confidence === 'medium' ? ' (unsicher)' : ''}`] }); touch(wk); }
  }
  const ini = rowEl('init');
  if (rowOn(ini) && a.init) {
    const init = ini.querySelector('[data-f="init"]');
    if (!(onlyEmpty && init.value)) { init.value = a.init.value; rows.push({ label: 'Vereinsgründung', chips: [`${a.init.value}${a.init.confidence === 'medium' ? ' (unsicher)' : ''}`] }); touch(ini); }
  }
  for (const [key, label] of [['calendar', 'Kalender'], ['spaceapi', 'SpaceAPI']]) {
    const tr = rowEl(key), url = a[key];
    if (!url || !rowOn(tr)) continue;
    const input = tr.querySelector('input[type="text"]');
    if (onlyEmpty && input.value.trim()) continue;
    input.value = url; touch(tr); rows.push({ label, chips: [url] });
  }
  return rows;
}

function buildFreeText(sp) {
  const wrap = document.createElement('div'); wrap.className = 'ws-free';
  const label = document.createElement('label'); label.textContent = 'Freitext — Text einfügen; Workshops, wöchentliches Treffen, Vereinsgründung, Kalender, SpaceAPI werden erkannt';
  const area = document.createElement('textarea');
  area.rows = 3; area.spellcheck = false; area.placeholder = 'Text zum Auswerten einfügen'; area.id = `ws-free-${sp.id}`; label.htmlFor = area.id;
  const paste = document.createElement('button'); paste.type = 'button'; paste.textContent = 'Einfügen'; paste.className = 'paste-btn';
  paste.title = 'Zwischenablage ins Feld einfügen und auswerten';
  const grid = document.createElement('div'); grid.className = 'free-grid'; grid.append(area);
  const detected = document.createElement('p'); detected.className = 'ws-detected'; detected.dataset.state = 'idle'; detected.setAttribute('role', 'status');
  const btns = document.createElement('div'); btns.className = 'free-btns';
  const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'Website auslesen (Server)';
  const target = document.createElement('small'); target.className = 'scan-target';
  const issue = sp.proposals.workshops?.number;
  if (!issue) btn.title = 'Der Server-Scan kommentiert ein Workshop-Issue — für diesen Space gibt es keins (Text einfügen geht trotzdem).';
  btns.append(paste, btn); grid.append(btns);
  const hint = document.createElement('small'); hint.className = 'free-hint'; hint.textContent = 'Wird beim Verlassen des Feldes ausgewertet.';
  const foot = document.createElement('div'); foot.className = 'free-foot'; foot.append(hint, target);
  wrap.append(label, grid, foot, detected);

  const scanUrl = () => { const v = area.value.trim(); return looksLikeUrl(v) ? v : sp.website; };
  const refreshTarget = () => {
    const v = area.value.trim(), url = scanUrl();
    target.textContent = url ? `Scan-Ziel: ${url}${v && !looksLikeUrl(v) ? ' — der eingefügte Text wird dafür nicht verwendet (er wird direkt ausgewertet)' : ''}` : 'Kein Scan-Ziel: keine Website bekannt — URL einfügen.';
    btn.disabled = !issue || !url || !rowOn(rowEl('workshops'));
  };
  const evaluate = (source = '', opts = {}) => {
    refreshTarget();
    const v = area.value;
    if (!v.trim()) { setIndicator(detected, 'idle', ''); return; }
    const a = analyzeFreeText(v);
    const setRows = applyAnalysis(a, opts);
    const notes = a.notes.length ? ` · ${a.notes.join(' · ')}` : '';
    if (setRows.length) { setIndicator(detected, 'ok', `✓ Text${source} ausgewertet (${v.length} Zeichen) — erkannt und eingetragen:${notes}`, setRows); return; }
    if (looksLikeUrl(v.trim())) { setIndicator(detected, 'info', `URL erkannt${source} (kein Kalender/SpaceAPI) — mit „Website auslesen (Server)“ die Workshops serverseitig auslesen.`); return; }
    setIndicator(detected, 'none', `✓ Text${source} ausgewertet (${v.length} Zeichen) — nichts erkannt${notes}`);
  };
  // Der Inhalt wird erst beim VERLASSEN des Feldes ausgewertet (nie beim Tippen/Einfügen, nie automatisch aus der Zwischenablage).
  area.addEventListener('blur', () => evaluate());
  queueMicrotask(refreshTarget);

  // „Einfügen“: liest die Zwischenablage ausdrücklich per Klick, setzt den Text ins Feld und wertet ihn sofort aus
  paste.addEventListener('click', async () => {
    try {
      const t = (await navigator.clipboard.readText()).trim();
      if (!t) { setIndicator(detected, 'none', 'Die Zwischenablage ist leer.'); return; }
      area.value = area.value.trim() ? `${area.value.trimEnd()}\n${t}` : t;
      evaluate(' aus Zwischenablage');
    } catch { setIndicator(detected, 'error', 'Zwischenablage nicht lesbar (Berechtigung?) — Text im Feld mit Strg/Cmd+V einfügen und das Feld verlassen.'); }
  });

  btn.addEventListener('click', async () => {
    const url = scanUrl();
    if (!url || !issue) return;
    const scanId = [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(16).padStart(2, '0')).join('');
    btn.disabled = true; btn.textContent = 'Scan läuft …';
    const t0 = Date.now(), forSpace = sp.id;
    const timer = setInterval(() => setIndicator(detected, 'working', `⏳ Scan läuft für ${url} … ${Math.round((Date.now() - t0) / 1000)} s (meist 30–60 s)`), 1000);
    const alive = () => state.current === forSpace;
    try {
      await gh(`/repos/${REPO}/actions/workflows/scan-workshop-url.yml/dispatches`, { method: 'POST', body: { ref: 'main', inputs: { url, issue: String(issue), scan_id: scanId } } });
      for (let i = 0; i < SCAN_MAX_POLLS; i++) {
        await sleep(SCAN_POLL_MS);
        if (!alive()) return;
        const comments = await gh(`/repos/${REPO}/issues/${issue}/comments?per_page=100`);
        for (const c of comments) {
          const r = parseScanComment(c.body || '', scanId);
          if (!r) continue;
          gh(`/repos/${REPO}/issues/comments/${c.id}`, { method: 'DELETE' }).catch(() => { /* Kommentar bleibt, harmlos */ });
          if (r.error) { setIndicator(detected, 'error', `✗ Scan fehlgeschlagen: ${r.error}`); toast(`Scan fehlgeschlagen: ${r.error}`, 'no'); return; }
          checkTypes(r.types);
          toast(r.types.length ? `Scan: ${r.types.join(', ')} erkannt` : 'Scan: nichts erkannt', r.types.length ? 'ok' : 'warn');
          setIndicator(detected, r.types.length ? 'ok' : 'none', r.types.length ? `✓ Scan fertig (${r.pages} Seite(n), ${Math.round((Date.now() - t0) / 1000)} s) — ${r.types.length} erkannt und angehakt (bitte prüfen):` : `✓ Scan fertig (${r.pages} Seite(n)) — nichts erkannt`, r.types);
          return;
        }
      }
      setIndicator(detected, 'error', '✗ Scan hat nicht rechtzeitig geantwortet — Run unter GitHub → Actions → „Scan Workshop URL“ prüfen.');
    } catch (err) {
      setIndicator(detected, 'error', `✗ Fehler: ${err.message}`);
    } finally {
      clearInterval(timer); btn.textContent = 'Website auslesen (Server)'; refreshTarget();
    }
  });
  return wrap;
}

// ─── Entscheiden ─────────────────────────────────────────────────────────
function readRows() {
  return [...state.rows].map(([key, { tr }]) => ({
    key, enabled: tr.dataset.off !== 'true',
    include: tr.querySelector('.inc input').checked && !(key !== 'disabled' && tr.dataset.proposal !== '1' && tr.querySelector('.inc label').hidden),
    value: readValue(tr),
  }));
}
const snapshot = () => Object.fromEntries(readRows().map(r => [r.key, { include: r.include, value: r.value }]));

async function execute(a) {
  const n = a.number;
  if (a.type === 'ok') {
    if (a.body) await gh(`/repos/${REPO}/issues/${n}`, { method: 'PATCH', body: { body: a.body } });
    await gh(`/repos/${REPO}/issues/${n}/labels`, { method: 'POST', body: { labels: ['ok'] } });
    audit(n, a.body ? 'adjust' : 'ok');
  } else if (a.type === 'reject') {
    await gh(`/repos/${REPO}/issues/${n}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'not_planned' } });
    audit(n, 'reject');
  } else {
    const res = await gh(`/repos/${REPO}/issues`, { method: 'POST', body: { title: a.title, body: a.body, labels: a.labels } });
    a.createdNumber = res.number;
    audit(res.number, 'create');
  }
}

async function decide(kind) {
  if (state.busy || state.current == null) return;
  const sp = spaceModel();
  // Nur eine Änderung von außen offen: die gewohnten Tasten und Knöpfe gelten ihr
  if (!Object.keys(sp.proposals).length) {
    const button = $('sp-rows').querySelector(`.extern-actions button[data-act="${kind === 'reject' ? 'reject' : 'ok'}"]`);
    if (button) { button.click(); return; }
  }
  const stale = [...state.rows].some(([key, r]) => r.number !== (sp.proposals[key]?.number ?? null));   // Vorschlags-Nummern beim Aufbau ↔ jetzt
  if (stale) { msg('Die Vorschläge zu diesem Space haben sich inzwischen geändert — bitte mit ↻ neu laden (Eingaben gehen dabei verloren).'); return; }
  let rows = readRows();
  if (kind === 'reject') rows = rows.map(r => ({ ...r, include: false }));
  const { actions, errors } = planDecision(sp, rows, state.bodies);
  if (errors.length) { msg(errors.join(' · ')); toast(errors[0], 'warn'); return; }
  if (!actions.length) { msg('Nichts zu entscheiden — „später“ nutzen oder die Bearbeiten-Auswahl ändern.'); return; }
  state.busy = true;
  const snap = snapshot(), done = [];
  try {
    for (const a of actions) { msg(`Schreibe ${a.key} …`); await execute(a); done.push(a); }
  } catch (err) {
    state.busy = false;
    if (done.length) state.undo.push({ spaceId: sp.id, form: snap, records: done });
    msg(`Fehler: ${err.message}`); toast(`Fehler: ${err.message}${done.length ? ` — ${done.length} Aktion(en) schon ausgeführt (Rückgängig möglich)` : ''}`, 'no');
    show(snap); return;
  }
  release();
  state.undo.push({ spaceId: sp.id, form: snap, records: done, name: sp.name });
  if (state.undo.length > 12) state.undo.shift();
  const g = state.groups.get(sp.id);
  for (const a of done) if (g && a.number) for (const k of Object.keys(g.proposals)) if (g.proposals[k].number === a.number) delete g.proposals[k];   // (altes kombiniertes Issue hängt an Weekly UND Gründung)
  ctx.bumpOk(done.filter(a => a.type !== 'reject').length);
  const count = t => done.filter(a => a.type === t).length;
  const next = state.queue[state.queue.indexOf(sp.id) + 1];
  state.pinned = null;
  toast(`${sp.name}: ${[count('ok') && `${count('ok')} übernommen`, count('create') && `${count('create')} neu`, count('reject') && `${count('reject')} verworfen`].filter(Boolean).join(', ')}`, 'ok', { withUndo: true, onUndo: undo });
  await swap(() => { rebuild(next); ctx.onChange?.(); show(); });
  state.busy = false;
}

async function later() {
  if (state.busy || state.current == null) return;
  state.busy = true;
  release();
  const known = state.groups.has(state.current); state.pinned = null;
  if (known) state.later = [...state.later.filter(i => i !== state.current), state.current]; store.set('spaces-later', state.later);
  const next = state.queue[state.queue.indexOf(state.current) + 1];
  if (known) toast('Space ans Ende der Warteschlange verschoben', 'info');
  await swap(() => { rebuild(next); show(); });
  state.busy = false;
}

async function revert(rec) {
  const n = rec.number ?? rec.createdNumber;
  if (!n) return null;
  const issue = await gh(`/repos/${REPO}/issues/${n}`);
  audit(n, 'undo');
  if (rec.type === 'create') {
    if (issue.state === 'open') await gh(`/repos/${REPO}/issues/${n}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'not_planned' } });
    return null;
  }
  if (rec.type === 'ok') {
    if (issue.state === 'closed') return `#${n} wurde schon übernommen`;
    try { await gh(`/repos/${REPO}/issues/${n}/labels/ok`, { method: 'DELETE' }); } catch (e) { if (e.status !== 404) throw e; }
    if (rec.prevBody !== undefined && rec.body) await gh(`/repos/${REPO}/issues/${n}`, { method: 'PATCH', body: { body: rec.prevBody } });
    return null;
  }
  if (issue.state === 'closed') {
    if (issue.state_reason === 'completed') return `#${n} wurde schon übernommen`;
    await gh(`/repos/${REPO}/issues/${n}`, { method: 'PATCH', body: { state: 'open' } });
  }
  return null;
}

/** Wieder geöffnete Einsendung zeigen, auch wenn GitHubs Liste noch nachhinkt */
function restoreExtern(id, issue) {
  const g = state.groups.get(id) ?? { spaceId: id, proposals: {} };
  if (!g.extern?.some(i => i.number === issue.number)) (g.extern ??= []).push(issue);
  state.groups.set(id, g);
}

/** Rückgängig: GitHub-Stand zurücksetzen und den Space MIT allen zuletzt gesetzten Häkchen/Werten wieder öffnen */
async function undo() {
  if (state.busy) return;   // vor dem pop: sonst ginge der Eintrag verloren
  const entry = state.undo.pop();
  if (!entry) return;
  // Übernommenes von außen läuft schon im Workflow: sagen, nicht still eine ältere Entscheidung zurücknehmen
  if (entry.extern && entry.records[0].type === 'ok') {
    syncBar();
    toast(`#${entry.extern.number} ist schon übernommen und lässt sich nicht zurücknehmen`, 'warn'); return;
  }
  state.busy = true;
  const warnings = [];
  try {
    for (const rec of [...entry.records].reverse()) { const w = await revert(rec); if (w) warnings.push(w); }
    if (entry.extern) state.decidedExtern.delete(entry.extern.number);
    await loadIssues();
    if (entry.extern) restoreExtern(entry.spaceId, entry.extern);
  } catch (err) {
    state.busy = false; state.undo.push(entry);
    toast(`Rückgängig fehlgeschlagen: ${err.message}`, 'no'); return;
  }
  state.busy = false;
  ctx.bumpOk(-entry.records.filter(a => a.type !== 'reject').length);
  state.mode = 'all'; store.set('spaces-mode', 'all'); buildModeBar();
  state.queue = buildQueue(state.groups, state.later, 'all');
  if (!state.queue.includes(entry.spaceId)) state.queue.unshift(entry.spaceId);
  state.current = entry.spaceId;
  show(entry.form);
  ctx.onChange();   // Zahl am Knopf „Übernehmen“ sofort zurücknehmen
  toast(warnings.length ? `Rückgängig mit Hinweis: ${warnings.join('; ')}` : `${entry.name ?? '#' + entry.spaceId}: zurückgesetzt — Eingaben wiederhergestellt`, warnings.length ? 'warn' : 'info');
}


// ─── Aktivieren / Deaktivieren (Reiter) ─────────────────────────────────
function onKey(e) {
  if (!state.active) return;
  const action = actionForKey(e);
  if (action) ({ ok: () => decide('ok'), reject: () => decide('reject'), later, undo })[action]();
  else if (!e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && !e.target.closest?.('#sp-split') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) stepMode(e.key === 'ArrowRight' ? 1 : -1);
  else return;
  e.preventDefault();
}
// Tasten: y/n/ä/z + ←/→ (Bearbeiten-Auswahl durchschalten). Niemals e l w a s d (Vivaldi-Direktkürzel) und keine Ziffern (Browser: Zoom/Tab-Wechsel)

/** Reiter geöffnet: Ansicht zeigen (beim ersten Mal Issues laden) */
export async function activate() {
  state.active = true;
  $('spaces-view').hidden = false;
  clearPane(); movePane($('sp-layout'));   // das Seitenfenster war vielleicht in einem anderen Reiter
  buildModeBar();
  if (!state.loaded) { $('sp-done').hidden = false; $('sp-done').textContent = 'Lade …'; $('sp-card').hidden = true; $('sp-title').hidden = true; await reload({ quiet: true }); }
  else { rebuild(); show(); reload({ quiet: true, rerender: false }); }   // still nachladen: Formular bleibt, Pläne nutzen frische Bodys
  ctx.onChange?.();
}
export function deactivate() { state.active = false; release(); $('spaces-view').hidden = true; }
/** Anzahl Spaces mit offenen Vorschlägen (Zähler am Reiter) */
export const openCount = () => buildQueue(state.groups, [], 'all').length;
export { reload };

/** Höhe der festen Kopfzeile + Bearbeiten-Leiste als CSS-Variablen (Leiste und Seitenfenster kleben darunter) */
function trackStickyOffsets() {
  const root = document.documentElement.style, bar = $('bar'), mode = $('sp-modebar');
  const update = () => {
    const b = bar.offsetHeight, m = getComputedStyle(mode).position === 'sticky' ? mode.offsetHeight : 0;
    root.setProperty('--bar-h', `${b}px`); root.setProperty('--sp-top', `${b + m}px`);
  };
  update();
  if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(update); ro.observe(bar); ro.observe(mode); }
  window.addEventListener('resize', update);
}

export function initSpaces(context) {
  ctx = context;
  bar = actionBar({ ok: () => decide('ok'), reject: () => decide('reject'), later, undo });
  $('sp-bar').replaceWith(bar.el);
  $('sp-find').addEventListener('change', e => openSpace(e.target.value));
  document.addEventListener('keydown', onKey);
  initPane();
  trackStickyOffsets();
}
