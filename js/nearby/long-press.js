// @ts-check
// long-press.js - „Lange tippen“ auf der Karte (Phone + Tablet; Leaf)
import { DOUBLE_TAP_MS } from '../shared/layout-mode.js';

const HOLD_MS = 500;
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
  let startX = 0, startY = 0, lastTap = 0, fired = false;
  const cancel = () => { clearTimeout(timer); timer = undefined; };

  container.addEventListener('touchstart', (e) => {
    cancel();
    fired = false;
    if (e.touches.length !== 1) return;   // zwei Finger: zoomen
    if (Date.now() - lastTap < DOUBLE_TAP_MS) return;   // zweiter Tipp: Doppeltippen-und-Ziehen zoomt (map-gestures.js)
    if (/** @type {HTMLElement} */ (e.target).closest(NOT_ON)) return;
    ({ clientX: startX, clientY: startY } = e.touches[0]);
    timer = setTimeout(() => { timer = undefined; fired = true; callback(startX, startY); }, HOLD_MS);
  }, { passive: true });

  container.addEventListener('touchmove', (e) => {
    const { clientX, clientY } = e.touches[0];
    if (Math.abs(clientX - startX) > MOVE_TOLERANCE || Math.abs(clientY - startY) > MOVE_TOLERANCE) cancel();
  }, { passive: true });

  // Nach dem langen Tippen folgt beim Loslassen kein Klick: er schlösse den eben geöffneten Umkreis gleich wieder
  container.addEventListener('touchend', (e) => {
    if (fired && e.cancelable) e.preventDefault();
    if (timer) lastTap = Date.now();
    cancel();
  }, { passive: false });
}
