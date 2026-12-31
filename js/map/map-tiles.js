// map-tiles.js — Kacheln der Karte: Vektor (MapLibre, OpenFreeMap) oder Raster (OSM-PNG). Laden/Erkennen: tile-loader.js. Dunkel macht das CSS (--map-filter)
// Die Karte wartet nie auf MapLibre (ADR-005): Die Ebene kommt nach den Pins dazu; scheitert das, übernehmen Raster-Kacheln.

import { getTileMode, loadMaplibreAfterPins, loadTrimmedStyle, splitSymbolLayers, MAPLIBRE_STYLE_URL } from './tile-loader.js';
import { OSM_TILES } from '../shared/config.js';

const PLACES = ' &copy; <a href="https://www.geonames.org/">GeoNames</a>';   // Ortstabelle zur Suche (CC BY 4.0)
const ATTRIBUTION = '&copy; <a href="https://openfreemap.org/">OpenFreeMap</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' + PLACES;

/** @type {any} */ let map;
/** @type {any} */ let rasterLayer = null;

/** @param {any} leafletMap */
export function initTiles(leafletMap) {
  map = leafletMap;
  if (getTileMode() === 'raster') addRasterLayer();
  else loadMaplibreAfterPins().then(addVectorLayer).catch(fallBack);   // erst nach den Pins: Bandbreite zuerst für Daten und Marker
}

/** @param {unknown} error */
function fallBack(error) {
  console.error('⛔ MapLibre konnte nicht geladen werden, Fallback auf Raster-Tiles:', error);
  addRasterLayer();
}

function addRasterLayer() {
  if (rasterLayer) return;
  rasterLayer = L.tileLayer(OSM_TILES, {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' + PLACES,
  }).addTo(map);
}

async function addVectorLayer() {
  if (typeof L.maplibreGL !== 'function') throw new Error('L.maplibreGL fehlt nach dem Laden');
  // Stil optimiert (Natural-Earth-Relief begrenzt); scheitert das, lädt MapLibre den Original-Stil per URL
  const style = await loadTrimmedStyle().catch(() => MAPLIBRE_STYLE_URL);
  // Beschriftungen (Symbol-Layer) erst nach den ersten Kacheln: spart im Start ≈ 1,2 MB Glyphen-PBFs (tile-loader.js)
  const { base, deferred } = typeof style === 'string' ? { base: style, deferred: [] } : splitSymbolLayers(style);
  const glMap = L.maplibreGL({ style: base, attribution: ATTRIBUTION }).addTo(map).getMaplibreMap();
  glMap.getCanvas().tabIndex = -1;   // kein eigener Tabulator-Halt: bedient wird die Leaflet-Karte darüber
  // Sofort zeichnen: MapLibre tut es sonst erst im nächsten Bild, der Grund hinge den Pins nach. Beim Zoomen höchstens einmal je Bild
  let isDrawn = false;
  map.on('zoom', () => {
    if (isDrawn) return;
    isDrawn = true;
    requestAnimationFrame(() => { isDrawn = false; });
    glMap.redraw();
  });
  map.on('zoomend', () => glMap.redraw());
  if (deferred.length) glMap.once('idle', () => addLabels(glMap, deferred));
  glMap.on('error', logTileError);
}

/** @param {any} glMap @param {{ layer: any, before?: string }[]} labels */
function addLabels(glMap, labels) {
  for (const { layer, before } of labels) {
    try { glMap.addLayer(layer, before); } catch (e) { console.warn('MapLibre Beschriftung:', /** @type {Error} */ (e).message); }
  }
}

/** Harmlose Meldungen zu leeren Werten in OpenFreeMap-Kacheln weglassen @param {any} e */
function logTileError(e) {
  if (e.error?.message?.includes('Expected value to be of type number')) return;
  console.warn('MapLibre GL:', e.error?.message || e.error);
}
