// @ts-check
// keyboard.js — Bedienung ohne Maus: macht aus <div>/<span> echte Knöpfe (Tabulator, Enter/Leertaste, Name für Vorlese-Programme). Leaf-Modul.
// Neue Knöpfe am besten gleich als <button> bauen; asButton() ist für Elemente, deren Aussehen am <div>/<span> hängt.

/**
 * Rolle „button“ plus Tabulator-Halt. Eine vorhandene Rolle „tooltip“ (Kennzeichen für die Microtip-Sprechblase) bleibt dahinter stehen: gelesen wird die erste.
 * @template {HTMLElement} T @param {T} el @param {{ name?: string, pressed?: boolean }} [o] name = gesprochener Name (nur nötig, wenn kein Text darin steht)
 * @returns {T}
 */
export function asButton(el, { name, pressed } = {}) {
  el.setAttribute('role', el.getAttribute('role')?.includes('tooltip') ? 'button tooltip' : 'button');
  el.tabIndex = 0;
  if (name) el.setAttribute('aria-label', name);
  if (pressed !== undefined) el.setAttribute('aria-pressed', String(pressed));
  return el;
}

/** Enter/Leertaste auf einem solchen Knopf = Klick (einmal je Seite; Kreise und Pins bedient Leaflet selbst) */
export function initKeyboard() {
  document.addEventListener('keydown', (e) => {
    const el = /** @type {HTMLElement} */ (e.target);
    if ((e.key !== 'Enter' && e.key !== ' ') || !el.matches?.('div[role^="button"], span[role^="button"]') || el.closest('#map')) return;
    e.preventDefault();
    e.stopPropagation();
    el.click();
  }, true);
}

/** Pfeiltasten wandern durch die Knöpfe eines Auswahlfelds, Escape schließt es @param {HTMLElement} box @param {() => void} onEscape */
export function arrowKeys(box, onEscape) {
  box.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step && e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (!step) { onEscape(); return; }
    const items = /** @type {HTMLElement[]} */ ([...box.querySelectorAll('[role^="button"]')]);
    items[(items.indexOf(/** @type {HTMLElement} */ (document.activeElement)) + step + items.length) % items.length]?.focus();
  });
}

/** Kurze Ansage für Vorlese-Programme, unsichtbar @param {string} text */
export function announce(text) {
  let box = document.getElementById('announcer');
  if (!box) {
    box = Object.assign(document.createElement('div'), { id: 'announcer', className: 'visually-hidden' });
    box.setAttribute('role', 'status');
    document.body.appendChild(box);
  }
  box.textContent = text;
}
