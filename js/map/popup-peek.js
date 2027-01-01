// @ts-check
// popup-peek.js — flaches Popup beim Überfahren eines Pins (nur Maus): Namensschild (Name und Tür): bleibt unter der Maus stehen, ein Klick darauf tut nichts.
// Der Klick auf den Pin lässt daraus das ganze Popup wachsen, ein weiterer lässt es wieder zum Schild schrumpfen.

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */

import AppConfig, { POPUP_OFFSET } from '../shared/config.js';
import { doorIcon } from './cluster-names.js';
import { adjustPopupPosition } from './popup-place.js';
import { reducedMotion } from '../shared/layout-mode.js';

/** Schützt vor Doppelklicks: So lange nach dem Öffnen schließt ein Klick auf den Pin nicht, und so lange reagieren Links und Knöpfe im Popup nicht: ein zweiter Klick träfe sonst, was gerade darunter auftaucht */
export const CLICK_GUARD_MS = 400;

/** @type {{ marker: any, popup: any, onHide: () => void } | null} */ let peek = null;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let hideTimer;
/** Das nächste Schild, das noch auf sein Erscheinen wartet @type {{ marker: any, timer: ReturnType<typeof setTimeout> } | null} */ let next = null;

function cancelNext() {
  clearTimeout(next?.timer);
  next = null;
}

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
 * @param {{ html: string, options: any, onHide: () => void }} full das ganze Popup: Inhalt, Leaflet-Optionen · onHide: flaches ist weg
 */
export function showPeek(map, marker, location, full) {
  clearTimeout(hideTimer);
  cancelNext();
  if (peek?.marker === marker) return;
  if (!peek) return show(map, marker, location, full);
  hidePeek();   // Wechsel von Pin zu Pin: erst ist das alte weg, kurz darauf kommt das nächste
  next = { marker, timer: setTimeout(() => { next = null; show(map, marker, location, full); }, AppConfig.settings.peekSwapMs) };
}

/** @param {any} map @param {any} marker @param {MakerSpace} location @param {{ html: string, options: any, onHide: () => void }} full */
function show(map, marker, location, { html, options, onHide }) {
  if (!morph) import('./popup-morph.js').then(module => { morph = module.morph; });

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
  element.addEventListener('mouseenter', () => clearTimeout(hideTimer));
  element.addEventListener('mouseleave', hidePeekSoon);
  element.addEventListener('click', (/** @type {Event} */ e) => e.stopPropagation());   // weder öffnen noch schließen
  map.once('zoomstart', () => hidePeek(marker, { instant: true }));   // beim Zoomen wanderte ein schwindendes davon
}

/** Steht das Namensschild dieses Pins gerade? @param {any} marker */
export const isPeeked = marker => peek?.marker === marker;

/** Maus hat Pin oder Schild verlassen: kurz stehen lassen, damit sie den Weg vom einen zum anderen schafft */
export function hidePeekSoon() {
  cancelNext();
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hidePeek, AppConfig.settings.peekHideMs);
}

/** @param {any} [marker] nur, wenn es zu diesem Pin gehört @param {{ instant?: boolean }} [opts] ohne Ausblenden (popup-scale.js schrumpft es sonst) */
export function hidePeek(marker, { instant = false } = {}) {
  if (!marker || next?.marker === marker) cancelNext();
  if (!peek || (marker && peek.marker !== marker)) return;
  clearTimeout(hideTimer);
  const { popup, onHide } = peek;
  peek = null;
  if (instant) discard(popup); else popup.remove();
  onHide();
}

const boxOf = (/** @type {HTMLElement} */ element) => /** @type {HTMLElement} */ (element.querySelector('.leaflet-popup-content-wrapper')).getBoundingClientRect();

/** Bewegung zwischen flachem und ganzem Popup, nachgeladen beim ersten flachen: Am Handy braucht sie niemand @type {typeof import('./popup-morph.js').morph | null} */ let morph = null;

const canMove = () => morph && !reducedMotion();

/** Schrumpfendes Abbild des eben geschlossenen Popups @type {HTMLElement | null} */ let ghost = null;

/** Das ganze Popup ist offen: aus dem flachen heraus wachsen lassen @param {any} popup @param {any} map @returns {boolean} true = kam aus dem flachen und steht schon richtig */
export function growFromPeek(popup, map) {
  const small = peek && peek.marker === popup._source ? boxOf(peek.popup.getElement()) : null, element = popup.getElement();
  hidePeek(undefined, { instant: !!small });   // aus ihm wächst das ganze; ein fremdes verschwindet für sich
  ghost?.remove();
  element.classList.remove('popup-growing');
  if (!small) return false;
  element.classList.add('popup-growing');
  adjustPopupPosition(popup, map);
  if (canMove()) morph?.(element, small, 'normal');
  setTimeout(() => element.classList.remove('popup-growing'), CLICK_GUARD_MS);
  return true;
}

/** Klick auf den Pin eines offenen Popups: es schrumpft zum flachen, denn die Maus steht noch auf dem Pin @param {any} marker @param {() => void} peekAgain zeigt das flache */
export function shrinkToPeek(marker, peekAgain) {
  const element = marker.getPopup().getElement(), image = /** @type {HTMLElement} */ (element.cloneNode(true)), pane = element.parentElement;
  marker.closePopup();
  element.remove();   // Leaflet ließe es noch 0,2 s zum Ausblenden stehen
  peekAgain();
  const flat = peek?.popup.getElement();
  if (!flat || !morph || !canMove()) return;
  ghost?.remove();
  ghost = image;
  image.classList.remove('popup-growing');
  image.classList.add('popup-shrinking');
  image.setAttribute('aria-hidden', 'true');
  pane.append(image);
  flat.classList.add('is-waiting');   // unsichtbar, bis das Abbild seine Größe hat
  morph(image, boxOf(flat), 'reverse').finished.catch(() => {}).then(() => { flat.classList.remove('is-waiting'); image.remove(); });
}
