// @ts-check
// popup-peek.js — flaches Popup beim Überfahren eines Pins (nur Maus): Name und Tür. Wächst beim Klick oder beim Verweilen darauf zum ganzen Popup;
// ein Klick auf den Pin lässt es wieder zum flachen schrumpfen.

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */

import AppConfig, { POPUP_OFFSET } from '../shared/config.js';
import { doorIcon } from './cluster-names.js';
import { adjustPopupPosition } from './popup-place.js';

/** Schützt vor Doppelklicks: So lange nach dem Öffnen schließt ein Klick auf den Pin nicht, und so lange reagieren Links und Knöpfe im Popup nicht: ein Klick, der noch dem flachen galt, träfe sonst, was gerade darunter auftaucht */
export const CLICK_GUARD_MS = 400;

/** @type {{ marker: any, popup: any, onHide: () => void } | null} */ let peek = null;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let hideTimer;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let openTimer;

/** Leaflet lässt ein geschlossenes Popup noch 0,2 s zum Ausblenden stehen — hier soll es sofort weg sein @param {any} popup */
function discard(popup) {
  const element = popup.getElement();
  popup.remove();
  element?.remove();
}

/**
 * Auf welcher Seite des Pins das ganze Popup Platz fände: einmal unsichtbar anlegen und messen. So klappt das flache nie zur anderen Seite um.
 * @param {any} map @param {any} latlng @param {string} html @param {any} options @returns {'above' | 'below'}
 */
function sideOf(map, latlng, html, options) {
  const popup = L.popup(options).setLatLng(latlng).setContent(html).addTo(map);
  adjustPopupPosition(popup, map, { pan: false });
  const isBelow = popup.getElement().classList.contains('popup-flipped');
  discard(popup);
  return isBelow ? 'below' : 'above';
}

/**
 * @param {any} map @param {any} marker @param {MakerSpace} location
 * @param {{ html: string, options: any, onOpen: () => void, onHide: () => void }} full das ganze Popup: Inhalt, Leaflet-Optionen, öffnen · onHide: flaches ist weg
 */
export function showPeek(map, marker, location, { html, options, onOpen, onHide }) {
  clearTimeout(hideTimer);
  if (peek?.marker === marker) return;
  hidePeek();

  const latlng = marker.getLatLng(), [anchorX, anchorY] = marker.options.icon.options.popupAnchor;
  const offset = [anchorX + POPUP_OFFSET[0], anchorY + POPUP_OFFSET[1]];   // wie das ganze Popup: beim Aufklappen verrutscht nichts
  const side = sideOf(map, latlng, html, { ...options, offset });
  const content = document.createElement('div');
  content.append(doorIcon(location), location.name);   // Tür vor dem Namen wie im ganzen Popup
  const popup = L.popup({ ...options, minWidth: 0, className: 'popup-peek', offset })
    .setLatLng(latlng).setContent(content).addTo(map);
  adjustPopupPosition(popup, map, { pan: false, side });
  peek = { marker, popup, onHide };

  const element = popup.getElement();
  element.addEventListener('mouseenter', () => {
    clearTimeout(hideTimer);
    openTimer = setTimeout(onOpen, AppConfig.settings.peekOpenMs);
  });
  element.addEventListener('mouseleave', hidePeekSoon);
  element.addEventListener('click', (/** @type {Event} */ e) => { e.stopPropagation(); onOpen(); });
  map.once('zoomstart', () => hidePeek(marker));
}

/** Maus hat Pin oder flaches Popup verlassen: kurz stehen lassen, damit sie den Weg vom einen zum anderen schafft */
export function hidePeekSoon() {
  clearTimeout(openTimer);
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hidePeek, AppConfig.settings.peekHideMs);
}

/** @param {any} [marker] nur, wenn es zu diesem Pin gehört */
export function hidePeek(marker) {
  if (!peek || (marker && peek.marker !== marker)) return;
  clearTimeout(openTimer);
  clearTimeout(hideTimer);
  const { popup, onHide } = peek;
  peek = null;
  discard(popup);
  onHide();
}

const boxOf = (/** @type {HTMLElement} */ element) => /** @type {HTMLElement} */ (element.querySelector('.leaflet-popup-content-wrapper')).getBoundingClientRect();

/**
 * Fläche des ganzen Popups zwischen dem Umriss des flachen und der eigenen Größe bewegen. Es ändert sich die echte Größe, nichts wird verzerrt: Rand, Ecken und
 * Schatten bleiben scharf, die Spitze steht still. Der Inhalt behält seine Breite (kein Umbruch), wird mit der Fläche beschnitten und blendet weich ein bzw. aus.
 * @param {HTMLElement} element das ganze Popup @param {DOMRect} small Umriss des flachen @param {'normal' | 'reverse'} direction
 */
function morph(element, small, direction) {
  const wrapper = /** @type {HTMLElement} */ (element.querySelector('.leaflet-popup-content-wrapper')), content = wrapper.firstElementChild;
  const full = wrapper.getBoundingClientRect(), own = getComputedStyle(wrapper), isBelow = element.classList.contains('popup-flipped');
  const less = { width: full.width - small.width, height: full.height - small.height, left: small.left - full.left };
  const top = isBelow ? 0 : less.height, bottom = less.height - top, right = less.width - less.left;
  const px = (/** @type {string} */ value, change = 0) => `${parseFloat(value) + change}px`;
  /** @type {KeyframeAnimationOptions} */ const timing = { duration: AppConfig.settings.popupMorphMs, easing: 'ease-out', direction, fill: direction === 'reverse' ? 'forwards' : 'none' };

  // der Rahmen behält seine Maße, sonst wanderte die Spitze mit
  const { offsetWidth, offsetHeight } = element;
  const frame = { width: `${offsetWidth}px`, height: `${offsetHeight}px` };
  element.animate([frame, frame], timing);
  element.animate([{ inset: `${(isBelow ? 21 : 1) + top}px ${1 + right}px ${1 + bottom}px ${1 + less.left}px` }, { inset: `${isBelow ? 21 : 1}px 1px 1px` }], { ...timing, pseudoElement: '::before' });
  content?.animate([{ opacity: 0, clipPath: `inset(0 ${less.width}px ${less.height}px 0)` }, { opacity: 1, clipPath: 'inset(0)' }], timing);
  return wrapper.animate([
    { width: px(own.width, -less.width), height: px(own.height, -less.height), marginLeft: px(own.marginLeft, less.left), marginTop: px(own.marginTop, top), borderRadius: '17px' },
    { width: own.width, height: own.height, marginLeft: own.marginLeft, marginTop: own.marginTop, borderRadius: own.borderRadius },
  ], timing);
}

const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Schrumpfendes Abbild des eben geschlossenen Popups @type {HTMLElement | null} */ let ghost = null;

/** Das ganze Popup ist offen: aus dem flachen heraus wachsen lassen @param {any} popup @param {any} map @returns {boolean} true = kam aus dem flachen und steht schon richtig */
export function growFromPeek(popup, map) {
  const small = peek && peek.marker === popup._source ? boxOf(peek.popup.getElement()) : null, element = popup.getElement();
  hidePeek();
  ghost?.remove();
  element.classList.remove('popup-growing', 'popup-grown');
  if (!small) return false;
  element.classList.add('popup-growing');
  adjustPopupPosition(popup, map);
  if (!isCalm()) morph(element, small, 'normal');
  setTimeout(() => element.classList.replace('popup-growing', 'popup-grown'), CLICK_GUARD_MS);   // nicht nur wegnehmen: dann liefe das normale Einblenden noch einmal (flackerte)
  return true;
}

/** Klick auf den Pin eines offenen Popups: es schrumpft zum flachen, denn die Maus steht noch auf dem Pin @param {any} marker @param {() => void} peekAgain zeigt das flache */
export function shrinkToPeek(marker, peekAgain) {
  const element = marker.getPopup().getElement(), image = /** @type {HTMLElement} */ (element.cloneNode(true)), pane = element.parentElement;
  marker.closePopup();
  element.remove();   // Leaflet ließe es noch 0,2 s zum Ausblenden stehen
  peekAgain();
  const flat = peek?.popup.getElement();
  if (!flat || isCalm()) return;
  ghost?.remove();
  ghost = image;
  image.classList.remove('popup-growing', 'popup-grown');
  image.classList.add('popup-shrinking');
  image.setAttribute('aria-hidden', 'true');
  pane.append(image);
  flat.classList.add('is-waiting');   // unsichtbar, bis das Abbild seine Größe hat
  morph(image, boxOf(flat), 'reverse').finished.catch(() => {}).then(() => { flat.classList.remove('is-waiting'); image.remove(); });
}
