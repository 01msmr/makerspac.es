// admin/candidate-map.js — Karte im Reiter „Kandidaten“: der Pin ist, was auf makerspac.es landet. Ziehen oder Klicken setzt ihn,
// „Pin aus Adresse“ sucht die Adresse (Photon). Leaflet (libs/) wird erst hier geladen.
import { OSM_TILES } from '../js/shared/config.js';

let leaflet = null;
function loadLeaflet() {
  leaflet ??= new Promise((resolve, reject) => {
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/libs/leaflet/leaflet.css' }));
    const script = Object.assign(document.createElement('script'), { src: '/libs/leaflet/leaflet.js', onload: () => resolve(window.L) });
    script.onerror = () => { leaflet = null; reject(new Error('Leaflet')); };
    document.head.append(script);
  });
  return leaflet;
}

/** @returns {Promise<[number, number] | null>} Koordinaten zur Adresse */
export async function coordsOfAddress(text) {
  try {
    const res = await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({ q: text, limit: '1' })}`);
    const [long, lat] = (res.ok ? (await res.json()).features?.[0]?.geometry.coordinates : null) || [];
    return Number.isFinite(lat) && Number.isFinite(long) ? [lat, long] : null;
  } catch { return null; }
}

/**
 * Knopf „Pin aus Adresse“, für jede Karte derselbe
 * @param {() => Record<string, string>} address Straße, Nummer, PLZ, Ort, Land aus den Feldern
 * @param {(position: [number, number]) => void} place
 */
export function addressPinButton(address, place, toast) {
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Pin aus Adresse übernehmen' });
  button.addEventListener('click', async () => {
    const v = address(), position = await coordsOfAddress([`${v.street} ${v.number}`, `${v.plz} ${v.city}`, v.country].join(', '));
    if (!button.isConnected) return;   // schon beim nächsten
    if (position) place(position); else toast('Adresse nicht gefunden', 'warn');
  });
  return button;
}

/**
 * @param {HTMLElement} box
 * @param {HTMLInputElement} lat
 * @param {HTMLInputElement} long
 * @param {() => void} changed nach Ziehen/Klicken (Prüfung und Links neu)
 * @param {[number, number] | null} [before] heutige Lage: grauer Kreis, solange der Pin woanders steht
 * @returns {() => void} Pin nach geänderten Feldern neu setzen
 */
export function candidateMap(box, lat, long, changed, before = null) {
  let map = null, marker = null;
  const position = () => {
    const p = [lat, long].map(i => Number(i.value.replace(',', '.') || NaN));
    return Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 ? p : null;
  };
  const show = () => {
    const p = position();
    if (!map) return;
    if (!p) { marker?.remove(); marker = null; return; }
    if (!marker) {
      marker = window.L.marker(p, { draggable: true }).addTo(map);
      marker.on('dragend', () => take(marker.getLatLng()));
      map.setView(p, 17);
      if (before && before.every(Number.isFinite)) map.fitBounds([p, before], { maxZoom: 17, paddingTopLeft: [30, 55], paddingBottomRight: [30, 20] });   // alt und neu im Bild
    } else {
      marker.setLatLng(p);
      if (!map.getBounds().contains(p)) map.setView(p, 17);
    }
  };
  const take = ({ lat: la, lng }) => {
    if (lat.disabled) { show(); return; }   // Feld gesperrt (Bearbeiten-Auswahl) → Pin bleibt
    lat.value = la.toFixed(7);
    long.value = lng.toFixed(7);
    show();
    changed();
  };
  loadLeaflet().then(L => {
    if (!box.isConnected) return;   // schon beim nächsten
    map = L.map(box, { scrollWheelZoom: false, doubleClickZoom: false, keyboard: false })   // Doppelklick wäre sonst zoomen UND Pin versetzen
     .setView([48.5, 10.5], 5);
    L.tileLayer(OSM_TILES, { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    map.on('click', e => take(e.latlng));
    if (before && before.every(Number.isFinite)) L.circleMarker(before, { radius: 7, className: 'sp-before' }).addTo(map).bindTooltip('bisher');
    new ResizeObserver(() => map.invalidateSize()).observe(box);   // der Trenner ändert die Breite
    show();
  }).catch(() => { box.textContent = 'Karte nicht geladen — bitte „Pin ↗︎“ oben nutzen.'; });
  return show;
}
