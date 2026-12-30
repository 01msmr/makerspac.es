// admin/admin.js — Rahmen der Review-Seite: Anmeldung, Datenstand, Listen- und Probleme-Reiter, „Übernehmen“.
// Geprüft wird im Reiter „Spaces“ (spaces.js). Die Seite schreibt NUR Issues und löst den Apply-Workflow aus; Daten schreibt ausschließlich GitHub (adr/006).
import { actionBar, actionForKey } from './actions.js';
import { externalRows } from './external.js';
import { spacePage } from './space-page.js';
import { fillRates } from './spaces-lib.js';
import {
  REPO, AUTO_APPLY_COUNT, autoApplyDelay,
  parseIssue, parseWorkshopIssue, parseCalendarIssue, parseWeeklyIssue, parseDisabledIssue, parseNewSpaceIssue, NEW_LABEL,
  itemPage,
  INBOX_GROUPS, groupInbox, senderOf, roleFromPermissions, auditComment, failedRuns, stuckOk, isFormIssue } from './admin-lib.js';
import { applyCssColours } from '../js/shared/colours.js';
import { renderCandidates } from './candidates.js';
import { paneEnabled, loadPane, clearPane, movePane, pageLink } from './pane.js';
import { initSpaces, activate as spacesActivate, deactivate as spacesDeactivate, openCount as spacesOpenCount, openSpace, reload as spacesReload } from './spaces.js';

// Status-Farben (--space-open/-closed/-unknown) aus colours.js (SSOT), reagiert auf Dark Mode
applyCssColours();
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', applyCssColours);

const API = 'https://api.github.com';
const $ = id => document.getElementById(id);

/** Alle Vorschlags-Arten; nur freigegebene (ok) zählen für „Übernehmen“ */
const PARSERS = [parseIssue, parseWorkshopIssue, parseCalendarIssue, parseWeeklyIssue, parseDisabledIssue, parseNewSpaceIssue];
const PROPOSAL_LABELS = ['data-update', 'workshop-data', 'weekly-data', NEW_LABEL];
const APPLY_WORKFLOW = 'apply-all-issues.yml'; // übernimmt ALLE Arten in einem Lauf (1 Commit, 1 Deploy)
let autoTimer = null;
const LAST_APPLY_KEY = 'admin-last-apply';
let lastStart = 0;   // letzter Start der Übernahme aus diesem Tab

let token = '';
try { token = localStorage.getItem('admin-pat') || ''; } catch { /* privater Modus */ }

/** ok = freigegebene, noch nicht übernommene Vorschläge (alle Arten): Anzahl + Zeitpunkt des jüngsten · list = offener Reiter: 'spaces', 'problems' oder eine Listen-Gruppe */
const state = { decidedNew: new Set(), rejectedNew: [], ok: { count: 0, last: 0 }, dataSha: '', dataAt: 0, problems: { runs: [], stuck: [] }, me: null, list: null, inboxItems: [], locations: new Map(), enrichment: {}, busy: false };

async function gh(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) { logout(); throw new Error('Token ungültig oder abgelaufen'); }
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.status === 204 ? null : res.json();
}

// ─── Toasts ──────────────────────────────────────────────────────────────
/** tone: ok (grün) · no (rot) · warn (gelb) · info. withUndo = Rückgängig-Knopf im Toast. */
function toast(message, tone = 'info', { withUndo = false, onUndo = null } = {}) {
  const box = $('toasts');
  const t = document.createElement('div');
  t.className = 'toast';
  t.dataset.tone = tone;
  t.append(Object.assign(document.createElement('span'), { textContent: message }));
  if (withUndo) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = 'Rückgängig';
    b.addEventListener('click', () => { t.remove(); onUndo?.(); });
    t.append(b);
  }
  box.append(t);
  while (box.children.length > 4) box.firstElementChild.remove();
  setTimeout(() => t.remove(), withUndo ? 9000 : 5000);   // mit Rückgängig 9 s (wie das frühere Zeitfenster des Knopfs)
}

// ─── Login ───────────────────────────────────────────────────────────────
function logout() {
  token = '';
  clearTimeout(autoTimer);
  try { localStorage.removeItem('admin-pat'); } catch { /* ignore */ }
  spacesDeactivate();
  state.me = null; $('me').hidden = true;
  for (const id of ['done', 'inbox', 'apply', 'logout', 'logout2', 'tabs', 'refresh']) $(id).hidden = true;
  $('data-stand').textContent = '';
  state.dataAt = 0;
  $('counter').textContent = '';
  $('login').hidden = false;
}
$('logout').addEventListener('click', logout);
$('logout2').addEventListener('click', logout);   // Touch: Abmelden steht am Seitenende (spart Platz oben)
$('login-form').addEventListener('submit', e => {
  e.preventDefault();
  token = $('token').value.trim();
  // Feld erst später leeren: Der Passwort-Manager liest den Wert beim Absenden/Ausblenden des Formulars
  setTimeout(() => { $('token').value = ''; }, 2000);
  if (!token) return;
  try { localStorage.setItem('admin-pat', token); } catch { /* ignore */ }
  start();
});

// ─── Aktueller Datenstand („Aktuell“-Spalte) ───────────────────────────────────
// Direkt über die GitHub-API (nicht raw.githubusercontent.com: dort bis zu ~5 min CDN-Cache) und dieselbe Verschmelzung
// wie die Karte (enrichment-merge.js: Grunddaten aus locations.json, Zusatzdaten aus loc-enrichment.json).
async function ghFile(file) {
  const res = await fetch(`${API}/repos/${REPO}/contents/${file}?ref=main`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw+json' },
  });
  if (res.status === 401) { logout(); throw new Error('Token ungültig oder abgelaufen'); }
  if (!res.ok) throw new Error(`GitHub ${res.status} (${file})`);
  return JSON.parse(await res.text());
}

// ─── Prüfer: Identität, Rolle, Prüfpfad ─────────────────────────────────────────
/** Wer bin ich (GET /user) und was darf ich (Rechte am Repo)? Reviewer (Triage/Lesen) dürfen entscheiden, aber nicht „Übernehmen“ (macht der Cron). */
async function loadMe() {
  try {
    const [user, repo] = await Promise.all([gh('/user'), gh(`/repos/${REPO}`)]);
    state.me = { login: user.login, ...roleFromPermissions(repo.permissions) };
    $('me').textContent = `@${state.me.login} · ${state.me.role === 'admin' ? 'Admin' : 'Reviewer'}`;
    $('me').title = state.me.canApply ? 'Darf Vorschläge entscheiden und „Übernehmen“ starten' : 'Darf Vorschläge entscheiden; übernommen wird automatisch (Cron: ab 10 ok oder 1 h Ruhe)';
    $('me').hidden = false;
  } catch { state.me = null; $('me').hidden = true; }   // unbekannt → bisheriges Verhalten (alles erlaubt)
}
const canApply = () => !state.me || state.me.canApply;

/** Prüfpfad: Kommentar „✓ ok … — @login (Admin-Review)“ am Issue (best effort, bricht nie die Aktion ab) */
function audit(number, type) {
  if (!state.me) return;
  gh(`/repos/${REPO}/issues/${number}/comments`, { method: 'POST', body: { body: auditComment(state.me.login, type) } }).catch(() => { /* Kommentar ist Zusatz */ });
}

/** @returns {Promise<boolean>} true, wenn sich der Stand (Commit) geändert hat */
async function loadData() {
  const [branch, locs, enr] = await Promise.all([gh(`/repos/${REPO}/branches/main`), ghFile('locations.json'), ghFile('loc-enrichment.json')]);
  const sha = branch.commit.sha.slice(0, 7);
  const changed = sha !== state.dataSha;
  state.locations = new Map(locs.map(l => [l.ID, l]));
  state.enrichment = enr;
  state.dataSha = sha;
  state.dataAt = Date.now();
  $('data-stand').textContent = `Daten: ${new Date().toTimeString().slice(0, 8)} · ${sha}`;
  $('refresh').title = `Aktuellen Stand neu von GitHub laden — ${$('data-stand').textContent}`;
  return changed;
}

/** Offene Issues neu laden (der Tab kann stundenlang offen sein): Listen, ok-Zähler und Probleme stimmen danach wieder */
async function refreshIssues() {
  if (state.busy) return;
  await loadInbox().catch(() => {});
  await loadProblems().catch(() => {});
  updateBar();
}

let refreshing = false;
async function refreshData(manual = false) {
  if (refreshing || !token || !state.dataAt) return;
  refreshing = true;
  try {
    const changed = await loadData();
    await refreshIssues();
    if (state.list === 'spaces') await spacesReload({ quiet: true, rerender: manual });   // automatisch nur still (Eingaben im offenen Formular bleiben)
    if (changed) toast(`Daten aktualisiert (${state.dataSha})`, 'info');
    else if (manual) toast('Daten und Liste sind aktuell', 'ok');
  } catch (err) {
    if (manual) toast(`Aktualisieren fehlgeschlagen: ${err.message}`, 'no');
  } finally { refreshing = false; }
}
const staleMs = () => Date.now() - state.dataAt;
document.addEventListener('visibilitychange', () => { if (!document.hidden && staleMs() > 20000) refreshData(); });
window.addEventListener('focus', () => { if (staleMs() > 20000) refreshData(); });
setInterval(() => { if (!document.hidden && staleMs() > 110000) refreshData(); }, 120000);
$('refresh').addEventListener('click', () => refreshData(true));

// ─── Laden ───────────────────────────────────────────────────────────────
/** „Gleich übernehmen“ aus dem Formular: ?list=add bzw. ?space=<ID> */
function openWanted() {
  const wanted = new URLSearchParams(location.search), list = wanted.get('list') === 'add', space = wanted.get('space');
  if (list) showList('add');
  else if (space) showSpaces().then(() => openSpace(space));
  return list || !!space;
}

async function start() {
  $('login').hidden = true;
  for (const id of ['logout', 'logout2', 'tabs', 'refresh']) $(id).hidden = false;
  await loadMe();
  try {
    await Promise.all([loadInbox(), loadData()]);
    await loadProblems().catch(() => { /* Probleme-Reiter bleibt leer */ });
  } catch (err) {
    $('done').hidden = false;
    $('done').textContent = `Fehler: ${err.message}`;
    return;
  }
  if (openWanted()) return;
  showSpaces();
}

// Listen-Reiter (je Art einer, nur sichtbar wenn etwas offen ist) hinter den Review-Reitern anlegen
for (const [key, label] of INBOX_GROUPS) {
  const b = document.createElement('button');
  b.id = `tab-list-${key}`; b.dataset.list = key; b.hidden = true; b.textContent = label;
  $('tabs').append(b);
}

for (const btn of document.querySelectorAll('#tabs button')) {
  btn.addEventListener('click', () => {
    if (state.busy) return;
    if ('spaces' in btn.dataset) { showSpaces(); return; }
    showList(btn.dataset.list);
  });
}

$('tab-problems').addEventListener('click', () => { if (!state.busy) showProblems(); });

// ─── Offene Issues + PRs: ok-Zähler und Listen-Reiter (alles ohne eigenen Review-Ablauf; nur Anzeige + Link zu GitHub) ───
async function loadInbox() {
  const items = [];
  for (let page = 1; page <= 5; page++) {
    const batch = await gh(`/repos/${REPO}/issues?state=open&per_page=100&page=${page}`);
    items.push(...batch);
    if (batch.length < 100) break;
  }
  state.inboxItems = items;
  // nur Issues mit Vorschlags-Label (die Apply-Skripte suchen genauso) — ein fremdes Issue mit passendem Titel zählt nicht
  const ok = items.filter(i => i.labels?.some(l => PROPOSAL_LABELS.includes(l.name))).map(i => PARSERS.map(parse => parse(i)).find(Boolean)).filter(p => p?.ok);
  state.ok = { count: ok.length, last: Math.max(ok.length ? state.ok.last : 0, ...ok.map(p => p.updated)) };
}

const el = (tag, className, kids) => { const e = Object.assign(document.createElement(tag), { className }); e.append(...kids); return e; };

async function refreshNew(restored) {
  await loadInbox();
  state.inboxItems = state.inboxItems.filter(i => !state.decidedNew.has(i.number) || i.labels?.some(l => l.name === 'problem'));
  if (restored && !state.inboxItems.some(i => i.number === restored.number)) state.inboxItems.push(restored);   // GitHubs Liste hinkt manchmal nach
  updateBar();
  if (state.list === 'add') renderList('add'); else showList('add');
}

/** Verworfene neue Einsendung wieder öffnen */
async function undoNew() {
  const last = state.rejectedNew.pop();
  if (!last) return;
  try {
    await gh(`/repos/${REPO}/issues/${last.number}`, { method: 'PATCH', body: { state: 'open' } });
    audit(last.number, 'undo');
    state.decidedNew.delete(last.number);
    await refreshNew(last);
  } catch (err) { state.rejectedNew.push(last); toast(`Rückgängig fehlgeschlagen: ${err.message}`, 'no'); }
}

// Tasten wie in den anderen Reitern: sie gelten der obersten neuen Einsendung
document.addEventListener('keydown', e => {
  const action = state.list === 'add' && actionForKey(e);
  if (action === 'undo') { e.preventDefault(); undoNew(); return; }
  const button = action && $('inbox').querySelector(`.sp-actions button[data-act="${action}"]:not(:disabled)`);
  if (!button) return;
  e.preventDefault();
  button.click();
});

const laterNew = [];   // „später“ unter „Neu“: ans Ende, bis die Seite neu geladen wird

/** Ein neuer Space aus dem Formular: dieselbe Seite wie überall (space-page.js), immer genau einer */
function renderNewSpace(box, forms) {
  const item = [...forms].sort((a, b) => laterNew.indexOf(a.number) - laterNew.indexOf(b.number))[0];
  const card = Object.assign(document.createElement('div'), { className: 'card has-extern' });
  let entry = null;
  const page = spacePage(card, {
    ok: () => entry.accept(), reject: () => entry.reject(), undo: undoNew,
    later: () => { laterNew.splice(0, laterNew.length, ...laterNew.filter(n => n !== item.number), item.number); renderList('add'); },
  });
  entry = externalRows(item, null, {
    gh, audit, msg: page.msg, busy: on => { page.bar.enable('ok', !on); page.bar.enable('reject', !on); },
    toast: (text, tone) => toast(text, tone, tone === 'no' ? { withUndo: true, onUndo: undoNew } : {}),
    done: async (done, kind) => {
      // Übernommenes läuft schon im Workflow: davor geht es nicht zurück
      if (kind === 'reject') state.rejectedNew.push(done); else state.rejectedNew.length = 0;
      state.decidedNew.add(done.number); await refreshNew();
    },
  });
  box.append(card);
  $('counter').textContent = `1 /${forms.length}`;   // wie unter „Spaces“
  const value = key => entry.trs.find(tr => tr.dataset.key === key)?.querySelector('.inp :is(input, textarea, select)')?.value.trim() ?? '';
  page.show({ name: value('name') || item.title, url: value('website'), sub: [value('city'), value('country')].filter(Boolean).join(' · '), trs: entry.trs,
    rates: fillRates([...state.locations.values()], state.enrichment), freeId: item.number, gh, toast });
  page.bar.enable('later', forms.length > 1); page.bar.enable('undo', !!state.rejectedNew.length);
  if (value('website') && !senderOf(item) && paneEnabled()) loadPane(value('website'), 'Webseite');   // Fremdes nie selbsttätig laden
  else clearPane(senderOf(item) ? 'Fremde Einsendung: die Webseite erst auf Wunsch öffnen' : 'Keine Website eingetragen');
}

function renderList(key) {
  const box = $('inbox');
  $('counter').textContent = '';   // die Seite darunter setzt ihn neu
  if (key === 'candidate') {
    renderCandidates(box, {
      items: () => (state.list === 'candidate' ? groupInbox(state.inboxItems).candidate || [] : null),
      locations: () => state.locations.values(),
      enrichment: () => state.enrichment,
      count: n => { $('counter').textContent = n ? `1 /${n}` : ''; },
      gh, toast, audit,
      undone: () => { state.ok = { ...state.ok, count: Math.max(0, state.ok.count - 1) }; updateBar(); },
      decided: ok => { if (ok) state.ok = { count: state.ok.count + 1, last: Date.now() }; updateBar(); },
    });
    return;
  }
  box.replaceChildren();
  const [, label, heading] = INBOX_GROUPS.find(g => g[0] === key);
  const list = groupInbox(state.inboxItems)[key] || [];
  const forms = key === 'add' ? list.filter(isFormIssue) : [];
  if (forms.length) { renderNewSpace(box, forms); return; }
  const h = document.createElement('h2');
  h.textContent = `${heading} (${list.length})`;
  box.append(h);
  if (!list.length) {
    const bar = key === 'add' ? actionBar({ undo: undoNew }) : null;
    bar?.enable('undo', !!state.rejectedNew.length);
    box.append(el('div', 'card', [Object.assign(document.createElement('p'), { textContent: 'Nichts offen.' }), ...(bar ? [bar.el] : [])])); return;
  }
  const ul = document.createElement('ul');
  let first = null;   // die erste Seite steht gleich rechts
  for (const it of list) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = it.html_url; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = `#${it.number} ${it.title}`;
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = ` · ${it.user?.login ?? '?'} · ${(it.updated_at || '').slice(0, 10)}`;
    li.append(a, meta);
    const sender = senderOf(it);
    if (sender) {
      li.className = 'foreign';
      li.prepend(Object.assign(document.createElement('strong'), { className: 'sender', textContent: sender }), ' ');
    }
    // Fremdes: keine Webseite aus dem Text verlinken oder gar selbsttätig ins Seitenfenster laden
    const page = sender ? null : itemPage(it, state.locations);
    if (page) {
      li.append(' · ', pageLink(page.replace(/^https?:\/\/(www\.)?/, '').split('/')[0], page, `#${it.number}`, 'pane-link ext-open'));
      first ??= [page, `#${it.number}`];
    }
    ul.append(li);
  }
  box.append(ul);
  if (first && paneEnabled()) loadPane(...first);
  else clearPane('Keine Webseite zu diesen Einträgen');
}

/** Reiter „Spaces“ (Standard): ein Space = eine Karte mit allen Eigenschaften (spaces.js) */
async function showSpaces() {
  state.list = 'spaces';
  $('done').hidden = true;
  $('in-layout').hidden = true;
  $('counter').textContent = '';
  updateBar();
  await spacesActivate();
}

async function showList(key) {
  state.list = key;
  $('done').hidden = true;
  $('in-layout').hidden = false;
  clearPane(); movePane($('in-layout'));
  $('inbox').textContent = 'Lade …';
  updateBar();
  try { await loadInbox(); } catch (err) { $('inbox').textContent = `Fehler: ${err.message}`; return; }
  renderList(key);
  updateBar();
}

// ─── Probleme-Reiter: fehlgeschlagene Läufe + hängende ok-Issues (Anzeige + Links) ───
const problemCount = () => state.problems.runs.length + state.problems.stuck.length;

async function loadProblems() {
  const since = new Date(Date.now() - 24 * 3600e3).toISOString();
  const data = await gh(`/repos/${REPO}/actions/runs?per_page=100&created=%3E${encodeURIComponent(since)}`);
  state.problems.runs = failedRuns(data.workflow_runs || [], Date.now());
  state.problems.stuck = stuckOk(state.inboxItems, Date.now());
}

function renderProblems() {
  const box = $('inbox');
  box.replaceChildren();
  const { runs, stuck } = state.problems;
  box.append(Object.assign(document.createElement('h2'), { textContent: `Probleme (${runs.length + stuck.length})` }));
  if (!runs.length && !stuck.length) { box.append('Alles in Ordnung — keine fehlgeschlagenen Läufe, keine hängenden Vorschläge.'); return; }
  const section = (title, hint, items, label) => {
    if (!items.length) return;
    box.append(Object.assign(document.createElement('h3'), { textContent: `${title} (${items.length})` }), Object.assign(document.createElement('p'), { className: 'hint', textContent: hint }));
    const ul = document.createElement('ul');
    for (const it of items) {
      const li = document.createElement('li');
      const a = Object.assign(document.createElement('a'), { href: it.url, target: '_blank', rel: 'noopener', textContent: label(it) });
      li.append(a);
      ul.append(li);
    }
    box.append(ul);
  };
  section('Fehlgeschlagene Läufe (24 h)', 'Der jeweils neueste Lauf des Workflows ist fehlgeschlagen; ein späterer grüner Lauf löst den Eintrag auf.', runs,
    r => `${r.name}${r.title && r.title !== r.name ? ` — ${r.title}` : r.branch ? ` — ${r.branch}` : ''} · ${r.at.replace('T', ' ').slice(0, 16)} UTC`);
  section('Seit über 2 h mit „ok“, aber noch offen', 'Wird normalerweise vom Auto-Apply-Cron (alle 15 Min) übernommen — hängt der Workflow? Unter „Übernehmen“ manuell starten oder Fehler im Actions-Log prüfen.', stuck,
    s => `#${s.number} ${s.title} · seit ${s.hours} h`);
}

async function showProblems() {
  state.list = 'problems';
  $('done').hidden = true;
  $('in-layout').hidden = false;
  clearPane(); movePane($('sp-layout'));   // Läufe und Vorschläge sind GitHub-Seiten: kein Seitenfenster
  $('inbox').textContent = 'Lade …';
  updateBar();
  try { await loadInbox(); await loadProblems(); } catch (err) { $('inbox').textContent = `Fehler: ${err.message}`; return; }
  renderProblems();
  updateBar();
}

// ─── Anzeige ─────────────────────────────────────────────────────────────
/** Reiter-Beschriftung: Name + kleines Zählerabzeichen (0 = ausgegraut, ohne Zahl). Spart Platz gegenüber „Name (n)“. */
function setTab(b, label, n, showNumber = true) {
  b.replaceChildren(label);
  // Zahl nur am aktiven Reiter; bei den anderen genügt ein Punkt („hier ist etwas offen“)
  if (n) b.append(Object.assign(document.createElement('span'), { className: showNumber ? 'badge' : 'badge dot', textContent: showNumber ? String(n) : '' }));
  b.dataset.empty = n ? '' : 'true';
  b.setAttribute('aria-label', `${label}, ${n} offen`);
}

function updateBar() {
  scheduleAutoApply();
  placeMeta(state.list === 'spaces');
  const bs = $('tab-spaces');
  setTab(bs, 'Spaces', spacesOpenCount(), state.list === 'spaces');
  bs.setAttribute('aria-pressed', String(state.list === 'spaces'));
  if (state.list !== 'spaces') spacesDeactivate();
  const groups = groupInbox(state.inboxItems);
  for (const [key, label] of INBOX_GROUPS) {
    const n = groups[key]?.length || 0;
    const b = $(`tab-list-${key}`);
    b.hidden = n === 0 && state.list !== key; // leere Listen-Reiter ausblenden
    setTab(b, label, n, state.list === key);
    b.setAttribute('aria-pressed', String(state.list === key));
  }
  const np = problemCount();
  $('tab-problems').hidden = !canApply() || (np === 0 && state.list !== 'problems'); // leer → ausgeblendet; Reviewer sehen Läufe/Workflows nicht
  setTab($('tab-problems'), 'Probleme', np);
  $('tab-problems').setAttribute('aria-pressed', String(state.list === 'problems'));
  const btn = $('apply');
  const total = state.ok.count;
  btn.hidden = !canApply() || total === 0 || !['spaces', 'candidate'].includes(state.list);
  btn.textContent = `Übernehmen (${total})`;
  btn.title = `Übernimmt alle ok-Vorschläge in einem Lauf. Automatisch bei ${AUTO_APPLY_COUNT} Vorschlägen oder 1 h ohne neuen ok-Vorschlag`;
}

/** Zähler, Prüfer, Datenstand und ↻ stehen im Spaces-Reiter rechts in der zweiten Zeile (hinter „Bearbeiten“), sonst in der Kopfzeile */
function placeMeta(inSpaces) {
  const slot = $('sp-meta-slot'), bar = $('bar');
  // „Bearbeiten“: im Spaces-Reiter erste Zeile der Kopfzeile, sonst zurück in die (verborgene) Spaces-Leiste
  const mode = $('sp-mode');
  if (inSpaces && mode.parentElement !== bar) bar.prepend(mode);
  else if (!inSpaces && mode.parentElement === bar) $('sp-modebar').prepend(mode);
  // Handy: keine eigene Such-Zeile — Suche, Zähler und ↻ stehen in der Kopfzeile
  const phone = inSpaces && phoneHead.matches, find = $('sp-find-box');
  bar.classList.toggle('phone-head', phone);
  $('sp-find').placeholder = phone ? 'Name/ID' : 'Name oder ID';
  if (phone && find.parentElement !== bar) bar.insertBefore(find, bar.querySelector('.grow'));
  else if (!phone && find.parentElement === bar) $('sp-modebar').insertBefore(find, $('sp-find-list'));
  for (const id of ['counter', 'me', 'data-stand', 'refresh']) {
    const e = $(id), toSlot = inSpaces && !(phone && (id === 'counter' || id === 'refresh'));
    if (toSlot && e.parentElement !== slot) slot.append(e);
    else if (!toSlot && e.parentElement !== bar) bar.insertBefore(e, bar.querySelector('.grow'));
  }
}
const phoneHead = window.matchMedia('(max-width: 767px)');
phoneHead.addEventListener('change', () => placeMeta(state.list === 'spaces'));

// ─── Übernehmen ──────────────────────────────────────────────────────────
function scheduleAutoApply() {
  clearTimeout(autoTimer);
  if (!canApply()) return;   // Reviewer: übernommen wird per Cron (ab 10 ok oder 1 h Ruhe)
  const { count, last } = state.ok;
  let started = 0;
  try { started = Number(localStorage.getItem(LAST_APPLY_KEY)) || 0; } catch { /* privater Modus */ }
  const delay = autoApplyDelay(count, last, Date.now(), Math.max(started, lastStart));
  if (delay === null) return;
  autoTimer = setTimeout(() => applyNow(true), Math.min(delay, 2 ** 31 - 1));
}

/** Startet den gemeinsamen Apply-Workflow (alle Arten) */
async function applyNow(auto = false) {
  const n = state.ok.count;
  if (!n || state.busy || !canApply()) return;
  state.busy = true;
  lastStart = Date.now();   // auch wenn der Start scheitert; gilt über localStorage auch nach Neuladen und in weiteren Tabs
  try { localStorage.setItem(LAST_APPLY_KEY, String(lastStart)); } catch { /* privater Modus */ }
  try {
    await gh(`/repos/${REPO}/actions/workflows/${APPLY_WORKFLOW}/dispatches`, { method: 'POST', body: { ref: 'main', inputs: { mode: 'apply' } } });
    state.ok = { count: 0, last: 0 };
    setTimeout(() => refreshData(), 45000); setTimeout(() => refreshData(), 120000); // Apply + Deploy brauchen ~1 min
    toast(`${auto ? 'Automatisch: ' : ''}${n} Vorschläge: Übernahme gestartet`, 'ok');
  } catch (err) { toast(`Fehler: ${err.message}`, 'no'); }
  state.busy = false;
  updateBar();
}
$('apply').addEventListener('click', () => applyNow());

initSpaces({
  gh, toast,
  me: () => state.me,
  audit,
  data: () => ({ locations: state.locations, enrichment: state.enrichment }),
  /** Entscheidungen im Spaces-Reiter ändern die ok-Zahl sofort; refreshIssues stellt die echte Zahl wieder her */
  bumpOk(delta) { state.ok = { count: Math.max(0, state.ok.count + delta), last: delta > 0 ? Date.now() : state.ok.last }; },
  onChange: () => updateBar(),
});

if (token) start(); else $('login').hidden = false;
