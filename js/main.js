// main.js - Orchestrator für makerspac.es
// Initialisiert und verbindet alle Module

import { doorIcon } from './map/cluster-names.js';
import { connect, disconnect } from './map/connection-line.js';
import { bookmarkManager } from './data/bookmark-manager.js';
import { statusColorVar, statusFillVar } from './shared/colours.js';
import { ensureCss } from './overlay/overlay-loader.js';
import AppConfig, { createLeafletIcon, useEvenPopupWidth } from './shared/config.js';
import { withHalo } from './map/pin-halo.js';
import { ListingCore } from './search/listing-core.js';
import { SearchFilter } from './search/search-filter.js';
import { SearchHeader } from './search/search-header.js';
import { zoomManager } from './map/zoom-manager.js';
import { MobileFilterUI } from './search/mobile-filter.js';
import { appContext } from './shared/app-context.js';

const CONFIG = AppConfig;

  // ═══════════════════════════════════════════════════════════════════════════
  // LEAFLET ICON DEFINITIONEN (Lazy Loading)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * @typedef {Object} LeafletIconSet
   * @property {import('leaflet').DivIcon} defaultIcon
   * @property {import('leaflet').DivIcon} highlightIcon
   * @property {import('leaflet').DivIcon} greenIcon
   * @property {import('leaflet').DivIcon} redIcon
   * @property {import('leaflet').DivIcon} unknownStatusIcon
   */

  /** @type {LeafletIconSet|null} */
  let LeafletIcons = null;

  /**
   * Initialisiert alle Leaflet-Icons (Lazy: nur einmal, nur wenn L verfügbar).
   * @returns {LeafletIconSet|null} null wenn Leaflet noch nicht geladen
   */
  function initializeLeafletIcons() {
    if (LeafletIcons || typeof L === 'undefined') {
      return LeafletIcons;
    }

    useEvenPopupWidth();
    const PO = CONFIG.settings.pinOpacity;   // Pin-Transparenz im SVG (nicht am Marker), auf allen Geräten gleich
    LeafletIcons = {
      // Standard Icon (Dark Mode aware)
      defaultIcon: withHalo(createLeafletIcon(CONFIG.getDefaultIconColor(), 1, PO)),

      // Highlight Icon: gleiche Farbe wie das Standard-Icon → dasselbe Objekt (setIcon erkennt „unverändert“, kein Neuaufbau)
      get highlightIcon() { return this.defaultIcon; },

      // Status Icons
      greenIcon: withHalo(createLeafletIcon(CONFIG.colours.open, 1, PO)),
      redIcon: withHalo(createLeafletIcon(CONFIG.colours.closed, 1, PO)),
      unknownStatusIcon: withHalo(createLeafletIcon(CONFIG.colours.unknown, 1, PO))
    };

    return LeafletIcons;
  }

  // Auto-initialize wenn Leaflet verfügbar ist
  if (typeof L !== 'undefined') {
    initializeLeafletIcons();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // APP INITIALISIERUNG
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * @typedef {Object} InitAppOptions
   * @property {L.Map} map - Leaflet Map-Instanz
   * @property {import('./shared/app-context.js').Location[]} json - Alle Makerspace-Einträge
   * @property {L.Marker[]} allMarkers - Alle Leaflet-Marker
   * @property {function(string|number, string): string} zfill - PLZ-Formatierungsfunktion
   */

  /**
   * Haupt-Initialisierungsfunktion — wird von map.js nach Phase 'data' aufgerufen.
   * Erstellt alle UI-Module und verbindet sie via appContext.
   * @param {InitAppOptions} options
   * @returns {{ listingCore: ListingCore, searchFilter: SearchFilter, searchHeader: SearchHeader, nearbyHeader: import("./nearby/nearby-header.js").NearbyHeader|null, icons: LeafletIconSet }|null}
   */
  function initApp(options) {
    const {
      map,
      json,
      allMarkers,
      zfill
    } = options;


    // Icons initialisieren
    const icons = initializeLeafletIcons();
    if (!icons) {
      console.error('❌ Leaflet not available');
      return null;
    }

    // ═══════════════════════════════════════════════════════════════════════
    // MODUL-INSTANZEN ERSTELLEN
    // ═══════════════════════════════════════════════════════════════════════

    // 1. ListingCore (Gemeinsame Item-Darstellung)
    const listingCore = new ListingCore();

    // 2. SearchFilter (Such- und Filter-Logik)
    const searchFilter = new SearchFilter(json, allMarkers, icons);

    // 3. ZoomManager initialisieren
    zoomManager.init(map);

    // 4. SearchHeader (Searchbar-UI)
    const searchHeader = new SearchHeader({
      map,
      json,
      zfill
    });
    searchHeader.init(listingCore, searchFilter, zoomManager);

    // 5. NearbyHeader (Nearby-Popover-UI + Cursor-Hinweis): nicht für die ersten Pins nötig → Modul (55 KB roh) erst nach dem Start im
    //    Leerlauf laden (nicht in modulepreload/Import-Graph; im SW-Precache). Bis dahin ist appContext.nearbyHeader null (Aufrufer prüfen mit ?.).
    const loadNearbyHeader = async () => {
      try {
        const { NearbyHeader } = await import('./nearby/nearby-header.js');
        const nearbyHeader = new NearbyHeader();
        nearbyHeader.init(map, listingCore);
        nearbyHeader.listParts = { doorIcon, connect, disconnect, bookmarks: bookmarkManager, statusColor: statusColorVar, statusFill: statusFillVar, ensureCss };   // für nearest-mode.js
        appContext.nearbyHeader = nearbyHeader;
        // Testentwurf (?lc oder „/lc“ im Suchfeld, gilt für den Tab)
        if (new URLSearchParams(location.search).has('lc') || sessionStorage.getItem('lc')) (await import('./nearby/nearest-mode.js')).enable(nearbyHeader);
      } catch (err) {
        console.warn('Nearby konnte nicht geladen werden:', err);
      }
    };
    appContext.waitFor('app').then(() => (window.requestIdleCallback
      ? window.requestIdleCallback(loadNearbyHeader, { timeout: 2500 })
      : setTimeout(loadNearbyHeader, 800)));

    // ═══════════════════════════════════════════════════════════════════════
    // APP-KONTEXT BEFÜLLEN
    // ═══════════════════════════════════════════════════════════════════════

    appContext.listingCore   = listingCore;
    appContext.searchFilter  = searchFilter;
    appContext.searchHeader  = searchHeader;

    // Mobile Filter UI
    const mobileFilterUI = new MobileFilterUI();
    mobileFilterUI.init();
    appContext.mobileFilterUI = mobileFilterUI;

    appContext.ready('app');

    return {
      listingCore,
      searchFilter,
      searchHeader,
      nearbyHeader: null,   // kommt später (Leerlauf), siehe oben
      icons
    };
  }

export { initApp, createLeafletIcon, initializeLeafletIcons };
