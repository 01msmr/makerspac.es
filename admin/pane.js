// admin/pane.js — Seitenfenster rechts (Webseite zum Eintrag) mit ziehbarem Trenner. Es gibt EIN Fenster für alle Reiter: movePane() hängt
// Trenner und Fenster in das Layout (.sp-layout) des aktiven Reiters. Auf Touch/schmalen Fenstern (< 1100 px) keines: Links öffnen dort im neuen Tab.
// Breite ziehbar (oder ← → bei Fokus), wird gemerkt.
import { clampPaneWidth } from './spaces-lib.js';

const $ = id => document.getElementById(id);
const WIDTH_KEY = 'spaces-pane-w';
export const paneEnabled = () => !window.matchMedia?.('(pointer: coarse), (max-width: 1099px)').matches;
let paneUrl = '';

export function loadPane(url, title = '') {
  if (!/^https?:\/\/\S+$/.test(url || '')) return;
  if (url !== paneUrl) $('sp-frame').src = url;
  paneUrl = url;
  $('sp-pane-title').textContent = `${title ? title + ': ' : ''}${url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}`;
  document.querySelectorAll('.pane-link').forEach(a => a.setAttribute('aria-pressed', String(a.href === url)));
}

/** @param {string} [note] steht in der Kopfzeile des leeren Fensters */
export function clearPane(note = '') {
  if (paneUrl) $('sp-frame').src = 'about:blank';
  paneUrl = '';
  $('sp-pane-title').textContent = note;
}

/** Link, der im Seitenfenster öffnet (ohne Seitenfenster: neuer Tab) */
export function pageLink(content, url, title, className = 'pane-link') {
  const a = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener noreferrer', title: `${title}: ${url} — im Seitenfenster öffnen`, className });
  a.addEventListener('click', e => { if (paneEnabled()) { e.preventDefault(); loadPane(a.href, title); } });
  a.append(content);
  return a;
}

export function movePane(layout) {
  if ($('sp-split').parentElement !== layout) layout.append($('sp-split'), $('sp-pane'));
}

const setWidth = px => {
  const w = clampPaneWidth(px, document.documentElement.clientWidth);   // Fenster steht in voller Höhe über der ganzen Seite
  document.documentElement.style.setProperty('--sp-pane-w', `${w}px`);
  try { localStorage.setItem(WIDTH_KEY, String(w)); } catch { /* privater Modus */ }
};

// Zwei Spalten, sobald links Platz dafür ist (auch live beim Ziehen); Kopfzeile und Suche gehen über body.sp-wide mit
const TWO_COLUMNS = 910;
function watchColumns() {
  const areas = [$('sp-main'), $('inbox')];
  const watch = new ResizeObserver(() => document.body.classList.toggle('sp-wide', areas.some(a => a.clientWidth >= TWO_COLUMNS)));
  areas.forEach(a => watch.observe(a));
}

export function initPane() {
  let saved = 0;
  try { saved = Number(localStorage.getItem(WIDTH_KEY)) || 0; } catch { /* privater Modus */ }
  if (saved) document.documentElement.style.setProperty('--sp-pane-w', `${clampPaneWidth(saved, window.innerWidth)}px`);
  watchColumns();
  const split = $('sp-split');
  split.addEventListener('pointerdown', e => {
    e.preventDefault(); split.setPointerCapture(e.pointerId);
    const layout = split.parentElement;
    layout.classList.add('dragging');
    const move = ev => setWidth(document.documentElement.clientWidth - ev.clientX - split.offsetWidth / 2);
    const up = () => { layout.classList.remove('dragging'); split.removeEventListener('pointermove', move); split.removeEventListener('pointerup', up); split.removeEventListener('pointercancel', up); };
    split.addEventListener('pointermove', move); split.addEventListener('pointerup', up); split.addEventListener('pointercancel', up);
  });
  split.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); e.stopPropagation();
    setWidth($('sp-pane').offsetWidth + (e.key === 'ArrowLeft' ? 24 : -24));
  });
  $('sp-pane-tab').addEventListener('click', () => { if (paneUrl) window.open(paneUrl, '_blank', 'noopener'); });
}
