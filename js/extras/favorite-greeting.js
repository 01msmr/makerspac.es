// @ts-check
// favorite-greeting.js — Meldung beim Seitenbesuch: Favoriten mit Wochentermin, der in ≤ 3 Std. beginnt (Regel = Push, push-due.js).
// Lazy (map.js, nach dem Start in Leerlaufzeit). Drei Zustände in einem Element (.greeting in der Leiste .settings-switcher, Platz: greeting.css):
//   Karte:   die nächste Meldung bleibt stehen, bis sie geschlossen wird oder der Termin beginnt; „+2“ und Stapelkanten zeigen weitere an.
//   Liste:   „+2“ oder die Kanten klappen alle auf. Zu: am Desktop mit „−“, in der Mobile-UI (ohne „−“) durch einen Tipp daneben.
//            Jede Fläche hat genau eine Aufgabe: Text = Space öffnen, „+2“/Kanten = Stapel, × = schließen.
//   Kreis:   nach dem Schließen (× oder Space geöffnet) ein kleiner roter Kreis unter dem Zahnrad, holt die Meldungen zurück.
//            Gemerkt je Space und Tag; kommt ein weiterer Favorit dazu, erscheint wieder die Karte.
//   Nicht in Embed/Demo (eigene Einstiege), nicht mit ?noui. Die System-Push-Meldung bleibt davon unberührt (sw.js).
import { appContext } from '../shared/app-context.js';
import { dueSpaces, markSent } from '../data/push-due.js';
import { isMobileUI } from '../shared/layout-mode.js';

const CLOSED_KEY = 'greetShown';      // { <Space-ID>: 'YYYY-MM-DD' } — heute geschlossene Meldungen
const REFRESH_MS = 60_000;
const MAX_EDGES = 2;                  // Stapelkanten unter der Karte

/** Englischer Rückfall, falls die Sprachdatei fehlt (Texte je Sprache: lang.json → greeting) */
/** @typedef {{ in: string, now: string, more: string, close: string, h: string, min: string, bell: { one: string, other: string } }} GreetingText */
/** Läuft erst nach dem Start (map.js), die Sprachdatei ist dann geladen */
const textFor = (/** @type {string|undefined} */ lang) => /** @type {GreetingText} */ (appContext.i18n?.get('greeting', lang) ?? appContext.i18n?.get('greeting', 'en'));
/** Beschriftung des Kreises für Vorleseprogramme: „Heute 3 Meldungen“ */
const countText = (/** @type {GreetingText} */ t, /** @type {number} */ n) => (n === 1 ? t.bell.one : t.bell.other).replace('{n}', String(n));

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

/** Karte zeigen? Ja, sobald eine anstehende Meldung heute noch nicht geschlossen wurde */
export const isUnseen = (due, closed) => due.some(d => closed[d.id] !== d.date);

// ── DOM ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** @typedef {{ locationById: Map<number, any>, bookmarks?: { getBookmarkedIds(): number[] } }} GreetCtx */

/** @type {{ ctx: GreetCtx|null, colorOf: (location: import('../shared/types.js').MakerSpace|undefined) => string, el: HTMLElement|null, closed: Record<string, string>, expanded: boolean, shown: string }} */
const S = { ctx: null, colorOf: () => '', el: null, closed: {}, expanded: false, shown: '' };

const lang = () => appContext.i18n?.currentLang;
const toolbar = () => /** @type {HTMLElement|null} */ (document.querySelector('.settings-switcher'));

function loadClosed() { try { return JSON.parse(localStorage.getItem(CLOSED_KEY) || '{}') || {}; } catch { return {}; } }
function saveClosed(v) { S.closed = v; try { localStorage.setItem(CLOSED_KEY, JSON.stringify(v)); } catch { /* ohne localStorage: gilt bis zum Neuladen */ } }

function computeDue() {
  const ids = S.ctx?.bookmarks?.getBookmarkedIds?.() || [];
  return dueSpaces(ids, S.ctx?.locationById || new Map(), {}, new Date(), { ignoreQuiet: true });
}

/** × im Kreis als Grafik: ein Schriftzeichen säße je nach Bildschirm einen halben Punkt neben der Mitte */
const CLOSE_ICON = '<svg viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="7"/><path d="M4.5 4.5l5 5m0-5l-5 5"/></svg>';

/** @param {string} className @param {string} label @param {() => void} onClick @param {string} [text] */
function button(className, label, onClick, text = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.setAttribute('aria-label', label);
  b.textContent = text;
  b.addEventListener('click', e => { e.stopPropagation(); onClick(); });
  return b;
}

const metaText = d => `${formatClock(d.startMinutes)} · ${formatIn(d.inMinutes, lang())}`;
const colorOf = d => S.colorOf(S.ctx?.locationById.get(d.id));

function buildCard(d) {
  const card = document.createElement('div');
  card.className = 'greeting-card';
  card.style.setProperty('--status-color', colorOf(d));
  const link = document.createElement('a');
  link.className = 'greeting-text';
  link.href = `#/${d.id}`;
  link.addEventListener('click', close);
  const name = document.createElement('strong');
  name.textContent = d.name;                                   // Nutzerdaten: nie als HTML
  const meta = document.createElement('span');
  meta.textContent = metaText(d);
  link.append(name, meta);
  card.append(link);
  return card;
}

function buildStack(due) {
  const t = textFor(lang());
  const stack = document.createElement('div');
  stack.className = 'greeting-stack';
  const cards = (S.expanded ? due : due.slice(0, 1)).map(buildCard);
  const others = due.length - 1;
  if (others && !(S.expanded && isMobileUI())) {
    const more = button('greeting-more', `${others} ${t.more}`, toggleStack, S.expanded ? '−' : `+${others}`);
    more.setAttribute('aria-expanded', String(S.expanded));
    cards[0].append(more);
  }
  const x = button('greeting-close', t.close, close);
  x.innerHTML = CLOSE_ICON;
  cards[0].append(x);
  stack.append(...cards);
  if (others && !S.expanded) stack.append(buildEdges(due.slice(1, 1 + MAX_EDGES)));
  return stack;
}

/** Stapelkanten: tun dasselbe wie „+2“, deshalb für Tastatur und Vorleseprogramme nicht noch einmal */
function buildEdges(due) {
  const edges = button('greeting-edges', '', toggleStack);
  edges.tabIndex = -1;
  edges.setAttribute('aria-hidden', 'true');
  edges.append(...due.map(d => {
    const edge = document.createElement('i');
    edge.className = 'greeting-edge';
    edge.style.setProperty('--status-color', colorOf(d));
    return edge;
  }));
  return edges;
}

function toggleStack() {
  S.expanded = !S.expanded;
  render();
  /** @type {HTMLElement|null|undefined} */ (S.el?.querySelector('.greeting-more'))?.focus();   // neu gebaut: Tastatur bleibt an derselben Stelle
}

/** Kleiner Kreis mit Anzahl (ab 2); der Knopf darum ist die größere Tippfläche */
function buildDot(count) {
  const b = button('greeting-dot', countText(textFor(lang()), count), open);
  const dot = document.createElement('span');
  dot.textContent = count > 1 ? String(count) : '';
  b.append(dot);
  return b;
}

function open() { saveClosed({}); render(); }

function close() {
  const due = computeDue();
  saveClosed(markSent(S.closed, due, new Set(due.map(d => d.date))));
  S.expanded = false;
  render();
}

/** Zustand aus Terminen + „geschlossen“ ableiten. Neu gebaut wird nur, wenn sich mehr als die Restzeit ändert (Tastatur-Fokus bleibt, nichts blinkt). */
function render() {
  const tb = toolbar();
  if (!tb) return;
  const due = computeDue(), unseen = isUnseen(due, S.closed);
  const next = JSON.stringify([unseen, S.expanded, lang(), due.map(d => [d.id, colorOf(d)])]);
  if (next === S.shown) {
    S.el?.querySelectorAll('.greeting-text span').forEach((span, i) => { span.textContent = metaText(due[i]); });
    return;
  }
  S.shown = next;
  if (!due.length) { S.el?.remove(); S.el = null; return; }
  if (!S.el) {
    S.el = document.createElement('div');
    S.el.className = 'greeting';
    tb.prepend(S.el);                                            // vor dem Einstellungs-Menü: das liegt so darüber
  }
  S.el.replaceChildren(unseen ? buildStack(due) : buildDot(due.length));
}

/**
 * @param {GreetCtx} ctx appContext (locationById, bookmarks) — nach Phase 'app'
 * @param {(location: import('../shared/types.js').MakerSpace|undefined) => string} colorOf Statusfarbe (colours.js; durchgereicht, sonst lüde der Start ein Paket mehr)
 */
export async function initGreeting(ctx, colorOf) {
  if (new URLSearchParams(window.location.search).has('noui')) return;
  S.ctx = ctx;
  S.colorOf = colorOf;
  S.closed = loadClosed();
  // Die Leiste legt data-store.js an — ggf. erst nach dem Leerlauf-Start dieses Moduls: kurz warten (max. 10 s)
  for (let i = 0; i < 40 && !toolbar(); i++) await new Promise(r => setTimeout(r, 250));
  window.addEventListener('bookmarksChanged', render);
  document.addEventListener('pointerdown', e => {   // Mobile-UI: ein Tipp daneben klappt den Stapel zu
    if (S.expanded && isMobileUI() && !S.el?.contains(/** @type {Node} */ (e.target))) toggleStack();
  }, true);
  setInterval(render, REFRESH_MS);
  render();
}
