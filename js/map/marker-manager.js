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

import AppConfig, { POPUP_OFFSET } from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { bookmarkManager } from '../data/bookmark-manager.js';
import { consent } from '../settings/datasync.js';
import { markerStateManager } from './marker-state.js';
import { buildPopupHTML } from './popup-builder.js';
import { adjustPopupPosition } from './popup-place.js';
import { CLICK_GUARD_MS, growFromPeek, hidePeek, hidePeekSoon, showPeek, shrinkToPeek } from './popup-peek.js';
import { isPhone, isTouch } from '../shared/layout-mode.js';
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
let _lastMarkerTapTime = 0;       // verhindert clearStickyPopup durch map-click nach Marker-Tap

// ─── Accessors für verbleibenden map.js-Code ────────────────────────────────
/** @returns {LeafletMarker[]} die (per Referenz geteilte) Marker-Liste */
export function getAllMarkers() { return allMarkers; }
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
    'status-unknown': 'var(--space-unknown)',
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
    color = AppConfig.getHoverColor();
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

// PIN-GRÖSSE: ein Pin, Zustand als Klasse (kein Icon-Tausch, daher animierbar). Groß (.pin-big), solange die Maus auf dem Pin oder dem
// Listeneintrag ist ODER das Popup offen ist (auch per Tap auf Touch). Einziger Ort, der das entscheidet; aufgerufen bei jeder
// Zustandsänderung (markerStateManager.onChange), bei popupopen/popupclose, beim Hinzufügen zur Karte und nach jedem setIcon.
function syncPinBig(marker) {
  const el = marker?._icon;
  if (!el) return;
  const big = !!(markerStateManager.isAnyHoverActive(marker.locationId) || marker._popupShown);
  // Neues Element (z. B. Marker aus dem Cluster geholt): erst den Ausgangszustand „klein“ rendern, sonst springt der Pin ohne Animation
  if (!el._pinReady) { el._pinReady = true; if (big) el.querySelector('.pin-body')?.getBoundingClientRect(); }
  el.classList.toggle('pin-big', big);
  const loc = appContext.locationById?.get(marker.locationId);
  el.classList.toggle('pin-nostatus', !loc?.spaceapi?.endpoint);   // ohne SpaceAPI: Hover-Farbe (blau) statt Statusfarbe
  const lift = big ? 1000 : 0;   // vergrößerter Pin über den Nachbarn
  if (marker._pinLift !== lift) {
    marker._pinLift = lift;
    marker.setZIndexOffset(lift);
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
  // Klick auf den Pin eines offenen Popups schließt es (am Desktop schrumpft es zum flachen); ein Doppelklick lässt es offen
  const pin = /** @type {any} */ (marker), openOnClick = pin._openPopup;
  pin._openPopup = function (/** @type {any} */ e) {
    if (!this.isPopupOpen()) { openOnClick.call(this, e); return; }
    L.DomEvent.stop(e);
    if (Date.now() - this._openedAt < CLICK_GUARD_MS) return;
    if (isTouch()) this.closePopup(); else shrinkToPeek(this, () => peekAt(this, location));
  };
  marker.bindPopup(() => popupContent(location), POPUP_OPTIONS);
  _applyPopupOpenHandler(marker, location);
  _applyPopupCloseHandler(marker);
  _applyMarkerHoverHandlers(marker, location);

  allMarkers.push(marker);
}

const POPUP_OPTIONS = { maxWidth: 440, minWidth: 160, autoPan: false, closeButton: false, offset: POPUP_OFFSET };
/** @param {MakerSpace} location */
const popupContent = location => buildPopupHTML(location, { bookmarkManager, editable: true });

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
      // Kein URL-Routing beim Marker-Tap: _openedByItemClick überspringt navigateToLocations in popupopen
      marker._openedByItemClick = true;
      // WICHTIG: Unser Handler läuft VOR Leaflet's _openPopup (weil _applyMarkerClickHandler vor
      // bindPopup aufgerufen wird). Deshalb NIEMALS marker.openPopup() hier aufrufen —
      // das würde das Popup öffnen, dann sieht _openPopup es als bereits offen und toggle-schließt es.
      // Stattdessen: _openPopup öffnet das Popup selbst.
      if (!marker.isPopupOpen() && !map.hasLayer(marker)) {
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
    /** @type {any} */ (marker)._openedAt = Date.now();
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
    const isPlaced = growFromPeek(popup, map);

    // Container-Listener einmalig binden — popup._container ist pro Marker persistent,
    // daher akkumulieren mousedown/click/dblclick/mouseenter ohne diesen Guard bei jedem Open.
    if (popupElement) {
      // handlePopupEnter vor dem Guard definieren — wird im Guard (mouseenter) und im rAF referenziert.
      const handlePopupEnter = () => {
        if (currentStickyMarker !== marker) {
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
      if (!isPlaced) adjustPopupPosition(popup, map);
      dimCovered();
    });

    connectPopupContent(popup, location);
  });
}

/** Knöpfe im Inhalt verbinden: nach dem Öffnen und nach jedem Neuaufbau des Inhalts @param {any} popup @param {MakerSpace} location */
function connectPopupContent(popup, location) {
  const navLink = popup._container.querySelector('.navigation-icon');
  if (navLink) {
    updateNavigationIconAppearance(navLink, location);
    navLink.addEventListener('click', (event) => { handleNavigationClick(event, location); });
  }
  bookmarkManager.initializeBookmarkListeners(popup._container);
}

/**
 * Logo abdimmen und Meldung (favorite-greeting.js) ausblenden, solange ein offenes Popup sie verdeckt. Erst NACH dem Platzieren messen (umgeklappt liegt
 * das Popup unter dem Pin und beide bleiben frei) und nach jeder Kartenbewegung erneut: das Popup wandert mit der Karte.
 */
function dimCovered() {
  const popups = [...openPopupMarkers].map(marker => marker.getPopup()?._container?.querySelector('.leaflet-popup-content-wrapper')?.getBoundingClientRect());
  for (const [element, box] of [['.title', '.title'], ['.greeting', '.greeting > *']]) {
    const b = document.querySelector(box)?.getBoundingClientRect();
    document.querySelector(element)?.classList.toggle('popup-active',
      !!b && popups.some(a => a && a.right >= b.left && a.left <= b.right && a.bottom >= b.top && a.top <= b.bottom));
  }
}

// --- Popup Close: URL zurücksetzen, Sticky-State aufräumen ---

/**
 * @param {LeafletMarker} marker
 */
function _applyPopupCloseHandler(marker) {
  marker.on('popupclose', () => {
    openPopupMarkers.delete(marker);
    marker._popupShown = false;
    syncPinBig(marker);

    dimCovered();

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

// --- Hover (nur Maus): flaches Popup mit Name und Tür, Pin etwas größer. Zum ganzen wächst es per Klick (Pin oder flaches Popup) oder wenn die Maus auf dem
// flachen Popup verweilt — nicht schon am Pin, sonst gingen beim bloßen Darüberfahren überall Popups auf ---

/**
 * @param {LeafletMarker} marker
 * @param {MakerSpace} location
 */
function _applyMarkerHoverHandlers(marker, location) {
  // Touch-Geräte simulieren mouseover/mouseout beim Tippen
  if (isTouch()) return;

  marker.on('mouseover', () => { if (!marker.isPopupOpen()) peekAt(marker, location); });
  marker.on('mouseout', () => hidePeekSoon());
  marker.on('remove', () => hidePeek(marker));
}

/** Flaches Popup zeigen, Pin groß @param {LeafletMarker} marker @param {MakerSpace} location */
function peekAt(marker, location) {
  markerStateManager.setState(marker.locationId, { isHovering: true });   // → syncPinBig via onChange
  showPeek(map, marker, location, {
    html: popupContent(location),
    options: POPUP_OPTIONS,
    onOpen: () => marker.openPopup(),
    onHide: () => {
      markerStateManager.setState(marker.locationId, { isHovering: false });
      updateMarkerIcon(marker, location);
    },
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
    const popup = marker.getPopup();   // nur den Inhalt erneuern: Schließen und Öffnen ließe das Popup flackern
    popup.update();
    connectPopupContent(popup, location);
    adjustPopupPosition(popup, map, { pan: false });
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
export function initMarkerManager({ map: mapInstance, icons: iconsRef }) {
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
    if (!dragged) openPopupMarkers.forEach(m => m.getPopup() && adjustPopupPosition(m.getPopup(), map, { pan: false }));
    dragged = false;
    dimCovered();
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
