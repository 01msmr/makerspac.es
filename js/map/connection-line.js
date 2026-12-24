// @ts-check
// connection-line.js — Verbindung vom markierten Listeneintrag zu seinem Pin: Linie und Schweif sind EIN Umriss (Desktop).
// Ein <div> in der Karten-Ebene LINE_PANE (Schein 500 → Linie 550 → Pins 600 → Popups 700), in Form geschnitten per clip-path.
// Rand und Schatten der Liste liegen über der Karte. Dieses Stück malt der Listenrahmen selbst (::after, main-components.css) mit derselben Form (--tail).

import { isPhone, isTouch } from '../shared/layout-mode.js';

const LINE_PANE = 'linePane';
const LINE_PANE_Z = 550;
const TAIL_WIDTH = 76;   // Schweif von der Listenkante bis zur Linie
const RUN_UP = 12;       // danach läuft die Linie erst gerade weiter: böge sie gleich ab, wirkte der Schweif schief
const FRAME_LEFT = 14;   // so weit reicht das ::after des Rahmens nach links (= Schattenbreite, main-components.css)
const STEPS = 60;        // Stützstellen der Linie

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {{ item: HTMLElement, marker: any, color: string, weight: number }} Connection */

/** @type {import('leaflet').Map | null} */
let map = null;
/** @type {Connection | null} */
let current = null;
/** @type {HTMLElement | null} */
let line = null;
/** @type {HTMLElement | null} */
let frame = null;
let isZooming = false;

/** Auf ganze Gerätepixel, wie der Browser die Fläche des Eintrags zeichnet @param {number} v */
const snap = v => Math.round(v * devicePixelRatio) / devicePixelRatio;
const xy = (/** @type {number} */ x, /** @type {number} */ y) => `${+x.toFixed(2)} ${+y.toFixed(2)}`;

/**
 * Umriss des Schweifs: volle Höhe an der Listenkante (x), am linken Ende so dick wie die Linie.
 * Rechts der Kante reicht er 2 px in den Eintrag, unten mit einem Keil: der füllt die runde Ecke der Liste, wenn der Eintrag ganz unten steht.
 * @param {number} x @param {number} y Mitte des Eintrags @param {number} h halbe Höhe des Eintrags @param {number} w halbe Dicke der Linie
 * @param {string} [rest] Umriss der Linie, wird am linken Ende eingefügt
 */
export function tailPath(x, y, h, w, rest = '') {
  const p = (/** @type {number} */ dx, /** @type {number} */ dy) => xy(x + dx, y + dy);
  // Je Seite EINE S-Kurve: dadurch kein Knick und kein Umschlag am Wendepunkt. −40 und −26 = Länge der Griffe an Liste und Linie
  return `M${p(2, -h)}L${p(0, -h)}C${p(-40, -h)} ${p(-26, -w)} ${p(-TAIL_WIDTH, -w)}${rest}` +
    `L${p(-TAIL_WIDTH, w)}C${p(-26, w)} ${p(-40, h)} ${p(0, h)}L${p(28, h - 1)}L${p(2, .46 * h)}Z`;
}

/** Leitpunkte der Linie: waagerecht aus dem Schweif, seitlich an den Pin. Pin rechts vom Schweif: Bogen außen herum @param {Point} from @param {Point} to @returns {Point[]} */
export function guidePoints(from, to) {
  const isRight = to.x > from.x - 80;
  const points = [from, { x: isRight ? from.x - 60 : to.x, y: from.y }];
  if (isRight) points.push({ x: to.x - 240, y: (from.y + to.y) / 2 });
  if (Math.abs(to.x - from.x) > 30) points.push({ x: to.x + (isRight ? -80 : 80), y: to.y });
  return [...points, to];
}

/** Punkt auf der Bézierkurve (de Casteljau, beliebig viele Leitpunkte) @param {Point[]} points @param {number} t @returns {Point} */
function onCurve(points, t) {
  if (points.length === 1) return points[0];
  return onCurve(points.slice(1).map((b, i) => ({ x: points[i].x + (b.x - points[i].x) * t, y: points[i].y + (b.y - points[i].y) * t })), t);
}

/** Umriss der Linie: obere Kante bis zum Pin, runde Kappe, untere Kante zurück @param {Point} from @param {Point} to @param {number} w halbe Dicke */
export function linePath(from, to, w) {
  const guides = guidePoints({ x: from.x - RUN_UP, y: from.y }, to), points = [from, ...Array.from({ length: STEPS }, (_, i) => onCurve(guides, i / (STEPS - 1)))];
  const edge = (/** @type {number} */ side) => points.map(({ x, y }, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(STEPS, i + 1)], dx = b.x - a.x, dy = b.y - a.y, scale = side * w / (Math.hypot(dx, dy) || 1);
    return xy(x - dy * scale, y + dx * scale);
  });
  const back = edge(-1).reverse();
  return `L${edge(1).join('L')}A${w} ${w} 0 0 0 ${back.join('L')}`;
}

/** Wo der Pin gerade steht. Während des Zoomens schiebt ihn das CSS, dann zählt seine Lage auf dem Bildschirm @param {any} marker @param {DOMRect} area @returns {Point} */
function pinPoint(marker, area) {
  const icon = isZooming && marker._icon;
  if (!icon) return /** @type {any} */ (map).latLngToContainerPoint(marker.getLatLng());
  const box = icon.getBoundingClientRect(), [ax, ay] = marker.options.icon.options.iconAnchor;
  return { x: box.left + ax - area.left, y: box.top + ay - area.top };
}

function clear() {
  line?.remove();
  frame?.style.removeProperty('--tail');
  line = frame = null;
}

function draw() {
  if (!map || !current) return;
  const { item, marker, color, weight } = current;
  const box = /** @type {HTMLElement | null} */ (item.closest('.dropdown-main, .nearby-popover'));
  if (!box) { disconnect(); return; }   // Eintrag gibt es nicht mehr
  if (box !== frame) clear();

  // Nur der sichtbare Teil des Eintrags zählt (halb aus der Liste gescrollt)
  const row = item.getBoundingClientRect(), list = /** @type {HTMLElement} */ (item.parentElement).getBoundingClientRect();
  const top = snap(Math.max(row.top, list.top)), h = (snap(Math.min(row.bottom, list.bottom)) - top) / 2, w = weight / 2;
  if (h <= w) { clear(); return; }

  const area = map.getContainer().getBoundingClientRect(), edge = box.getBoundingClientRect();
  const x = edge.left - area.left, y = top + h - area.top, origin = map.containerPointToLayerPoint([0, 0]);
  if (!line) {
    line = document.createElement('div');
    line.className = 'connection-line';
    /** @type {HTMLElement} */ (map.getPane(LINE_PANE)).append(line);
  }
  line.style.left = `${origin.x}px`;
  line.style.top = `${origin.y}px`;
  line.style.background = color;
  line.style.clipPath = `path("${tailPath(x, y, h, w, linePath({ x: x - TAIL_WIDTH, y }, pinPoint(marker, area), w))}")`;
  frame = box;
  frame.style.setProperty('--tail', `path("${tailPath(FRAME_LEFT, top + h - snap(edge.top), h, w)}")`);
  frame.style.setProperty('--tail-color', color);
}

/** Eintrag mit seinem Pin verbinden; erneut aufrufen, wenn sich die Liste bewegt hat. Der Karte folgt die Linie von selbst. @param {HTMLElement} item @param {any} marker @param {string} color @param {number} weight */
export function connect(item, marker, color, weight) {
  if (isTouch() || isPhone()) return;
  current = { item, marker, color, weight };
  draw();
}

export function disconnect() {
  current = null;
  clear();
}

/** @param {import('leaflet').Map} leafletMap */
export function initConnectionLine(leafletMap) {
  map = leafletMap;
  map.createPane(LINE_PANE).style.zIndex = String(LINE_PANE_Z);
  const follow = () => { if (isZooming) { draw(); requestAnimationFrame(follow); } };
  // Direkt im Ereignis zeichnen, nicht erst im nächsten Bild: sonst hinkt die Linie der gezogenen Karte nach
  map.on('move moveend', draw);
  map.on('zoomstart', () => { if (!isZooming) { isZooming = true; requestAnimationFrame(follow); } });
  map.on('zoomanim', () => queueMicrotask(draw));   // erst nach allen Zuhörern: dann steht auch der Pin an seinem neuen Platz
  map.on('zoomend', () => { isZooming = false; draw(); });
}
