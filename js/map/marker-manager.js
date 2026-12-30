// @ts-check
/**
 * marker-manager.js — Marker-/Popup-Logik.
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
import { spotKey, idsOf, statusSpace } from '../data/same-spot.js';
import { initPinHalo } from './pin-halo.js';
import { initConnectionLine } from './connection-line.js';
import { adjustPopupPosition } from './popup-place.js';
import { onRealHover } from '../shared/pointer.js';
import { CLICK_GUARD_MS, growFromPeek, hidePeek, hidePeekSoon, isPeeked, showPeek, shrinkToPeek } from './popup-peek.js';
import { isTouch } from '../shared/layout-mode.js';
import { openOverlayTab } from '../overlay/overlay-loader.js';

// ─── Injizierte Abhängigkeiten (in initMarkerManager gesetzt) ───────────────
/** @type {import('leaflet').Map} */
let map;
let icons;

// ─── Modul-State (aus map.js verschoben) ────────────────────────────────────
let allMarkers = [];
const openPopupMarkers = new Set();
const markerBySpot = new Map();   // ein Pin je Punkt (same-spot.js)
const statusOf = marker => statusSpace(idsOf(marker).map(id => appContext.locationById.get(id)).filter(Boolean));
const hovered = marker => idsOf(marker).some(id => markerStateManager.isAnyHoverActive(id));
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
// PIN-GRÖSSE: ein Pin, Zustand als Klasse (kein Icon-Tausch, daher animierbar). Groß (.pin-big), solange die Maus auf dem Pin oder dem
// Listeneintrag ist ODER das Popup offen ist (auch per Tap auf Touch). Einziger Ort, der das entscheidet; aufgerufen bei jeder
// Zustandsänderung (markerStateManager.onChange), bei popupopen/popupclose, beim Hinzufügen zur Karte und nach jedem setIcon.
function syncPinBig(marker) {
  const el = marker?._icon;
  if (!el) return;
  const big = !!(hovered(marker) || marker._popupShown);
  // Neues Element (z. B. Marker aus dem Cluster geholt): erst den Ausgangszustand „klein“ rendern, sonst springt der Pin ohne Animation
  if (!el._pinReady) { el._pinReady = true; if (big) el.querySelector('.pin-body')?.getBoundingClientRect(); }
  el.classList.toggle('pin-big', big);
  const loc = statusOf(marker);
  el.classList.toggle('pin-nostatus', !loc?.spaceapi?.endpoint);   // ohne SpaceAPI: Hover-Farbe (blau) statt Statusfarbe
  const lift = big ? 1000 : 0;   // vergrößerter Pin über den Nachbarn
  if (marker._pinLift !== lift) {
    marker._pinLift = lift;
    marker.setZIndexOffset(lift);
  }
}

// Icon passend zu Status, Suche/Filter und Sticky-Zustand setzen (respektiert Hover: dort ändert sich nichts)
function updateMarkerIcon(marker, location) {
  if (hovered(marker)) return;

  const statusIcon = icons[AppConfig.statusIconKey(statusOf(marker) ?? location)];
  if (currentStickyMarker === marker && isPopupSticky) {   // geöffneter (sticky) Pin bleibt farbig, auch wenn er nicht zum Filter passt
    marker.setIcon(statusIcon);
    return;
  }

  // Bei aktiver Suche/aktivem Filter: nicht passende Pins grau (Standard-Icon), passende in Statusfarbe
  const filtered = (/** @type {HTMLInputElement} */ (document.getElementById('search-bar'))).value.trim() || appContext.searchFilter?.hasActiveFilters();
  const isMatch = idsOf(marker).some(id => appContext.searchFilter?.lastFilteredIds?.has(id) ?? true);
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

  // Zweiter Eintrag auf demselben Punkt: kein zweiter Pin, derselbe steht für beide (ein Popup, alle Abschnitte)
  const spot = spotKey(location), there = markerBySpot.get(spot);
  if (there) { there.locationIds?.push(location.ID); appContext.markerById.set(location.ID, there); return there; }

  // Pin-Transparenz (settings.pinOpacity) steckt im SVG der Icons, nicht am Marker-Element: sonst würde der Schein mit abgedunkelt
  const marker = L.marker([lat, lng], { icon: icons.defaultIcon });
  // setIcon: gleiches Icon → nichts tun (kein Neuaufbau des Elements, laufende Animation bleibt); sonst danach Pin-Größe neu ableiten
  const rawSetIcon = marker.setIcon.bind(marker);
  marker.setIcon = (icon) => {
    if (marker.options.icon === icon && marker._icon) return marker;
    const r = rawSetIcon(icon);
    syncPinBig(marker);
    return r;
  };
  marker.on('add', () => { syncPinBig(marker); marker.getElement()?.setAttribute('aria-label', idsOf(marker).map(id => appContext.locationById.get(id)?.name ?? location.name).join(', ')); });
  // Do NOT add to clusterGroup here — updateMarkers() controls visibility based on active filters.
  // Adding directly would bypass country/style filters that may already be active.
  marker.locationId = location.ID;
  marker.locationIds = [location.ID];
  markerBySpot.set(spot, marker);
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
      // Den Eintrag in der Liste markieren und herholen, falls er nicht zu sehen ist. Liegt der Pin außerhalb eines angeklickten Kreises, fällt der weg
      const search = appContext.searchHeader, circle = search?.searchFilter?.circle;
      if (circle && !idsOf(marker).some(id => circle.has(id))) search.restoreCircle(null);
      const dropdown = document.getElementById('suggestions-dropdown');
      dropdown?.querySelector('.listing-item.active')?.classList.remove('active');
      const item = dropdown?.querySelector(`.listing-item[data-location-id="${marker.activeId ?? location.ID}"]`);
      item?.classList.add('active');
      item?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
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
          const edit = event.target.closest('.popup-edit');
          if (!edit) return;
          event.preventDefault();
          openOverlayTab('editspace', { editId: Number(edit.dataset.id) });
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
      const list = appContext.searchHeader?.listingCore;   // bloßes Überfahren der Liste bewegt die Karte nie
      if (!isPlaced) adjustPopupPosition(popup, map, { pan: list?.popupPans !== false && !(wasOpenedByHover && list?.lastInputMethod !== 'keyboard') });
      dimCovered();
    });

    connectPopupContent(popup, location);
  });
}

/** Knöpfe im Inhalt verbinden: nach dem Öffnen und nach jedem Neuaufbau des Inhalts @param {any} popup @param {MakerSpace} location */
function connectPopupContent(popup, location) {
  for (const block of popup._container.querySelectorAll('.popup-space')) {   // je Eintrag auf dem Pin ein Abschnitt
    const navLink = block.querySelector('.navigation-icon'), space = appContext.locationById.get(Number(block.dataset.id)) ?? location;
    if (!navLink) continue;
    updateNavigationIconAppearance(navLink, space);
    navLink.addEventListener('click', (event) => { handleNavigationClick(event, space); });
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
    marker.activeId = undefined;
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
      appContext.searchHeader?.listingCore.setSticky(null);
    }
  });
}

// --- Hover (nur Maus): flaches Popup als Namensschild (Name, Tür), Pin etwas größer. Zum ganzen wächst es nur per Klick auf den Pin,
// sonst gingen beim bloßen Darüberfahren überall Popups auf ---

/**
 * @param {LeafletMarker} marker
 * @param {MakerSpace} location
 */
function _applyMarkerHoverHandlers(marker, location) {
  // Touch-Geräte simulieren mouseover/mouseout beim Tippen
  if (isTouch()) return;

  marker.on('mouseover', e => onRealHover(e.originalEvent, marker._icon, () => { if (!marker.isPopupOpen()) peekAt(marker, location); }, isPeeked(marker)));
  marker.on('mouseout', () => hidePeekSoon());
  marker.on('remove', () => hidePeek(marker));
}

/** Flaches Popup zeigen, Pin groß @param {LeafletMarker} marker @param {MakerSpace} location */
function peekAt(marker, location) {
  markerStateManager.setState(marker.locationId, { isHovering: true });   // → syncPinBig via onChange
  showPeek(map, marker, location, {
    html: popupContent(location),
    options: POPUP_OPTIONS,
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

  if (hovered(marker)) return;
  marker.setIcon(icons[AppConfig.statusIconKey(statusOf(marker) ?? location)]);
  if (marker.isPopupOpen()) {
    const popup = marker.getPopup();   // nur den Inhalt erneuern: Schließen und Öffnen ließe das Popup flackern
    popup.update();
    connectPopupContent(popup, location);
    adjustPopupPosition(popup, map, { pan: false });
  }
}

export function stickyPopup() {
  return isPopupSticky && currentStickyMarker?.isPopupOpen() ? currentStickyMarker.getPopup() : null;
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
  requestAnimationFrame(() => { if (currentStickyMarker === marker) appContext.searchHeader?.listingCore.setSticky(marker.activeId ?? marker.locationId); });   // nach dem Markieren und Rollen der Liste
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

  initPinHalo(map);
  initConnectionLine(map);
  // Fährt die Karte zum Pin (Adresse, Listenklick, Zoom), passt die beim Öffnen gewählte Verschiebung nicht mehr → neu einpassen.
  // Nach dem Ziehen von Hand nicht: das Popup soll dort bleiben, wo man es hingeschoben hat.
  let dragged = false;
  map.on('dragstart', () => { dragged = true; });
  map.on('moveend', () => {
    if (!dragged) openPopupMarkers.forEach(m => m.getPopup() && adjustPopupPosition(m.getPopup(), map, { pan: false }));
    dragged = false;
    dimCovered();
  });

  map.on('closepopups', () => { map.closePopup(); hidePeek(); });   // „In der Nähe“ beim Anfassen des Umkreises

  // Pin-Größe aus dem Marker-Zustand ableiten (siehe syncPinBig)
  markerStateManager.onChange = (id) => syncPinBig(getMarkerByLocationId(id));

  // Marker-bezogene Einträge in das bestehende mapUtils-Objekt (aus map.js) mergen.
  // toggleClustering/isClusteringEnabled registriert map.js.
  Object.assign(appContext.mapUtils, {
    clearStickyPopup: clearStickyPopup,
    setStickyPopup: setStickyPopup,
    isStickyMarker: (marker) => currentStickyMarker === marker && isPopupSticky,
    setMarkerDropdownHover: setMarkerDropdownHover,
    clearMarkerDropdownHover: clearMarkerDropdownHover,
    updateMarkerIcon: updateMarkerIcon,
  });
}
