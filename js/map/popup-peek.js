// @ts-check
// popup-peek.js — flaches Popup beim Überfahren eines Pins (nur Maus): Name und Tür. Klappt beim Klick oder beim Verweilen darauf zum ganzen Popup auf.

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */

import AppConfig, { POPUP_OFFSET } from '../shared/config.js';
import { doorIcon } from './cluster-names.js';
import { adjustPopupPosition } from './popup-place.js';

/** So lange nach dem Aufklappen reagieren Links und Knöpfe im Popup nicht: ein Klick, der noch dem flachen galt, träfe sonst, was gerade darunter auftaucht */
const CLICK_GUARD_MS = 400;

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

/** Das ganze Popup ist offen: aus dem flachen heraus entfalten (css/popup.css .popup-unfolding) @param {any} popup @param {any} map */
export function unfoldFromPeek(popup, map) {
  const isSame = peek?.marker === popup._source, box = peek?.popup.getElement().querySelector('.leaflet-popup-content-wrapper').getBoundingClientRect();
  hidePeek();
  const element = popup.getElement();
  element.classList.remove('popup-unfolding', 'popup-unfolded');
  if (!isSame) return;
  adjustPopupPosition(popup, map, { pan: false });   // gleich an die richtige Stelle, nicht erst im nächsten Bild
  element.style.setProperty('--peek-width', `${box.width}px`);
  element.style.setProperty('--peek-height', `${box.height}px`);
  element.classList.add('popup-unfolding');
  setTimeout(() => element.classList.replace('popup-unfolding', 'popup-unfolded'), CLICK_GUARD_MS);   // nicht nur wegnehmen: dann liefe das normale Einblenden noch einmal (flackerte)
}
