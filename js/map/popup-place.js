// popup-place.js — wohin das Popup kommt: über oder unter den Pin, seitlich verschoben am Rand, frei von Logo, Zahnrad und Suche

import { POPUP_EDGE_GAP, popupSideGap, POPUP_TIP_HALF, popupFlipGap } from '../shared/config.js';
import { safeTop, isMobileUI, isTouch, TAIL_WIDTH } from '../shared/layout-mode.js';

const HINT_FRAME = 48;   // Innenabstand und Rand des gelben Hinweises, soweit sie rechts über den Text hinausgehen

// Positioniert das Popup smart:
// - Horizontal: verschiebt content-wrapper seitlich (Pfeil bleibt am Marker)
//   maxShift = wrapperBreite/2 − borderRadius (Pfeil bleibt auf der flachen Kante)
// - Vertikal: spiegelt das Popup unter den Marker wenn es oben aus dem Screen ragt
//   Nutzt CSS `translate`-Property (unabhängig von Leaflet's `transform`) + CSS-Variable
// - pan: Rest per Kartenbewegung ausgleichen (nur beim Öffnen): seitlich, und senkrecht wenn der Pin nicht im Bild ist
// - side: Seite vorgeben (flaches Popup: dieselbe wie später das große, popup-peek.js)
// - tight: passt es weder über noch unter den Pin → noch einmal mit engeren Abständen (.popup-tight)
// Zuletzt, nach allem anderen (Desktop, Eintrag zum Pin sichtbar): die Seite ohne Linie, und der Schweif an der Liste bleibt frei

/** Platz des Listeneintrags zum Popup: von ihm läuft die Verbindungslinie. Rollt die Liste ihn gerade erst her (Klick auf den Pin), zählt, wo er ankommt @param {any} popup */
function lineStart(popup) {
  if (isTouch() || isMobileUI()) return null;
  const item = document.querySelector(`#suggestions-dropdown .listing-item[data-location-id="${popup._source?.locationId}"]`);
  const box = item?.getBoundingClientRect(), list = item?.parentElement?.getBoundingClientRect();
  if (!box?.height || !list?.height) return null;
  const top = Math.max(list.top, Math.min(box.top, list.bottom - box.height));
  return { left: box.left, top, bottom: top + box.height };
}

/**
 * @param {any} popup @param {any} map
 * @param {{ pan?: boolean, tight?: boolean, side?: 'above' | 'below' | null }} [options]
 */
export function adjustPopupPosition(popup, map, { pan = true, tight = false, side = null } = {}) {
  const el = popup._container;
  if (!el) return;

  const wrapper = el.querySelector('.leaflet-popup-content-wrapper');
  if (!wrapper) return;

  // Reset. Ein laufendes Wachsen (popup-scale.js) endet hier: gemessen wird das ganze Popup
  el.getAnimations?.().forEach(animation => { if (animation.id === 'popup-scale') animation.cancel(); });
  wrapper.style.transform = '';
  el.style.removeProperty('--tip-dx');
  el.classList.remove('popup-flipped');
  el.classList.toggle('popup-tight', tight);
  el.style.removeProperty('--flip-dy');

  // Gespiegeltes Popup: Abstand zum Marker-Punkt aus der Pin-Größe hergeleitet (Pfeilspitze genau an der Pin-Spitze), s. config.js popupFlipGap
  const pinHeight = popup._source?.options?.icon?.options?.iconSize?.[1] ?? 41;
  const FLIP_GAP = popupFlipGap(pinHeight / 41);

  const mapRect = map.getContainer().getBoundingClientRect();
  const popupRect = el.getBoundingClientRect();
  const wrapperRect = wrapper.getBoundingClientRect();
  const br = parseFloat(getComputedStyle(wrapper).borderRadius) || 12;
  // maxShift: Pfeil muss mit seiner GANZEN Basis (25 px, halbe Basis 13) auf der flachen Kante bleiben → wrapperBreite/2 − borderRadius − 14
  const maxShift = Math.max(0, wrapperRect.width / 2 - br - POPUP_TIP_HALF);
  const pad = POPUP_EDGE_GAP, sidePad = popupSideGap();   // oben/unten · links/rechts

  // UI-Elemente die den nutzbaren Kartenbereich einschränken
  const uiRects = ['.title-bar', '.search-container', '#suggestions-dropdown.is-active']
    .map(sel => document.querySelector(sel))
    .filter(Boolean)
    .map(el => el.getBoundingClientRect())
    .filter(r => r.width > 0 && r.height > 0);

  const midY = mapRect.top + mapRect.height / 2;

  // Horizontale Überlappung mit dem Popup prüfen (nur überlappende Elemente schränken ein) — dort, wo es nach dem Einrücken vom Rand steht
  const inset = Math.max(0, mapRect.left + sidePad - wrapperRect.left) || Math.min(0, mapRect.right - sidePad - wrapperRect.right);
  const hOverlap = r => r.right > popupRect.left + inset && r.left < popupRect.right + inset;

  // Obere Grenze: Unterkante der oberen UI-Elemente die horizontal mit dem Popup überlappen
  // Auch Zahnrad-Leiste und Statusleiste/Dynamic Island
  const gear = document.querySelector('.settings-switcher')?.getBoundingClientRect();
  const topRects = [...uiRects, ...(gear?.height ? [gear] : [])];
  // Rechts daneben (Liste, Zahnrad) und durch Seitwärtsrücken zu umgehen: kein Grund, unter den Pin zu klappen
  const midX = mapRect.left + mapRect.width / 2;
  const aside = r => r.left > midX && wrapperRect.right - (r.left - sidePad) <= maxShift;
  const topBoundary = topRects
    .filter(r => r.top < midY && hOverlap(r) && !aside(r))
    .reduce((acc, r) => Math.max(acc, r.bottom), Math.max(mapRect.top, safeTop())) + pad;

  // Untere Grenze: Oberkante der unteren UI-Elemente die horizontal mit dem Popup überlappen
  const bottomBoundary = uiRects
    .filter(r => r.top >= midY && hOverlap(r) && !aside(r))
    .reduce((acc, r) => Math.min(acc, r.top), mapRect.bottom) - pad;

  // Vertikal: Popup über Oberkante → unter den Marker spiegeln
  // CSS `translate` addiert sich zu Leaflet's `transform` (beide Properties wirken unabhängig)
  // flipDy in Screen-Koordinaten: Popup-Oberkante → Marker-Y (Tip zeigt dann nach oben zum Marker)
  let flipDy = 0;
  const overflowTop = topBoundary - popupRect.top;
  const entry = lineStart(popup);
  // Kommt die Linie von oben (Eintrag höher als der Pin), liefe sie durch ein Popup darüber: dann darunter, wenn es dort passt
  const pinMid = popup.getLatLng() ? mapRect.top + map.latLngToContainerPoint(popup.getLatLng()).y - pinHeight / 2 : 0;
  const lineAbove = !!entry && !!popup.getLatLng() && (entry.top + entry.bottom) / 2 < pinMid
    && pinMid + pinHeight / 2 + FLIP_GAP + popupRect.height <= bottomBoundary;
  if (side ? side === 'below' : overflowTop > 0 || lineAbove) {
    const latlng = popup.getLatLng();
    if (!latlng) return;
    const markerContainerPt = map.latLngToContainerPoint(latlng);
    const markerScreenY = mapRect.top + markerContainerPt.y;
    const flippedBottom = markerScreenY + FLIP_GAP + popupRect.height;
    if (side || flippedBottom <= bottomBoundary + pad - 2) {   // lieber knapp am unteren Rand als über Logo/Zahnrad
      flipDy = markerScreenY - popupRect.top + FLIP_GAP;
      el.style.setProperty('--flip-dy', `${flipDy}px`);
      el.classList.add('popup-flipped');
    } else if (!tight) return adjustPopupPosition(popup, map, { pan, tight: true });
  }

  // Vertikal per Kartenbewegung nur, wenn der Pin selbst nicht im Bild ist (Durchschalten der Liste): dann wie waagrecht, bis Pin und Popup passen.
  // Sichtbare Pins bewegen die Karte nicht, für sie reicht das Umklappen
  let dy = 0;
  if (pan && popup.getLatLng()) {
    const pinY = mapRect.top + map.latLngToContainerPoint(popup.getLatLng()).y, pinTop = pinY - pinHeight;
    if (pinTop < mapRect.top || pinY > mapRect.bottom) {
      const top = Math.min(pinTop, popupRect.top + flipDy), bottom = Math.max(pinY, popupRect.bottom + flipDy);
      dy = top < topBoundary ? top - topBoundary : Math.max(0, bottom - bottomBoundary);
    }
  }

  // Horizontal: Popup links/rechts aus dem Container oder hinter UI-Elementen
  // Nach einem Flip hat sich das Popup vertikal um flipDy verschoben; wrapperRect ist aber
  // noch vor dem Flip gemessen → effektive Position berechnen statt stale Rect verwenden.
  const effectiveWrapperTop = wrapperRect.top + flipDy - dy;
  const effectiveWrapperBottom = wrapperRect.bottom + flipDy - dy;
  const vOverlap = r => r.bottom > effectiveWrapperTop && r.top < effectiveWrapperBottom;

  // Rechte Grenze: Linkskante der rechten UI-Elemente, die vertikal mit dem Popup überlappen
  const rightBoundary = topRects.filter(r => uiRects.includes(r) || aside(r))
    .filter(r => r.left > midX && vOverlap(r))
    .reduce((acc, r) => Math.min(acc, r.left), mapRect.right) - sidePad;

  const overflowL = (mapRect.left + sidePad) - wrapperRect.left;
  const overflowR = wrapperRect.right - rightBoundary;

  let shift = 0, dx = 0;
  if (overflowL > 0) {
    shift = Math.min(overflowL, maxShift);
    const extra = overflowL - shift;
    if (extra > 0) dx = -extra;
  } else if (overflowR > 0) {
    shift = -Math.min(overflowR, maxShift);
    const extra = overflowR - Math.abs(shift);
    if (extra > 0) dx = extra;
  }

  // Zuletzt: Schweif an der Liste freihalten, wo das Popup auf Höhe des Eintrags liegt. Nur durch Rücken, so weit die Spitze mitkommt — NIE die Karte
  if (entry && popup.getLatLng() && vOverlap(entry) && mapRect.left + map.latLngToContainerPoint(popup.getLatLng()).x < entry.left - TAIL_WIDTH && overflowL <= 0) {
    const over = wrapperRect.right - (entry.left - TAIL_WIDTH), room = wrapperRect.left - (mapRect.left + sidePad);
    if (over > -shift) shift = -Math.max(-shift, Math.min(over, maxShift, room));
  }

  if (pan && (dx || dy)) map.panBy([dx, dy], { animate: true, duration: 0.3 });   // EIN Aufruf: ein zweiter bräche den ersten ab

  if (shift !== 0) {
    wrapper.style.transform = `translateX(${shift}px)`;
    // Der Pfeil bleibt am Marker, das Popup wandert: die Pfeilmitte liegt jetzt −shift neben der Wrapper-Mitte → der Ausschnitt in der Randlinie folgt (popup.css, ::after-Maske)
    el.style.setProperty('--tip-dx', `${-shift}px`);   // am Popup, nicht an der Fläche: die Unschärfe-Ebene (.leaflet-popup::before) braucht den Wert auch
  }

  // Hinweis am Stift: nach rechts, so verdeckt er wenig vom Popup; ohne Platz dort nach links
  const pen = el.querySelector('.popup-edit');
  if (pen) {
    const hintRight = pen.getBoundingClientRect().left + parseFloat(getComputedStyle(pen, '::after').width) + HINT_FRAME;
    pen.setAttribute('data-microtip-position', hintRight > rightBoundary ? 'bottom-left' : 'bottom-right');
  }
}
