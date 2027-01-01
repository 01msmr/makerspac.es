// map-view.js — legt die Leaflet-Karte an: Bedienung je Gerät, Startausschnitt, Verhalten als eingebetteter Hintergrund (iFrame)

import { isTouch } from '../shared/layout-mode.js';

export const START = { lat: 51.0122995, lng: 10.3995537, zoom: 7 };   // Deutschland; der Auto-Zoom übernimmt nach den Daten

/** @returns {any} die Leaflet-Karte auf #map */
export function createMap() {
  const map = new L.Map('map', {
    maxZoom: 18,
    zoomControl: false,
    closePopupOnClick: !isTouch(),
    doubleClickZoom: !isTouch(),   // Touch: eigener Handler in map-gestures.js
    // Touch: stufenloser Zoom — Pinch bleibt exakt stehen, fitBounds passt exakt (kein Abrunden auf ganze Stufen). Desktop behält Stufen (Mausrad-Raster).
    zoomSnap: isTouch() ? 0 : 1,
  });
  map.setView(new L.LatLng(START.lat, START.lng), START.zoom);   // sofort: ohne Mittelpunkt wirft Leaflet „Set map center and zoom first“
  if (window !== window.top) makeBackdrop(map);
  return map;
}

/** Als Hintergrund eingebettet: Suche und Liste bleiben bedienbar, die Karte steht fest; Auswahl öffnet die Karte im ganzen Fenster @param {any} map */
function makeBackdrop(map) {
  for (const handler of ['dragging', 'scrollWheelZoom', 'doubleClickZoom', 'touchZoom', 'boxZoom', 'keyboard', 'tap']) map[handler]?.disable();

  // Timeout 0: erst setzt der Klick bzw. Enter die Adresse, dann übernimmt sie das ganze Fenster
  const navigateParent = () => { setTimeout(() => { /** @type {Window} */ (window.top).location.href = window.location.href; }, 0); };
  document.getElementById('suggestions-dropdown')?.addEventListener('click', navigateParent, true);
  document.getElementById('search-bar')?.addEventListener('keydown', e => { if (e.key === 'Enter') navigateParent(); }, true);
}
