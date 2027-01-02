// map-clusters.js — Pins bündeln (Leaflet.markercluster): Gruppe anlegen, antippen/anklicken, Bündelung ein-/ausschalten

import { appContext } from '../shared/app-context.js';
import AppConfig, { PIN_WIDTH } from '../shared/config.js';
import { isTouch } from '../shared/layout-mode.js';
import { clearStickyPopup, getAllMarkers, getLastMarkerTapTime } from './marker-manager.js';
import { MAX_NAMES, enterCircle, hideNames, leaveCircle } from './cluster-names.js';
import { recordStep } from './map-buttons.js';
import { idsOf } from '../data/same-spot.js';

/** @type {any} */ let map;
/** @type {any} */ let clusterGroup = null;
let isEnabled = true;
const CITY_ZOOM = 14;      // so nah fährt ein Klick auf einen Kreis heran, wenn Platz ist
const OVERLAP_PX = 20;     // näher beieinander verdeckt ein Pin den anderen
const STACK_PX = 20;       // was der kleinste Kreis (Radius 14) verdeckt oder bis auf 6 px erreicht, gehört hinein
const SMALL_FROM = 9;      // ab dieser (gerundeten) Zoomstufe: kleine Pins statt Kreise
const CALM_HITS = 40;      // bis so viele Pins wird nur gebündelt, was sich verdeckt
let isCalm = false;
const FINGER_PX = 44;
const PIN_TAP_MS = 350;   // so lange nach dem Tippen auf einen Pin gehört der map-click noch dazu

export const isClusteringEnabled = () => isEnabled;

/** Weit draußen bündeln; ab SMALL_FROM nur noch, was praktisch am selben Ort steht — was sich bloß berührt, wird klein (shrinkCrowded) @param {number} zoom */
const clusterRadius = zoom => (zoom >= SMALL_FROM ? STACK_PX : isCalm || zoom >= 8 ? OVERLAP_PX : 50);

/**
 * Pin klein, wenn ein anderer näher als eine Pinbreite steht (Spitze bleibt am Ort). Aus den Orten gerechnet, nicht aus dem, was gerade gezeichnet ist:
 * die Gruppierung hält alte Kreise noch zum Ausblenden, und die Pins sprängen groß–klein–groß.
 * @param {any} marker @param {any[]} [all] alle Pins der Gruppe
 */
function shrink(marker, all = clusterGroup.getLayers()) {
  if (!marker._icon || marker.getChildCount) return;
  const zoom = map.getZoom(), at = map.project(marker.getLatLng(), zoom);
  marker._icon.classList.toggle('is-small', Math.round(zoom) >= SMALL_FROM
    && all.some(other => other !== marker && at.distanceTo(map.project(other.getLatLng(), zoom)) < PIN_WIDTH));
}
function shrinkCrowded() {
  const all = clusterGroup.getLayers();
  for (const layer of clusterGroup._featureGroup.getLayers()) shrink(layer, all);
}
let shrinkFrame = 0;
const shrinkSoon = () => { cancelAnimationFrame(shrinkFrame); shrinkFrame = requestAnimationFrame(shrinkCrowded); };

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

/**
 * Die Gruppe neu aufbauen, immer in derselben Reihenfolge: Die Kreise hängen davon ab, wann ein Pin dazukommt. So gehören zu denselben Pins
 * dieselben Kreise, egal auf welchem Weg man dorthin kam (Start, Filter ab und wieder an, Reparatur).
 * @param {Set<any>} pins die Pins, die in die Gruppe sollen
 */
export function rebuildClusters(pins) {
  clusterGroup.clearLayers();
  clusterGroup.addLayers(getAllMarkers().filter((/** @type {any} */ marker) => pins.has(marker)));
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

/** Vorschau beim Überfahren einer Region: Kreise und Pins genau ihrer Spaces, als eigenes Bündel (unsere Kreise bündeln sonst über Grenzen) */
let preview = null;
/** @param {Set<number> | null} ids null: Vorschau weg */
export function previewPins(ids) {
  preview?.remove();
  preview = null;
  if (!ids?.size) return;
  const pane = 'regionPreview';   // nur zum Ansehen: ohne Maus (CSS), unter den Marken
  if (!map.getPane(pane)) map.createPane(pane).style.zIndex = '610';
  preview = isEnabled ? L.markerClusterGroup({ maxClusterRadius: clusterRadius, showCoverageOnHover: false, animate: false, clusterPane: pane, iconCreateFunction: clusterIcon }) : L.layerGroup();
  for (const marker of getAllMarkers()) {
    if (idsOf(marker).some((/** @type {number} */ id) => ids.has(id))) preview.addLayer(L.marker(marker.getLatLng(), { icon: marker.options.icon, pane, shadowPane: pane, interactive: false, keyboard: false }));
  }
  preview.addTo(map);
}

/** Größe = Verhalten: Nur die kleinen nennen unter der Maus ihre Namen, die größeren fahren nur hinein (Mauszeiger: Lupe) @param {any} cluster */
function clusterIcon(cluster) {
  const count = cluster.getChildCount();
  const [name, size] = count > 19 ? ['large', 40] : count > MAX_NAMES ? ['medium', 30] : ['small', 24];
  return new L.DivIcon({ html: `<div>${count}<span class="visually-hidden"> ${appContext.i18n?.spacesWord(count) || 'makerspaces'}</span></div>`, className: `marker-cluster marker-cluster-${name}`, iconSize: [size, size] });
}

// ── Angetippter Kreis: die übrigen Spaces verblassen, bis man die Karte weiterbewegt ──
/** So weit darf die Karte wandern (Anteil der kürzeren Seite) bzw. der Zoom sich ändern, dann gilt wieder alles gleich */
const FOCUS_PAN = 0.25, FOCUS_ZOOM = 1;
/** So lange nach dem Öffnen gehört ein Klick noch zur Gruppe (der einzelne Tipp meldet sich erst nach der Doppeltipp-Pause) */
const GROUP_TAP_MS = 600;
/** @type {Set<number>|null} */ let circle = null;
/** @type {{center: any, zoom: number}|null} Ausschnitt bei der ersten Berührung: ab hier zählt das Weiterbewegen */ let arrived = null;
let faded = false;

const members = (/** @type {any} */ layer) => (layer.getAllChildMarkers ? layer.getAllChildMarkers() : [layer]);
function paintFocus() {
  for (const layer of clusterGroup._featureGroup.getLayers()) {
    layer._icon?.classList.toggle('is-faded', faded && !members(layer).some((/** @type {any} */ m) => idsOf(m).some(id => circle?.has(id))));
  }
}
function followFocus() {
  const next = appContext.searchHeader?.searchFilter?.circle ?? null;
  if (next !== circle) { circle = next; faded = !!next; arrived = null; }
  requestAnimationFrame(paintFocus);
}
function leaveFocusOnMove() {
  if (!faded || !arrived) return;
  const size = map.getSize(), moved = map.latLngToContainerPoint(arrived.center).distanceTo(size.divideBy(2));
  faded = moved <= Math.min(size.x, size.y) * FOCUS_PAN && Math.abs(map.getZoom() - arrived.zoom) < FOCUS_ZOOM;
  paintFocus();
}

/** Finger/Maus auf der Karte: Eigene Fahrten (Hinflug, Höhenänderung) zählen nicht als Weiterbewegen */
function markTouch() {
  if (faded) arrived ||= { center: map.getCenter(), zoom: map.getZoom() };
}

/**
 * Selbstheilung: Steht ein Pin in zwei gezeichneten Kreisen (Zoom-Animation hängen geblieben, etwa weil das System die App eingefroren hatte),
 * alle Kreise neu aufbauen.
 */
function healClusters() {
  if (!isEnabled) return;
  const drawn = clusterGroup._featureGroup.getLayers().flatMap(members);
  if (new Set(drawn).size !== drawn.length) rebuildClusters(new Set(clusterGroup.getLayers()));
}
let healTimer = 0;
const healSoon = () => { clearTimeout(healTimer); healTimer = window.setTimeout(healClusters, 700); };   // nach der Animation (0,3 s)

/** @param {any} leafletMap */
export function initClusters(leafletMap) {
  map = leafletMap;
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
    iconCreateFunction: clusterIcon,
  });
  map.addLayer(clusterGroup);
  appContext.clusterGroup = clusterGroup;
  clusterGroup._featureGroup.on('layeradd', (/** @type {any} */ e) => { shrink(e.layer); shrinkSoon(); if (faded) requestAnimationFrame(paintFocus); });   // sofort: ein neuer Pin erscheint gleich in seiner Größe
  map.on('zoomend moveend', shrinkCrowded);
  map.on('moveend', () => { leaveFocusOnMove(); healSoon(); });
  map.on('popupclose', () => { if (faded) requestAnimationFrame(paintFocus); });   // das Symbol wird dabei neu gesetzt
  document.addEventListener('filterResultsChanged', followFocus);
  for (const type of ['pointerdown', 'wheel']) map.getContainer().addEventListener(type, markTouch, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) healSoon(); });
  document.addEventListener('filterResultsChanged', shrinkSoon);   // auch nach Status-Updates: neue Symbole verlieren die Klasse
  clusterGroup.on('clusterclick', (/** @type {any} */ e) => openCluster(e.layer));
  if (isTouch()) openOnNearTap(); else nameOnHover();
}

let openedAt = 0;
/** Der letzte Tipp hat eine Gruppe geöffnet (auch knapp daneben): Er gilt dann nicht zusätzlich der Karte darunter (nearby-header.js) */
export const groupJustOpened = () => Date.now() - openedAt < GROUP_TAP_MS;

/**
 * Hineinfahren, bis alle Pins der Gruppe nebeneinander in der freien Kartenfläche liegen: jeder an seinem echten Ort. Kein Auffächern — das setzte
 * die Pins in einen Kreis, weit draußen also viele Kilometer neben ihren Ort. Die Liste zeigt dann genau diese Spaces; zurück führt der Chip „9 in Hamburg ×“.
 * @param {any} cluster
 */
function openCluster(cluster) {
  openedAt = Date.now();
  hideNames();
  clearStickyPopup();
  /** @type {any[]} */ const markers = cluster.getAllChildMarkers();
  openGroup({ latlngs: markers.map(marker => marker.getLatLng()), ids: markers.flatMap(idsOf) });
}

/** Kreis oder Region als Filter setzen und hineinfahren. `leave` räumt vorher weg, was nicht daneben stehen darf; `undo` stellt es bei „‹“ wieder her
 *  @param {{ latlngs: any[], ids: number[], mark?: { html: string, name: string, code?: string, up?: () => void }, leave?: () => void, undo?: () => void, bounds?: any }} group `bounds`: Grenzen statt der Pins */
export function openGroup({ latlngs, ids, mark, leave, undo, bounds: borders }) {
  const bounds = borders ?? L.latLngBounds(latlngs);
  const { zoomManager } = appContext.searchHeader;
  recordStep(map, () => {
    leave?.();
    appContext.searchHeader.showCircle(ids, mark);   // vor dem Messen: ändert die freie Kartenfläche
    const { center, zoom } = zoomManager.fitView(bounds, borders ? null : latlngs);
    if (borders) { zoomManager.flyToArea(bounds, null, center, zoom); return; }
    const enough = Math.max(CITY_ZOOM, map.getZoom() + 1, separatingZoom(latlngs));   // näher als nötig verlöre man die Umgebung
    zoomManager.flyToArea(bounds, latlngs, center, Math.min(Math.max(zoom, map.getZoom() + 1), enough));
  }, undo);
}

/** Zoom, ab dem auch die zwei nächsten Pins eine Fingerbreite auseinander liegen @param {any[]} latlngs */
function separatingZoom(latlngs) {
  const points = latlngs.map(latlng => map.project(latlng, 0));
  let nearest = Infinity;
  points.forEach((a, i) => points.slice(i + 1).forEach(b => { nearest = Math.min(nearest, a.distanceTo(b)); }));
  return Math.min(map.getMaxZoom(), Math.log2(FINGER_PX / nearest));
}

/** Maus auf einer Gruppe: Kreis hervorheben und die Namen zeigen, ein Klick darauf öffnet den Space */
function nameOnHover() {
  clusterGroup.on('clustermouseover', (/** @type {any} */ e) => {
    const spaces = e.layer.getAllChildMarkers().flatMap(idsOf).map((/** @type {number} */ id) => appContext.locationById.get(id)).filter(Boolean);
    enterCircle(map, { icon: e.layer._icon, latlng: e.layer.getLatLng(), spaces, onPick: space => appContext.searchHeader.handleItemClick(space) }, e.originalEvent);
  });
  clusterGroup.on('clustermouseout', (/** @type {any} */ e) => leaveCircle(e.layer._icon));
  map.on('zoomstart closepopups', hideNames);
}

/**
 * Touch: Die Kreise sind 24–40 px groß, ein Finger braucht 44: knapp daneben zählt auch. Hier statt über größere (unsichtbare) Ränder am Kreis —
 * die lägen in dichten Gegenden über dem Nachbarn und fingen dessen Tippen ab; so gewinnt immer der nächste.
 */
function openOnNearTap() {
  map.on('click', (/** @type {any} */ e) => {
    const isPinTap = Date.now() - getLastMarkerTapTime() < PIN_TAP_MS;
    const cluster = isPinTap ? null : clusterNear(e.containerPoint);
    if (cluster) openCluster(cluster);
  });
}

/**
 * Gruppe, neben die getippt wurde: höchstens eine halbe Fingerbreite von ihrer Mitte, und kein anderer Kreis oder Pin liegt (vom Rand aus) näher.
 * So grenzen die Trefferflächen höchstens aneinander und überlagern nie den Nachbarn @param {any} point
 */
function clusterNear(point) {
  /** @type {any} */ let nearest = null;
  let least = Infinity;
  clusterGroup._featureGroup.eachLayer((/** @type {any} */ layer) => {
    const icon = layer._icon;
    if (!icon) return;
    const at = map.latLngToContainerPoint(layer.getLatLng());
    const center = layer.getChildCount ? at : L.point(at.x, at.y - icon.offsetHeight / 2);   // ein Pin steht über seinem Ort
    const edge = point.distanceTo(center) - icon.offsetWidth / 2;
    if (edge < least) [nearest, least] = [layer, edge];
  });
  if (!nearest?.getChildCount || getComputedStyle(nearest._icon).visibility === 'hidden') return null;   // Verdecktes (Länder-Marken) trifft nie
  return point.distanceTo(map.latLngToContainerPoint(nearest.getLatLng())) <= FINGER_PX / 2 ? nearest : null;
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
