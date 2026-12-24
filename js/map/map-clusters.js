// map-clusters.js — Pins bündeln (Leaflet.markercluster): Gruppe anlegen, Bündelung ein-/ausschalten

import { appContext } from '../shared/app-context.js';
import { isTouch } from '../shared/layout-mode.js';
import { clearStickyPopup, getAllMarkers, getSuppressUnspiderify } from './marker-manager.js';

/** @type {any} */ let map;
/** @type {any} */ let clusterGroup = null;
let isEnabled = true;

export const isClusteringEnabled = () => isEnabled;

/** Radius je Zoomstufe: weit draußen kräftig bündeln, ab 14 gar nicht @param {number} zoom */
const clusterRadius = zoom => (zoom <= 9 ? 50 : zoom <= 11 ? 30 : zoom <= 13 ? 20 : 0);

/** @param {any} cluster */
function clusterIcon(cluster) {
  const count = cluster.getChildCount();
  const [name, size] = count > 19 ? ['large', 48] : count > 9 ? ['medium', 32] : ['small', 24];
  return new L.DivIcon({ html: `<div>${count}</div>`, className: `marker-cluster marker-cluster-${name}`, iconSize: new L.Point(size, size) });
}

/** @param {any} leafletMap */
export function initClusters(leafletMap) {
  map = leafletMap;
  const color = window.MapIcons.colors.HOVER_LIGHT;
  clusterGroup = L.markerClusterGroup({
    maxClusterRadius: clusterRadius,
    disableClusteringAtZoom: 14,
    spiderfyOnMaxZoom: true,
    spiderfyDistanceMultiplier: 2,
    showCoverageOnHover: false,
    zoomToBoundsOnClick: !isTouch(),   // Touch: auffächern statt zoomen (unten)
    animate: true,
    animateAddingMarkers: false,
    chunkedLoading: true,
    chunkInterval: 200,
    chunkDelay: 50,
    polygonOptions: { fillColor: color, color, weight: 3, opacity: 0.8, fillOpacity: 0.2 },
    iconCreateFunction: clusterIcon,
  });
  map.addLayer(clusterGroup);
  appContext.clusterGroup = clusterGroup;
  window.clusterGroup = clusterGroup; // backward compat
  if (isTouch()) spiderfyOnTap();
}

/** Touch: Tippen fächert das Bündel auf (Bibliothek wählt Kreis < 9 Pins, sonst Spirale) */
function spiderfyOnTap() {
  clusterGroup.on('clusterclick', (/** @type {any} */ e) => {
    clearStickyPopup();   // offenes Popup schließen, bevor das Bündel aufspringt
    e.layer.spiderfy();
  });
  // Ein Tippen auf einen aufgefächerten Pin löst auch einen map-click aus (Leaflets Tap-Helper, unabhängig vom Pin-Klick); der eingebaute Handler
  // würde dann zusammenfalten und alle Popups schließen. Deshalb ersetzt durch einen, der _suppressUnspiderify prüft.
  map.off('click', clusterGroup._unspiderfyWrapper, clusterGroup);
  map.on('click', () => { if (!getSuppressUnspiderify()) clusterGroup._unspiderfyWrapper(); });
}

/** @param {boolean} enable */
export function toggleClustering(enable) {
  if (enable === isEnabled) return;
  isEnabled = enable;

  // Alle Pins von der Karte nehmen (Gruppe und einzeln liegende) und den Diff zurücksetzen —
  // sonst hält updateMarkers() sie für „bereits sichtbar“ und fügt sie nie wieder hinzu.
  clusterGroup.clearLayers();
  getAllMarkers().forEach((/** @type {any} */ m) => { if (map.hasLayer(m)) map.removeLayer(m); });
  appContext.searchFilter?.resetMarkerDiff();
  if (enable) map.addLayer(clusterGroup);
  else map.removeLayer(clusterGroup);

  // Filter neu anwenden, ohne dass die Karte dabei zoomt
  const { searchHeader } = appContext;
  if (!searchHeader) return;
  searchHeader._manualSpaceClick = true;
  setTimeout(() => {
    searchHeader.triggerFilterUpdate();
    setTimeout(() => { searchHeader._manualSpaceClick = false; }, 100);
  }, 50);
}
