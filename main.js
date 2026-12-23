// main.js - Orchestrator für makerspac.es
// Initialisiert und verbindet alle Module

import AppConfig, { createLeafletIcon } from './config.js';
import { ListingCore } from './listing-core.js';
import { SearchFilter } from './search-filter.js';
import { SearchHeader } from './search-header.js';
import { zoomManager } from './zoom-manager.js';
import { MobileFilterUI } from './mobile-filter.js';
import { appContext } from './app-context.js';

const CONFIG = AppConfig;

  // ═══════════════════════════════════════════════════════════════════════════
  // LEAFLET ICON DEFINITIONEN (Lazy Loading)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * @typedef {Object} LeafletIconSet
   * @property {L.Icon} defaultIcon
   * @property {L.Icon} highlightIcon
   * @property {L.Icon} greenIcon
   * @property {L.Icon} redIcon
   * @property {L.Icon} unknownStatusIcon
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

    const PO = CONFIG.settings.pinOpacity;   // Pin-Transparenz im SVG (nicht am Marker), auf allen Geräten gleich
    LeafletIcons = {
      // Standard Icon (Dark Mode aware)
      defaultIcon: createLeafletIcon(CONFIG.getDefaultIconColor(), 1, PO),

      // Highlight Icon: gleiche Farbe wie das Standard-Icon → dasselbe Objekt (setIcon erkennt „unverändert“, kein Neuaufbau)
      get highlightIcon() { return this.defaultIcon; },

      // Status Icons
      greenIcon: createLeafletIcon(CONFIG.colours.open, 1, PO),
      redIcon: createLeafletIcon(CONFIG.colours.closed, 1, PO),
      unknownStatusIcon: createLeafletIcon(CONFIG.colours.unknown, 1, PO)
    };

    return LeafletIcons;
  }

  // Auto-initialize wenn Leaflet verfügbar ist
  if (typeof L !== 'undefined') {
    initializeLeafletIcons();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MAPICONS NAMESPACE (Backward Compatibility)
  // ═══════════════════════════════════════════════════════════════════════════

  appContext.mapIcons = {
    // Leaflet Icon Instanzen (Lazy Loading via Getter)
    get icons() {
      return initializeLeafletIcons();
    },

    // Icon Factory
    createIcon: createLeafletIcon,

    // Farb-Konstanten (Backward Compatibility)
    colors: {
      DEFAULT: CONFIG.colours.default,
      HIGHLIGHT: CONFIG.colours.highlight,
      OPEN: CONFIG.colours.open,
      CLOSED: CONFIG.colours.closed,
      UNKNOWN: CONFIG.colours.unknown,
      HOVER_LIGHT: CONFIG.colours.hoverLight,
      HOVER_DARK: CONFIG.colours.hoverDark,
      DARK_MODE_DEFAULT: CONFIG.colours.darkModeDefault
    },

    // Icon-Mappings (Backward Compatibility)
    styleMap: CONFIG.icons.styles,
    statusMap: CONFIG.icons.status,
    uiMap: {
      BOOKMARK_FILLED: CONFIG.icons.ui.bookmarkFilled,
      BOOKMARK_OUTLINE: CONFIG.icons.ui.bookmarkOutline,
      CROSSHAIRS: CONFIG.icons.ui.crosshairs,
      CLOSE: CONFIG.icons.ui.close,
      SETTINGS: CONFIG.icons.ui.settings,
      SEARCH: CONFIG.icons.ui.search
    },
    countryMap: CONFIG.countryCodes,

    // Helper-Funktionen (Backward Compatibility)
    getDynamicColor: CONFIG.getDynamicSpaceColor,
    getStyleIcon: CONFIG.getStyleIcon,
    getStatusIcon: CONFIG.getStatusIcon,
    getCountryCode: CONFIG.getCountryCode,
    getDefaultColor: CONFIG.getDefaultIconColor
  };
  window.MapIcons = appContext.mapIcons; // backward compat

  // Weitere Backward Compatibility
  window.IC = CONFIG.colours;
  window.getDynamicSpaceColor = CONFIG.getDynamicSpaceColor;

  // ═══════════════════════════════════════════════════════════════════════════
  // APP INITIALISIERUNG
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * @typedef {Object} InitAppOptions
   * @property {L.Map} map - Leaflet Map-Instanz
   * @property {import('./app-context.js').Location[]} json - Alle Makerspace-Einträge
   * @property {L.Marker[]} allMarkers - Alle Leaflet-Marker
   * @property {function(string|number, string): string} zfill - PLZ-Formatierungsfunktion
   */

  /**
   * Haupt-Initialisierungsfunktion — wird von map.js nach Phase 'data' aufgerufen.
   * Erstellt alle UI-Module und verbindet sie via appContext.
   * @param {InitAppOptions} options
   * @returns {{ listingCore: ListingCore, searchFilter: SearchFilter, searchHeader: SearchHeader, nearbyHeader: import("./nearby-header.js").NearbyHeader|null, icons: LeafletIconSet }|null}
   */
  function initApp(options = {}) {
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
        const { NearbyHeader } = await import('./nearby-header.js');
        const nearbyHeader = new NearbyHeader();
        nearbyHeader.init(map, listingCore);
        appContext.nearbyHeader = nearbyHeader;
        window.nearbySpacesManager = nearbyHeader;   // backward compat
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

    // window.app als Proxy auf appContext (backward compat für noch nicht migrierte Dateien)
    window.app = {
      get listingCore()    { return appContext.listingCore; },
      get searchFilter()   { return appContext.searchFilter; },
      get searchHeader()   { return appContext.searchHeader; },
      get nearbyHeader()   { return appContext.nearbyHeader; },
      get mobileFilterUI() { return appContext.mobileFilterUI; },
      zoomManager,
      config: CONFIG,
      icons
    };
    window.mobileFilterUI      = appContext.mobileFilterUI;   // backward compat
    window.styleFilterManager  = searchFilter;                // backward compat

    appContext.ready('app');

    return {
      listingCore,
      searchFilter,
      searchHeader,
      nearbyHeader: null,   // kommt später (Leerlauf), siehe oben
      icons
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // LEGACY-MODUS: Alte Module erstellen falls noch benötigt
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Legacy-Wrapper um initApp — für noch nicht migrierte Aufrufer.
   * @param {L.Map} map
   * @param {L.Marker[]} allMarkers
   * @param {import('./app-context.js').Location[]} json
   * @param {LeafletIconSet} icons
   * @param {function(string|number, string): string} zfill
   * @returns {ReturnType<typeof initApp>}
   */
  function initLegacyMode(map, allMarkers, json, icons, zfill) {
    return initApp({ map, json, allMarkers, zfill });
  }

export { initApp, initLegacyMode, createLeafletIcon, initializeLeafletIcons };
