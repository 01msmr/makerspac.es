// @ts-check
// nearby-circle.js - Suchkreis auf der Karte: zeichnen, Radius animieren, mit der Maus verschieben

import AppConfig from '../shared/config.js';

const GROW_MS = 200;
const easeInOut = (/** @type {number} */ p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);

/** Zum Loslassen gehört noch ein Klick. Über einem Pin oder einer Gruppe gälte er der Karte, und die schlösse „In der Nähe“ */
function swallowClick() {
  const stop = (/** @type {Event} */ e) => e.stopPropagation();
  document.addEventListener('click', stop, { capture: true });
  setTimeout(() => document.removeEventListener('click', stop, { capture: true }));
}

export class SearchCircle {
  /**
   * @param {any} map Leaflet-Karte
   * @param {(center: { lat: number, lng: number }) => void} onMoved nach dem Verschieben
   */
  constructor(map, onMoved) {
    this.map = map;
    this.onMoved = onMoved;
    /** @type {any} */
    this.layer = null;
    this.isDragging = false;
    /** @type {(() => void) | null} */
    this.stopDragListeners = null;
  }

  /**
   * @param {number} lat @param {number} lon @param {number} km
   * @param {{ draggable?: boolean, animate?: boolean }} [o] draggable nur beim ersten Zeichnen wirksam
   */
  draw(lat, lon, km, { draggable = false, animate = false } = {}) {
    const radius = km * 1000;
    if (this.layer) {
      this.layer.setLatLng([lat, lon]);
      if (animate) this.animateTo(radius); else this.layer.setRadius(radius);
      return;
    }
    this.layer = L.circle([lat, lon], {
      radius,
      color: AppConfig.getHoverColor(),
      weight: 3,
      fillOpacity: 0.15,
      interactive: draggable,
      bubblingMouseEvents: false,
      className: 'nearby-circle-draggable',
      pane: 'overlayPane'
    }).addTo(this.map);
    if (draggable) this.makeDraggable();
  }

  /** @param {number} radius */
  animateTo(radius) {
    const layer = this.layer, from = layer.getRadius(), start = performance.now();
    const step = (/** @type {number} */ now) => {
      const progress = Math.min((now - start) / GROW_MS, 1);
      layer.setRadius(from + (radius - from) * easeInOut(progress));
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  remove() {
    this.stopDragListeners?.();
    this.stopDragListeners = null;
    this.isDragging = false;
    if (this.layer) this.map.removeLayer(this.layer);
    this.layer = null;
  }

  makeDraggable() {
    const { map, layer } = this;
    const container = map.getContainer();
    const setCursor = (/** @type {string} */ cursor) => { container.style.cursor = cursor; };
    /** @type {any} */ let mouseStart = null;
    /** @type {any} */ let circleStart = null;

    // Alle Mausereignisse bleiben beim Umkreis, auch wenn er über Pins und Gruppen gezogen wird (sonst zeigten die ihre Namen)
    const path = layer.getElement();
    path?.addEventListener('pointerdown', (/** @type {PointerEvent} */ e) => path.setPointerCapture(e.pointerId));

    layer.on('mouseover', () => { if (!this.isDragging) setCursor('move'); });
    layer.on('mouseout', () => { if (!this.isDragging) setCursor(''); });
    layer.on('mousedown', (/** @type {any} */ e) => {
      this.isDragging = true;
      mouseStart = e.latlng;
      circleStart = layer.getLatLng();
      map.dragging.disable();
      const el = layer.getElement();
      if (el) el.style.cursor = 'grabbing';
      setCursor('grabbing');
      L.DomEvent.stop(e.originalEvent);
    });

    // am document: das Ziehen geht auch außerhalb des Kreises weiter
    const onMove = (/** @type {MouseEvent} */ e) => {
      if (!this.isDragging) return;
      const { lat, lng } = map.mouseEventToLatLng(e);
      layer.setLatLng([circleStart.lat + lat - mouseStart.lat, circleStart.lng + lng - mouseStart.lng]);
    };
    const onUp = () => {
      if (!this.isDragging) return;
      this.isDragging = false;
      swallowClick();
      map.dragging.enable();
      const el = layer.getElement();
      if (el) el.style.cursor = '';
      setCursor('');
      this.onMoved(layer.getLatLng());
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    this.stopDragListeners = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
  }
}
