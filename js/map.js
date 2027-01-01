// @ts-check
// map.js — Einstieg: stellt die Dienste bereit, lädt Karte, Daten und Texte parallel und startet danach die Oberfläche (main.js).
// Die Karte selbst: map-view.js (anlegen), map-tiles.js (Kacheln), map-clusters.js (Bündel), map-gestures.js (Klick/Tippen), map-buttons.js (Knöpfe)

/** @typedef {import('./shared/types.js').MakerSpace} MakerSpace */

import { tailPath } from './map/connection-line.js';
import { statusColorVar } from './shared/colours.js';
import { COUNTRY } from './shared/place.js';
import { isTouch, DOUBLE_TAP_MS, TAIL_WIDTH } from './shared/layout-mode.js';
import { appContext } from './shared/app-context.js';
import { bookmarkManager } from './data/bookmark-manager.js';
import AppConfig from './shared/config.js';
import { fetchEarly } from './data/data-preload.js';
import { dataStore } from './settings/data-store.js';
import { consent, regions } from './settings/datasync.js';
import { initKeyboard } from './shared/keyboard.js';
import { errorMonitor } from './shared/error-monitor.js';
import { I18n } from './shared/i18n.js';
import { initApp, initializeLeafletIcons } from './main.js';
import { initMapButtons, stepBack, recordStep } from './map/map-buttons.js';
import { initClusters, openGroup, isClusteringEnabled, rebuildClusters, revealPin, setClusterHits, toggleClustering, groupJustOpened } from './map/map-clusters.js';
import { initGestures } from './map/map-gestures.js';
import { initTiles } from './map/map-tiles.js';
import { createMap } from './map/map-view.js';
import { createMarkerForLocation, getAllMarkers, initMarkerManager, updateMarkerIconForLocation, zfill } from './map/marker-manager.js';
import { markerStateManager } from './map/marker-state.js';
import { initOverlayTrigger, openEditFromUrl, ensureCss, preloadStyles } from './overlay/overlay-loader.js';
import { RoutingManager } from './shared/routing.js';
import { StaticSpaceAPI } from './data/spaceapi-static.js';
import { loadMaplibreIfNeeded } from './map/tile-loader.js';
import { zoomManager } from './map/zoom-manager.js';

const MARKERS_PER_FRAME = 50;

errorMonitor.init();
initKeyboard();

// ── Dienste (Phase „services“) ────────────────────────────────────────────
window.app = appContext;   // einzige globale Variable: für die Konsole, die Browser-Tests und das Inline-Skript an der Lupe (index.html)
const i18n = new I18n();
appContext.i18n = i18n;
appContext.config = AppConfig;
appContext.consent = consent;
appContext.dataStore = dataStore;
appContext.zoomManager = zoomManager;
appContext.bookmarks = bookmarkManager;
appContext.markerStateManager = markerStateManager;
appContext.mapUtils = { recordStep, groupJustOpened, toggleClustering, isClusteringEnabled, setClusterHits, rebuildClusters, revealPin, stepBack };   // Marker-Funktionen ergänzt initMarkerManager()
appContext.ready('services');

initOverlayTrigger();
appContext.waitFor('app').then(openEditFromUrl);   // /?edit=ID aus dem Admin (Eintrag bearbeiten)

// Strg/⌘+F und F3: eigene Suche statt der des Browsers
window.addEventListener('keydown', e => {
  if (e.code !== 'F3' && !((e.ctrlKey || e.metaKey) && e.code === 'KeyF')) return;
  e.preventDefault();
  const search = /** @type {HTMLInputElement} */ (document.querySelector('#search-bar'));
  search.focus();
  search.select();
});

// ── Karte (Phase „map“) ───────────────────────────────────────────────────

function startMap() {
  const map = createMap();
  appContext.map = map;
  initTiles(map);
  appContext.ready('map');
  initMarkerManager({ map, icons: initializeLeafletIcons() });
  initClusters(map);
  return map;
}

// ── Daten (Phase „data“) ──────────────────────────────────────────────────

async function loadData() {
  try {
    // EIN vollständiger Datensatz (≈ 23 KB gzip): das Inline-Skript in index.html startet den Fetch beim Parsen (fetchEarly).
    // Nichts wird nachgereicht — Liste, Popups und Filter sind von Anfang an vollständig, nichts springt (ADR-005, Nachtrag 2026-12).
    const response = await fetchEarly('./data/spaces-all.json');
    if (!response.ok) throw new Error(`HTTP ${response.status} — data/spaces-all.json fehlt. 'npm run generate' ausführen.`);
    /** @type {MakerSpace[]} */
    const spaces = await response.json();
    appContext.locations = spaces;

    const spaceAPI = new StaticSpaceAPI();
    appContext.spaceAPI = spaceAPI;
    spaceAPI.onStatusUpdate((/** @type {MakerSpace[]} */ updated) => updated.forEach(updateMarkerIconForLocation));

    indexById(spaces);
    await createMarkers(spaces);   // „data“ erst, wenn alle Pins angelegt sind
    appContext.ready('data');
    spaceAPI.enrichLocationData(spaces).then(() => appContext.searchFilter?.refreshStyleStats?.());
  } catch (error) {
    console.error('Error fetching or parsing location data:', error);
    alert('Failed to load location pins.');
  }
}

/** Doppelte IDs: der erste Eintrag gilt (npm run validate meldet sie vorher) @param {MakerSpace[]} spaces */
function indexById(spaces) {
  for (const space of spaces) {
    if (typeof space.ID !== 'number') console.error(`❌ "${space.name}" hat ungültige ID: ${space.ID}`);
    else if (!appContext.locationById.has(space.ID)) appContext.locationById.set(space.ID, space);
  }
}

/** In Portionen je Bild, damit die Seite bedienbar bleibt @param {MakerSpace[]} spaces */
async function createMarkers(spaces) {
  const placed = spaces.filter(({ loc }) => typeof loc?.lat === 'number' && typeof loc.long === 'number');
  for (let i = 0; i < placed.length; i += MARKERS_PER_FRAME) {
    if (i > 0) await new Promise(requestAnimationFrame);
    placed.slice(i, i + MARKERS_PER_FRAME).forEach(createMarkerForLocation);
  }
}

// ── Start ─────────────────────────────────────────────────────────────────

const init = async () => {
  try {
    const i18nLoaded = i18n.load();   // nur die gewählte Sprache; die Karte wartet nicht darauf
    const map = startMap();
    await Promise.all([i18nLoaded, loadData()]);
    // Nicht-blockierendes CSS (index.html) muss angewendet sein, bevor UI-Module Layout messen (Auto-Zoom-Rects)
    await window.__cssReady;

    initApp({ map, json: appContext.locations, allMarkers: getAllMarkers(), zfill });
    new RoutingManager(appContext.searchFilter, appContext.searchHeader, appContext.locations);
    initGestures(map, appContext.clusterGroup);
    initMapButtons(map);
    loadExtrasWhenIdle();
    appContext.waitFor('app').then(() => import('./map/region-layer.js')).then(({ initRegions }) => initRegions(appContext, {
      countries: COUNTRY, openGroup, recordStep, touch: isTouch(), delay: DOUBLE_TAP_MS, enabled: () => window === window.top && regions.on(),   // nicht auf der eingefrorenen Hintergrund-Karte (iFrame)
      toggle: () => regions.set(!regions.on()), css: ensureCss('css/regions.css'), tail: { path: (h, w) => tailPath(0, 0, h, w), width: TAIL_WIDTH },
    })).catch(error => console.warn('Regionen:', error));
  } catch (error) {
    console.error('⛔ A critical error occurred during app initialization:', error);
    loadMaplibreIfNeeded().catch(() => {}); // ohne Pins kommt das Gate nie → Kacheln trotzdem laden
    alert('The application could not be started. Please check the developer console. — [F12]');
  }
};

/** Nicht im kritischen Pfad bis zum ersten Pin: erst nach dem Start, in Leerlaufzeit */
function loadExtrasWhenIdle() {
  /** @param {() => unknown} load @param {number} [timeout] spätestens dann (ms) */
  const whenIdle = (load, timeout) => appContext.waitFor('app')
    .then(() => new Promise(resolve => (window.requestIdleCallback
      ? window.requestIdleCallback(resolve, timeout ? { timeout } : undefined)
      : setTimeout(resolve, timeout ? 1500 : 0))))
    .then(load)
    .catch(error => console.warn('Nachladen:', error));

  // Demo-Modus für Messen/Kiosk
  whenIdle(async () => {
    const { DemoMode, OpenDemoMode, TodayDemoMode } = await import('./extras/demo-mode.js');
    const demoMode = new DemoMode(appContext);
    new OpenDemoMode(appContext);
    new TodayDemoMode(appContext)._handoffTo = demoMode;   // nach der Tagesrunde weiter mit der Städtetour
  });

  // Mausrad und Trackpad zoomen stufenlos
  whenIdle(async () => (await import('./map/smooth-zoom.js')).initSmoothZoom(appContext), 1500);

  // Popups wachsen aus der Pfeilspitze und schrumpfen dorthin zurück
  whenIdle(async () => (await import('./map/popup-scale.js')).initPopupScale(appContext.map), 1500);

  whenIdle(() => preloadStyles(), 3000);   // Einstellungen, Dialoge, „+“-Fenster

  // Begrüßung: Favoriten mit Termin in ≤ 3 Std. als Karte, geschlossen als kleiner Kreis
  whenIdle(async () => {
    const { initGreeting } = await import('./extras/favorite-greeting.js');
    initGreeting(appContext, statusColorVar);
  }, 3000);
}

init();
