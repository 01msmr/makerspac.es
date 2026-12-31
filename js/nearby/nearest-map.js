// @ts-check
// nearest-map.js — der Umkreis auf der Karte (mit Maus): Kreis, Mittelpunkt, Vorschau einer Größe, Ausschnitt und Blässe außerhalb.

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { nearbyRenderer } from './nearby-circle.js';
import { circleScope, framing, paintBeyond } from './nearby-radius.js';

/** @param {import('./nearest-mode.js').NearestContext} ctx */
export function radiusView(ctx) {
  const { map, circle } = ctx;
  /** Mittelpunkt und Vorschau beim Überfahren einer Größe @type {any} */
  let dot = null, preview = null;

  const drawCircle = (/** @type {boolean} */ animate = false) => {
    if (!ctx.at) return;
    circle.draw(ctx.at.lat, ctx.at.lng, ctx.at.km, { draggable: true, animate });
    circle.layer.setStyle({ weight: 2, dashArray: '6 6' });
    moveDot(ctx.at);
  };
  /** Punkt in der Mitte, in Randfarbe; in der Ebene des Umkreises, also unter Pins und Popups @param {{ lat: number, lng: number }} to */
  const moveDot = (to) => {
    dot ??= L.circleMarker([to.lat, to.lng], { radius: 4, stroke: false, fillOpacity: 1, fillColor: AppConfig.getHoverColor(), interactive: false, pane: 'nearby', renderer: nearbyRenderer(map), className: 'nearest-dot' }).addTo(map);
    dot.setLatLng([to.lat, to.lng]);
  };
  const showPreview = (/** @type {number} */ km) => {
    hidePreview();
    if (ctx.at && km !== ctx.at.km) preview = L.circle([ctx.at.lat, ctx.at.lng], { radius: km * 1000, fill: false, weight: 1, dashArray: '3 5', color: AppConfig.getHoverColor(), interactive: false, pane: 'nearby', renderer: nearbyRenderer(map) }).addTo(map);   // in der Ebene „overlay“ stand die Seite beim Zeichnen über 0,5 s
  };
  const hidePreview = () => { preview?.remove(); preview = null; };
  /** Überfahren oder Fokus zeigt, wie weit die Größe reicht @param {Element} el @param {number} km */
  const previewOn = (el, km) => {
    for (const on of ['mouseenter', 'focus']) el.addEventListener(on, () => showPreview(km));
    for (const off of ['mouseleave', 'blur']) el.addEventListener(off, hidePreview);
  };

  /** Breite, die die Liste rechts von der Karte verdeckt */
  const listWidth = () => {
    const box = document.querySelector('.search-container')?.getBoundingClientRect();
    return box ? map.getContainer().getBoundingClientRect().right - box.left : 0;
  };
  const inset = () => ({ right: listWidth() });
  /** @param {{ center: any, zoom: number } | null} view */
  const fly = (view) => {
    if (!view) return;
    const zoom = appContext.zoomManager;
    if (zoom) { zoom._isAutoZooming = true; zoom._userMoved = false; }
    map.once('moveend', () => { if (zoom) zoom._isAutoZooming = false; });
    map.flyTo(view.center, view.zoom, { duration: 0.8 });   // flyTo, nicht setView: nur so zeichnet der Kreis unterwegs mit (nearbyRenderer)
  };
  /** Nach Setzen, Ändern und Loslassen des Kreises: nur zoomen, wenn seine Spaces nicht gut zu sehen sind */
  const reframe = () => { if (ctx.at) fly(framing(map, circleScope(ctx.at, ctx.at.km, ctx.candidates()), inset())); };

  // Was außerhalb liegt, steht blasser da
  let paintFrame = 0;
  const paint = () => paintBeyond(ctx.at ? [ctx.at.lat, ctx.at.lng] : null, ctx.at?.km ?? 0);
  const paintSoon = () => { cancelAnimationFrame(paintFrame); paintFrame = requestAnimationFrame(paint); };
  map.on('moveend zoomend layeradd', () => { if (ctx.at) paintSoon(); });
  document.addEventListener('filterResultsChanged', () => { if (ctx.at) paintSoon(); });

  /** Alles vom Umkreis wieder von der Karte nehmen (ctx.at ist dann schon null) */
  const remove = () => {
    hidePreview();
    dot?.remove();
    dot = null;
    circle.remove();
    paint();
  };

  return { drawCircle, moveDot, hidePreview, previewOn, inset, fly, reframe, paintSoon, remove };
}
