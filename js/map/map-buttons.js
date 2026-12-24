// map-buttons.js — Knöpfe „zurück zum Ausschnitt“ (Phone: in der Karte, Desktop: neben dem Zahnrad) und Klick auf das Logo (alles zurücksetzen)

import { appContext } from '../shared/app-context.js';
import { isTouch } from '../shared/layout-mode.js';
import { clearStickyPopup } from './marker-manager.js';
import { zoomManager } from './zoom-manager.js';

/** @param {any} map */
export function initMapButtons(map) {
  connectRezoomButton(map, document.getElementById('map-zoom-out-btn'), () => flyBack(map));

  const desktopButton = isTouch() ? null : document.getElementById('desktop-rezoom-btn');
  connectRezoomButton(map, desktopButton, e => { e.stopPropagation(); appContext.searchHeader?.reZoom(); });
  if (desktopButton) {
    document.addEventListener('filterResultsChanged', () => {
      zoomManager._userMoved = false;
      desktopButton.classList.remove('visible');
    });
  }

  document.querySelector('.title-bar a')?.addEventListener('click', e => {
    e.preventDefault();
    appContext.mobileFilterUI?.close?.();
    clearStickyPopup();
    appContext.searchHeader?.clearAllFilters();
    zoomManager.handleEmptySearch();
  });
}

/** Sichtbar, sobald die Karte von Hand bewegt wurde und es einen Ausschnitt gibt, zu dem es zurückgeht @param {any} map @param {HTMLElement | null} button @param {(e: MouseEvent) => void} goBack */
function connectRezoomButton(map, button, goBack) {
  if (!button) return;
  const update = () => button.classList.toggle('visible', zoomManager._userMoved && !!zoomManager.previousZoomBounds);
  map.on('dragstart', () => setTimeout(update, 0));   // der ZoomManager setzt _userMoved im selben Ereignis
  map.on('moveend zoomend', update);
  button.addEventListener('click', e => {
    if (!zoomManager.previousZoomBounds) return;
    zoomManager._userMoved = false;
    goBack(e);
    update();
  });
}

/** Zurück zum letzten Auto-Zoom; zählt selbst als Auto-Zoom, sonst setzte `zoomstart` gleich wieder _userMoved @param {any} map */
function flyBack(map) {
  zoomManager._isAutoZooming = true;
  map.once('moveend', () => { zoomManager._isAutoZooming = false; });
  map.fitBounds(zoomManager.previousZoomBounds, { animate: true, duration: 0.35, padding: L.point(8, 8) });
}
