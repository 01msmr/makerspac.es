// @ts-check
/**
 * marker-manager.js — Marker-/Popup-/Connection-Line-Logik.
 *
 * Aus map.js extrahiert (reine Code-Verschiebung, keine Logik-Änderung).
 * map.js bleibt Entry-Point und ruft initMarkerManager() nach createMap() auf.
 *
 * Modul-Ebene ist import-sicher: nur Deklarationen. Alle aktive Verdrahtung
 * (mapUtils-Registrierung, injizierte Abhängigkeiten) läuft in
 * initMarkerManager(). Dadurch können reine Funktionen (z.B. zfill) in Node
 * getestet werden, ohne dass Modul-Ebene DOM/Leaflet berührt.
 */

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */
/** @typedef {import('leaflet').Marker} LeafletMarker */

import AppConfig, { popupFlipGap, POPUP_EDGE_GAP, POPUP_OFFSET, POPUP_TIP_HALF } from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { bookmarkManager } from '../data/bookmark-manager.js';
import { consent } from '../settings/datasync.js';
import { markerStateManager } from './marker-state.js';
import { buildPopupHTML, fitWorkshopIcons } from './popup-builder.js';
import { isPhone, isTouch, safeTop, workshopTooltipShift, workshopTooltipOpensDown, workshopArrowShift } from '../shared/layout-mode.js';
import { openOverlayTab } from '../overlay/overlay-loader.js';

// ─── Injizierte Abhängigkeiten (in initMarkerManager gesetzt) ───────────────
/** @type {import('leaflet').Map} */
let map;
let icons;

// ─── Modul-State (aus map.js verschoben) ────────────────────────────────────
let allMarkers = [];
const openPopupMarkers = new Set();
let connectionLine = null;
let currentStickyMarker = null;
let isPopupSticky = false;
let _suppressUnspiderify = false; // verhindert unspiderify wenn gespiderfied Marker getippt wird
let _lastMarkerTapTime = 0;       // verhindert clearStickyPopup durch map-click nach Marker-Tap

// ─── Accessors für verbleibenden map.js-Code ────────────────────────────────
/** @returns {LeafletMarker[]} die (per Referenz geteilte) Marker-Liste */
export function getAllMarkers() { return allMarkers; }
/** @returns {boolean} */
export function getSuppressUnspiderify() { return _suppressUnspiderify; }
/** @returns {number} */
export function getLastMarkerTapTime() { return _lastMarkerTapTime; }

// +++ START: NAVIGATION LINK FUNCTIONS +++
function updateNavigationIconAppearance(navLinkElement, location) {
  const icon = navLinkElement.querySelector('i');
  const parentContainer = navLinkElement.parentElement;
  if (!icon || !parentContainer) return;

  const serviceToUse = consent.get('mapService') || 'osm';
  navLinkElement.setAttribute('data-service', serviceToUse);

  parentContainer.classList.remove('status-open', 'status-closed', 'status-unknown', 'status-default');

  let statusClass = 'status-default';
  if (location.isOpen === true) {
    statusClass = 'status-open';
  } else if (location.isOpen === false) {
    statusClass = 'status-closed';
  } else if (location.spaceapi && location.spaceapi.endpoint) {
    statusClass = 'status-unknown';
  }

  parentContainer.classList.add(statusClass);
  navLinkElement.setAttribute('data-status', statusClass.replace('status-', ''));

  const colorMap = {
    'status-open': 'var(--space-open)',
    'status-closed': 'var(--space-closed)',
    'status-unknown': 'var(--space-unknown-text)',
    'status-default': 'var(--space-hover)'
  };
  const popupRoot = navLinkElement.closest('.leaflet-popup-content')?.firstElementChild;
  if (popupRoot) {
    popupRoot.style.setProperty('--status-color', colorMap[statusClass] || 'var(--space-hover)');
  }
}

function handleNavigationClick(event, location) {
  event.preventDefault();
  const { lat, long } = location.loc;
  if (typeof lat !== 'number' || typeof long !== 'number') return;

  const serviceToUse = consent.get('mapService') || 'osm';
  openMap(serviceToUse, lat, long);
}


function openMap(service, lat, long) {
  let url;
  if (service === 'google') {
    url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${long}`;
  } else if (service === 'apple') {
    url = `http://maps.apple.com/?daddr=${lat},${long}`;
  } else if (service === 'osm') {
    url = `https://www.openstreetmap.org/directions?to=${lat},${long}`;
  } else {
    url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${long}`;
  }
  window.open(url, '_blank');
}
// +++ END: NAVIGATION LINK FUNCTIONS +++

// DROPDOWN HOVER MANAGEMENT
function setMarkerDropdownHover(marker, isHovering) {
  markerStateManager.setState(marker.locationId, { isDropdownHovering: isHovering });   // → syncPinBig via onChange
}

function clearMarkerDropdownHover(marker) {
  setMarkerDropdownHover(marker, false);
}

// Connection Line Functions
function removeConnectionLine() {
  if (connectionLine) {
    try {
      if (map.hasLayer(connectionLine)) {
        map.removeLayer(connectionLine);
      }
    } catch (e) {
    }
    connectionLine = null;
  }
}

// ✅ REFACTORED: Nutze MapIcons.colors für Default-Farbe
function createConnectionLine(suggestionItem, targetMarker, color = null, weight = 6) {
  // Wenn keine Farbe übergeben, nutze HOVER-Farbe (Dark Mode aware)
  if (!color) {
    color = AppConfig.isDarkMode() ? AppConfig.colours.hoverDark : AppConfig.colours.hoverLight;
  }

  removeConnectionLine();

  const suggestionRect = suggestionItem.getBoundingClientRect();
  const mapContainer = document.getElementById('map');
  const mapRect = mapContainer.getBoundingClientRect();

  const connectionEndX = suggestionRect.left + AppConfig.connectorOffsetLeft - mapRect.left;
  const connectionEndY = suggestionRect.top + (suggestionRect.height / 2) - mapRect.top;
  const startLatLng = map.containerPointToLatLng([connectionEndX, connectionEndY]);

  const endLatLng = targetMarker.getLatLng();
  const markerPixel = map.latLngToContainerPoint(endLatLng);

  const curvePoints = [];
  const deltaX = Math.abs(markerPixel.x - connectionEndX);
  const deltaY = Math.abs(markerPixel.y - connectionEndY);
  const approximateLength = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
  const steps = Math.max(100, Math.min(400, Math.round(approximateLength)));

  const controlPoints = [];
  let mainControlX, mainControlY;

  if (markerPixel.x > (connectionEndX - 80)) {
    mainControlX = connectionEndX - 60;
    mainControlY = connectionEndY;
  } else {
    mainControlX = markerPixel.x;
    mainControlY = connectionEndY;
  }

  const mainControlLatLng = map.containerPointToLatLng([mainControlX, mainControlY]);
  controlPoints.push(mainControlLatLng);

  if (markerPixel.x > (connectionEndX - 80)) {
    const midHeightControlX = markerPixel.x - 240;
    const midHeightControlY = connectionEndY + (markerPixel.y - connectionEndY) / 2;
    const midHeightControlLatLng = map.containerPointToLatLng([midHeightControlX, midHeightControlY]);
    controlPoints.push(midHeightControlLatLng);
  }

  const horizontalDistance = Math.abs(markerPixel.x - connectionEndX);
  if (horizontalDistance > 30) {
    let preMarkerControlX;

    if (markerPixel.x > (connectionEndX - 80)) {
      preMarkerControlX = markerPixel.x - 80;
    } else {
      preMarkerControlX = markerPixel.x + 80;
    }

    const preMarkerControlY = markerPixel.y;
    const preMarkerControlLatLng = map.containerPointToLatLng([preMarkerControlX, preMarkerControlY]);
    controlPoints.push(preMarkerControlLatLng);
  }

  if (controlPoints.length === 1) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const lat = Math.pow(1 - t, 2) * startLatLng.lat +
        2 * (1 - t) * t * controlPoints[0].lat +
        Math.pow(t, 2) * endLatLng.lat;
      const lng = Math.pow(1 - t, 2) * startLatLng.lng +
        2 * (1 - t) * t * controlPoints[0].lng +
        Math.pow(t, 2) * endLatLng.lng;
      curvePoints.push([lat, lng]);
    }
  } else if (controlPoints.length === 2) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const lat = Math.pow(1 - t, 3) * startLatLng.lat +
        3 * Math.pow(1 - t, 2) * t * controlPoints[0].lat +
        3 * (1 - t) * Math.pow(t, 2) * controlPoints[1].lat +
        Math.pow(t, 3) * endLatLng.lat;
      const lng = Math.pow(1 - t, 3) * startLatLng.lng +
        3 * Math.pow(1 - t, 2) * t * controlPoints[0].lng +
        3 * (1 - t) * Math.pow(t, 2) * controlPoints[1].lng +
        Math.pow(t, 3) * endLatLng.lng;
      curvePoints.push([lat, lng]);
    }
  } else if (controlPoints.length === 3) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const lat = Math.pow(1 - t, 4) * startLatLng.lat +
        4 * Math.pow(1 - t, 3) * t * controlPoints[0].lat +
        6 * Math.pow(1 - t, 2) * Math.pow(t, 2) * controlPoints[1].lat +
        4 * (1 - t) * Math.pow(t, 3) * controlPoints[2].lat +
        Math.pow(t, 4) * endLatLng.lat;
      const lng = Math.pow(1 - t, 4) * startLatLng.lng +
        4 * Math.pow(1 - t, 3) * t * controlPoints[0].lng +
        6 * Math.pow(1 - t, 2) * Math.pow(t, 2) * controlPoints[1].lng +
        4 * (1 - t) * Math.pow(t, 3) * controlPoints[2].lng +
        Math.pow(t, 4) * endLatLng.lng;
      curvePoints.push([lat, lng]);
    }
  } else {
    curvePoints.push([startLatLng.lat, startLatLng.lng]);
    curvePoints.push([endLatLng.lat, endLatLng.lng]);
  }

  connectionLine = L.polyline(curvePoints, {
    color: color,
    weight: weight,  // ✅ Jetzt konfigurierbar (default: 6, nearby: 5)
    opacity: 1,
    interactive: false,
    bubblingMouseEvents: false,
    smoothFactor: 0.0,
    noClip: true,
  }).addTo(map);


  connectionLine.bringToFront();

  return connectionLine;
}

// PIN-GRÖSSE: ein Pin, Zustand als Klasse (kein Icon-Tausch, daher animierbar). Groß, solange die Maus auf dem Pin ODER auf dem
// Listeneintrag ist ODER das Popup offen ist (auch per Tap auf Touch). Einziger Ort, der das entscheidet; aufgerufen bei jeder
// Zustandsänderung (markerStateManager.onChange), bei popupopen/popupclose, beim Hinzufügen zur Karte und nach jedem setIcon.
function syncPinBig(marker) {
  const el = marker?._icon;
  if (!el) return;
  const st = markerStateManager.getState(marker.locationId);
  const big = !!(st.isHovering || st.isDropdownHovering || marker._popupShown);
  // Neues Element (z. B. Marker aus dem Cluster geholt): erst den Ausgangszustand „klein“ rendern, sonst springt der Pin ohne Animation
  if (!el._pinReady) { el._pinReady = true; if (big) el.querySelector('.pin-body')?.getBoundingClientRect(); }
  el.classList.toggle('pin-big', big);
  const loc = appContext.locationById?.get(marker.locationId);
  el.classList.toggle('pin-nostatus', !loc?.spaceapi?.endpoint);   // ohne SpaceAPI: Hover-Farbe (blau) statt Statusfarbe
  if (marker._pinBig !== big) {
    marker._pinBig = big;
    marker.setZIndexOffset(big ? 1000 : 0);   // vergrößerter Pin über den Nachbarn
  }
}

// Icon passend zu Status, Suche/Filter und Sticky-Zustand setzen (respektiert Hover: dort ändert sich nichts)
function updateMarkerIcon(marker, location) {
  if (markerStateManager.isAnyHoverActive(marker.locationId)) return;

  const statusIcon = icons[AppConfig.statusIconKey(location)];
  if (currentStickyMarker === marker && isPopupSticky) {   // geöffneter (sticky) Pin bleibt farbig, auch wenn er nicht zum Filter passt
    marker.setIcon(statusIcon);
    return;
  }

  // Bei aktiver Suche/aktivem Filter: nicht passende Pins grau (Standard-Icon), passende in Statusfarbe
  const filtered = (/** @type {HTMLInputElement} */ (document.getElementById('search-bar'))).value.trim() || appContext.searchFilter?.hasActiveFilters();
  const isMatch = appContext.searchFilter?.lastFilteredIds?.has(location.ID) ?? true;
  marker.setIcon(filtered && !isMatch ? icons.defaultIcon : statusIcon);
}

/** PLZ mit führenden Nullen (Regel in config.js) */
export const zfill = AppConfig.zfill;

// Positioniert das Popup smart:
// - Horizontal: verschiebt content-wrapper seitlich (Pfeil bleibt am Marker)
//   maxShift = wrapperBreite/2 − borderRadius (Pfeil bleibt auf der flachen Kante)
// - Vertikal: spiegelt das Popup unter den Marker wenn es oben aus dem Screen ragt
//   Nutzt CSS `translate`-Property (unabhängig von Leaflet's `transform`) + CSS-Variable
// pan: Rest per Kartenbewegung ausgleichen (nur beim Öffnen)
function adjustPopupPosition(popup, map, pan = true) {
  const el = popup._container;
  if (!el) return;

  const wrapper = el.querySelector('.leaflet-popup-content-wrapper');
  if (!wrapper) return;
  fitWorkshopIcons(el);

  // Reset
  wrapper.style.transform = '';
  el.style.removeProperty('--tip-dx');
  el.classList.remove('popup-flipped');
  el.style.removeProperty('--flip-dy');

  // Gespiegeltes Popup: Abstand zum Marker-Punkt aus der Pin-Größe hergeleitet (Pfeilspitze genau an der Pin-Spitze), s. config.js popupFlipGap
  const pinHeight = popup._source?.options?.icon?.options?.iconSize?.[1] ?? 41;
  const FLIP_GAP = popupFlipGap(pinHeight / 41);

  const mapRect = map.getContainer().getBoundingClientRect();
  const popupRect = el.getBoundingClientRect();
  const wrapperRect = wrapper.getBoundingClientRect();
  const br = parseFloat(getComputedStyle(wrapper).borderRadius) || 12;
  // maxShift: Pfeil muss mit seiner GANZEN Basis (25 px, halbe Basis 13) auf der flachen Kante bleiben → wrapperBreite/2 − borderRadius − 14
  const maxShift = Math.max(0, wrapperRect.width / 2 - br - POPUP_TIP_HALF);
  const pad = POPUP_EDGE_GAP;

  // UI-Elemente die den nutzbaren Kartenbereich einschränken
  const uiRects = ['.title-bar', '.search-container', '#suggestions-dropdown.is-active']
    .map(sel => document.querySelector(sel))
    .filter(Boolean)
    .map(el => el.getBoundingClientRect())
    .filter(r => r.width > 0 && r.height > 0);

  const midY = mapRect.top + mapRect.height / 2;

  // Horizontale Überlappung mit dem Popup prüfen (nur überlappende Elemente schränken ein) — dort, wo es nach dem Einrücken vom Rand steht
  const inset = Math.max(0, mapRect.left + pad - wrapperRect.left) || Math.min(0, mapRect.right - pad - wrapperRect.right);
  const hOverlap = r => r.right > popupRect.left + inset && r.left < popupRect.right + inset;

  // Obere Grenze: Unterkante der oberen UI-Elemente die horizontal mit dem Popup überlappen
  // Auch Zahnrad-Leiste und Statusleiste/Dynamic Island
  const gear = document.querySelector('.settings-switcher')?.getBoundingClientRect();
  const topBoundary = [...uiRects, ...(gear?.height ? [gear] : [])]
    .filter(r => r.top < midY && hOverlap(r))
    .reduce((acc, r) => Math.max(acc, r.bottom), Math.max(mapRect.top, safeTop())) + pad;

  // Untere Grenze: Oberkante der unteren UI-Elemente die horizontal mit dem Popup überlappen
  const bottomBoundary = uiRects
    .filter(r => r.top >= midY && hOverlap(r))
    .reduce((acc, r) => Math.min(acc, r.top), mapRect.bottom) - pad;

  // Vertikal: Popup über Oberkante → unter den Marker spiegeln
  // CSS `translate` addiert sich zu Leaflet's `transform` (beide Properties wirken unabhängig)
  // flipDy in Screen-Koordinaten: Popup-Oberkante → Marker-Y (Tip zeigt dann nach oben zum Marker)
  let flipDy = 0;
  const overflowTop = topBoundary - popupRect.top;
  if (overflowTop > 0) {
    const latlng = popup.getLatLng();
    if (!latlng) return;
    const markerContainerPt = map.latLngToContainerPoint(latlng);
    const markerScreenY = mapRect.top + markerContainerPt.y;
    const flippedBottom = markerScreenY + FLIP_GAP + popupRect.height;
    if (flippedBottom <= bottomBoundary + pad - 2) {   // lieber knapp am unteren Rand als über Logo/Zahnrad
      flipDy = markerScreenY - popupRect.top + FLIP_GAP;
      el.style.setProperty('--flip-dy', `${flipDy}px`);
      el.classList.add('popup-flipped');
    }
  }

  // Horizontal: Popup links/rechts aus dem Container oder hinter UI-Elementen
  // Nach einem Flip hat sich das Popup vertikal um flipDy verschoben; wrapperRect ist aber
  // noch vor dem Flip gemessen → effektive Position berechnen statt stale Rect verwenden.
  const effectiveWrapperTop = wrapperRect.top + flipDy;
  const effectiveWrapperBottom = wrapperRect.bottom + flipDy;
  const vOverlap = r => r.bottom > effectiveWrapperTop && r.top < effectiveWrapperBottom;
  const midX = mapRect.left + mapRect.width / 2;

  // Rechte Grenze: Linkskante der rechten UI-Elemente, die vertikal mit dem Popup überlappen
  const rightBoundary = uiRects
    .filter(r => r.left > midX && vOverlap(r))
    .reduce((acc, r) => Math.min(acc, r.left), mapRect.right) - pad;

  const overflowL = (mapRect.left + pad) - wrapperRect.left;
  const overflowR = wrapperRect.right - rightBoundary;

  let shift = 0;
  if (overflowL > 0) {
    shift = Math.min(overflowL, maxShift);
    const extra = overflowL - shift;
    if (extra > 0 && pan) map.panBy([-extra, 0], { animate: true, duration: 0.3 });
  } else if (overflowR > 0) {
    shift = -Math.min(overflowR, maxShift);
    const extra = overflowR - Math.abs(shift);
    if (extra > 0 && pan) map.panBy([extra, 0], { animate: true, duration: 0.3 });
  }

  if (shift !== 0) {
    wrapper.style.transform = `translateX(${shift}px)`;
    // Der Pfeil bleibt am Marker, das Popup wandert: die Pfeilmitte liegt jetzt −shift neben der Wrapper-Mitte → der Ausschnitt in der Randlinie folgt (popup.css, ::after-Maske)
    el.style.setProperty('--tip-dx', `${-shift}px`);   // am Popup, nicht an der Fläche: die Unschärfe-Ebene (.leaflet-popup::before) braucht den Wert auch
  }
}

// ============================================================================
// MARKER CREATION
// ============================================================================

/**
 * Erstellt einen Leaflet-Marker für eine Location und registriert alle Event-Handler.
 * @param {MakerSpace} location
 * @returns {LeafletMarker|null}
 */
export function createMarkerForLocation(location) {
  const lat = location.loc?.lat;
  const lng = location.loc?.long;

  if (typeof lat !== 'number' || typeof lng !== 'number' || isNaN(lat) || isNaN(lng)) {
    console.warn('⚠️ Invalid coordinates for location:', location.name, 'lat:', lat, 'lng:', lng);
    return null;
  }

  // Pin-Transparenz (settings.pinOpacity) steckt im SVG der Icons, nicht am Marker-Element: sonst würde der Halo mit abgedunkelt
  const marker = L.marker([lat, lng], { icon: icons.defaultIcon });
  // setIcon: gleiches Icon → nichts tun (kein Neuaufbau des Elements, laufende Animation bleibt); sonst danach Pin-Größe neu ableiten
  const rawSetIcon = marker.setIcon.bind(marker);
  marker.setIcon = (icon) => {
    if (marker.options.icon === icon && marker._icon) return marker;
    const r = rawSetIcon(icon);
    syncPinBig(marker);
    return r;
  };
  marker.on('add', () => { syncPinBig(marker); marker.getElement()?.setAttribute('aria-label', location.name); });
  // Do NOT add to clusterGroup here — updateMarkers() controls visibility based on active filters.
  // Adding directly would bypass country/style filters that may already be active.
  marker.locationId = location.ID;
  appContext.markerById.set(location.ID, marker);

  _applyMarkerClickHandler(marker);
  marker.bindPopup(() => buildPopupHTML(location, { bookmarkManager, editable: true }), { maxWidth: 440, minWidth: 160, autoPan: false, closeButton: false, offset: POPUP_OFFSET });
  _applyPopupOpenHandler(marker, location);
  _applyPopupCloseHandler(marker);
  _applyMarkerHoverHandlers(marker, location);

  allMarkers.push(marker);
}

// --- Click Handler: Auto-Zoom-Prevention + Re-Tap-Schutz ---

/**
 * @param {LeafletMarker} marker
 */
function _applyMarkerClickHandler(marker) {
  marker.on('click', (e) => {
    if (appContext.searchHeader) {
      appContext.searchHeader._manualSpaceClick = true;
      appContext.searchHeader.zoomManager?.cancelAutoZoom();
      setTimeout(() => { appContext.searchHeader._manualSpaceClick = false; }, 1000);
    }
    if (isTouch()) {
      _lastMarkerTapTime = Date.now(); // map-click kommt nach marker-click → guard in map-gestures.js
      // Gespiderfied: _suppressUnspiderify setzen damit unser gepatchter map-click-Handler
      // _unspiderfyWrapper überspringt. Das Flag wird im selben Tick gesetzt und im nächsten
      // Tick (nach dem synthetischen map-click) durch setTimeout zurückgesetzt.
      if (marker._spiderLeg) {
        _suppressUnspiderify = true;
        setTimeout(() => { _suppressUnspiderify = false; }, 0);
      }

      // Kein URL-Routing beim Marker-Tap: _openedByItemClick überspringt navigateToLocations in popupopen
      marker._openedByItemClick = true;
      // WICHTIG: Unser Handler läuft VOR Leaflet's _openPopup (weil _applyMarkerClickHandler vor
      // bindPopup aufgerufen wird). Deshalb NIEMALS marker.openPopup() hier aufrufen —
      // das würde das Popup öffnen, dann sieht _openPopup es als bereits offen und toggle-schließt es.
      // Stattdessen: _openPopup öffnet das Popup selbst. Für den Re-Tap-Fall (Popup ist schon offen)
      // setzen wir _retainPopup = true, damit der popupclose-Handler es sofort wieder öffnet.
      if (marker.isPopupOpen()) {
        // Re-Tap: _openPopup wird toggle-schließen → _retainPopup verhindert das Schließen
        marker._retainPopup = true;
      } else if (!map.hasLayer(marker)) {
        // Gruppierter Marker (Cluster): zum Map hinzufügen damit _openPopup Popup anzeigen kann
        marker.addTo(map);
        marker._isTemporarilyUnclustered = true;
      }
    }
  });
}

// --- Popup Open: Sticky-Logic, URL-Navigation, Position, Hover-Enter ---

/**
 * @param {LeafletMarker} marker
 * @param {MakerSpace} location
 */
function _applyPopupOpenHandler(marker, location) {
  marker.on('popupopen', (e) => {
    openPopupMarkers.add(marker);
    marker._popupShown = true;
    syncPinBig(marker);
    const wasOpenedByHover = marker._openedByHover;

    if (!wasOpenedByHover) {
      setStickyPopup(marker);
      // Mobile: Listing-Item im Dropdown als aktiv markieren
      if (isPhone()) {
        const dropdown = document.getElementById('suggestions-dropdown');
        if (dropdown) {
          dropdown.querySelectorAll('.listing-item.active').forEach(el => el.classList.remove('active'));
          const activeItem = dropdown.querySelector(`.listing-item[data-location-id="${location.ID}"]`);
          if (activeItem) {
            activeItem.classList.add('active');
            activeItem.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }
        }
      }
    }

    marker._openedByHover = false;

    // URL setzen wenn Popup sticky ist (Delay damit setStickyPopup sicher gelaufen ist)
    setTimeout(() => {
      if (marker._openedByItemClick) {
        marker._openedByItemClick = false;
        marker._hasSetUrl = true;
        return;
      }
      if (currentStickyMarker === marker && isPopupSticky) {
        if (appContext.routingManager && appContext.routingManager.navigateToLocations) {
          appContext.routingManager.navigateToLocations([location.ID]);
          marker._hasSetUrl = true;
        }
      }
    }, 50);

    const popup = marker.getPopup();
    const popupElement = popup._container;

    // Container-Listener einmalig binden — popup._container ist pro Marker persistent,
    // daher akkumulieren mousedown/click/dblclick/mouseenter ohne diesen Guard bei jedem Open.
    if (popupElement) {
      // handlePopupEnter vor dem Guard definieren — wird im Guard (mouseenter) und im rAF referenziert.
      const handlePopupEnter = () => {
        const state = markerStateManager.getState(marker.locationId);
        if (state.closeTimeout) {
          clearTimeout(state.closeTimeout);
          markerStateManager.setState(marker.locationId, { closeTimeout: null });
        }
        if (currentStickyMarker !== marker) {
          markerStateManager.clearTimeouts(marker.locationId);
          setStickyPopup(marker);
          if (appContext.routingManager && appContext.routingManager.navigateToLocations) {
            appContext.routingManager.navigateToLocations([location.ID]);
            marker._hasSetUrl = true;
          }
        }
      };
      if (!popupElement.dataset.msHandlersBound) {
        popupElement.addEventListener('mousedown', (event) => {
          if (!event.target.closest('.leaflet-popup-close-button')) event.stopPropagation();
        });
        popupElement.addEventListener('click', (event) => {
          if (!event.target.closest('.leaflet-popup-close-button')) event.stopPropagation();
        });
        popupElement.addEventListener('dblclick', (event) => { event.stopPropagation(); });
        // Stift → Add/Edit-Overlay direkt im Bearbeiten-Modus. Delegiert: Leaflet baut den Inhalt bei popup.update() neu auf,
        // ein Listener am Button ginge dabei verloren.
        popupElement.addEventListener('click', (event) => {
          if (!event.target.closest('.popup-edit')) return;
          event.preventDefault();
          openOverlayTab('editspace', { editId: location.ID });
        });
        popupElement.addEventListener('mouseenter', handlePopupEnter);
        popupElement.dataset.msHandlersBound = '1';
      }
      // Hover-Recheck muss bei jedem Open laufen — außerhalb des Guards
      requestAnimationFrame(() => {
        if (popupElement.matches(':hover')) handlePopupEnter();
      });
    }

    requestAnimationFrame(() => {
      adjustPopupPosition(popup, map);
      dimCoveredLogo();
    });

    const navLink = e.popup._container.querySelector('.navigation-icon');
    if (navLink) {
      updateNavigationIconAppearance(navLink, location);
      navLink.addEventListener('click', (event) => { handleNavigationClick(event, location); });
    }

    bookmarkManager.initializeBookmarkListeners(e.popup._container);
  });
}

/**
 * Logo abdimmen, solange ein offenes Popup es verdeckt. Erst NACH dem Platzieren messen (umgeklappt liegt das Popup unter dem Pin und das Logo bleibt frei)
 * und nach jeder Kartenbewegung erneut: das Popup wandert mit der Karte.
 */
function dimCoveredLogo() {
  const logo = document.querySelector('.title');
  if (!logo) return;
  const b = logo.getBoundingClientRect();
  logo.classList.toggle('popup-active', [...openPopupMarkers].some(marker => {
    const a = marker.getPopup()?._container?.querySelector('.leaflet-popup-content-wrapper')?.getBoundingClientRect();
    return a && a.right >= b.left && a.left <= b.right && a.bottom >= b.top && a.top <= b.bottom;
  }));
}

// --- Popup Close: URL zurücksetzen, Sticky-State aufräumen ---

/**
 * @param {LeafletMarker} marker
 */
function _applyPopupCloseHandler(marker) {
  marker.on('popupclose', () => {
    openPopupMarkers.delete(marker);
    // Touch-Geräte: Popup sofort wieder öffnen wenn Re-Tap (kein Toggle) — Pin bleibt dabei groß (kein Schrumpfen/Wachsen)
    if (marker._retainPopup) {
      marker._retainPopup = false;
      requestAnimationFrame(() => marker.openPopup());
      return;
    }

    marker._popupShown = false;
    syncPinBig(marker);

    dimCoveredLogo();

    // Mobile: Marker zurück in Cluster geben (war temporär direkt auf Map)
    if (marker._isTemporarilyUnclustered) {
      map.removeLayer(marker);
      marker._isTemporarilyUnclustered = false;
    }

    // URL zurücksetzen wenn dieser Marker sticky war
    if (marker._hasSetUrl && currentStickyMarker === marker) {
      if (appContext.routingManager && appContext.routingManager.clearLocationURL) {
        appContext.routingManager.clearLocationURL(marker.locationId);
      }
      marker._hasSetUrl = false;
    }

    if (currentStickyMarker === marker) {
      currentStickyMarker = null;
      isPopupSticky = false;
    }
  });
}

// --- Hover: Popup öffnen (400ms), Sticky setzen (1500ms), Skalierung ---

/**
 * Registriert mouseover/mouseout-Handler (nur Desktop-Non-Touch).
 * @param {LeafletMarker} marker
 * @param {MakerSpace} location
 */
function _applyMarkerHoverHandlers(marker, location) {
  // Touch-Geräte (Phone + Tablet) haben kein Hover-Konzept.
  // mouseover/mouseout werden dort durch Tap-Events simuliert und führen
  // zu falschem isHovering-State und stickyTimeout-Fehlern (Popup-Schließen, ungewollter Zoom).
  if (isTouch()) return;

  marker.on('mouseover', () => {
    const state = markerStateManager.getState(marker.locationId);
    if (state.isHovering) return;

    markerStateManager.clearTimeouts(marker.locationId);

    if (currentStickyMarker && currentStickyMarker !== marker) {
      currentStickyMarker.closePopup();
      currentStickyMarker = null;
      isPopupSticky = false;
    }
    openPopupMarkers.forEach(m => { if (m !== marker && m.isPopupOpen()) m.closePopup(); });

    markerStateManager.setState(marker.locationId, { isHovering: true });   // → syncPinBig via onChange

    const hoverTimeout = setTimeout(() => {
      const currentState = markerStateManager.getState(marker.locationId);
      if (currentState.isHovering && !marker.isPopupOpen()) {
        marker._openedByHover = true;
        marker.openPopup();
      }
    }, AppConfig.settings.popupDelayMs);   // wie beim Listeneintrag: Popup ohne Verzögerung

    const stickyTimeout = setTimeout(() => {
      const currentState = markerStateManager.getState(marker.locationId);
      if (currentState.isHovering && marker.isPopupOpen()) {
        setStickyPopup(marker);
        if (appContext.routingManager && appContext.routingManager.navigateToLocations) {
          appContext.routingManager.navigateToLocations([location.ID]);
          marker._hasSetUrl = true;
        }
      }
    }, 1500);

    markerStateManager.setState(marker.locationId, { hoverTimeout, stickyTimeout });
  });

  marker.on('mouseout', () => {
    const state = markerStateManager.getState(marker.locationId);
    markerStateManager.setState(marker.locationId, { isHovering: false });
    markerStateManager.clearTimeouts(marker.locationId);


    // Hover-Intent: offenes, nicht-stickies Popup bleibt kurz stehen, damit die Maus es erreichen kann
    // (popupElement mouseenter → handlePopupEnter löscht closeTimeout und macht es sticky).
    const graceMs = marker.isPopupOpen() && !(currentStickyMarker === marker && isPopupSticky) ? AppConfig.settings.popupGraceMs : 0;
    const closeCheckTimeout = setTimeout(() => {
      if (marker.isPopupOpen() && (!isPopupSticky || currentStickyMarker !== marker)) {
        marker.closePopup();
      }
      markerStateManager.setState(marker.locationId, { closeTimeout: null });
      setTimeout(() => {
        if (!markerStateManager.isAnyHoverActive(marker.locationId)) {
          updateMarkerIcon(marker, location);
        }
      }, 50);
    }, graceMs);

    markerStateManager.setState(marker.locationId, { closeTimeout: closeCheckTimeout });
  });
}
/**
 * Findet Marker anhand Location ID. O(1) via markerById-Map.
 * @param {number} id
 * @returns {LeafletMarker|undefined}
 */
function getMarkerByLocationId(id) {
  return appContext.markerById.get(id);
}

/**
 * Aktualisiert Marker-Icon für eine Location (respektiert Hover/Sticky-State).
 * @param {MakerSpace} location
 */
export function updateMarkerIconForLocation(location) {
  const marker = getMarkerByLocationId(location.ID);
  if (!marker) return;

  if (markerStateManager.isAnyHoverActive(marker.locationId)) return;
  marker.setIcon(icons[AppConfig.statusIconKey(location)]);
  if (marker.isPopupOpen()) {
    marker.closePopup();
    marker.openPopup();
  }
}

export function clearStickyPopup() {
  if (currentStickyMarker && isPopupSticky) {
    // Nur schließen wenn tatsächlich offen — Leaflet könnte es bereits extern geschlossen haben
    if (currentStickyMarker.isPopupOpen()) {
      currentStickyMarker.closePopup();
    }
    currentStickyMarker = null;
    isPopupSticky = false;
  }
}
function setStickyPopup(marker) {
  // Gleichen Marker nicht schließen und neu öffnen — das würde Cleanup in popupclose auslösen
  if (marker !== currentStickyMarker) {
    clearStickyPopup();
  }
  currentStickyMarker = marker;
  isPopupSticky = true;
}

// ─── Init-Wrapper ───────────────────────────────────────────────────────────
/**
 * Verdrahtet die injizierten Abhängigkeiten und registriert die mapUtils-
 * Funktionen. Muss VOR dem ersten Marker-Nutzer aufgerufen werden (in map.js direkt
 * nach createMap(), vor loadData()).
 * @param {{ map: import('leaflet').Map, icons: any }} deps
 */
/** Workshop-Tooltip (microtip) seitlich verschieben, wo er sonst unter Logo/Einstellungen/Suchspalte verschwände — nur so weit wie nötig (CSS: --tip-dx);
 *  ist über der Zeile trotzdem kein freier Platz, klappt er nach unten auf (data-microtip-position) */
const TIP_OBSTACLES = '.title-bar, .settings-switcher, .search-container';
function placeWorkshopTooltip(e) {
  const row = e.target instanceof Element ? e.target.closest('.popup-workshops') : null;
  if (!row) return;
  const cs = getComputedStyle(row, '::after');
  const w = parseFloat(cs.width) + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  const h = parseFloat(cs.height) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  if (!(w > 0 && h > 0)) return;
  const r = row.getBoundingClientRect();
  // Mittig über den Symbolen, nicht über der Zeile (die ist so breit wie das ganze Popup, die Symbole stehen links)
  const shown = row.querySelectorAll('.popup-workshops-row > :not([hidden])');     // Symbole und ggf. „+x“
  const iconsLeft = shown[0].getBoundingClientRect().left, iconsRight = shown[shown.length - 1].getBoundingClientRect().right;
  const cx = (iconsLeft + iconsRight) / 2;
  const offset = cx - (r.left + r.width / 2);                                      // CSS setzt Tooltip und Pfeil in die Zeilenmitte
  const left = cx - w / 2, right = cx + w / 2;
  const above = { left, right, top: r.top - 16 - h, bottom: r.top - 16 };          // microtip: 11 px Abstand + 5 px Hover-Versatz
  const below = { left, right, top: r.bottom + 11, bottom: r.bottom + 11 + h };    // … nach unten ohne Hover-Versatz
  const obstacles = [...document.querySelectorAll(TIP_OBSTACLES)].map((el) => el.getBoundingClientRect()).filter((o) => o.width > 0 && o.height > 0);
  const shift = (/** @type {typeof above} */ b) => workshopTooltipShift(b, obstacles, document.documentElement.clientWidth);
  const dxAbove = shift(above);
  const covered = obstacles.some((o) => above.left + dxAbove < o.right && above.right + dxAbove > o.left && above.top < o.bottom && above.bottom > o.top);
  const area = map.getContainer().getBoundingClientRect();
  const down = workshopTooltipOpensDown({ top: above.top, covered }, below, { top: area.top + safeTop(), bottom: area.bottom });
  row.setAttribute('data-microtip-position', down ? 'bottom' : 'top');
  const bubble = down ? below : above, dx = down ? shift(below) : dxAbove;
  row.style.setProperty('--tip-dx', offset + dx + 'px');
  // Pfeil mitziehen: am Tooltip angebunden, zeigt auf die gerade Oberkante des Popups (zwischen den oberen Rundungen)
  const wrap = row.closest('.leaflet-popup-content-wrapper');
  if (wrap) {
    const pr = wrap.getBoundingClientRect(), wcs = getComputedStyle(wrap);
    const radius = Math.max(parseFloat(wcs.borderTopLeftRadius) || 0, parseFloat(wcs.borderTopRightRadius) || 0);
    const tip = !down && row.closest('.popup-flipped')?.querySelector('.leaflet-popup-tip')?.getBoundingClientRect();   // Popup unter dem Pin: Spitze oben
    row.style.setProperty('--tip-arrow-dx', offset + workshopArrowShift({ cx, bubbleLeft: bubble.left + dx, bubbleRight: bubble.right + dx, popupLeft: pr.left, popupRight: pr.right, popupRadius: radius, iconsLeft, iconsRight, tipX: tip ? tip.left + tip.width / 2 : null }) + 'px');
  }
}

export function initMarkerManager({ map: mapInstance, icons: iconsRef }) {
  document.addEventListener('pointerover', placeWorkshopTooltip, true);   // Hover (Desktop)
  document.addEventListener('pointerdown', placeWorkshopTooltip, true);   // Tippen (Touch)
  map = mapInstance;
  icons = iconsRef;

  // Pin-Halo erst bei hohem Zoom (dichte Karte): Klasse am Karten-Container, das Einblenden (0,8 s) macht CSS
  const syncHalo = () => map.getContainer().classList.toggle('halo-on', map.getZoom() >= AppConfig.settings.haloMinZoom);
  map.on('zoomend', syncHalo);
  // Fährt die Karte zum Pin (Adresse, Listenklick, Zoom), passt die beim Öffnen gewählte Verschiebung nicht mehr → neu einpassen.
  // Nach dem Ziehen von Hand nicht: das Popup soll dort bleiben, wo man es hingeschoben hat.
  let dragged = false;
  map.on('dragstart', () => { dragged = true; });
  map.on('moveend', () => {
    if (!dragged) openPopupMarkers.forEach(m => m.getPopup() && adjustPopupPosition(m.getPopup(), map, false));
    dragged = false;
    dimCoveredLogo();
  });
  syncHalo();

  // Pin-Größe aus dem Marker-Zustand ableiten (siehe syncPinBig)
  markerStateManager.onChange = (id) => syncPinBig(getMarkerByLocationId(id));

  // Marker-bezogene Einträge in das bestehende mapUtils-Objekt (aus map.js) mergen.
  // toggleClustering/isClusteringEnabled registriert map.js.
  Object.assign(appContext.mapUtils, {
    createConnectionLine: createConnectionLine,
    removeConnectionLine: removeConnectionLine,
    clearStickyPopup: clearStickyPopup,
    setStickyPopup: setStickyPopup,
    isStickyMarker: (marker) => currentStickyMarker === marker && isPopupSticky,
    setMarkerDropdownHover: setMarkerDropdownHover,
    clearMarkerDropdownHover: clearMarkerDropdownHover,
    updateMarkerIcon: updateMarkerIcon,
  });
}
