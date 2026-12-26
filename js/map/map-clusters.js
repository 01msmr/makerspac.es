// map-clusters.js — Pins bündeln (Leaflet.markercluster): Gruppe anlegen, antippen/anklicken, Bündelung ein-/ausschalten

import { appContext } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { isTouch } from '../shared/layout-mode.js';
import { clearStickyPopup, getAllMarkers, getLastMarkerTapTime } from './marker-manager.js';
import { MAX_NAMES, enterCircle, hideNames, leaveCircle } from './cluster-names.js';
import { recordStep } from './map-buttons.js';

/** @type {any} */ let map;
/** @type {any} */ let clusterGroup = null;
let isEnabled = true;
const CITY_ZOOM = 14;      // so nah fährt ein Klick auf einen Kreis heran, wenn Platz ist
const OVERLAP_PX = 20;     // näher beieinander verdeckt ein Pin den anderen
const CALM_HITS = 40;      // bis so viele Pins wird nur gebündelt, was sich verdeckt
let isCalm = false;
const FINGER_PX = 44;
const PIN_TAP_MS = 350;   // so lange nach dem Tippen auf einen Pin gehört der map-click noch dazu

export const isClusteringEnabled = () => isEnabled;

/** Viele Pins weit draußen: kräftig bündeln. Sonst nur, was sich verdeckt — auf jeder Stufe, sonst läge ein Pin unsichtbar unter dem anderen @param {number} zoom */
const clusterRadius = zoom => (isCalm || zoom > 11 ? OVERLAP_PX : zoom <= 9 ? 50 : 30);

/**
 * Vor dem Marker-Abgleich: Wechselt die Trefferzahl über CALM_HITS, braucht die Gruppe den anderen Radius — sie rechnet ihn nur beim Leeren neu.
 * @param {number} count @returns {boolean} true: alle Pins sind abgenommen und müssen wieder hinein
 */
export function setClusterHits(count) {
  const calm = count <= CALM_HITS;
  if (!clusterGroup || calm === isCalm) return false;
  isCalm = calm;
  if (!isEnabled) return false;
  removeAllPins();
  return true;
}

/** Aus der Gruppe und einzeln liegende von der Karte */
function removeAllPins() {
  clusterGroup.clearLayers();
  getAllMarkers().forEach((/** @type {any} */ m) => { if (map.hasLayer(m)) map.removeLayer(m); });
}

/** Steckt der Pin auch bei stehender Karte im Kreis: einzeln dazulegen, sonst ginge sein Popup nicht auf (popupclose nimmt ihn wieder weg) @param {any} marker */
export function revealPin(marker) {
  const parent = isEnabled && clusterGroup?.getVisibleParent(marker);
  if (!parent || parent === marker) return;
  marker.addTo(map);
  marker._isTemporarilyUnclustered = true;
}

/** Größe = Verhalten: Nur die kleinen nennen unter der Maus ihre Namen, die größeren fahren nur hinein (Mauszeiger: Lupe) @param {any} cluster */
function clusterIcon(cluster) {
  const count = cluster.getChildCount();
  const [name, size] = count > 19 ? ['large', 52] : count > MAX_NAMES ? ['medium', 36] : ['small', 28];
  return new L.DivIcon({ html: `<div>${count}<span class="visually-hidden"> ${appContext.i18n?.t('nearbySpaces.makerspaces') || 'makerspaces'}</span></div>`, className: `marker-cluster marker-cluster-${name}`, iconSize: [size, size] });
}

/** @param {any} leafletMap */
export function initClusters(leafletMap) {
  map = leafletMap;
  const color = AppConfig.getHoverColor();
  clusterGroup = L.markerClusterGroup({
    maxClusterRadius: clusterRadius,
    spiderfyOnMaxZoom: false,
    showCoverageOnHover: false,
    zoomToBoundsOnClick: false,        // eigene Fahrt, unten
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
  clusterGroup.on('clusterclick', (/** @type {any} */ e) => openCluster(e.layer));
  if (isTouch()) openOnNearTap(); else nameOnHover();
}

/**
 * Hineinfahren, bis alle Pins der Gruppe nebeneinander in der freien Kartenfläche liegen: jeder an seinem echten Ort. Kein Auffächern — das setzte
 * die Pins in einen Kreis, weit draußen also viele Kilometer neben ihren Ort. Die Liste zeigt dann genau diese Spaces; zurück führt der Chip „9 in Hamburg ×“.
 * @param {any} cluster
 */
function openCluster(cluster) {
  hideNames();
  clearStickyPopup();
  /** @type {any[]} */ const markers = cluster.getAllChildMarkers();
  const latlngs = markers.map(marker => marker.getLatLng()), bounds = cluster.getBounds();
  const { zoomManager } = appContext.searchHeader;
  recordStep(map, () => {
    appContext.searchHeader.showCircle(markers.map(marker => marker.locationId));   // vor dem Messen: ändert die freie Kartenfläche
    const { center, zoom } = zoomManager.fitView(bounds, latlngs);
    const enough = Math.max(CITY_ZOOM, map.getZoom() + 1, separatingZoom(latlngs));   // näher als nötig verlöre man die Umgebung
    zoomManager.flyToArea(bounds, latlngs, center, Math.min(Math.max(zoom, map.getZoom() + 1), enough));
  });
}

/** Zoom, ab dem auch die zwei nächsten Pins eine Fingerbreite auseinander liegen @param {any[]} latlngs */
function separatingZoom(latlngs) {
  const points = latlngs.map(latlng => map.project(latlng, 0));
  let nearest = Infinity;
  points.forEach((a, i) => points.slice(i + 1).forEach(b => { nearest = Math.min(nearest, a.distanceTo(b)); }));
  return Math.min(map.getMaxZoom(), Math.log2(FINGER_PX / nearest));
}

/** Maus auf einer Gruppe: Kreis hervorheben; bei kleinen die Namen, ein Klick darauf öffnet den Space */
function nameOnHover() {
  clusterGroup.on('clustermouseover', (/** @type {any} */ e) => {
    const spaces = e.layer.getAllChildMarkers().map((/** @type {any} */ marker) => appContext.locationById.get(marker.locationId)).filter(Boolean);
    enterCircle(map, { icon: e.layer._icon, latlng: e.layer.getLatLng(), spaces, onPick: space => appContext.searchHeader.handleItemClick(space) });
  });
  clusterGroup.on('clustermouseout', (/** @type {any} */ e) => leaveCircle(e.layer._icon));
  map.on('zoomstart', hideNames);
}

/**
 * Touch: Die Kreise sind 28–52 px groß, ein Finger braucht 44: knapp daneben zählt auch. Hier statt über größere (unsichtbare) Ränder am Kreis —
 * die lägen in dichten Gegenden über dem Nachbarn und fingen dessen Tippen ab; so gewinnt immer der nächste.
 */
function openOnNearTap() {
  map.on('click', (/** @type {any} */ e) => {
    const isPinTap = Date.now() - getLastMarkerTapTime() < PIN_TAP_MS;
    const cluster = isPinTap ? null : clusterNear(e.containerPoint);
    if (cluster) openCluster(cluster);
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

  // Alle Pins von der Karte nehmen und den Diff zurücksetzen —
  // sonst hält updateMarkers() sie für „bereits sichtbar“ und fügt sie nie wieder hinzu.
  removeAllPins();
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
