// admin/candidate-map.js — Karte im Reiter „Kandidaten“: der Pin ist, was auf makerspac.es landet. Ziehen oder Klicken setzt ihn,
// „Pin aus Adresse“ sucht die Adresse (Photon). Leaflet (libs/) wird erst hier geladen.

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
 * @param {HTMLElement} box
 * @param {HTMLInputElement} lat
 * @param {HTMLInputElement} long
 * @param {() => void} changed nach Ziehen/Klicken (Prüfung und Links neu)
 * @returns {() => void} Pin nach geänderten Feldern neu setzen
 */
export function candidateMap(box, lat, long, changed) {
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
    } else {
      marker.setLatLng(p);
      if (!map.getBounds().contains(p)) map.setView(p, 17);
    }
  };
  const take = ({ lat: la, lng }) => {
    lat.value = la.toFixed(7);
    long.value = lng.toFixed(7);
    show();
    changed();
  };
  loadLeaflet().then(L => {
    if (!box.isConnected) return;   // schon beim nächsten
    map = L.map(box, { scrollWheelZoom: false, doubleClickZoom: false })   // Doppelklick wäre sonst zoomen UND Pin versetzen
     .setView([48.5, 10.5], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    map.on('click', e => take(e.latlng));
    show();
  }).catch(() => { box.textContent = 'Karte nicht geladen — bitte „Pin ↗︎“ oben nutzen.'; });
  return show;
}
