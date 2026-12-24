// @ts-check
// cluster-names.js — Namensliste beim Überfahren einer kleinen Gruppe (nur Maus), per Kegel mit dem Kreis verbunden. Reine Vorschau: Der Klick fährt hinein.

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */

import AppConfig from '../shared/config.js';

/** Bis so viele Spaces zeigt eine Gruppe ihre Namen; darüber wäre es eine zweite Trefferliste */
export const MAX_NAMES = 9;
const EDGE_GAP = 8;
const LEAFLET_GAP = 6;   // so viel Abstand bringt der Leaflet-Stil schon mit
const CORNER = 8;        // runde Ecken des Schilds (--radius-small)
const CONE = 40;         // Abstand Kreis ↔ Liste
const CONE_BOX = 80;     // so weit reicht die Zeichenfläche des Kegels über das Schild hinaus (main-components.css)

/** @type {any} */ let tooltip = null;

/** Name, dahinter das Türsymbol — nur wo es einen Türstatus gibt, so entsteht keine Lücke @param {MakerSpace} space */
export function nameWithDoor(space) {
  const line = document.createElement('div');
  line.append(space.name);   // Nutzerdaten: nie als HTML
  if (space.spaceapi?.endpoint) {
    const icon = document.createElement('i');
    icon.className = AppConfig.getStatusIcon(space.isOpen);
    icon.style.color = AppConfig.getDynamicSpaceColor(space);
    line.append(icon);
  }
  return line;
}

/**
 * Namen einer kleinen Gruppe: rechts neben dem Kreis, ohne Platz dort links; ein Kegel verbindet beide.
 * @param {any} map @param {any} latlng Kreismitte @param {MakerSpace[]} spaces @param {number} radius Kreis
 */
export function showNames(map, latlng, spaces, radius) {
  hideNames();
  if (spaces.length > MAX_NAMES) return;
  const list = document.createElement('div');
  list.className = 'cluster-names-list';
  list.append(...[...spaces].sort((a, b) => a.name.localeCompare(b.name)).map(nameWithDoor));

  const area = map.getContainer().getBoundingClientRect(), panel = document.querySelector('.search-container')?.getBoundingClientRect();
  const center = map.latLngToContainerPoint(latlng);
  const place = (/** @type {'right' | 'left'} */ direction) => {
    const offset = /** @type {[number, number]} */ ([(radius + CONE - LEAFLET_GAP) * (direction === 'right' ? 1 : -1), 0]);
    tooltip = L.tooltip({ opacity: 1, direction, offset, className: 'cluster-names' }).setLatLng(latlng).setContent(list).addTo(map);
    return tooltip.getElement();
  };
  let element = place('right');
  const { width, height, right } = element.getBoundingClientRect();
  const hasRoom = right <= Math.min(area.right, panel?.left ?? Infinity) - EDGE_GAP || center.x - radius - CONE - width < EDGE_GAP;
  if (!hasRoom) { hideNames(); element = place('left'); }

  // am oberen/unteren Kartenrand verschieben, aber nur so weit, dass der Kegel noch in die Kante der Liste läuft
  const reach = height / 2 - radius - CORNER, free = Math.max(0, reach);
  const shift = Math.min(free, Math.max(0, EDGE_GAP - (center.y - height / 2))) - Math.min(free, Math.max(0, center.y + height / 2 - (area.height - EDGE_GAP)));
  const y = height / 2 - shift, x = hasRoom ? -(CONE + radius) : width + CONE + radius;
  element.style.translate = `0 ${shift}px`;
  element.style.setProperty('--cone-direction', hasRoom ? 'to right' : 'to left');
  element.style.setProperty('--cone', conePath({ x, y }, radius, hasRoom ? 0 : width, height));

  // wächst aus der Kreismitte heraus; erst nach dem Messen
  element.style.transformOrigin = `${x}px ${y}px`;
  element.style.setProperty('--from', `${element.style.transform} scale(0.1)`);
  element.classList.add('is-growing');
}

/**
 * Kegel als Trichter: läuft waagerecht aus dem Kreis, bleibt schmal und biegt erst an der Liste in deren Kante ein, bis zum Beginn der runden Ecken —
 * auf beiden Seiten ohne Knick. Der Kreis bleibt ausgespart (2 px Überlappung, sonst eine feine Naht).
 * @param {{ x: number, y: number }} center Kreismitte, ab der linken oberen Ecke des Schilds @param {number} radius
 * @param {number} edge x der Listenkante am Kegel @param {number} height des Schilds
 */
export function conePath({ x, y }, radius, edge, height) {
  const at = (/** @type {number} */ px, /** @type {number} */ py) => `${(px + CONE_BOX).toFixed(1)} ${(py + CONE_BOX).toFixed(1)}`;
  const inner = radius - 2, top = y - radius, bottom = y + radius;
  return `path("M ${at(x, top)} Q ${at(edge, top)} ${at(edge, Math.min(top, CORNER))} L ${at(edge, Math.max(bottom, height - CORNER))} Q ${at(edge, bottom)} ${at(x, bottom)} ` +
    `L ${at(x, y + inner)} A ${inner} ${inner} 0 0 ${edge > x ? 0 : 1} ${at(x, y - inner)} Z")`;
}

export function hideNames() {
  const element = tooltip?.getElement();
  tooltip?.remove();
  element?.remove();   // Leaflet selbst ließe es noch 0,2 s stehen
  tooltip = null;
}
