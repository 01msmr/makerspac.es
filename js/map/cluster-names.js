// @ts-check
// cluster-names.js — Namensliste beim Überfahren einer kleinen Gruppe (nur Maus), per Kegel mit dem Kreis verbunden.
// Klick auf einen Namen öffnet den Space, Klick auf den Kreis fährt hinein. Der Kegel ist auch der Weg der Maus: Auf ihm bleibt die Liste stehen.

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */

import AppConfig from '../shared/config.js';
import { statusColorVar } from '../shared/colours.js';

/** Bis so viele Spaces zeigt eine Gruppe ihre Namen; darüber wäre es eine zweite Trefferliste */
export const MAX_NAMES = 12;
const EDGE_GAP = 8;
const LEAFLET_GAP = 6;   // so viel Abstand bringt der Leaflet-Stil schon mit
const CORNER = 12;       // runde Ecken des Schilds (--radius-card)
const BORDER = 3;        // sein Rand
const CONE = 40;         // Abstand Kreis ↔ Liste
const CONE_BEND = 0.19;  // Anfangswinkel als Teil der geraden Verbindung: 1 = Gerade, kleiner = stärker gebogen
const CONE_HUG = 0.76;   // hohe Listen: wie eng der Bogen an Achse und Kante bleibt (0 = Gerade, 1 = fast eine Ecke)
const CONE_BOX = 80;     // so weit reicht die Zeichenfläche des Kegels über das Schild hinaus (main-components.css)

/** @typedef {{ icon: HTMLElement, latlng: any, spaces: MakerSpace[], onPick: (space: MakerSpace) => void }} Circle */

/** @type {any} */ let tooltip = null;
/** Kreis, dessen Namen gerade zu sehen sind @type {HTMLElement | null} */ let shownIcon = null;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let showTimer;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let hideTimer;

/** Türsymbol in der Statusfarbe, nur wo es einen Türstatus gibt @param {MakerSpace} space @returns {HTMLElement | ''} */
export function doorIcon(space) {
  if (!space.spaceapi?.endpoint) return '';
  const icon = document.createElement('i');
  icon.className = AppConfig.getStatusIcon(space.isOpen);
  icon.style.setProperty('--status-color', statusColorVar(space));
  return icon;
}

/** Zeile der Liste: das Türsymbol vorn in eigener Spalte; ohne Türstatus bleibt sie leer, die Namen stehen bündig @param {MakerSpace} space @param {() => void} onClick */
function row(space, onClick) {
  const line = document.createElement('div');
  line.className = 'cluster-name';
  line.style.setProperty('--status-color', statusColorVar(space));
  line.addEventListener('click', onClick);   // nur Maus: mit der Tastatur führt der Kreis zur Trefferliste mit denselben Namen
  const name = document.createElement('span');
  name.textContent = space.name;   // Nutzerdaten: nie als HTML
  line.append(doorIcon(space), name);
  return line;
}

/** Maus auf einem Kreis: hervorheben, gleich darauf die Namen @param {any} map @param {Circle} circle */
export function enterCircle(map, circle) {
  circle.icon.classList.add('is-hovered');
  clearTimeout(showTimer);
  if (shownIcon === circle.icon) clearTimeout(hideTimer);
  else showTimer = setTimeout(() => showNames(map, circle), AppConfig.settings.namesShowMs);
}

/** Maus hat den Kreis verlassen: Die Liste bleibt noch kurz stehen, auf Kegel und Liste beliebig lang @param {HTMLElement | null} icon */
export function leaveCircle(icon) {
  clearTimeout(showTimer);
  if (icon !== shownIcon) icon?.classList.remove('is-hovered');
  hideNamesSoon();
}

function hideNamesSoon() {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(removeNames, AppConfig.settings.peekHideMs);
}

/** Namen einer kleinen Gruppe: rechts neben dem Kreis, ohne Platz dort links; ein Kegel verbindet beide @param {any} map @param {Circle} circle */
function showNames(map, { icon, latlng, spaces, onPick }) {
  removeNames();
  if (spaces.length > MAX_NAMES) return;
  const radius = icon.offsetHeight / 2;
  const list = document.createElement('div');
  list.className = 'cluster-names-list';
  list.append(...[...spaces].sort((a, b) => a.name.localeCompare(b.name)).map(space => row(space, () => { hideNames(); onPick(space); })));

  const area = map.getContainer().getBoundingClientRect(), panel = document.querySelector('.search-container')?.getBoundingClientRect();
  const center = map.latLngToContainerPoint(latlng);
  // im Popup-Bereich der Karte: liegt so vor einem noch offenen Popup
  const place = (/** @type {'right' | 'left'} */ direction) => {
    const offset = /** @type {[number, number]} */ ([(radius + CONE - LEAFLET_GAP) * (direction === 'right' ? 1 : -1), 0]);
    tooltip = L.tooltip({ pane: 'popupPane', opacity: 1, direction, offset, className: 'cluster-names' }).setLatLng(latlng).setContent(list).addTo(map);
    return tooltip.getElement();
  };
  let element = place('right');
  list.style.width = `${Math.ceil(list.getBoundingClientRect().width)}px`;   // ganze Pixel: Leaflet rundet, sonst säße der Kegel links einen halben daneben
  const { width, height, right } = element.getBoundingClientRect();
  const hasRoom = right <= Math.min(area.right, panel?.left ?? Infinity) - EDGE_GAP || center.x - radius - CONE - width < EDGE_GAP;
  if (!hasRoom) { discard(); element = place('left'); }
  shownIcon = icon;
  L.DomEvent.disableClickPropagation(element);   // sonst gälte der Klick auch der Karte darunter
  element.addEventListener('mouseenter', () => { clearTimeout(showTimer); clearTimeout(hideTimer); });
  element.addEventListener('mouseleave', hideNamesSoon);

  // am oberen/unteren Kartenrand verschieben, aber nur so weit, dass der Kegel noch in die Kante der Liste läuft
  const reach = height / 2 - radius - CORNER, free = Math.max(0, reach);
  const shift = Math.min(free, Math.max(0, EDGE_GAP - (center.y - height / 2))) - Math.min(free, Math.max(0, center.y + height / 2 - (area.height - EDGE_GAP)));
  const y = height / 2 - shift, x = hasRoom ? -(CONE + radius) : width + CONE + radius;
  element.style.translate = `0 ${shift}px`;
  element.style.setProperty('--cone-direction', hasRoom ? 'to right' : 'to left');
  element.style.setProperty('--cone', conePath({ x, y }, radius, width, height));

  // wächst aus der Kreismitte heraus; erst nach dem Messen
  element.style.transformOrigin = `${x}px ${y}px`;
  element.style.setProperty('--from', `${element.style.transform} scale(0.1)`);
  element.classList.add('is-growing');
}

/**
 * Kegel zwischen Kreis und Liste samt deren Rand, in einem Stück: Beide sind durchscheinend, zwei Teile wären dort dunkler, wo sie sich überlappen. Jede Flanke verlässt den Kreis als Tangente und geht ebenso glatt in den Rand der Liste über — bei hohen Listen in die
 * senkrechte Kante, bei kurzen auf der runden Ecke. Immer ein Bogen, der Winkel am Kreis ergibt sich aus der Höhe der Liste. Gerechnet wird je Flanke von der Kreismitte aus: u zur Liste hin, v nach außen.
 * @param {{x: number, y: number}} center Kreismitte, relativ zur linken oberen Ecke des Schilds @param {number} radius Kreis
 * @param {number} width @param {number} height des Schilds
 */
export function conePath({ x, y }, radius, width, height) {
  const edge = x < 0 ? 0 : width;   // Listenkante am Kegel
  const toList = Math.sign(edge - x), distance = Math.abs(edge - x), sweep = toList > 0 ? 0 : 1;
  const inset = CORNER - 1.5;   // in den Rand der Liste gezogen, sonst bliebe eine feine Naht
  const arc = (/** @type {number} */ r, /** @type {string} */ to, big = 0) => `A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${big} ${sweep} ${to}`;

  /** @param {number} up -1 = oben, 1 = unten @param {number} reach von der Kreismitte bis zur Mitte der runden Ecke */
  const flank = (up, reach) => {
    const at = (/** @type {number} */ u, /** @type {number} */ v) => `${(x + toList * u + CONE_BOX).toFixed(2)} ${(y + up * v + CONE_BOX).toFixed(2)}`;
    const cornerU = distance + CORNER, gap = Math.hypot(cornerU, reach);
    const straight = Math.atan2(reach, cornerU) + Math.asin((CORNER - radius) / gap);   // Winkel der Geraden, die beide Rundungen berührt
    const angle = straight * CONE_BEND, sin = Math.sin(angle), cos = Math.cos(angle);
    const onCircle = (/** @type {number} */ r) => at(-r * sin, r * cos);
    const start = onCircle(radius), inner = onCircle(radius - 2);
    const onCorner = (/** @type {number} */ r, /** @type {number} */ u, /** @type {number} */ v) => at(cornerU - r * u, reach + r * v);   // Richtung (u, v) ab Eckenmitte

    // Bogen, der den Kreis von außen und die runde Ecke von außen berührt
    const room = CORNER - radius - cornerU * sin + reach * cos;
    const bow = ((-radius * sin - cornerU) ** 2 + (radius * cos - reach) ** 2 - CORNER ** 2) / (2 * room), rise = (radius + bow) * cos - reach;
    if (rise <= 0) {   // hohe Liste: senkrecht in die Kante, bis zum Beginn der Ecke
      const bend = distance * Math.tan(angle) + radius / cos, hug = (/** @type {number} */ from, /** @type {number} */ to) => from + (to - from) * CONE_HUG;
      const near = at(hug(-radius * sin, distance), hug(radius * cos, bend)), far = at(distance, hug(reach, bend)), corner = at(distance, reach);
      return { angle, out: `${start} C ${near} ${far} ${corner}`, back: `${corner} C ${far} ${near} ${start} L ${inner}`, inner };
    }
    const u = (cornerU + (radius + bow) * sin) / (CORNER + bow), v = rise / (CORNER + bow);
    const touch = onCorner(CORNER, u, v), under = onCorner(inset, u, v), side = onCorner(inset, 1, 0);
    return { angle, out: `${start} ${arc(bow, touch)} L ${under} ${arc(inset, side)}`, back: `${side} ${arc(inset, under)} L ${touch} ${arc(bow, start)} L ${inner}`, inner };
  };
  // Rand der Liste: außen im Drehsinn des Kegels, innen dagegen — so bleibt die Mitte frei
  const frame = (/** @type {number} */ inset, /** @type {number} */ turn) => {
    const r = CORNER - inset, across = turn * (width - 2 * CORNER), down = height - 2 * CORNER;
    const round = (/** @type {number} */ dx, /** @type {number} */ dy) => `a ${r} ${r} 0 0 ${turn > 0 ? 1 : 0} ${dx * turn * r} ${dy * r}`;
    return `M ${CONE_BOX + (turn > 0 ? CORNER : width - CORNER)} ${CONE_BOX + inset} h ${across} ${round(1, 1)} v ${down} ${round(-1, 1)} h ${-across} ${round(-1, -1)} v ${-down} ${round(1, -1)} Z`;
  };
  const top = flank(-1, y - CORNER), bottom = flank(1, height - CORNER - y);
  return `path("M ${top.out} L ${bottom.back} ${arc(radius - 2, top.inner, top.angle + bottom.angle > 0 ? 1 : 0)} Z ${frame(0, toList)} ${frame(BORDER, -toList)}")`;
}

/** Liste weg, und keine kommt mehr nach (Klick, Kartenfahrt) */
export function hideNames() {
  clearTimeout(showTimer);
  removeNames();
}

/** Nur die sichtbare Liste weg: Der nächste Kreis, auf dem die Maus inzwischen steht, zeigt seine trotzdem */
function removeNames() {
  clearTimeout(hideTimer);
  shownIcon?.classList.remove('is-hovered');
  shownIcon = null;
  discard();
}

function discard() {
  const element = tooltip?.getElement();
  tooltip?.remove();
  element?.remove();   // Leaflet selbst ließe es noch 0,2 s stehen
  tooltip = null;
}
