// @ts-check
// long-press.js - Finger-Gesten auf der Karte: „lange tippen“ und „einzeln tippen“ (Phone + Tablet; Leaf)

const HOLD_MS = 500;
const DOUBLE_TAP_MS = 350;
const MOVE_TOLERANCE = 12;   // px, darüber ist es Verschieben
const NOT_ON = '.leaflet-marker-icon, .leaflet-popup, .leaflet-control-container';

/**
 * Eigener Detektor statt Leaflets tapHold: Der ist im iOS-Safari-Tab unzuverlässig (Safaris eigener Long-Press feuert bei ~500 ms ein
 * touchcancel und bricht tapHold ab). Deshalb hier bewusst KEIN touchcancel-Listener — der Finger liegt noch auf dem Glas, und die
 * System-UI (Lupe/Auswahl) ist per CSS unterdrückt (#map user-select/touch-callout). Abbruch nur bei touchend oder Bewegung.
 * @param {HTMLElement} container
 * @param {(x: number, y: number) => void} callback Bildschirm-Koordinaten
 */
export function onLongPress(container, callback) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  let startX = 0, startY = 0, lastTap = 0;
  const cancel = () => { clearTimeout(timer); timer = undefined; };

  container.addEventListener('touchstart', (e) => {
    cancel();
    if (e.touches.length !== 1) return;   // zwei Finger: zoomen
    if (Date.now() - lastTap < DOUBLE_TAP_MS) return;   // zweiter Tipp: Doppeltippen-und-Ziehen zoomt (map-gestures.js)
    if (/** @type {HTMLElement} */ (e.target).closest(NOT_ON)) return;
    ({ clientX: startX, clientY: startY } = e.touches[0]);
    timer = setTimeout(() => { timer = undefined; callback(startX, startY); }, HOLD_MS);
  }, { passive: true });

  container.addEventListener('touchmove', (e) => {
    const { clientX, clientY } = e.touches[0];
    if (Math.abs(clientX - startX) > MOVE_TOLERANCE || Math.abs(clientY - startY) > MOVE_TOLERANCE) cancel();
  }, { passive: true });

  container.addEventListener('touchend', () => { if (timer) lastTap = Date.now(); cancel(); }, { passive: true });
}

/**
 * Ein einzelner Tipp wirkt erst, wenn kein zweiter folgt (wie bei Google und Apple Maps): Doppeltippen ist Zoomen, sonst nichts.
 * Mit der Maus wirkt der Klick sofort.
 * @param {HTMLElement} container
 * @returns {(action: () => void) => void} im click-Ereignis aufrufen
 */
export function singleTap(container) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  let started = 0, ended = 0, isSecond = false;
  container.addEventListener('touchstart', () => {
    clearTimeout(timer);
    started = Date.now();
    isSecond = started - ended < DOUBLE_TAP_MS;
  }, { passive: true, capture: true });
  container.addEventListener('touchend', () => { ended = Date.now(); }, { passive: true, capture: true });
  return action => {
    if (Date.now() - started > 1000) action();                      // kein Finger im Spiel
    else if (!isSecond) timer = setTimeout(action, DOUBLE_TAP_MS);
  };
}
