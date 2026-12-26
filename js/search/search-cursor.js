// @ts-check
// search-cursor.js — der Cursor blinkt im Suchfeld, solange ihn nichts anderes braucht: So sieht man am Desktop jederzeit, dass man tippen kann. Leaf-Modul.
// Er kehrt nur auf eine Handlung des Nutzers zurück (Mausklick, Buchstabe), nie von selbst, z. B. nach einer Kartenfahrt: Das risse ihn aus dem, was gerade bedient wird.

/** Felder und offene Fenster, die den Cursor selbst brauchen („In der Nähe“ nicht: dort sucht man weiter) */
const FIELDS = 'input, select, textarea';
const WINDOWS = '[aria-modal="true"], .filter-popover, .sync-dialog-overlay, .settings-popover:not(.is-hidden, .is-closing, .nearby-popover)';

const isFree = () => !document.activeElement?.closest(FIELDS) && !document.querySelector(WINDOWS);

/** @param {() => void} focusSearch setzt den Cursor ins Suchfeld (nur am Desktop) */
export function keepCursorInSearch(focusSearch) {
  // Nach jedem Mausklick, sobald er verarbeitet ist (Karte und Pins holen sich den Cursor, Fenster schließen sich). Markierter Text bleibt markiert.
  document.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') setTimeout(() => { if (isFree() && getSelection()?.isCollapsed) focusSearch(); });
  }, true);

  // Nach der Bedienung per Tastatur: Der erste Buchstabe landet schon im Suchfeld
  document.addEventListener('keydown', (e) => {
    if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[\p{L}\p{N}]$/u.test(e.key) && isFree()) focusSearch();
  });
}
