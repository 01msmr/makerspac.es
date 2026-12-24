// map-tiles.js — Kacheln der Karte: Vektor (MapLibre, OpenFreeMap) oder Raster (OSM-PNG), Hell/Dunkel. Laden/Erkennen: tile-loader.js
// Die Karte wartet nie auf MapLibre (ADR-005): Die Ebene kommt nach den Pins dazu; scheitert das, übernehmen Raster-Kacheln.

import { isDarkMode as systemIsDark } from '../shared/colours.js';
import { consent } from '../settings/datasync.js';
import { getTileMode, loadMaplibreAfterPins, loadTrimmedStyle, splitSymbolLayers, MAPLIBRE_STYLE_URL } from './tile-loader.js';

const ATTRIBUTION = '&copy; <a href="https://openfreemap.org/">OpenFreeMap</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** @type {any} */ let map;
/** @type {any} */ let vectorLayer = null;
/** @type {any} */ let rasterLayer = null;
/** @type {boolean | null} welches Schema die Vektor-Kacheln gerade haben */ let appliedDark = null;
let isLibraryLoading = false;
let latestCall = 0;   // nur der jüngste Aufruf hängt die Vektor-Ebene an

/** @param {any} leafletMap */
export function initTiles(leafletMap) {
  map = leafletMap;
  updateMapTiles();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (colorScheme() === 'auto') updateMapTiles(); });
}

const colorScheme = () => consent.get('color-scheme') || 'auto';
const isDark = () => (colorScheme() === 'auto' ? systemIsDark() : colorScheme() === 'dark');

/** Farbschema gewählt: nur neu aufbauen, wenn sich wirklich etwas ändert (auto → hell bei hellem System: kein Aufblitzen) @param {boolean} dark */
export function refreshTiles(dark) {
  if (map && appliedDark !== dark) updateMapTiles();
}

/** Kacheln passend zum Farbschema (neu) aufbauen */
function updateMapTiles() {
  if (getTileMode() === 'raster') { addRasterLayer(); return; }   // keine dunkle Variante
  if (typeof L.maplibreGL !== 'function') { loadLibrary(); return; }

  const call = ++latestCall, dark = isDark();
  // Stil vorab holen und optimieren (Natural-Earth-Relief begrenzen); scheitert das, lädt MapLibre den Original-Stil per URL
  loadTrimmedStyle()
    .catch(() => MAPLIBRE_STYLE_URL)
    .then(style => { if (call === latestCall) attachVectorLayer(style, dark); });
}

/** MapLibre nachladen (erst nach den Pins: Bandbreite zuerst für Daten und Marker), dann die Ebene anhängen */
function loadLibrary() {
  if (isLibraryLoading) return;
  isLibraryLoading = true;
  loadMaplibreAfterPins()
    .then(() => {
      if (typeof L.maplibreGL !== 'function') throw new Error('L.maplibreGL fehlt nach dem Laden');
      isLibraryLoading = false;
      updateMapTiles();
    })
    .catch(error => {
      isLibraryLoading = false;
      console.error('⛔ MapLibre konnte nicht geladen werden, Fallback auf Raster-Tiles:', error);
      addRasterLayer();
    });
}

function addRasterLayer() {
  if (rasterLayer) return;
  rasterLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
}

/** @param {any} style Stil oder dessen Adresse @param {boolean} dark */
function attachVectorLayer(style, dark) {
  appliedDark = dark;
  if (vectorLayer) map.removeLayer(vectorLayer);
  // Beschriftungen (Symbol-Layer) erst nach den ersten Kacheln: spart im Start ≈ 1,2 MB Glyphen-PBFs (tile-loader.js)
  const { base, deferred } = typeof style === 'string' ? { base: style, deferred: [] } : splitSymbolLayers(style);
  try {
    vectorLayer = L.maplibreGL({ style: base, attribution: ATTRIBUTION }).addTo(map);
    const glMap = vectorLayer.getMaplibreMap();
    glMap.getCanvas().tabIndex = -1;   // kein eigener Tabulator-Halt: bedient wird die Leaflet-Karte darüber
    if (glMap) {
      if (deferred.length) glMap.once('idle', () => addLabels(glMap, deferred));
      glMap.on('error', logTileError);
    }
    document.getElementById('map')?.classList.toggle('dark-mode-map', dark);
  } catch (error) {
    console.error('⛔ MapLibre layer failed, falling back to raster tiles:', error);
    addRasterLayer();
  }
}

/** @param {any} glMap @param {{ layer: any, before?: string }[]} labels */
function addLabels(glMap, labels) {
  if (vectorLayer?.getMaplibreMap() !== glMap) return;   // Ebene wurde inzwischen ersetzt (Hell/Dunkel)
  for (const { layer, before } of labels) {
    try { glMap.addLayer(layer, before); } catch (e) { console.warn('MapLibre Beschriftung:', /** @type {Error} */ (e).message); }
  }
}

/** Harmlose Meldungen zu leeren Werten in OpenFreeMap-Kacheln weglassen @param {any} e */
function logTileError(e) {
  if (e.error?.message?.includes('Expected value to be of type number')) return;
  console.warn('MapLibre GL:', e.error?.message || e.error);
}
