// @ts-check
// map-label.js — Namensschild beim Überfahren (nur Maus): Name am Pin, Namensliste an kleinen Gruppen. Reine Vorschau, geöffnet wird per Klick.

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */

import AppConfig from '../shared/config.js';

/** Bis so viele Spaces zeigt eine Gruppe ihre Namen; darüber wäre es eine zweite Trefferliste */
export const MAX_NAMES = 9;
const EDGE_GAP = 8;
const CORNER = 8;      // runde Ecken des Schilds (--radius-small)
const CONE = 20;       // Abstand Kreis ↔ Liste; 6 px davon bringt der Leaflet-Stil mit
const CONE_BOX = 60;   // so weit reicht die Zeichenfläche des Kegels über das Schild hinaus (main-components.css)

/** @type {any} */ let label = null;

/** @param {MakerSpace[]} spaces */
function content(spaces) {
  const { open, closed, unknown } = AppConfig.icons.status;
  const hasStatus = spaces.length > 1 && spaces.some(space => space.spaceapi?.endpoint);
  const names = [...spaces].sort((a, b) => a.name.localeCompare(b.name)).map(space => {
    const name = document.createElement('div');
    if (hasStatus) {                                                  // Türsymbol wie in der Liste; ohne Türstatus bleibt der Platz leer
      const door = document.createElement('i');
      if (space.spaceapi?.endpoint) door.className = space.isOpen === true ? open : space.isOpen === false ? closed : unknown;
      door.style.color = AppConfig.getDynamicSpaceColor(space);
      name.append(door);
    }
    name.append(space.name);                                          // Nutzerdaten: nie als HTML
    return name;
  });
  const list = document.createElement('div');
  if (spaces.length > 1) list.className = 'map-label-list';
  list.append(...names);
  return list;
}

/**
 * Kegel zwischen Kreis und Liste als Polygon: die Seiten sind die gemeinsamen Tangenten von Kreis und runden Ecken der Liste, laufen also
 * auf beiden Seiten ohne Knick aus der Rundung heraus. Gerechnet für „Liste über dem Kreis“; darunter wird gespiegelt.
 * @param {{ width: number, height: number }} box Schild @param {number} x Kreismitte ab der linken Schildkante @param {number} radius @param {boolean} above
 */
export function conePolygon({ width, height }, x, radius, above) {
  const center = { x, y: height + CONE + radius }, y = height - CORNER;
  const side = (/** @type {number} */ dx) => Math.atan2(y - center.y, dx) + Math.acos((radius - CORNER) / Math.hypot(dx, y - center.y));   // Richtung der Berührpunkte
  const right = side(width - CORNER - x), left = Math.PI - side(x - CORNER);
  const arc = (/** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ r, /** @type {number} */ from, /** @type {number} */ to) =>
    Array.from({ length: 17 }, (_, i) => from + (to - from) * i / 16).map(a => [cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  const points = [
    ...arc(width - CORNER, y, CORNER, right, Math.PI / 2),
    ...arc(CORNER, y, CORNER, Math.PI / 2, left),
    ...arc(center.x, center.y, radius, left, left).slice(0, 1),
    ...arc(center.x, center.y, radius - 1, left, right + 2 * Math.PI),        // 1 px unter den Kreis: keine helle Naht
    ...arc(center.x, center.y, radius, right, right).slice(0, 1),
  ];
  return `polygon(${points.map(([px, py]) => `${(px + CONE_BOX).toFixed(1)}px ${((above ? py : height - py) + CONE_BOX).toFixed(1)}px`).join(', ')})`;
}

/**
 * Schild über dem Punkt, ohne Platz darüber darunter; am Kartenrand seitlich verschoben.
 * @param {any} map @param {any} latlng Kartenpunkt @param {MakerSpace[]} spaces
 * @param {{ up?: number, down?: number, circle?: number }} at Pin: Abstand nach oben/unten in px · Gruppe: Radius des Kreises, von dort geht ein Kegel zur Liste
 */
export function showLabel(map, latlng, spaces, { circle = 0, up = circle + CONE - 6, down = circle + CONE - 6 }) {
  hideLabel();
  if (!spaces.length || spaces.length > MAX_NAMES) return;
  const open = (/** @type {'top' | 'bottom'} */ direction) => {
    label = L.tooltip({ direction, offset: [0, direction === 'top' ? -up : down], className: `map-label${circle ? ' map-label--group' : ''}`, opacity: 1 }).setLatLng(latlng).setContent(content(spaces)).addTo(map);
    return label.getElement().getBoundingClientRect();
  };
  const area = map.getContainer().getBoundingClientRect();
  let box = open('top');
  const above = box.top >= area.top + EDGE_GAP;
  if (!above) { hideLabel(); box = open('bottom'); }
  const shift = Math.max(0, area.left + EDGE_GAP - box.left) || Math.min(0, area.right - EDGE_GAP - box.right);
  const { style, classList } = label.getElement(), x = box.width / 2 - shift;
  style.translate = `${shift}px`;
  if (circle) style.setProperty('--cone', conePolygon(box, x, circle, above));
  // erst nach dem Messen: wächst aus der Mitte von Kreis oder Pin heraus
  const reach = circle ? CONE + circle : up / 2;
  style.transformOrigin = `${x}px ${above ? box.height + reach : -reach}px`;
  style.setProperty('--from', `${style.transform} scale(0.1)`);
  classList.add('is-growing');
}

export function hideLabel() {
  const element = label?.getElement();
  label?.remove();
  element?.remove();   // Leaflet selbst ließe es noch 0,2 s stehen
  label = null;
}
