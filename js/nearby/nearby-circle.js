// @ts-check
// nearby-circle.js - Suchkreis auf der Karte: zeichnen, Radius animieren, mit der Maus verschieben

import AppConfig from '../shared/config.js';

const GROW_MS = 200;
const PANE = 'nearby';   // eigene Ebene über Pins und Kreisen (sie liegen mit darunter), unter Namensschildern und Popups
const PANE_Z = 640;
const SVG = 'http://www.w3.org/2000/svg';
/** Kreuz mit Pfeilen um den Nullpunkt: als Loch in der Fläche zeigt es, dass sich der Umkreis verschieben lässt */
const CROSS = 'M0-24 6.5-15H2.6V-2.6H15V-6.5L24 0 15 6.5V2.6H2.6V15H6.5L0 24-6.5 15H-2.6V2.6H-15V6.5L-24 0-15-6.5V-2.6H-2.6V-15H-6.5Z';
const CROSS_MIN_RADIUS = 36;   // px; kleiner füllte das Kreuz den Kreis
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
   * @param {() => void} [onGrab] beim Anfassen
   */
  constructor(map, onMoved, onGrab) {
    this.map = map;
    this.onMoved = onMoved;
    this.onGrab = onGrab;
    /** Während des Ziehens (nur im Testentwurf, nearest-mode.js) @type {((center: { lat: number, lng: number }) => void) | undefined} */
    this.onDrag = undefined;
    /** @type {any} */
    this.layer = null;
    this.isDragging = false;
    /** @type {(() => void) | null} */
    this.stopDragListeners = null;
    /** @type {Element | null} */
    this.mask = null;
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
    if (!this.map.getPane(PANE)) this.map.createPane(PANE).style.zIndex = String(PANE_Z);
    // Ziehen lässt sich nur mit Maus; am Finger lässt der Kreis Tipps durch, sonst wären die Pins darunter nicht zu treffen
    const canDrag = draggable && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    this.layer = L.circle([lat, lon], {
      radius,
      color: AppConfig.getHoverColor(),
      weight: 5,
      fillOpacity: 0.15,
      interactive: canDrag,
      bubblingMouseEvents: false,
      className: 'nearby-circle-draggable',
      pane: PANE
    }).addTo(this.map);
    if (canDrag) this.makeDraggable();
  }

  /** Liegt der Punkt im Umkreis? @param {any} latlng */
  contains(latlng) {
    return !!this.layer && this.map.distance(latlng, this.layer.getLatLng()) <= this.layer.getRadius();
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
    this.mask?.remove();
    this.mask = null;
  }

  /** Das Kreuz aus der Fläche schneiden; es bleibt gleich groß in der Mitte */
  cutCross() {
    const { layer } = this, path = /** @type {SVGPathElement} */ (layer.getElement());
    const mask = document.createElementNS(SVG, 'mask'), field = document.createElementNS(SVG, 'rect'), cross = document.createElementNS(SVG, 'path');
    mask.id = 'nearby-cross';
    mask.setAttribute('maskUnits', 'userSpaceOnUse');
    field.setAttribute('fill', '#fff');   // Masken rechnen in Helligkeit: weiß zeigt, schwarz schneidet aus
    cross.setAttribute('d', CROSS);
    mask.append(field, cross);
    path.ownerSVGElement?.append(mask);
    path.setAttribute('mask', 'url(#nearby-cross)');
    const place = () => {
      const { x, y } = layer._point, r = layer._radius + 4;
      for (const element of [mask, field]) {
        for (const [name, value] of Object.entries({ x: x - r, y: y - r, width: 2 * r, height: 2 * r })) element.setAttribute(name, String(value));
      }
      cross.setAttribute('transform', `translate(${x} ${y})`);
      cross.setAttribute('display', layer._radius < CROSS_MIN_RADIUS ? 'none' : 'inline');
    };
    const redraw = layer._updatePath;   // Leaflet meldet das Neuzeichnen (Zoom, Radius, Ziehen) nicht als Ereignis
    layer._updatePath = function () { redraw.call(this); place(); };
    place();
    this.mask = mask;
  }

  makeDraggable() {
    const { map, layer } = this;
    const container = map.getContainer();
    const setCursor = (/** @type {string} */ cursor) => { container.style.cursor = cursor; };
    this.cutCross();
    /** @type {any} */ let mouseStart = null;
    /** @type {any} */ let circleStart = null;

    // Alle Mausereignisse bleiben beim Umkreis, auch wenn er über Pins und Gruppen gezogen wird (sonst zeigten die ihre Namen)
    const path = layer.getElement();
    path?.addEventListener('pointerdown', (/** @type {PointerEvent} */ e) => path.setPointerCapture(e.pointerId));

    layer.on('mouseover', () => { if (!this.isDragging) setCursor('move'); });
    layer.on('mouseout', () => { if (!this.isDragging) setCursor(''); });
    layer.on('mousedown', (/** @type {any} */ e) => {
      this.isDragging = true;
      this.onGrab?.();
      mouseStart = e.latlng;
      circleStart = layer.getLatLng();
      map.dragging.disable();
      const el = layer.getElement();
      el?.classList.add('is-dragging');
      if (el) el.style.cursor = 'grabbing';
      setCursor('grabbing');
      L.DomEvent.stop(e.originalEvent);
    });

    // am document: das Ziehen geht auch außerhalb des Kreises weiter
    const onMove = (/** @type {MouseEvent} */ e) => {
      if (!this.isDragging) return;
      const { lat, lng } = map.mouseEventToLatLng(e);
      layer.setLatLng([circleStart.lat + lat - mouseStart.lat, circleStart.lng + lng - mouseStart.lng]);
      this.onDrag?.(layer.getLatLng());
    };
    const onUp = () => {
      if (!this.isDragging) return;
      this.isDragging = false;
      swallowClick();
      map.dragging.enable();
      const el = layer.getElement();
      el?.classList.remove('is-dragging');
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
