// @ts-check
// connection-line.js — Verbindung vom markierten Listeneintrag zu seinem Pin: Linie und Schweif sind EIN Umriss (Desktop).
// Ein <div> in der Karten-Ebene LINE_PANE (Schein 500 → Linie 550 → Pins 600 → Popups 700), in Form geschnitten per clip-path.
// Rand und Schatten der Liste liegen über der Karte. Dieses Stück malt der Listenrahmen selbst (::after, main-components.css) mit derselben Form (--tail).

import { isPhone, isTouch } from '../shared/layout-mode.js';

const LINE_PANE = 'linePane';
const LINE_PANE_Z = 550;
const TAIL_WIDTH = 82;   // Schweif von der Listenkante bis zur Linie
const CORNER = 30;       // Umriss des Rahmens reicht so weit in die Liste (runde Ecke unten; wie viel davon gemalt wird, regelt das CSS)
const FRAME_LEFT = 14;   // so weit reicht das ::after des Rahmens nach links (= Schattenbreite, main-components.css)
const STEPS = 60;        // Stützstellen der Linie
const OVERLAP = 28;      // so weit vor dem Ende der Verengung beginnt schon der erste Bogen: der Schweif biegt mit
const SWING = 1.4;       // Schwung am Start: so viel früher biegt die Linie nach dem Schweif ab (0 = reine Bézierkurve)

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

/** Obere Flanke des Schweifs als Bézierkurve, ab der Listenkante nach links: beide Griffe 32 px lang, ein S ohne flaches Stück */
const flank = (/** @type {number} */ h, /** @type {number} */ w) => [{ x: 0, y: h }, { x: -32, y: h }, { x: -50, y: w }, { x: -TAIL_WIDTH, y: w }];

/** Parameter t der Flanke an der Stelle dx links der Listenkante (x fällt stetig mit t) @param {number} dx */
function flankT(dx) {
  let low = 0, high = 1;
  for (let i = 0; i < 24; i++) { const t = (low + high) / 2; if (onCurve(flank(0, 0), t).x > dx) low = t; else high = t; }
  return (low + high) / 2;
}

/**
 * Umriss des Schweifs: volle Höhe an der Listenkante (x), TAIL_WIDTH weiter links so dick wie die Linie. Je Seite EINE S-Kurve, dadurch kein Knick und kein Umschlag.
 * @param {number} x @param {number} y Mitte des Eintrags @param {number} h halbe Höhe des Eintrags @param {number} w halbe Dicke der Linie
 * @param {string} [rest] Umriss der Linie, wird am linken Ende eingefügt @param {number} [right] so weit geht die Fläche rechts von x weiter
 * @param {number} [cut] so viel fehlt am linken Ende: dort übernimmt die Linie (`linePath`), die schon abbiegen darf
 */
export function tailPath(x, y, h, w, rest = '', right = 0, cut = 0) {
  // Flanke bis zum Schnitt (de Casteljau); ohne Schnitt die ganze Kurve
  const [a, b, c] = flank(h, w), t = cut ? flankT(cut - TAIL_WIDTH) : 1;
  const mid = (/** @type {Point} */ from, /** @type {Point} */ to) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  const c1 = mid(a, b), c2 = mid(c1, mid(b, c)), end = onCurve(flank(h, w), t);
  const p = (/** @type {Point} */ q, /** @type {number} */ side) => xy(x + q.x, y + side * q.y);
  return `M${xy(x + right, y - h)}L${p(a, -1)}C${p(c1, -1)} ${p(c2, -1)} ${p(end, -1)}${rest}` +
    `L${p(end, 1)}C${p(c2, 1)} ${p(c1, 1)} ${p(a, 1)}L${xy(x + right, y + h)}Z`;
}

/** Sichtbare Breite des zweiten Bogens (vom Wendepunkt bis zum Pin): Anteil an der ganzen Breite (Schweif bis Pin) … */
const SECOND_SHARE = 0.2;
/** … aber mindestens so viele Pixel, und nie mehr als die Hälfte: der erste Bogen bleibt der größere. */
const SECOND_MIN = 60;

/**
 * Länge des zweiten Griffs (Anteil der Breite) zu einem sichtbaren Anteil des zweiten Bogens. Bei erstem Griff = ganze Breite und Griff k liegt der
 * Wendepunkt bei t = 1/(1+√k), der zweite Bogen nimmt dann 4·(√k/(1+√k))³ der Breite ein; hier nach k aufgelöst.
 * @param {number} share
 */
function handleFor(share) {
  const c = Math.cbrt(share / 4);
  return (c / (1 - c)) ** 2;
}

/**
 * Leitpunkte der Linie: eine Bézierkurve mit vier Punkten, an beiden Enden waagerecht (ohne gerades Stück am Pin). Erster Griff bis über den Pin,
 * der zweite so lang, dass der zweite Bogen die gewünschte Breite bekommt. Über 300 px Breite hat die Linie darum überall dieselbe Form.
 * Ohne Breite (Pin unter, über oder rechts vom Schweif) gibt es nichts aufzuteilen: dort eine runde Kehre, zwischen 100 und 20 px Breite
 * stufenlos gemischt, damit beim Verschieben der Karte nichts springt.
 * @param {Point} from @param {Point} to @returns {Point[]}
 */
export function guidePoints(from, to) {
  const width = from.x - to.x;
  const s = Math.max(0, Math.min(1, (100 - width) / 80)), turn = s * s * (3 - 2 * s);
  const mix = (/** @type {number} */ a, /** @type {number} */ b) => a + (b - a) * turn;
  const share = Math.min(0.5, Math.max(SECOND_SHARE, SECOND_MIN / Math.max(width, 1)));
  const first = mix(to.x, from.x - Math.max(220, 0.5 * Math.abs(to.y - from.y)));
  const second = mix(to.x + handleFor(share) * width, Math.min(from.x, to.x) - 250);
  return [from, { x: first, y: from.y }, { x: second, y: to.y }, to];
}

/** Punkt auf der Bézierkurve (de Casteljau, beliebig viele Leitpunkte) @param {Point[]} points @param {number} t @returns {Point} */
function onCurve(points, t) {
  if (points.length === 1) return points[0];
  return onCurve(points.slice(1).map((b, i) => ({ x: points[i].x + (b.x - points[i].x) * t, y: points[i].y + (b.y - points[i].y) * t })), t);
}

/**
 * Umriss der Linie: obere Kante bis zum Pin, runde Kappe, untere Kante zurück. Sie beginnt OVERLAP px vor dem Ende der Verengung und übernimmt
 * dort deren Dicke. Die Griffe zählen ab dem Ende des Schweifs, die Ankunft am Pin hängt also nicht von OVERLAP ab.
 * @param {Point} from Ende des Schweifs @param {Point} to Pin @param {number} w halbe Dicke @param {number} [h] halbe Höhe des Eintrags
 */
export function linePath(from, to, w, h = w) {
  const guides = [{ x: from.x + OVERLAP, y: from.y }, ...guidePoints(from, to).slice(1)];
  // Am Anfang dichter abtasten: dort läuft die Verengung zu Ende
  const near = Math.min(0.5, OVERLAP / (3 * Math.abs(guides[1].x - guides[0].x)));
  const ts = [...Array.from({ length: 12 }, (_, i) => near * i / 12), ...Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS).filter(t => t >= near)];
  const points = ts.map(t => {
    // t²(1−t)³ wirkt nur im vorderen Teil und ist an beiden Enden null: Anlauf und Ankunft bleiben waagerecht
    const { x, y } = onCurve(guides, t);
    return { x, y: y + (to.y - from.y) * SWING * t * t * (1 - t) ** 3 };
  });
  let run = 0;   // zurückgelegter Weg: so weit ist die Verengung noch nicht fertig
  const half = points.map((q, i) => {
    run += i ? Math.hypot(q.x - points[i - 1].x, q.y - points[i - 1].y) : 0;
    return run < OVERLAP ? onCurve(flank(h, w), flankT(OVERLAP - TAIL_WIDTH - run)).y : w;
  });
  const edge = (/** @type {number} */ side) => points.map(({ x, y }, i) => {
    // am Anfang genau waagerecht nach links, sonst stieße die Linie schief an den Schweif
    const a = points[Math.max(0, i - 1)], b = i ? points[Math.min(points.length - 1, i + 1)] : { x: x - 1, y }, dx = b.x - a.x, dy = b.y - a.y;
    const scale = side * half[i] / (Math.hypot(dx, dy) || 1);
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
  const own = item.getBoundingClientRect(), list = /** @type {HTMLElement} */ (item.parentElement).getBoundingClientRect();
  const top = snap(Math.max(own.top, list.top)), h = (snap(Math.min(own.bottom, list.bottom)) - top) / 2, w = weight / 2;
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
  line.style.clipPath = `path("${tailPath(x, y, h, w, linePath({ x: x - TAIL_WIDTH, y }, pinPoint(marker, area), w, h), 0, OVERLAP)}")`;
  frame = box;
  frame.style.setProperty('--tail', `path("${tailPath(FRAME_LEFT, top + h - snap(edge.top), h, w, '', CORNER)}")`);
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
