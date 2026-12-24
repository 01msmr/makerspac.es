// map-clusters.js — Pins bündeln (Leaflet.markercluster): Gruppe anlegen, Bündelung ein-/ausschalten

import { appContext } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { isTouch } from '../shared/layout-mode.js';
import { clearStickyPopup, getAllMarkers, getLastMarkerTapTime, getSuppressUnspiderify } from './marker-manager.js';

/** @type {any} */ let map;
/** @type {any} */ let clusterGroup = null;
let isEnabled = true;
const FINGER_PX = 44;
const PIN_TAP_MS = 350;   // so lange nach dem Tippen auf einen Pin gehört der map-click noch dazu

export const isClusteringEnabled = () => isEnabled;

/** Radius je Zoomstufe: weit draußen kräftig bündeln, ab 14 gar nicht @param {number} zoom */
const clusterRadius = zoom => (zoom <= 9 ? 50 : zoom <= 11 ? 30 : zoom <= 13 ? 20 : 0);

/** @param {any} cluster */
function clusterIcon(cluster) {
  const count = cluster.getChildCount();
  const [name, size] = count > 19 ? ['large', 48] : count > 9 ? ['medium', 32] : ['small', 24];
  return new L.DivIcon({ html: `<div>${count}<span class="visually-hidden"> ${appContext.i18n?.t('nearbySpaces.makerspaces') || 'makerspaces'}</span></div>`, className: `marker-cluster marker-cluster-${name}`, iconSize: new L.Point(size, size) });
}

/** @param {any} leafletMap */
export function initClusters(leafletMap) {
  map = leafletMap;
  const color = AppConfig.colours.hoverLight;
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
  if (isTouch()) spiderfyOnTap();
}

/** Touch: Tippen fächert das Bündel auf (Bibliothek wählt Kreis < 9 Pins, sonst Spirale) */
function spiderfyOnTap() {
  const open = (/** @type {any} */ cluster) => {
    clearStickyPopup();   // offenes Popup schließen, bevor das Bündel aufspringt
    cluster.spiderfy();
  };
  clusterGroup.on('clusterclick', (/** @type {any} */ e) => open(e.layer));
  // Ein Tippen auf einen aufgefächerten Pin löst auch einen map-click aus (Leaflets Tap-Helper, unabhängig vom Pin-Klick); der eingebaute Handler
  // würde dann zusammenfalten und alle Popups schließen. Deshalb ersetzt durch einen, der _suppressUnspiderify prüft.
  map.off('click', clusterGroup._unspiderfyWrapper, clusterGroup);
  // Die Kreise sind 28–52 px groß, ein Finger braucht 44: knapp daneben zählt auch. Hier statt über größere (unsichtbare) Ränder am Kreis —
  // die lägen in dichten Gegenden über dem Nachbarn und fingen dessen Tippen ab; so gewinnt immer der nächste.
  map.on('click', (/** @type {any} */ e) => {
    if (getSuppressUnspiderify()) return;
    const isPinTap = Date.now() - getLastMarkerTapTime() < PIN_TAP_MS;
    const cluster = isPinTap ? null : clusterNear(e.containerPoint);
    if (cluster && cluster !== clusterGroup._spiderfied) open(cluster);
    else clusterGroup._unspiderfyWrapper();
  });
}

/** Nächste Gruppe, deren Mitte höchstens eine halbe Fingerbreite entfernt ist @param {any} point */
function clusterNear(point) {
  let nearest = null, reach = FINGER_PX / 2;
  clusterGroup._featureGroup.eachLayer((/** @type {any} */ layer) => {
    const distance = layer.getChildCount ? point.distanceTo(map.latLngToContainerPoint(layer.getLatLng())) : Infinity;
    if (distance <= reach) [nearest, reach] = [layer, distance];
  });
  return nearest;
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
