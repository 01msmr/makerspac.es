// map-gestures.js — Klick/Rechtsklick ins Leere schließt das Popup (Touch: ein Tipp erst, wenn kein zweiter folgt, das Popup schrumpft solange schon; meldet `singletap`); Touch: Doppeltippen zoomt (1 Finger hinein, 2 Finger heraus),
// Doppeltippen und gedrückt ziehen zoomt stufenlos (ein Daumen: runter hinein, hoch heraus)

import { isTouch } from '../shared/layout-mode.js';
import { clearStickyPopup, getLastMarkerTapTime, stickyPopup } from './marker-manager.js';
const DOUBLE_TAP_MS = 300;   // wie in long-press.js (nachgeladen: kein Import von dort)
/** Zoom-Schritt je Doppeltippen: 2/3 Stufe (Faktor ≈ 1,59) — feiner dosierbar, dreimal = genau 2 Kachelstufen, also wieder scharfe Raster-Kacheln */
const ZOOM_STEP = 2 / 3;
const DRAG_PX_PER_LEVEL = 128;   // wie MapLibre
const DRAG_START_PX = 8;         // darunter ist es noch ein Doppeltippen

/** @param {any} map @param {any} [clusterGroup] */
export function initGestures(map, clusterGroup) {
  const onSingleTap = singleTap(map.getContainer());
  map.on('click', (/** @type {any} */ e) => {
    // Touch: Leaflets Tap-Helper meldet den Klick am Karten-Container, nicht am Pin → prüfen, ob gerade ein Pin getippt wurde (dessen Klick kommt immer zuerst)
    const keep = isTouch() ? Date.now() - getLastMarkerTapTime() < DOUBLE_TAP_MS : !isEmptyMap(e, '.leaflet-marker-icon, .search-container');
    const popup = keep ? null : stickyPopup();
    onSingleTap(() => {
      if (!keep) clearStickyPopup();
      map.fire('singletap', { latlng: e.latlng, originalEvent: e.originalEvent });   // „In der Nähe“ (nearby-header.js)
    }, popup ? () => {
      // Sofort zeigen, dass der Tipp ankam (popup-scale.js); geschlossen wird erst, wenn kein zweiter folgt
      map.fire('popupdismiss', { popup, duration: DOUBLE_TAP_MS });
      return () => map.fire('popupstay', { popup });
    } : undefined);
  });
  // Rechtsklick ins Leere: „In der Nähe“ öffnet nearby-header.js, hier nur das Popup schließen
  map.on('contextmenu', (/** @type {any} */ e) => { if (isEmptyMap(e, '.leaflet-marker-icon')) clearStickyPopup(); });
  if (isTouch()) {
    zoomOnDoubleTap(map);
    zoomOnTapDrag(map, clusterGroup);
  }
}

/**
 * Ein einzelner Tipp wirkt erst, wenn kein zweiter folgt (wie bei Google und Apple Maps): Doppeltippen ist Zoomen, sonst nichts.
 * `announce` läuft sofort und liefert das Zurücknehmen für den Fall, dass doch ein Finger folgt. Mit der Maus wirkt der Klick sofort.
 * @param {HTMLElement} container
 * @returns {(action: () => void, announce?: () => () => void) => void} im click-Ereignis aufrufen
 */
function singleTap(container) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  /** @type {(() => void) | undefined} */
  let undo;
  let started = 0, ended = -DOUBLE_TAP_MS, isSecond = false;
  container.addEventListener('touchstart', (e) => {
    clearTimeout(timer);
    undo?.();
    undo = undefined;
    started = Date.now();
    isSecond = e.timeStamp - ended < DOUBLE_TAP_MS;
  }, { passive: true, capture: true });
  container.addEventListener('touchend', (e) => { ended = e.timeStamp; }, { passive: true, capture: true });
  return (action, announce) => {
    if (Date.now() - started > 1000) action();   // kein Finger im Spiel
    else if (!isSecond) {
      undo = announce?.();
      timer = setTimeout(() => { undo = undefined; action(); }, DOUBLE_TAP_MS);
    }
  };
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

/** Zweiter Tipp bleibt liegen und zieht: Der Punkt darunter bleibt stehen, die Karte verschiebt sich nicht @param {any} map @param {any} [clusterGroup] */
function zoomOnTapDrag(map, clusterGroup) {
  const container = map.getContainer();
  let tapStart = 0, tapEnd = 0, frame = 0, level = 0, next = 0;
  /** @type {{ y: number, point: any, zoom: number, offset: any, latlng: any, dragging: boolean, moving: boolean } | null} */
  let gesture = null;

  const apply = () => {
    frame = 0;
    if (!gesture) return;
    map._move(map.unproject(map.project(gesture.latlng, next).subtract(gesture.offset), next), next);
    if (Math.round(next) !== level) { level = Math.round(next); clusterGroup?._zoomEnd(); }   // Kreise teilen/verschmelzen unterwegs
  };
  const finish = () => {
    if (!gesture) return;
    if (frame) { cancelAnimationFrame(frame); apply(); }
    if (gesture.moving) { container.classList.remove('smooth-zooming'); map._moveEnd(true); }
    if (gesture.dragging) map.dragging.enable();
    gesture = null;
    tapEnd = 0;
  };

  // capture: vor Leaflets eigenen Zuhörern, damit das Verschieben gar nicht erst beginnt
  container.addEventListener('touchstart', (/** @type {TouchEvent} */ e) => {
    finish();   // zweiter Finger: Ab hier gilt das Spreizen
    tapStart = e.touches.length === 1 && !/** @type {Element} */ (e.target).closest('.leaflet-marker-icon, .leaflet-popup, .search-container') ? e.timeStamp : 0;
    if (!tapStart || tapStart - tapEnd >= DOUBLE_TAP_MS || !map.touchZoom.enabled()) return;
    const box = container.getBoundingClientRect(), { clientX, clientY } = e.touches[0];
    const point = L.point(clientX - box.left, clientY - box.top);
    gesture = { y: clientY, point, zoom: 0, offset: null, latlng: null, dragging: map.dragging.enabled(), moving: false };
    if (gesture.dragging) map.dragging.disable();
    e.preventDefault();   // diesen Tipp behandeln wir selbst: sonst legt iOS beim Halten seine Textlupe über die Karte
  }, { capture: true, passive: false });

  container.addEventListener('touchmove', (/** @type {TouchEvent} */ e) => {
    if (!gesture || e.touches.length !== 1) { tapStart = 0; return; }
    e.preventDefault();
    const dy = e.touches[0].clientY - gesture.y;
    if (!gesture.moving) {
      if (Math.abs(dy) < DRAG_START_PX) return;
      gesture.moving = true;
      map._stop();   // zuerst: eine laufende Fahrt soll nicht weiterzoomen
      gesture.zoom = map.getZoom();
      gesture.offset = gesture.point.subtract(map.getSize().divideBy(2));
      gesture.latlng = map.containerPointToLatLng(gesture.point);
      level = Math.round(gesture.zoom);
      container.classList.add('smooth-zooming');
      map._moveStart(true, false);
    }
    next = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), gesture.zoom + dy / DRAG_PX_PER_LEVEL));
    frame ||= requestAnimationFrame(apply);
  }, { capture: true, passive: false });

  const release = (/** @type {Event} */ e) => {   // timeStamp = Zeit der Berührung: ein ausgelasteter Rechner streckt die Abstände nicht
    tapEnd = tapStart && e.timeStamp - tapStart < DOUBLE_TAP_MS ? e.timeStamp : 0;
    tapStart = 0;
    finish();
  };
  container.addEventListener('touchend', release, { capture: true, passive: true });
  container.addEventListener('touchcancel', release, { capture: true, passive: true });
  // Halten beim zweiten Tipp ist kein „langes Tippen“: kein contextmenu (Android bzw. Leaflets tapHold) → sonst öffnet „In der Nähe“
  container.addEventListener('contextmenu', (/** @type {Event} */ e) => { if (gesture) { e.preventDefault(); e.stopImmediatePropagation(); } }, { capture: true });
}
