// @ts-check
// app-context.js — was erst zur Laufzeit entsteht und mehrere Module brauchen (Karte, Daten, Oberflächen-Teile); alles andere wird importiert
// Phasen: idle → services → map → data → app
//
// Verwendung:
//   import { appContext } from './app-context.js';
//   appContext.map  // Leaflet Map
//   appContext.waitFor('app').then(() => { ... })

/** Namen der Einträge in localStorage, die mehr als ein Modul liest oder schreibt (push-notify.js ist eigenständig und schreibt sie selbst) */
export const STORE = Object.freeze({
  language:  'preferred_language',
  scheme:    'color-scheme',
  bookmarks: 'makerspace_bookmarks',
  push:      'pushEnabled',
  regions:   'regions',
  adminPat:  'admin-pat',
  submitDraft: 'submit-draft',
});

/** @typedef {import('./types.js').MakerSpace} MakerSpace */
/** @typedef {import('./types.js').MakerSpaceAddress} MakerSpaceAddress */
/** @typedef {import('./types.js').MarkerState} MarkerState */
/** @typedef {import('./types.js').AppPhase} AppPhase */
/** @typedef {import('./types.js').Pill} Pill */
/** @typedef {import('leaflet').Map} LeafletMap */
/** @typedef {import('leaflet').Marker} LeafletMarker */

/**
 * Rückwärts-kompatibler Alias — neu: MakerSpace aus types.js verwenden.
 * @typedef {MakerSpace} Location
 */

/**
 * Rückwärts-kompatibler Alias — neu: MakerSpaceAddress aus types.js verwenden.
 * @typedef {MakerSpaceAddress} LocationLoc
 */

export class AppContext extends EventTarget {

  // ─── Phase 1: Services (synchron beim Start) ──────────────────────────────
  /** @type {import('./i18n.js').I18n | null} */ i18n = null;
  /** @type {typeof import('./config.js').default | null} */ config = null;
  /** @type {typeof import('../data/bookmark-manager.js').bookmarkManager | null} */ bookmarks = null;
  /** @type {typeof import('../settings/datasync.js').consent | null} */ consent = null;
  /** @type {typeof import('../settings/data-store.js').dataStore | null} */ dataStore = null;
  /** @type {import('../map/zoom-manager.js').ZoomManager | null} */ zoomManager = null;

  // ─── Phase 2: Karte + Daten (nach Leaflet-Init + fetch) ──────────────────
  /** @type {MakerSpace[]} */
  locations     = [];
  /** @type {Map<number, MakerSpace>} */
  locationById  = new Map();
  /** @type {Map<number, LeafletMarker>} */
  markerById    = new Map();
  /** @type {LeafletMap|null} */ map           = null;
  /** @type {import('leaflet').MarkerClusterGroup | null} */ clusterGroup  = null;
  /** @type {import('../data/spaceapi-static.js').StaticSpaceAPI | null} */ spaceAPI = null;
  /** @type {typeof import('../map/marker-state.js').markerStateManager | null} */ markerStateManager = null;
  /** @type {any} */ mapUtils      = null;

  // ─── Phase 3: UI-Komponenten (nach initApp()) ─────────────────────────────
  /** @type {import('../search/search-header.js').SearchHeader | null} */ searchHeader = null;
  /** @type {import('../search/search-filter.js').SearchFilter | null} */ searchFilter = null;
  /** @type {import('../search/listing-core.js').ListingCore | null} */ listingCore = null;
  /** @type {import('../nearby/nearby-header.js').NearbyHeader | null} */ nearbyHeader = null;
  /** @type {import('../search/mobile-filter.js').MobileFilterUI | null} */ mobileFilterUI = null;
  /** @type {import('./routing.js').RoutingManager | null} */ routingManager = null;
  /** Länder und Regionen (region-layer.js, nachgeladen) @type {{ up: () => void, crumbs: () => HTMLElement | null, toggle: () => void, leadsUp: (event: MouseEvent) => boolean, holds: () => boolean } | null} */ regions = null;

  // ─── Lifecycle ────────────────────────────────────────────────────────────
  /** @type {AppPhase} */
  #phase = 'idle';
  #phaseOrder = /** @type {AppPhase[]} */ (['idle', 'services', 'map', 'data', 'app']);

  /** @returns {AppPhase} */
  get phase() { return this.#phase; }

  /**
   * Setzt die aktuelle Phase und feuert ein 'phase'-Event.
   * @param {AppPhase} phase
   */
  ready(phase) {
    this.#phase = phase;
    this.dispatchEvent(new CustomEvent('phase', { detail: { phase } }));
  }

  /**
   * Gibt ein Promise zurück, das auflöst sobald die Zielphase erreicht ist.
   * Löst sofort auf wenn die Phase bereits überschritten wurde.
   *
   * @param {Exclude<AppPhase, 'idle'>} phase
   * @returns {Promise<void>}
   */
  waitFor(phase) {
    const current = this.#phaseOrder.indexOf(this.#phase);
    const target  = this.#phaseOrder.indexOf(phase);
    if (current >= target) return Promise.resolve();

    return new Promise(resolve => {
      const handler = (e) => {
        if (this.#phaseOrder.indexOf(e.detail.phase) >= target) {
          this.removeEventListener('phase', handler);
          resolve();
        }
      };
      this.addEventListener('phase', handler);
    });
  }
}

export const appContext = new AppContext();

/**
 * Text aus lang.json in der gewählten Sprache; '' solange (oder falls) es ihn nicht gibt. Ersatztexte im Code gibt es nicht
 * (Wächter tests/texts-only-lang.test.js). Daten wie Länder- oder Werkstattnamen: `tr(…) || wert`.
 */
export function tr(/** @type {string} */ path) {
  const text = appContext.i18n?.t(path);
  return text && text !== path ? text : '';
}
