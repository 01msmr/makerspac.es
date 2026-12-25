// @ts-check
// smooth-zoom.js — Versuch: Mausrad und Trackpad zoomen stufenlos (Bild für Bild) statt in Stufen. Nur mit „?smooth[=Tempo]“ in der Adresse
// oder „/smooth“ im Suchfeld (lazy). Die Kreise gruppieren schon während der Bewegung neu, je erreichter Stufe.
// Nutzt interne Funktionen (Leaflet 1.9.4: _stop, _moveStart, _move, _moveEnd; markercluster: _zoomEnd): bei einem Update prüfen.

const PX_PER_LEVEL = 120;        // eine Mausrad-Raste (≈ 100 px) ≈ 0,8 Stufen
const PINCH_PX_PER_LEVEL = 60;   // Spreizen auf dem Trackpad: kommt als Rad mit ctrlKey und kleinen Werten
const MAX_STEP_PX = 240;         // ein einzelnes Ereignis springt nie weiter als zwei Stufen
const EASE_MS = 60;              // so weich läuft die Karte dem Ziel nach

/** @type {(() => void) | null} */
let stop = null;

/**
 * An bzw. aus. Steht die Karte fest (eingebetteter Hintergrund), bleibt sie es.
 * @param {{ map: any, zoomManager: any, clusterGroup: any }} app
 * @param {number} [speed] 1 = Grundtempo
 * @returns {boolean} true = jetzt stufenlos
 */
export function toggleSmoothZoom(app, speed = 1) {
  if (stop) { stop(); stop = null; return false; }
  if (!app.map.scrollWheelZoom.enabled()) return false;
  stop = start(app, speed);
  return true;
}

/** @param {{ map: any, zoomManager: any, clusterGroup: any }} app @param {number} speed */
function start({ map, zoomManager, clusterGroup }, speed) {
  map.scrollWheelZoom.disable();
  const snap = zoomManager.setZoomSnap(0);   // sonst rundet der nächste setView die Zwischenstufe weg
  let target = 0, frame = 0, last = 0, level = 0;
  let anchor = /** @type {any} */ (null), latlng = /** @type {any} */ (null), own = /** @type {any} */ (null);

  const container = map.getContainer();
  /** Bewegung vorbei (auch abgebrochen): Übergänge der Kreise wieder wie sonst */
  const rest = () => { frame = 0; container.classList.remove('smooth-zooming'); };
  const finish = () => { if (!frame) return; cancelAnimationFrame(frame); rest(); map._moveEnd(true); };

  /** @param {number} now */
  const step = now => {
    // Jemand anderes hat die Karte bewegt (Ziehen, Auto-Zoom, Tasten): dessen Fahrt gilt
    if (own && (map.getZoom() !== own.zoom || !map.getCenter().equals(own.center))) { rest(); return; }
    const dt = last ? Math.min(Math.max(now - last, 0), 50) : 16;
    last = now;
    let zoom = map.getZoom() + (target - map.getZoom()) * (1 - Math.exp(-dt / EASE_MS));
    const done = Math.abs(target - zoom) < 0.005;
    if (done) zoom = target;
    const offset = anchor.subtract(map.getSize().divideBy(2));   // der Punkt unter der Maus bleibt stehen
    map._move(map.unproject(map.project(latlng, zoom).subtract(offset), zoom), zoom);
    own = { zoom: map.getZoom(), center: map.getCenter() };
    if (Math.round(zoom) !== level) { level = Math.round(zoom); clusterGroup?._zoomEnd(); }   // Kreise teilen/verschmelzen unterwegs
    frame = requestAnimationFrame(step);
    if (done) finish();
  };

  /** @param {WheelEvent} e */
  const onWheel = e => {
    e.preventDefault();
    const raw = e.deltaY * (e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? MAX_STEP_PX : 1);   // Zeilen/Seiten → Pixel
    if (!raw || map._animatingZoom) return;
    const px = Math.max(-MAX_STEP_PX, Math.min(MAX_STEP_PX, raw));
    const begin = !frame;
    if (begin) {
      map._stop();
      target = map.getZoom(); level = Math.round(target); own = null; last = 0;
      container.classList.add('smooth-zooming');
      map._moveStart(true, false);
    }
    anchor = map.mouseEventToContainerPoint(e);
    latlng = map.containerPointToLatLng(anchor);
    target = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), target - px * speed / (e.ctrlKey ? PINCH_PX_PER_LEVEL : PX_PER_LEVEL)));
    if (begin) frame = requestAnimationFrame(step);
  };

  container.addEventListener('wheel', onWheel, { passive: false });
  return () => {
    finish();
    container.removeEventListener('wheel', onWheel);
    zoomManager.setZoomSnap(snap);
    map.scrollWheelZoom.enable();
    if (snap) map.setZoom(Math.round(map.getZoom()), { animate: false });   // zurück auf eine ganze Stufe
  };
}
