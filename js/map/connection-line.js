// @ts-check
// connection-line.js — Verbindung vom markierten Listeneintrag zu seinem Pin: Schweif und Linie (Desktop).
// Ein <svg> in der Karten-Ebene LINE_PANE (Schein 500 → Pins 600 → Umkreis 640 → Linie 645 → Ziel-Pin 648 → Popups 700) mit zwei Pfaden: der Schweif als Fläche, die Linie als Strich.
// Beim Wechsel zum nächsten Eintrag sitzt der Schweif sofort an ihm (er darf der Liste nie nachlaufen); nur das Ende am Pin gleitet zum nächsten Pin.
// Rand und Schatten der Liste liegen über der Karte. Dieses Stück malt der Listenrahmen selbst (::after, main-components.css) mit derselben Form (--tail).

import { isMobileUI, isPhone, isTouch } from '../shared/layout-mode.js';

const LINE_PANE = 'linePane';
const LINE_PANE_Z = 645;              // über Pins (600) und Umkreis „In der Nähe“ (640)
const PIN_PANE = 'linePinPane';       // darüber der Pin, an dem die Linie gerade endet (unter Namensschildern 650 und Popups 700)
/** @type {HTMLElement | null} */ let lifted = null;

/** Der Ziel-Pin tritt hervor, solange die Linie steht; danach zurück zu den anderen @param {HTMLElement | null} icon */
function lift(icon) {
  const front = /** @type {HTMLElement} */ (map?.getPane(PIN_PANE));
  if (lifted && lifted !== icon && lifted.parentElement === front) map?.getPane('markerPane')?.append(lifted);
  lifted = icon;
  if (icon && icon.parentElement !== front) front.append(icon);
}
const TAIL_WIDTH = 82;   // Schweif von der Listenkante bis zur Linie
const CORNER = 30;       // Umriss des Rahmens reicht so weit in die Liste (runde Ecke unten; wie viel davon gemalt wird, regelt das CSS)
const FRAME_LEFT = 20;   // so weit reicht das ::after des Rahmens nach links (= Reichweite des Schattens nach links, main-components.css)
const TUCK = 4;          // so weit setzt der Schweif hinter der Listenkante an; der Eintrag hat dort dieselbe Farbe (weiter rechts blitzte oben und unten der Rand durch)
const BEND_STEPS = 12;   // Stützstellen des mitbiegenden Schweifendes
const SVG = 'http://www.w3.org/2000/svg';
const OVERLAP = 28;      // so weit vor dem Ende der Verengung beginnt schon der erste Bogen: der Schweif biegt mit
const GLIDE_MS = 120;    // so lange gleiten Schweif und Linie zum nächsten Eintrag
const GAP_MS = 150;      // so lange gilt die eben gelöste Verbindung noch als Start (Maus zwischen zwei Einträgen)

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {{ item: HTMLElement, marker: any, color: string, weight: number }} Connection */
/** Gezeichnetes Ende der Linie: welche Liste, wo am Pin @typedef {{ box: HTMLElement, pin: Point }} Pose */

/** @type {import('leaflet').Map | null} */
let map = null;
/** @type {Connection | null} */
let current = null;
/** @type {SVGSVGElement | null} */
let line = null;
/** @type {HTMLElement | null} */
let frame = null;
let isZooming = false;
/** @type {Pose | null} */ let shown = null;
/** @type {{ pose: Pose, at: number } | null} */ let gone = null;
/** Laufendes Gleiten: von wo und seit wann @type {{ from: Pose, start: number } | null} */ let glide = null;

/** Auf ganze Gerätepixel, wie der Browser die Fläche des Eintrags zeichnet @param {number} v */
const snap = v => Math.round(v * devicePixelRatio) / devicePixelRatio;
const xy = (/** @type {number} */ x, /** @type {number} */ y) => `${+x.toFixed(2)} ${+y.toFixed(2)}`;

/** Obere Flanke des Schweifs als Bézierkurve, ab der Listenkante nach links: beide Griffe 32 px lang, ein S ohne flaches Stück */
const flank = (/** @type {number} */ h, /** @type {number} */ w) => [{ x: 0, y: h }, { x: -32, y: h }, { x: -30, y: w }, { x: -TAIL_WIDTH, y: w }];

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
  const c1 = lerp(a, b, t), c2 = lerp(c1, lerp(b, c, t), t), end = onCurve(flank(h, w), t);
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

const between = (/** @type {Point} */ to, /** @type {Point} */ from) => ({ x: to.x - from.x, y: to.y - from.y });
const lerp = (/** @type {Point} */ a, /** @type {Point} */ b, /** @type {number} */ t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Punkt auf der Bézierkurve (de Casteljau, beliebig viele Leitpunkte) @param {Point[]} points @param {number} t @returns {Point} */
function onCurve(points, t) {
  if (points.length === 1) return points[0];
  return onCurve(points.slice(1).map((b, i) => lerp(points[i], b, t)), t);
}

/**
 * Die Linie in zwei Teilen. `bend`: die ersten OVERLAP px, in denen der Schweif noch schmaler wird und schon abbiegt (Umriss, gehört in `tailPath`).
 * `stroke`: der Rest als Strich fester Dicke, eine Bézierkurve aus vier Punkten, abgeschnitten an der Stelle, an der die Verengung endet.
 * Die Griffe zählen ab dem Ende des Schweifs, die Ankunft am Pin hängt also nicht von OVERLAP ab.
 * @param {Point} from Ende des Schweifs @param {Point} to Pin @param {number} w halbe Dicke @param {number} [h] halbe Höhe des Eintrags
 */
export function linePath(from, to, w, h = w) {
  const curve = [{ x: from.x + OVERLAP, y: from.y }, ...guidePoints(from, to).slice(1)];
  const [p0, p1, p2, p3] = curve;
  // Abtasten, bis der zurückgelegte Weg OVERLAP erreicht; den letzten Punkt genau dorthin setzen
  const step = Math.min(0.5, OVERLAP / (3 * Math.abs(p1.x - p0.x))) / BEND_STEPS;
  const points = [{ ...p0, t: 0, run: 0 }];
  let last = points[0];
  while (last.run < OVERLAP && last.t < 1) {
    const t = Math.min(1, last.t + step), q = onCurve(curve, t);
    last = { ...q, t, run: last.run + Math.hypot(q.x - last.x, q.y - last.y) };
    points.push(last);
  }
  const before = points[points.length - 2];
  const cut = last.run > OVERLAP ? before.t + (last.t - before.t) * (OVERLAP - before.run) / (last.run - before.run) : last.t;
  points[points.length - 1] = { ...onCurve(curve, cut), t: cut, run: Math.min(last.run, OVERLAP) };

  const slope = [between(p1, p0), between(p2, p1), between(p3, p2)];   // Richtung der Kurve
  const edge = (/** @type {number} */ side) => points.map(({ x, y, t, run }) => {
    const d = onCurve(slope, t), half = onCurve(flank(h, w), flankT(OVERLAP - TAIL_WIDTH - run)).y, scale = side * half / (Math.hypot(d.x, d.y) || 1);
    return xy(x - d.y * scale, y + d.x * scale);
  });
  // Rest der Kurve ab `cut` (de Casteljau)
  const a = lerp(p0, p1, cut), b = lerp(p1, p2, cut), c = lerp(p2, p3, cut), d = lerp(a, b, cut), e = lerp(b, c, cut), start = lerp(d, e, cut);
  return {
    bend: `L${edge(1).join('L')}L${edge(-1).reverse().join('L')}`,
    stroke: `M${xy(start.x, start.y)}C${xy(e.x, e.y)} ${xy(c.x, c.y)} ${xy(p3.x, p3.y)}`,
  };
}

/** Wo der Pin gerade steht. Während des Zoomens schiebt ihn das CSS, dann zählt seine Lage auf dem Bildschirm @param {any} marker @param {DOMRect} area @returns {Point} */
function pinPoint(marker, area) {
  const icon = isZooming && marker._icon;
  if (!icon) return /** @type {any} */ (map).latLngToContainerPoint(marker.getLatLng());
  const box = icon.getBoundingClientRect(), [ax, ay] = marker.options.icon.options.iconAnchor;
  return { x: box.left + ax - area.left, y: box.top + ay - area.top };
}

function clear() {
  lift(null);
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

  // Nur der sichtbare Teil des Eintrags zählt (halb aus der Liste gescrollt oder unter die haftende Länder-Zeile)
  const own = item.getBoundingClientRect(), parent = /** @type {HTMLElement} */ (item.parentElement), list = parent.getBoundingClientRect();
  const pinned = /** @type {HTMLElement | null} */ (parent.querySelector('.country-group-header'))?.offsetHeight ?? 0;
  const top = snap(Math.max(own.top, list.top + pinned)), h = (snap(Math.min(own.bottom, list.bottom)) - top) / 2, w = weight / 2;
  if (h <= w) { clear(); return; }

  const area = map.getContainer().getBoundingClientRect(), edge = box.getBoundingClientRect();
  const x = edge.left - area.left, y = top + h - area.top, origin = map.containerPointToLayerPoint([0, 0]);
  const pin = glided(box, pinPoint(marker, area));
  shown = { box, pin };
  if (!line) {
    line = document.createElementNS(SVG, 'svg');
    line.setAttribute('class', 'connection-line');
    line.append(document.createElementNS(SVG, 'path'), document.createElementNS(SVG, 'path'));
    /** @type {HTMLElement} */ (map.getPane(LINE_PANE)).append(line);
  }
  line.style.left = `${origin.x}px`;
  line.style.top = `${origin.y}px`;
  line.style.color = color;
  const { bend, stroke } = linePath({ x: x + TUCK - TAIL_WIDTH, y }, pin, w, h), [tail, rest] = line.children;
  tail.setAttribute('d', tailPath(x + TUCK, y, h, w, bend, 0, OVERLAP));
  rest.setAttribute('d', stroke);
  rest.setAttribute('stroke-width', String(weight));
  frame = box;
  lift(marker._icon ?? null);
  frame.style.setProperty('--tail', `path("${tailPath(FRAME_LEFT + TUCK, top + h - snap(edge.top), h, w, '', CORNER)}")`);
  frame.style.setProperty('--tail-color', color);
}

/** Ende der Linie fürs nächste Bild: während des Gleitens zwischen altem und neuem Pin (der darf sich dabei bewegen) @param {HTMLElement} box @param {Point} to @returns {Point} */
function glided(box, to) {
  if (!glide) return to;
  const { from, start } = glide, t = from.box === box ? (performance.now() - start) / GLIDE_MS : 1;
  if (t >= 1) { glide = null; return to; }
  return lerp(from.pin, to, 1 - (1 - Math.max(t, 0)) ** 3);   // schnell los, weich ankommen
}

/** Zum neuen Pin hingleiten, falls eben noch eine Verbindung stand */
function startGlide() {
  const from = current ? shown : gone && performance.now() - gone.at < GAP_MS ? gone.pose : null;
  glide = from && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? { from, start: performance.now() } : null;
  const own = glide;
  const step = () => { if (own && glide === own) { draw(); requestAnimationFrame(step); } };
  if (own) requestAnimationFrame(step);
}

/** Eintrag mit seinem Pin verbinden; erneut aufrufen, wenn sich die Liste bewegt hat. Der Karte folgt die Linie von selbst. @param {HTMLElement} item @param {any} marker @param {string} color @param {number} weight */
export function connect(item, marker, color, weight) {
  if (isTouch() || isPhone()) return;
  if (current?.item !== item) startGlide();
  current = { item, marker, color, weight };
  draw();
}

/** So lange gleitet die Verbindung noch (ms): das Popup wächst erst, wenn sie angekommen ist */
export const glideRest = () => (glide ? Math.max(0, glide.start + GLIDE_MS - performance.now()) : 0);

export function disconnect() {
  if (current && shown) gone = { pose: shown, at: performance.now() };
  current = glide = shown = null;
  clear();
}

/**
 * Rad und Trackpad über der Trefferliste: das Skript rollt selbst, dann bewegen sich Einträge, Schweif und Linie im selben Bild.
 * Rollt der Browser, ist die Liste schon weiter, bevor gezeichnet wird: bei schnellem Rollen reißt der Schweif ab. Listener mit `passive: false`.
 * Nicht für Listen mit Rasten (Handy, Tablet, Fenster bis 1024 px): dort spränge jeder kleine Schritt zur Raste zurück.
 * @param {HTMLElement} list @param {WheelEvent} e
 */
export function rollInStep(list, e) {
  if (isTouch() || isMobileUI() || !e.cancelable || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  e.preventDefault();
  list.scrollTop += e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? list.clientHeight : 1);   // Pixel, Zeilen oder Seiten
}

/** @param {import('leaflet').Map} leafletMap */
export function initConnectionLine(leafletMap) {
  map = leafletMap;
  map.createPane(LINE_PANE).style.zIndex = String(LINE_PANE_Z);
  map.createPane(PIN_PANE).style.zIndex = String(LINE_PANE_Z + 3);
  const follow = () => { if (isZooming) { draw(); requestAnimationFrame(follow); } };
  // Direkt im Ereignis zeichnen, nicht erst im nächsten Bild: sonst hinkt die Linie der gezogenen Karte nach
  map.on('move moveend', draw);
  map.on('zoomstart', () => { if (!isZooming) { isZooming = true; requestAnimationFrame(follow); } });
  map.on('zoomanim', () => queueMicrotask(draw));   // erst nach allen Zuhörern: dann steht auch der Pin an seinem neuen Platz
  map.on('zoomend', () => { isZooming = false; draw(); });
}
