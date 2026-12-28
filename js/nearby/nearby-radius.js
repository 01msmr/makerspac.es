// @ts-check
// nearby-radius.js - Umkreis-Regler (Schiene mit Pille) für Popover und Phone-Panel: HTML, Ziehen, Klicken, Pfeile.
// Kennt weder Karte noch Liste; meldet nur den gewählten Wert.

import { appContext } from '../shared/app-context.js';
import AppConfig, { PIN_WIDTH, PIN_GEOMETRY } from '../shared/config.js';

// ── Regeln des Umkreises: EINE Definition für Maus, Handy und Tablet ──
export const { radiusOptions: RADII, radiusMinSpaces: MIN_SPACES } = AppConfig.settings;
/** Abschnitt einer Entfernung: kleinste Stufe, in der sie liegt; dahinter Infinity @param {number} km */
export const ringOf = (km) => RADII.find(step => km <= step) ?? Infinity;

/** Pins (und Bündel, in denen alles) außerhalb des Umkreises stehen blasser; ohne Umkreis keiner @param {[number, number] | null} center @param {number} km */
export function paintBeyond(center, km) {
  const beyond = (/** @type {any} */ marker) => !!center && marker.getLatLng().distanceTo(center) > km * 1000;
  for (const layer of /** @type {any} */ (appContext.clusterGroup)?._featureGroup.getLayers() ?? []) {
    layer._icon?.classList.toggle('is-beyond', layer.getAllChildMarkers ? layer.getAllChildMarkers().every(beyond) : beyond(layer));
  }
  for (const marker of appContext.markerById.values()) marker._icon?.classList.toggle('is-beyond', beyond(marker));
}

// ── Ausschnitt: Sichtbares bleibt stehen; sonst Ursprung und Spaces im Kreis zeigen ──
const FILL_MIN = 0.5, FILL_AIM = 0.8;   // so viel der freien Fläche nutzen die Spaces mindestens / nach einem Zoom
const CLOSEST_ZOOM = 14;                // Stadtteil: näher zoomt die Karte nie von selbst
export const BEYOND = 1.6;              // Vorrat beim Durchschalten über den Kreis hinaus

/** @typedef {{ right?: number, top?: number }} Inset so viel der Karte ist verdeckt (Liste, Statusleiste) */
/** @param {any} map @param {Inset} inset */
const freeArea = (map, { right = 0, top = 0 }) => ({ size: map.getSize(), w: map.getSize().x - right, h: map.getSize().y - top, top });

/** Steht der Pin ganz im freien Teil? @param {any} map @param {any} latlng @param {Inset} inset */
export function isVisible(map, latlng, inset) {
  const { size, w, top } = freeArea(map, inset), p = map.latLngToContainerPoint(latlng);
  return p.x >= PIN_WIDTH / 2 && p.x <= w - PIN_WIDTH / 2 && p.y >= top + PIN_GEOMETRY.VIEW_H && p.y <= size.y;
}

/** Was der Kreis zeigen soll: Ursprung und die Spaces darin; ist er leer, der Kreis selbst
 *  @param {{ lat: number, lng: number }} center @param {number} km @param {any[]} spaces @returns {[number, number][]} */
export function circleScope(center, km, spaces) {
  const inside = spaces.filter(s => AppConfig.calculateDistance(center.lat, center.lng, s.loc.lat, s.loc.long) <= km);
  if (inside.length) return [[center.lat, center.lng], ...inside.map(s => /** @type {[number, number]} */ ([s.loc.lat, s.loc.long]))];
  const box = L.latLng(center.lat, center.lng).toBounds(km * 2000);
  return [[box.getSouth(), box.getWest()], [box.getNorth(), box.getEast()]];
}

/** Ausschnitt, in dem `bounds` den Anteil `share` der freien Fläche nutzt @param {any} map @param {any} bounds @param {Inset} inset @param {number} [share] */
export function fitView(map, bounds, inset, share = FILL_AIM) {
  const { size, w, h, top } = freeArea(map, inset);
  const zoom = Math.min(CLOSEST_ZOOM, map.getBoundsZoom(bounds, false, L.point(size.x - w * share, size.y - h * share)));
  const spot = L.point(w / 2, top + h / 2).subtract(size.divideBy(2));
  return { center: map.unproject(map.project(bounds.getCenter(), zoom).subtract(spot), zoom), zoom };
}

/** Nötiger neuer Ausschnitt, oder null: alles sichtbar und groß genug (oder näher ginge es nicht)
 *  @param {any} map @param {[number, number][]} latlngs @param {Inset} inset */
export function framing(map, latlngs, inset) {
  const { w, h } = freeArea(map, inset), seen = latlngs.every(at => isVisible(map, at, inset));
  if (seen) {
    const points = latlngs.map(at => map.latLngToContainerPoint(at)), span = (/** @type {'x' | 'y'} */ k) => Math.max(...points.map(p => p[k])) - Math.min(...points.map(p => p[k]));
    if (Math.max(span('x') / w, span('y') / h) >= FILL_MIN) return null;
  }
  const view = fitView(map, L.latLngBounds(latlngs), inset);
  return seen && view.zoom <= map.getZoom() ? null : view;
}

/** Abstand der Pillenmitte vom Innenrand der Schiene in px = halbe Pillenbreite (19) + Abstand 2 px — derselbe Abstand wie oben/unten (Innenhöhe 26 − Pille 22 = 2 × 2 px),
 *  damit die Pille an den Enden konzentrisch in der Schiene sitzt. Die Beschriftungen stehen auf denselben Plätzen (pillLeft) → die Pille sitzt auf jedem Wert mittig. */
const PILL_EDGE = 21;

/** left-Wert für Stufe `index` von `count` @param {number} index @param {number} count */
const pillLeft = (index, count) => `calc(var(--pill-edge, ${PILL_EDGE}px) + (100% - 2 * var(--pill-edge, ${PILL_EDGE}px)) * ${index / (count - 1)})`;

/** @param {number} index @param {number} count */
const clampIndex = (index, count) => Math.max(0, Math.min(index, count - 1));

/** Radius `delta` Stufen weiter (an den Enden bleibt er) @param {number[]} radii @param {number} current @param {number} delta */
export const steppedRadius = (radii, current, delta) => radii[clampIndex(radii.indexOf(current) + delta, radii.length)];

/** @param {number[]} radii @param {number} current @param {number} [nearest] Entfernung zum nächsten Space: kleinere Umkreise sind leer und stehen blass da */
export function radiusSliderHtml(radii, current, nearest = 0) {
  const t = (/** @type {string} */ k) => appContext.i18n?.t(`nearbySpaces.${k}`);
  const index = radii.indexOf(current), last = radii.length - 1;
  return `
    <div class="nearby-radius-slider-container">
      <div class="nearby-radius-slider-row">
        <span class="nearby-radius-label-prefix">${t('radius') || 'Umkreis'} (km)</span>
        <div class="nearby-radius-track">
          <div class="nearby-radius-labels">
            ${radii.map((r, i) => `<span class="nearby-radius-label${r < nearest ? ' is-empty' : ''}${i === index ? ' active' : ''}" data-index="${i}" style="left: ${pillLeft(i, radii.length)}">${r}</span>`).join('')}
          </div>
          <div class="nearby-radius-pill${index <= 0 ? ' at-min' : ''}${index >= last ? ' at-max' : ''}" data-current-index="${index}" style="left: ${pillLeft(index, radii.length)}">
            <button type="button" class="nearby-radius-step nearby-radius-step-prev" tabindex="-1" aria-label="${t('radiusPrev') || 'smaller radius'}">&lsaquo;</button>
            <span class="nearby-radius-pill-value">${current}</span>
            <button type="button" class="nearby-radius-step nearby-radius-step-next" tabindex="-1" aria-label="${t('radiusNext') || 'larger radius'}">&rsaquo;</button>
          </div>
          ${radii.map((_, i) => `<button class="nearby-radius-clickarea" data-index="${i}" style="left: ${pillLeft(i, radii.length)}"></button>`).join('')}
        </div>
      </div>
    </div>
  `;
}

/** Zahl in der Pille; an den Enden blendet das CSS den jeweiligen Pfeil aus @param {HTMLElement} pill @param {number[]} radii @param {number} index */
export function setPillValue(pill, radii, index) {
  const value = pill.querySelector('.nearby-radius-pill-value');
  if (value) value.textContent = String(radii[index]);
  pill.classList.toggle('at-min', index <= 0);
  pill.classList.toggle('at-max', index >= radii.length - 1);
  pill.dataset.currentIndex = String(index);
}

/** Regler auf einen Wert stellen (Pille gleitet per CSS dorthin) @param {ParentNode | null} root @param {number[]} radii @param {number} radius */
export function moveSliderTo(root, radii, radius) {
  const pill = /** @type {HTMLElement | null} */ (root?.querySelector('.nearby-radius-pill') ?? null);
  if (!root || !pill) return;
  const index = radii.indexOf(radius);
  pill.style.left = pillLeft(index, radii.length);
  setPillValue(pill, radii, index);
  root.querySelectorAll('.nearby-radius-label').forEach((label, i) => label.classList.toggle('active', i === index));
}

/**
 * Bedienung anschließen (nach jedem Neuaufbau des HTML).
 * @param {HTMLElement} root Container mit dem Regler
 * @param {{ radii: number[], onPick: (radius: number) => void, onStep: (delta: number) => void, onGrab?: () => void }} o
 */
export function connectSlider(root, { radii, onPick, onStep, onGrab }) {
  const pill = /** @type {HTMLElement | null} */ (root.querySelector('.nearby-radius-pill'));
  const track = /** @type {HTMLElement | null} */ (root.querySelector('.nearby-radius-track'));
  if (!pill || !track) return;
  let dragging = false;
  const edge = () => (pill.offsetWidth ? pill.offsetWidth / 2 + 2 : PILL_EDGE);

  /** Mauszeiger → Pillenmitte in px ab Innenrand der Schiene (Bezug von left:… ist die Padding-Box, ohne 1 px Rand) @param {MouseEvent} e */
  const pillX = (e) => {
    const x = e.clientX - track.getBoundingClientRect().left - track.clientLeft;
    return Math.max(edge(), Math.min(x, track.clientWidth - edge()));
  };
  /** @param {number} x */
  const indexAt = (x) => clampIndex(Math.round((x - edge()) / (track.clientWidth - 2 * edge()) * (radii.length - 1)), radii.length);

  // Pille ziehen
  pill.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    dragging = true;
    onGrab?.();
    pill.classList.add('dragging');
    pill.setPointerCapture(e.pointerId);
  });
  pill.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    e.stopPropagation();
    const x = pillX(e);
    pill.style.left = `${x}px`;
    setPillValue(pill, radii, indexAt(x));   // zeigt beim Ziehen sofort den Wert, auf den sie einrastet
  });
  pill.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    e.stopPropagation();
    dragging = false;
    pill.classList.remove('dragging');
    pill.releasePointerCapture(e.pointerId);
    onPick(radii[Number(pill.dataset.currentIndex)]);
  });

  // Klick auf die Schiene oder einen Wert
  track.addEventListener('pointerdown', (e) => e.stopPropagation());   // zieht nicht das Popover
  track.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    if (dragging || pill.contains(target)) return;
    onPick(radii[target.classList.contains('nearby-radius-label') ? Number(target.dataset.index) : indexAt(pillX(e))]);
  });
  root.querySelectorAll('.nearby-radius-clickarea').forEach(area => area.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    onPick(radii[Number(/** @type {HTMLElement} */ (area).dataset.index)]);
  }));

  // Pfeile neben dem aktiven Wert: ein Schritt kleiner / größer (wie ← → auf der Tastatur)
  pill.querySelectorAll('.nearby-radius-step').forEach(btn => {
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());   // startet kein Ziehen der Pille
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onStep(btn.classList.contains('nearby-radius-step-next') ? 1 : -1);
    });
  });
}
