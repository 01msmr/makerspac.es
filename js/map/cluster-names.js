// @ts-check
// cluster-names.js — Namensliste beim Überfahren einer Gruppe (nur Maus), per Kegel mit dem Kreis verbunden.
// Klick auf einen Namen öffnet den Space, Klick auf den Kreis fährt hinein. Der Kegel ist auch der Weg der Maus: Auf ihm bleibt die Liste stehen.

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */

import AppConfig from '../shared/config.js';
import { statusColorVar } from '../shared/colours.js';
import { appContext } from '../shared/app-context.js';
import { groupLabel } from '../shared/place.js';
import { onRealHover } from '../shared/pointer.js';

/** So viele Zeilen hat die Liste höchstens; bei mehr Spaces liegt auf der letzten der Knopf (und darüber ist der Kreis größer) */
export const MAX_NAMES = 12;
const PAGE = MAX_NAMES - 1;   // Namen neben einem Knopf
const EDGE_GAP = 8;
const LEAFLET_GAP = 6;   // so viel Abstand bringt der Leaflet-Stil schon mit
const CORNER = 12;       // runde Ecken des Schilds (--radius-card)
const BORDER = 3;        // sein Rand
const CONE = 40;         // Abstand Kreis ↔ Liste
// Schwung des Kegels, gleiche Formel für jede Listenhöhe:
const CONE_BEND = 0.19;  // Anfangswinkel als Teil der geraden Verbindung: 1 = Gerade, kleiner = am Kreis schlanker
const CONE_HUG = 0.7;    // wie eng der Bogen seinen Tangenten folgt: 0 = Gerade, 1 = fast eine Ecke
const CONE_BOX = 80;     // so weit reicht die Zeichenfläche des Kegels über das Schild hinaus (main-components.css)

/** @typedef {{ icon: HTMLElement, latlng: any, spaces: MakerSpace[], onPick: (space: MakerSpace) => void }} Circle */

/** @type {any} */ let tooltip = null;
/** Kreis, dessen Namen gerade zu sehen sind @type {HTMLElement | null} */ let shownIcon = null;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let showTimer;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let hideTimer;
/** Maus war auf Liste oder Kegel */ let wasEntered = false;
/** @type {HTMLElement | null} */ let fullName = null;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let fullTimer;
let fullGone = 0;   // wann zuletzt ein ganzer Name stand (performance.now)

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
  line.addEventListener('mouseenter', () => {
    removeFullName();
    const { namesFullMs, namesSwapMs } = AppConfig.settings;   // eben stand schon einer: beim Wechseln nur kurz, gegen Flackern
    fullTimer = setTimeout(() => showFullName(line, onClick), performance.now() - fullGone < namesFullMs ? namesSwapMs : namesFullMs);
  });
  line.addEventListener('mouseleave', () => clearTimeout(fullTimer));
  const name = document.createElement('span');
  name.textContent = space.name;   // Nutzerdaten: nie als HTML
  line.append(doorIcon(space), name);
  return line;
}

/** Gekürzter Name: ganz, als Zeile über der gekürzten und über den Rand der Liste hinaus @param {HTMLElement} line @param {() => void} onClick */
function showFullName(line, onClick) {
  const name = /** @type {HTMLElement} */ (line.querySelector('span')), list = tooltip?.getElement();
  if (!list || name.scrollWidth <= name.offsetWidth) return;
  const full = /** @type {HTMLElement} */ (line.cloneNode(true));
  full.classList.add('cluster-name-full');
  const from = line.getBoundingClientRect(), base = list.getBoundingClientRect();
  full.style.top = `${from.top - base.top - list.clientTop}px`;
  full.style.left = `${from.left - base.left - list.clientLeft}px`;
  full.style.minWidth = `${from.width}px`;
  list.append(full);
  const over = full.getBoundingClientRect().right - (window.innerWidth - EDGE_GAP);   // am Fensterrand nach links statt darüber hinaus
  if (over > 0) full.style.left = `${parseFloat(full.style.left) - over}px`;
  full.addEventListener('click', onClick);
  full.addEventListener('mouseleave', removeFullName);
  full.addEventListener('wheel', removeFullName, { passive: true });   // das nächste Rasten trifft wieder die Liste
  fullName = full;
}

function removeFullName() {
  clearTimeout(fullTimer);
  if (fullName) fullGone = performance.now();
  fullName?.remove();
  fullName = null;
}

/**
 * Mehr Spaces als Zeilen: Fenster über zwölf Zeilen, darauf unten und oben ein Knopf, wo es noch weitergeht (er wechselt also die Seite).
 * Bis zwei Seiten (22) springen Knopf und Rad zwischen Anfang und Ende; darüber scrollt das Rad frei und der Knopf blättert, ohne eine Zeile zu überspringen.
 * @param {HTMLElement[]} rows
 */
function paged(rows) {
  const box = document.createElement('div'), view = document.createElement('div');
  box.className = 'cluster-names-page';
  view.className = 'cluster-names-view';
  view.append(...rows);
  const isToggle = rows.length <= 2 * PAGE;
  const maxTop = () => view.scrollHeight - view.clientHeight;
  const go = (/** @type {number} */ way) => view.scrollTo({ top: isToggle ? (way > 0 ? maxTop() : 0) : view.scrollTop + way * (view.clientHeight - 2 * rows[0].offsetHeight) });
  const [up, down] = [-1, 1].map((way) => {
    const button = document.createElement('div'), symbol = document.createElement('i');
    button.className = `cluster-name cluster-more ${way < 0 ? 'is-up' : 'is-down'}`;
    button.style.setProperty('--status-color', 'var(--space-hover)');
    symbol.className = `fas fa-angle-${way < 0 ? 'up' : 'down'}`;
    button.append(symbol);
    button.addEventListener('click', () => go(way));
    return button;
  });
  const point = () => {
    // Bis zwei Seiten immer genau EIN Knopf, auch während des Gleitens: er wechselt auf halbem Weg die Seite
    up.hidden = isToggle ? view.scrollTop <= maxTop() / 2 : view.scrollTop < 1;
    down.hidden = isToggle ? !up.hidden : view.scrollTop > maxTop() - 1;
  };
  view.addEventListener('scroll', () => { removeFullName(); point(); });
  box.addEventListener('wheel', (event) => {
    const isOnButton = !view.contains(/** @type {Node} */ (event.target));
    if (!isToggle && !isOnButton) return;   // lange Listen scrollen von selbst
    event.preventDefault();
    if (isToggle) { if (event.deltaY) go(Math.sign(event.deltaY)); }   // seitliches Wischen bewegt nichts
    else view.scrollBy({ top: event.deltaY, behavior: 'instant' });
  }, { passive: false });
  box.append(view, up, down);
  return { box, view, point };
}

/** Maus auf einem Kreis: hervorheben, gleich darauf die Namen @param {any} map @param {Circle} circle @param {MouseEvent} [event] */
export function enterCircle(map, circle, event) {
  onRealHover(event, circle.icon, () => {
    circle.icon.classList.add('is-hovered');
    clearTimeout(showTimer);
    if (shownIcon === circle.icon) clearTimeout(hideTimer);
    else showTimer = setTimeout(() => showNames(map, circle), AppConfig.settings.namesShowMs);
  }, shownIcon === circle.icon);
}

/** Maus hat den Kreis verlassen: Die Liste bleibt noch kurz stehen, auf Kegel und Liste beliebig lang @param {HTMLElement | null} icon */
export function leaveCircle(icon) {
  clearTimeout(showTimer);
  if (icon !== shownIcon) icon?.classList.remove('is-hovered');
  hideNamesSoon();
}

function hideNamesSoon() {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(removeNames, wasEntered ? AppConfig.settings.namesHideMs : AppConfig.settings.namesDropMs);
}

/**
 * Um so viel nach oben oder unten geschoben trifft die Liste das Hindernis nicht (`base` = ohnehin nötige Verschiebung); null = geht nicht
 * @param {{ left: number, top: number, width: number, height: number }} box ohne Verschiebung @param {DOMRect | undefined} block
 * @param {number} base @param {number} free so weit darf sie höchstens, damit der Kegel noch in ihre Kante läuft
 */
export function clearShift({ left, top, width, height }, block, base, free) {
  if (!block || left + width <= block.left || left >= block.right || top + base + height <= block.top || top + base >= block.bottom) return base;
  const fits = [block.top - EDGE_GAP - top - height, block.bottom + EDGE_GAP - top].filter(shift => Math.abs(shift) <= free);
  return fits.sort((a, b) => Math.abs(a - base) - Math.abs(b - base))[0] ?? null;
}

/** Namen einer Gruppe: rechts neben dem Kreis, ohne Platz dort links, dabei neben dem „In der Nähe“-Fenster vorbei; ein Kegel verbindet beide @param {any} map @param {Circle} circle */
function showNames(map, { icon, latlng, spaces, onPick }) {
  removeNames();
  const radius = icon.offsetHeight / 2;
  const list = document.createElement('div');
  list.className = 'cluster-names-list';
  const rows = [...spaces].sort((a, b) => a.name.localeCompare(b.name)).map(space => row(space, () => { hideNames(); onPick(space); }));
  const pages = rows.length > MAX_NAMES ? paged(rows) : null;
  const title = document.createElement('div');
  title.className = 'cluster-names-title';
  title.textContent = groupLabel(spaces, spaces.length, key => appContext.i18n?.t(key));
  const body = document.createElement('div');   // die helle Fläche: beginnt unter dem Titel
  body.className = 'cluster-names-body';
  body.append(...(pages ? [pages.box] : rows));
  list.append(title, body);

  const area = map.getContainer().getBoundingClientRect(), panel = document.querySelector('.search-container')?.getBoundingClientRect();
  const center = map.latLngToContainerPoint(latlng);
  // im Popup-Bereich der Karte: liegt so vor einem noch offenen Popup
  const place = (/** @type {'right' | 'left'} */ direction) => {
    const offset = /** @type {[number, number]} */ ([(radius + CONE - LEAFLET_GAP) * (direction === 'right' ? 1 : -1), 0]);
    tooltip = L.tooltip({ pane: 'popupPane', opacity: 1, direction, offset, className: 'cluster-names' }).setLatLng(latlng).setContent(list).addTo(map);
    return tooltip.getElement();
  };
  let element = place('right');
  if (pages) {   // zwölf Zeilen hoch; messbar erst in der Karte
    pages.view.style.height = `${rows[MAX_NAMES].offsetTop - rows[0].offsetTop}px`;
    tooltip.update();   // Leaflet hat die Liste noch in voller Länge gesetzt
    pages.point();
  }
  list.style.width = `${Math.ceil(list.getBoundingClientRect().width)}px`;   // ganze Pixel: Leaflet rundet, sonst säße der Kegel links einen halben daneben
  const { width, height, right } = element.getBoundingClientRect();
  // am oberen/unteren Kartenrand verschieben, aber nur so weit, dass der Kegel noch in die Kante der Liste läuft
  const reach = height / 2 - radius - CORNER, free = Math.max(0, reach);
  const base = Math.min(free, Math.max(0, EDGE_GAP - (center.y - height / 2))) - Math.min(free, Math.max(0, center.y + height / 2 - (area.height - EDGE_GAP)));
  const block = document.querySelector('.nearby-popover')?.getBoundingClientRect();
  const boxAt = (/** @type {number} */ left) => ({ left, top: area.top + center.y - height / 2, width, height });
  const fitsRight = right <= Math.min(area.right, panel?.left ?? Infinity) - EDGE_GAP, fitsLeft = center.x - radius - CONE - width >= EDGE_GAP;
  const shiftRight = clearShift(boxAt(right - width), block, base, free), shiftLeft = clearShift(boxAt(area.left + center.x - radius - CONE - width), block, base, free);
  // rechts, wenn dort frei ist; sonst links, wenn dort frei ist; ist beides verstellt, wie ohne Fenster
  const hasRoom = fitsRight && shiftRight !== null ? true : fitsLeft && shiftLeft !== null ? false : fitsRight || !fitsLeft;
  if (!hasRoom) { discard(); element = place('left'); pages?.point(); }
  shownIcon = icon;
  wasEntered = false;
  L.DomEvent.disableClickPropagation(element);   // sonst gälte der Klick auch der Karte darunter
  if (pages) L.DomEvent.disableScrollPropagation(element);   // das Rad bewegt die Liste, nicht die Karte
  element.addEventListener('mouseenter', () => { wasEntered = true; clearTimeout(showTimer); clearTimeout(hideTimer); });
  element.addEventListener('mouseleave', hideNamesSoon);

  const shift = (hasRoom ? shiftRight : shiftLeft) ?? base;
  const y = height / 2 - shift, x = hasRoom ? -(CONE + radius) : width + CONE + radius;
  element.style.translate = `0 ${shift}px`;
  element.style.setProperty('--cone-direction', hasRoom ? 'to right' : 'to left');
  element.style.setProperty('--cone', conePath({ x, y }, radius, width, height, title.offsetHeight));

  // wächst aus der Kreismitte heraus; erst nach dem Messen
  element.style.transformOrigin = `${x}px ${y}px`;
  element.style.setProperty('--from', `${element.style.transform} scale(0.1)`);
  element.classList.add('is-growing');
  element.addEventListener('animationend', () => element.classList.remove('is-growing'), { once: true });
}

/**
 * Kegel zwischen Kreis und Liste samt deren Rand, in einem Stück: Beide sind durchscheinend, zwei Teile wären dort dunkler, wo sie sich überlappen. Jede Flanke
 * verlässt den Kreis als Tangente und geht ebenso glatt in den Rand der Liste über — bei hohen Listen in die senkrechte Kante, je kürzer, desto weiter auf der
 * runden Ecke. Gerechnet wird je Flanke von der Kreismitte aus: u zur Liste hin, v nach außen.
 * @param {{x: number, y: number}} center Kreismitte, relativ zur linken oberen Ecke des Schilds @param {number} radius Kreis
 * @param {number} width @param {number} height des Schilds @param {number} [band] so hoch ist der Rand oben zusätzlich (Titel)
 */
export function conePath({ x, y }, radius, width, height, band = 0) {
  const edge = x < 0 ? 0 : width;   // Listenkante am Kegel
  const toList = Math.sign(edge - x), distance = Math.abs(edge - x), sweep = toList > 0 ? 0 : 1;
  const inset = CORNER - 1.5;   // in den Rand der Liste gezogen, sonst bliebe eine feine Naht
  const arc = (/** @type {number} */ r, /** @type {string} */ to, big = 0) => `A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${big} ${sweep} ${to}`;

  /** @param {number} up -1 = oben, 1 = unten @param {number} reach von der Kreismitte bis zur Mitte der runden Ecke */
  const flank = (up, reach) => {
    const at = (/** @type {number} */ u, /** @type {number} */ v) => `${(x + toList * u + CONE_BOX).toFixed(2)} ${(y + up * v + CONE_BOX).toFixed(2)}`;
    const cornerU = distance + CORNER;
    const straight = Math.atan2(reach, cornerU) + Math.asin((CORNER - radius) / Math.hypot(cornerU, reach));   // Winkel der Geraden, die beide Rundungen berührt
    const angle = straight * CONE_BEND, sin = Math.sin(angle), cos = Math.cos(angle);
    const tilt = Math.max(0, Math.PI / 2 - 2 * straight + angle);   // so weit auf der Ecke, von der Kante aus: dort endete ein Kreisbogen
    const [u, v] = [Math.cos(tilt), Math.sin(tilt)], onCorner = (/** @type {number} */ r) => at(cornerU - r * u, reach + r * v);
    const [startU, startV, endU, endV] = [-radius * sin, radius * cos, cornerU - CORNER * u, reach + CORNER * v];
    // Schnittpunkt der Tangenten an beiden Enden; die Griffe des Bogens liegen auf dem Weg dorthin
    const way = ((endU - startU) * u - (endV - startV) * v) / (cos * u - sin * v), meetU = startU + way * cos, meetV = startV + way * sin;
    const handle = (/** @type {number} */ fromU, /** @type {number} */ fromV) => at(fromU + (meetU - fromU) * CONE_HUG, fromV + (meetV - fromV) * CONE_HUG);
    const start = at(startU, startV), inner = at(-(radius - 2) * sin, (radius - 2) * cos), end = onCorner(CORNER), under = onCorner(inset), side = at(cornerU - inset, reach);
    const near = handle(startU, startV), far = handle(endU, endV);
    return { angle, out: `${start} C ${near} ${far} ${end} L ${under} ${arc(inset, side)}`, back: `${side} ${arc(inset, under)} L ${end} C ${far} ${near} ${start} L ${inner}`, inner };
  };
  // Rand der Liste: außen im Drehsinn des Kegels, innen dagegen — so bleibt die Mitte frei
  const frame = (/** @type {number} */ inset, /** @type {number} */ turn, top = 0) => {
    const r = CORNER - inset, across = turn * (width - 2 * CORNER), down = height - 2 * CORNER - top;
    const round = (/** @type {number} */ dx, /** @type {number} */ dy) => `a ${r} ${r} 0 0 ${turn > 0 ? 1 : 0} ${dx * turn * r} ${dy * r}`;
    return `M ${CONE_BOX + (turn > 0 ? CORNER : width - CORNER)} ${CONE_BOX + inset + top} h ${across} ${round(1, 1)} v ${down} ${round(-1, 1)} h ${-across} ${round(-1, -1)} v ${-down} ${round(1, -1)} Z`;
  };
  const top = flank(-1, y - CORNER), bottom = flank(1, height - CORNER - y);
  return `path("M ${top.out} L ${bottom.back} ${arc(radius - 2, top.inner, top.angle + bottom.angle > 0 ? 1 : 0)} Z ${frame(0, toList)} ${frame(BORDER, -toList, band)}")`;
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
  discard(true);
}

/** Liste entfernen; beim Schließen zieht sie sich vorher in den Kreis zurück (.is-leaving), ohne Maus oder Klicks zu fangen @param {boolean} [isAnimated] */
function discard(isAnimated) {
  removeFullName();
  fullGone = 0;
  const closing = tooltip, element = closing?.getElement();
  tooltip = null;
  const remove = () => { closing?.remove(); element?.remove(); };   // Leaflet selbst ließe es noch 0,2 s stehen
  if (!isAnimated || !element) return remove();
  element.classList.remove('is-growing');
  element.classList.add('is-leaving');
  Promise.allSettled(element.getAnimations().map((/** @type {Animation} */ animation) => animation.finished)).then(remove);
}
