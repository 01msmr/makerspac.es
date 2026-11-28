// @ts-check
// favorite-greeting.js — Begrüßung beim Seitenbesuch: Favoriten mit Wochentermin, der in ≤ 3 Std. beginnt (Regel = Push, push-due.js),
// als kleine Karten oben + Glocke in der Leiste (.settings-switcher). Lazy (map.js, nach dem Start in Leerlaufzeit).
//   Karten:  Desktop bis 3, Touch bis 2 (kompakt); darüber „+x weitere“ → Favoriten-Filter. Einfahren von oben, Schließen = „Genie“-Einschrumpfen
//            in die Glocke (nur transform/opacity, WAAPI — billig auch auf schwachen Geräten). Gemeinsamer Lesezeit-Timer, pausiert bei Hover/Halten.
//   Glocke:  nur solange etwas ansteht; Farbe = ECHTER Türstatus des nächsten Favoriten (offen/geschlossen), ohne Status neutral.
//            Klick = Karten zeigen/schließen (umgekehrt dasselbe); Einstellungen öffnen (Event 'settingsPopoverOpened') schließt sie.
//   Nicht in Embed/Demo (eigene Einstiege), nicht mit ?noui. Die System-Push-Meldung bleibt davon unberührt (sw.js).
import { dueSpaces, markSent } from './push-due.js';
import { isTouch } from './layout-mode.js';

const SHOWN_KEY = 'greetShown';       // { <Space-ID>: 'YYYY-MM-DD' } — je Space und Tag nur einmal automatisch zeigen
const MAX_DESKTOP = 3;
const MAX_TOUCH = 2;
const REFRESH_MS = 60_000;
const IN_MS = 180, STAGGER_MS = 60, OUT_MS = 320;
const READ_BASE_MS = 6000, READ_PER_CHAR_MS = 60, READ_MIN_MS = 8000, READ_MAX_MS = 20000;

/** Texte je Sprache (Fallback en): in/now = „in 2 h“ / „jetzt“, more = „+2 weitere“, bell = Tooltip der Glocke, close, units = Stunde/Minute */
const TEXT = {
  de: { in: 'in', now: 'jetzt', more: 'weitere', close: 'Schließen', h: 'h', min: 'min', bell: n => (n === 1 ? 'Heute 1 Meldung' : `Heute ${n} Meldungen`) },
  en: { in: 'in', now: 'now', more: 'more', close: 'Close', h: 'h', min: 'min', bell: n => (n === 1 ? 'Today: 1 reminder' : `Today: ${n} reminders`) },
  fr: { in: 'dans', now: 'maintenant', more: 'autres', close: 'Fermer', h: 'h', min: 'min', bell: n => (n === 1 ? "Aujourd'hui : 1 rappel" : `Aujourd'hui : ${n} rappels`) },
  it: { in: 'tra', now: 'ora', more: 'altri', close: 'Chiudi', h: 'h', min: 'min', bell: n => (n === 1 ? 'Oggi: 1 promemoria' : `Oggi: ${n} promemoria`) },
  nl: { in: 'over', now: 'nu', more: 'meer', close: 'Sluiten', h: 'u', min: 'min', bell: n => (n === 1 ? 'Vandaag: 1 melding' : `Vandaag: ${n} meldingen`) },
  da: { in: 'om', now: 'nu', more: 'flere', close: 'Luk', h: 't', min: 'min', bell: n => (n === 1 ? 'I dag: 1 påmindelse' : `I dag: ${n} påmindelser`) },
  uk: { in: 'через', now: 'зараз', more: 'ще', close: 'Закрити', h: 'год', min: 'хв', bell: n => `Сьогодні: ${n}` },
};
const textFor = (/** @type {string|undefined} */ lang) => TEXT[/** @type {keyof typeof TEXT} */ (lang)] || TEXT.en;

// ── reine Helfer (getestet) ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** „in 2 h 15 min“ / „in 45 min“ / „jetzt“ */
export function formatIn(minutes, lang) {
  const t = textFor(lang);
  if (minutes <= 0) return t.now;
  const h = Math.floor(minutes / 60), m = minutes % 60;
  const dur = h > 0 ? (m > 0 ? `${h} ${t.h} ${m} ${t.min}` : `${h} ${t.h}`) : `${m} ${t.min}`;
  return `${t.in} ${dur}`;
}

/** Startzeit „19:00“ aus Minuten seit 00:00 */
export const formatClock = startMinutes =>
  `${String(Math.floor(startMinutes / 60)).padStart(2, '0')}:${String(startMinutes % 60).padStart(2, '0')}`;

/** Echter Türstatus eines Spaces: 'open' | 'closed' | 'unknown' (nie aus dem Termin abgeleitet) */
export const doorStatus = location => (location?.isOpen === true ? 'open' : location?.isOpen === false ? 'closed' : 'unknown');

/** Lesezeit des Stapels: 6 s + 60 ms je Zeichen, 8–20 s */
export const readTimeMs = chars => Math.min(READ_MAX_MS, Math.max(READ_MIN_MS, READ_BASE_MS + READ_PER_CHAR_MS * chars));

/** Wie viele Karten gezeigt werden und wie viele „weitere“ bleiben */
export function splitCards(due, max) {
  return { shown: due.slice(0, max), more: Math.max(0, due.length - max) };
}

// ── DOM ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** @typedef {{ locationById: Map<number, any>, bookmarks?: { getBookmarkedIds(): number[] } }} GreetCtx */

/** @type {{ ctx: GreetCtx|null, due: any[], stack: HTMLElement|null, bell: HTMLElement|null, timer: ReturnType<typeof setTimeout>|null, left: number, startedAt: number, open: boolean, swipeY: number|null }} */
const S = { ctx: null, due: [], stack: null, bell: null, timer: null, left: 0, startedAt: 0, open: false, swipeY: null };

const lang = () => window.i18n?.currentLang;
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const toolbar = () => /** @type {HTMLElement|null} */ (document.querySelector('.settings-switcher'));

function loadShown() { try { return JSON.parse(localStorage.getItem(SHOWN_KEY) || '{}') || {}; } catch { return {}; } }
function saveShown(v) { try { localStorage.setItem(SHOWN_KEY, JSON.stringify(v)); } catch { /* ohne localStorage: ggf. erneut zeigen */ } }

function computeDue() {
  const ctx = S.ctx;
  const ids = ctx?.bookmarks?.getBookmarkedIds?.() || [];
  return dueSpaces(ids, ctx?.locationById || new Map(), {}, new Date(), { ignoreQuiet: true });
}

// Glocke
function syncBell() {
  const tb = toolbar();
  if (!tb || S.due.length === 0) { S.bell?.remove(); S.bell = null; return; }
  if (!S.bell) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'settings-bell';
    b.setAttribute('role', 'tooltip');
    b.setAttribute('data-microtip-position', 'bottom');
    b.innerHTML = '<i class="fas fa-bell" aria-hidden="true"></i>';
    b.addEventListener('click', e => { e.stopPropagation(); S.open ? hideAll() : showCards(); });
    tb.insertBefore(b, tb.querySelector('.settings-gear-button-solo:not(.desktop-rezoom-btn)'));
    S.bell = b;
  }
  const first = S.ctx?.locationById.get(S.due[0].id);
  S.bell.dataset.door = doorStatus(first);
  S.bell.setAttribute('aria-label', textFor(lang()).bell(S.due.length));
}

// Karten
function placeStack() {
  const tb = toolbar(), st = S.stack;
  if (!tb || !st) return;
  const r = tb.getBoundingClientRect();
  if (isTouch()) { st.style.top = `${r.bottom + 8}px`; st.style.right = '12px'; }
  else { st.style.top = `${r.top}px`; st.style.right = `${window.innerWidth - r.left + 10}px`; }
}

/** Logo abdimmen, solange der Stapel es überlappt (wie bei Pin-Popups: .popup-active) */
function dimLogoIfOverlapping() {
  const logo = document.querySelector('.title-bar .title') || document.querySelector('.title');
  if (!logo || !S.stack) return;
  const a = logo.getBoundingClientRect(), b = S.stack.getBoundingClientRect();
  const overlap = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  logo.classList.toggle('greeting-dim', overlap);
}

function buildCard(d) {
  const loc = S.ctx?.locationById.get(d.id);
  const t = textFor(lang());
  const card = document.createElement('div');
  card.className = 'greeting-card';
  card.dataset.id = String(d.id);
  card.dataset.door = doorStatus(loc);
  const icon = document.createElement('i');
  icon.className = `greeting-pin fas ${doorStatus(loc) === 'open' ? 'fa-door-open' : doorStatus(loc) === 'closed' ? 'fa-lock' : 'fa-calendar-day'}`;
  icon.setAttribute('aria-hidden', 'true');
  const text = document.createElement('div');
  text.className = 'greeting-text';
  const name = document.createElement('strong');
  name.textContent = d.name;                                   // Nutzerdaten: nie als HTML
  const meta = document.createElement('span');
  meta.textContent = `${formatClock(d.startMinutes)} · ${formatIn(d.inMinutes, lang())}`;
  text.append(name, meta);
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'greeting-close';
  x.setAttribute('aria-label', t.close);
  x.innerHTML = '<i class="fas fa-xmark" aria-hidden="true"></i>';
  x.addEventListener('click', e => { e.stopPropagation(); hideCard(card); });
  card.append(icon, text, x);
  card.addEventListener('click', () => { window.location.hash = `#/${d.id}`; hideCard(card); });
  return card;
}

function showCards() {
  S.due = computeDue();
  syncBell();
  if (S.due.length === 0) return;
  hideAll(true);
  const { shown, more } = splitCards(S.due, isTouch() ? MAX_TOUCH : MAX_DESKTOP);
  const st = document.createElement('div');
  st.className = 'greeting-stack';
  st.setAttribute('role', 'status');
  st.setAttribute('aria-live', 'polite');
  shown.forEach(d => st.appendChild(buildCard(d)));
  if (more > 0) {
    const m = document.createElement('button');
    m.type = 'button';
    m.className = 'greeting-more';
    m.textContent = `+${more} ${textFor(lang()).more}`;
    m.addEventListener('click', () => {
      const ids = S.ctx?.bookmarks?.getBookmarkedIds?.() || [];
      if (ids.length) window.location.hash = `#/bookmarks/${ids.join(',')}`;
      hideAll();
    });
    st.appendChild(m);
  }
  document.body.appendChild(st);
  S.stack = st;
  S.open = true;
  placeStack();
  dimLogoIfOverlapping();

  if (!reduced()) {
    [...st.children].forEach((c, i) => c.animate(
      [{ translate: '0 -120%', opacity: 0 }, { translate: '0 0', opacity: 1 }],
      { duration: IN_MS, delay: i * STAGGER_MS, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
  }

  // gemeinsamer Lesezeit-Timer; Hover (Maus) / Halten (Touch) pausiert
  S.left = readTimeMs(shown.reduce((n, d) => n + d.name.length + 24, 0));
  runTimer();
  st.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pauseTimer(); });
  st.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') runTimer(); });
  st.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { pauseTimer(); S.swipeY = e.clientY; } });
  const endTouch = e => {
    if (e.pointerType === 'mouse') return;
    if (S.swipeY !== null && e.clientY - S.swipeY < -40) { hideAll(); return; }   // Wischen nach oben schließt alles
    runTimer();
  };
  st.addEventListener('pointerup', endTouch);
  st.addEventListener('pointercancel', runTimer);
  document.addEventListener('keydown', onKey);
}

function onKey(e) { if (e.key === 'Escape' && S.open) hideAll(); }
function runTimer() {
  if (!S.open) return;
  if (S.timer) clearTimeout(S.timer);
  S.startedAt = Date.now();
  S.timer = setTimeout(() => hideAll(), S.left);
}
function pauseTimer() {
  if (S.timer) { clearTimeout(S.timer); S.timer = null; S.left = Math.max(1500, S.left - (Date.now() - S.startedAt)); }
}

/** „Genie“: Karte schrumpft diagonal in die Glocke (Weg als Kurve über 3 Stützpunkte, ungleiche Skalierung x/y), nur transform/opacity */
function genieOut(card, index) {
  const finish = () => card.remove();
  if (reduced() || !S.bell || !card.animate) {
    const a = card.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' });
    a ? (a.onfinish = finish) : finish();
    return;
  }
  const b = S.bell.getBoundingClientRect(), c = card.getBoundingClientRect();
  const dx = b.left + b.width / 2 - (c.left + c.width / 2), dy = b.top + b.height / 2 - (c.top + c.height / 2);
  const a = card.animate([
    { translate: '0 0', scale: '1 1', opacity: 1 },
    { translate: `${dx * 0.2}px ${dy * 0.55}px`, scale: '0.7 0.55', opacity: 0.95, offset: 0.4 },
    { translate: `${dx}px ${dy}px`, scale: '0.06 0.03', opacity: 0 },
  ], { duration: OUT_MS, delay: index * STAGGER_MS, easing: 'cubic-bezier(.55,0,.85,.45)', fill: 'forwards' });
  a.onfinish = finish;
}

function cleanupIfEmpty() {
  if (S.stack && !S.stack.querySelector('.greeting-card')) {
    S.stack.remove();
    S.stack = null;
    S.open = false;
    if (S.timer) { clearTimeout(S.timer); S.timer = null; }
    document.removeEventListener('keydown', onKey);
    document.querySelector('.title.greeting-dim')?.classList.remove('greeting-dim');
  }
}

function hideCard(card) {
  genieOut(card, 0);
  setTimeout(() => { S.stack?.querySelector('.greeting-more')?.remove(); cleanupIfEmpty(); }, OUT_MS + 40);
}

/** Alle Karten gemeinsam schließen (Glocke, Esc, Wischen, Einstellungen, Timer); immediate: ohne Animation (vor einem Neuaufbau) */
function hideAll(immediate = false) {
  const st = S.stack;
  if (S.timer) { clearTimeout(S.timer); S.timer = null; }
  document.removeEventListener('keydown', onKey);
  document.querySelector('.title.greeting-dim')?.classList.remove('greeting-dim');
  S.open = false;
  S.stack = null;
  if (!st) return;
  if (immediate) { st.remove(); return; }
  st.querySelector('.greeting-more')?.remove();
  [...st.querySelectorAll('.greeting-card')].forEach((c, i) => genieOut(c, i));
  setTimeout(() => st.remove(), OUT_MS + STAGGER_MS * 4 + 60);
}

function refresh() {
  S.due = computeDue();
  syncBell();
}

/**
 * @param {GreetCtx} ctx appContext (locationById, bookmarks) — nach Phase 'app'
 */
export async function initGreeting(ctx) {
  if (new URLSearchParams(window.location.search).has('noui')) return;
  S.ctx = ctx;
  // Die Leiste legt data-store.js an — ggf. erst nach dem Leerlauf-Start dieses Moduls: kurz warten (max. 10 s)
  for (let i = 0; i < 40 && !toolbar(); i++) await new Promise(r => setTimeout(r, 250));
  if (!toolbar()) return;
  window.addEventListener('settingsPopoverOpened', () => hideAll());
  window.addEventListener('bookmarksChanged', refresh);
  setInterval(refresh, REFRESH_MS);
  // Beim Start und sobald die vollständigen Daten (Termine, Länder-Split) angereichert sind
  autoGreet();
  window.addEventListener('spacesEnriched', autoGreet);
}

/** Aktuell Fälliges bestimmen, Glocke setzen und je Space und Tag einmal automatisch die Karten zeigen */
function autoGreet() {
  refresh();
  const shown = loadShown();
  if (S.due.some(d => shown[d.id] !== d.date)) {
    saveShown(markSent(shown, S.due, new Set(S.due.map(d => d.date))));
    if (!S.open) showCards();
  }
}
