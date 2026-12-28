// @ts-check
// nearby-radius.js - Umkreis-Regler (Schiene mit Pille) für Popover und Phone-Panel: HTML, Ziehen, Klicken, Pfeile.
// Kennt weder Karte noch Liste; meldet nur den gewählten Wert.

import { appContext } from '../shared/app-context.js';
import AppConfig, { PIN_WIDTH } from '../shared/config.js';

// ── Regeln des Umkreises: EINE Definition für Maus, Handy und Tablet ──
export const { radiusOptions: RADII, radiusMinSpaces: MIN_SPACES } = AppConfig.settings;
/** Abschnitt einer Entfernung: kleinste Stufe, in der sie liegt; dahinter Infinity @param {number} km */
export const ringOf = (km) => RADII.find(step => km <= step) ?? Infinity;
/** Zoomen erst ab zwei Stufen Abstand zur Größe, bei der zuletzt gezoomt wurde: 15 → 25 km nie, 15 → 40 oder 25 → 65 km schon @param {number} from @param {number} to */
export const mayZoom = (from, to) => Math.abs(RADII.indexOf(ringOf(to)) - RADII.indexOf(ringOf(from))) >= 2;

const MIN_SHARE = 0.2;
export const MARGIN = 0.08, MAX_SHARE = 0.75;   // Anteil des Kreises an der kürzeren Seite der freien Fläche; so viel davon bleibt rundum frei
const CLOSER = 0.35;                     // so klein muss der Kreis noch sein, damit Heranfahren spürbar mehr trennt
/**
 * Geknäult: Im Kreis verdecken sich Pins, und Heranfahren trennte sie spürbar. Dann wird auch bei einer Stufe gezoomt.
 * @param {{ x: number, y: number }} a oben links @param {{ x: number, y: number }} b unten rechts @param {{ x: number, y: number }} free
 * @param {{ x: number, y: number }[]} pins Pins im Kreis, in Bildschirmpunkten
 */
export function knotted(a, b, free, pins) {
  return (b.y - a.y) / Math.min(free.x, free.y) < CLOSER
    && pins.some((p, i) => pins.slice(i + 1).some(q => Math.hypot(p.x - q.x, p.y - q.y) < PIN_WIDTH));
}

/**
 * Ist der Kreis gut zu sehen (ganz, mit Luft, weder verloren noch zu groß)? Dann wird nicht gezoomt.
 * @param {{ x: number, y: number }} a oben links, in Bildschirmpunkten @param {{ x: number, y: number }} b unten rechts
 * @param {{ x: number, y: number }} free freie Fläche @param {boolean} [largest] die größte Stufe darf die Fläche füllen
 */
export function wellSeen(a, b, free, largest = false) {
  const side = Math.min(free.x, free.y), share = (b.y - a.y) / side, air = largest ? 0 : side * MARGIN;
  return share >= MIN_SHARE && share <= (largest ? 1 : MAX_SHARE) && a.x >= air && a.y >= air && b.x <= free.x - air && b.y <= free.y - air;
}

/** Abstand der Pillenmitte vom Innenrand der Schiene in px = halbe Pillenbreite (19) + Abstand 2 px — derselbe Abstand wie oben/unten (Innenhöhe 26 − Pille 22 = 2 × 2 px),
 *  damit die Pille an den Enden konzentrisch in der Schiene sitzt. Die Beschriftungen stehen auf denselben Plätzen (pillLeft) → die Pille sitzt auf jedem Wert mittig. */
const PILL_EDGE = 21;

/** left-Wert für Stufe `index` von `count` @param {number} index @param {number} count */
const pillLeft = (index, count) => `calc(${PILL_EDGE}px + (100% - ${2 * PILL_EDGE}px) * ${index / (count - 1)})`;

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

  /** Mauszeiger → Pillenmitte in px ab Innenrand der Schiene (Bezug von left:… ist die Padding-Box, ohne 1 px Rand) @param {MouseEvent} e */
  const pillX = (e) => {
    const x = e.clientX - track.getBoundingClientRect().left - track.clientLeft;
    return Math.max(PILL_EDGE, Math.min(x, track.clientWidth - PILL_EDGE));
  };
  /** @param {number} x */
  const indexAt = (x) => clampIndex(Math.round((x - PILL_EDGE) / (track.clientWidth - 2 * PILL_EDGE) * (radii.length - 1)), radii.length);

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
