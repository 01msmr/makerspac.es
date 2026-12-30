// admin/free-text.js — Freitext zum Auswerten, EIN Baustein für jede Bearbeiten-Ansicht (Space, Einsendung, „Sonstige“, Kandidaten).
// Text/URLs einfügen → beim Verlassen des Feldes ausgewertet: Workshops angehakt, Wöchentliches Treffen (30-min-Raster) + Gründung gesetzt,
// Kalender-/SpaceAPI-URL erkannt (spaces-lib analyzeFreeText). Eine einzelne Website-URL löst per Server-Scan die Workshop-Erkennung aus
// (braucht ein Workshop-Issue zum Kommentieren). Die Zwischenablage wird nur über den Knopf „Einfügen“ gelesen.
import { dayName } from './rows.js';
import { analyzeFreeText } from './spaces-lib.js';
import { REPO, looksLikeUrl, parseScanComment } from './admin-lib.js';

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
const rowOn = tr => !!tr && tr.dataset.off !== 'true';
/** Zeile neu bewerten (geändert? Häkchen-Text, Auto-Häkchen) */
const touch = tr => tr.dispatchEvent(new Event('change', { bubbles: true }));   // auch das Formular der Kandidaten prüft dann neu

function checkTypes(rowEl, types) {
  const tr = rowEl('workshops');
  if (!rowOn(tr)) return false;
  let any = false;
  for (const box of tr.querySelectorAll('.ws-checks input')) if (types.includes(box.value) && !box.checked) { box.checked = true; any = true; }
  if (any) touch(tr);
  return types.length > 0;
}

/** Erkanntes in die Zeilen schreiben. onlyEmpty: nur leere Felder (Zwischenablage-Automatik), sonst überschreiben (bewusstes Einfügen/Tippen). */
/** Erkanntes in die Zeilen schreiben. @returns {{label:string,text?:string,chips?:string[]}[]} je gesetzter Eigenschaft eine Zeile für das Auswertungsfeld */
function applyAnalysis(rowEl, a, { onlyEmpty = false } = {}) {
  const rows = [];
  if (a.workshops.length && checkTypes(rowEl, a.workshops)) rows.push({ label: 'Workshops übernommen', chips: a.workshops });   // jeder erkannte Workshop als eigene Pille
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
    const input = tr.querySelector('.inp textarea, input[type="text"]');
    if (onlyEmpty && input.value.trim()) continue;
    input.value = url; touch(tr); rows.push({ label, chips: [url] });
  }
  return rows;
}

/**
 * @param {object} o
 * @param {(key: string) => HTMLElement | undefined} o.rowEl Zeile einer Eigenschaft in DIESER Ansicht
 * @param {string|number} o.id Space oder Issue (für die Feld-ID) · @param {string} [o.website] Scan-Ziel
 * @param {number} [o.issue] Workshop-Issue für den Server-Scan · @param {() => boolean} [o.alive] Ansicht noch dieselbe?
 */
export function freeText({ rowEl, id, website = '', issue, alive = () => true, gh, toast }) {
  const wrap = document.createElement('div'); wrap.className = 'ws-free';
  const label = document.createElement('label'); label.textContent = 'Freitext — Text einfügen; Workshops, wöchentliches Treffen, Vereinsgründung, Kalender, SpaceAPI werden erkannt';
  const area = document.createElement('textarea');
  area.rows = 3; area.spellcheck = false; area.placeholder = 'Text zum Auswerten einfügen'; area.id = `ws-free-${id}`; label.htmlFor = area.id;
  const paste = document.createElement('button'); paste.type = 'button'; paste.textContent = 'Einfügen'; paste.className = 'paste-btn';
  paste.title = 'Zwischenablage ins Feld einfügen und auswerten';
  const grid = document.createElement('div'); grid.className = 'free-grid'; grid.append(area);
  const detected = document.createElement('p'); detected.className = 'ws-detected'; detected.dataset.state = 'idle'; detected.setAttribute('role', 'status');
  const btns = document.createElement('div'); btns.className = 'free-btns';
  const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'Website auslesen (Server)';
  const target = document.createElement('small'); target.className = 'scan-target';
  if (!issue) btn.title = 'Der Server-Scan kommentiert ein Workshop-Issue — für diesen Space gibt es keins (Text einfügen geht trotzdem).';
  btns.append(paste, btn); grid.append(btns);
  const hint = document.createElement('small'); hint.className = 'free-hint'; hint.textContent = 'Wird beim Verlassen des Feldes ausgewertet.';
  const foot = document.createElement('div'); foot.className = 'free-foot'; foot.append(hint, target);
  wrap.append(label, grid, foot, detected);

  const scanUrl = () => { const v = area.value.trim(); return looksLikeUrl(v) ? v : website; };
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
    const setRows = applyAnalysis(rowEl, a, opts);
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
    const t0 = Date.now();
    const timer = setInterval(() => setIndicator(detected, 'working', `⏳ Scan läuft für ${url} … ${Math.round((Date.now() - t0) / 1000)} s (meist 30–60 s)`), 1000);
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
          checkTypes(rowEl, r.types);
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
