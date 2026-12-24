// map-gestures.js — Klick/Rechtsklick ins Leere schließt das Popup; Touch: Doppeltippen zoomt (1 Finger hinein, 2 Finger heraus)

import { isTouch } from '../shared/layout-mode.js';
import { clearStickyPopup, getLastMarkerTapTime } from './marker-manager.js';

const DOUBLE_TAP_MS = 350;
/** Zoom-Schritt je Doppeltippen: 2/3 Stufe (Faktor ≈ 1,59) — feiner dosierbar, dreimal = genau 2 Kachelstufen, also wieder scharfe Raster-Kacheln */
const ZOOM_STEP = 2 / 3;

/** @param {any} map */
export function initGestures(map) {
  map.on('click', (/** @type {any} */ e) => {
    // Touch: Leaflets Tap-Helper meldet den Klick am Karten-Container, nicht am Pin → prüfen, ob gerade ein Pin getippt wurde (dessen Klick kommt immer zuerst)
    if (isTouch() ? Date.now() - getLastMarkerTapTime() < DOUBLE_TAP_MS : !isEmptyMap(e, '.leaflet-marker-icon, .search-container')) return;
    clearStickyPopup();
  });
  // Rechtsklick ins Leere: „In der Nähe“ öffnet nearby-header.js, hier nur das Popup schließen
  map.on('contextmenu', (/** @type {any} */ e) => { if (isEmptyMap(e, '.leaflet-marker-icon')) clearStickyPopup(); });
  if (isTouch()) zoomOnDoubleTap(map);
}

/** @param {any} e Leaflet-Ereignis @param {string} occupied */
const isEmptyMap = (e, occupied) => !!e.originalEvent?.target && !e.originalEvent.target.closest(occupied);

/** Leaflets DoubleClickZoom braucht `dblclick`, das der Tap-Helper auf Touch-Geräten nicht erzeugt → selbst zählen @param {any} map */
function zoomOnDoubleTap(map) {
  const container = map.getContainer();
  let fingers = 0;                       // höchste Zahl gleichzeitiger Finger dieser Geste
  let hasMoved = false;
  let center = L.point(0, 0);            // zwischen den Fingern, in Karten-Koordinaten
  const lastTap = { 1: 0, 2: 0 };        // Zeit des letzten Tippens je Fingerzahl

  /** @param {Touch[]} touches */
  const middle = touches => {
    const box = container.getBoundingClientRect();
    const mean = (/** @type {'clientX' | 'clientY'} */ axis) => touches.reduce((sum, t) => sum + t[axis], 0) / touches.length;
    return L.point(mean('clientX') - box.left, mean('clientY') - box.top);
  };

  container.addEventListener('touchstart', (/** @type {TouchEvent} */ e) => {
    fingers = e.touches.length;
    hasMoved = false;
    center = middle([...e.touches]);
  }, { passive: true });

  container.addEventListener('touchmove', () => { hasMoved = true; }, { passive: true });

  container.addEventListener('touchend', (/** @type {TouchEvent} */ e) => {
    if (e.touches.length > 0 || (fingers !== 1 && fingers !== 2)) return;   // erst wenn alle Finger oben sind
    const isOccupied = fingers === 1 && /** @type {Element} */ (e.target).closest('.leaflet-marker-icon, .leaflet-popup, .search-container');
    const now = Date.now(), isDouble = now - lastTap[fingers] < DOUBLE_TAP_MS;
    lastTap[fingers] = hasMoved || isOccupied || isDouble ? 0 : now;
    if (hasMoved || isOccupied || !isDouble) return;
    map.setZoomAround(center, map.getZoom() + (fingers === 1 ? ZOOM_STEP : -ZOOM_STEP));
  }, { passive: true });
}
