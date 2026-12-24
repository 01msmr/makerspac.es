// @ts-check
// map.js — Einstieg: stellt die Dienste bereit, lädt Karte, Daten und Texte parallel und startet danach die Oberfläche (main.js).
// Die Karte selbst: map-view.js (anlegen), map-tiles.js (Kacheln), map-clusters.js (Bündel), map-gestures.js (Klick/Tippen), map-buttons.js (Knöpfe)

/** @typedef {import('./shared/types.js').MakerSpace} MakerSpace */

import { appContext } from './shared/app-context.js';
import { bookmarkManager } from './data/bookmark-manager.js';
import AppConfig from './shared/config.js';
import { fetchEarly } from './data/data-preload.js';
import { dataStore } from './settings/data-store.js';
import { consent } from './settings/datasync.js';
import { errorMonitor } from './shared/error-monitor.js';
import { I18n } from './shared/i18n.js';
import { initApp } from './main.js';
import { initMapButtons } from './map/map-buttons.js';
import { initClusters, isClusteringEnabled, toggleClustering } from './map/map-clusters.js';
import { initGestures } from './map/map-gestures.js';
import { initTiles, updateMapTiles } from './map/map-tiles.js';
import { createMap } from './map/map-view.js';
import { createMarkerForLocation, getAllMarkers, initMarkerManager, updateMarkerIconForLocation, zfill } from './map/marker-manager.js';
import { markerStateManager } from './map/marker-state.js';
import { initOverlayTrigger, openEditFromUrl, preloadStyles } from './overlay/overlay-loader.js';
import { RoutingManager } from './shared/routing.js';
import { StaticSpaceAPI } from './data/spaceapi-static.js';
import { loadMaplibreIfNeeded } from './map/tile-loader.js';
import { zoomManager } from './map/zoom-manager.js';

const MARKERS_PER_FRAME = 50;

errorMonitor.init();

// ── Dienste (Phase „services“) ────────────────────────────────────────────
// Die window-Namen daneben sind Altbestand für Module, die noch nicht über Importe/appContext gehen.
const i18n = new I18n();
window.i18n = appContext.i18n = i18n;
window.AppConfig = appContext.config = AppConfig;
window.consent = appContext.consent = consent;
window.dataStore = window.languageSwitcher = appContext.dataStore = dataStore;
window.zoomManager = appContext.zoomManager = zoomManager;
appContext.bookmarks = bookmarkManager;
window.markerStateManager = appContext.markerStateManager = markerStateManager;
window.locationById = appContext.locationById = new Map();
window.markerById = appContext.markerById = new Map();
window.mapUtils = appContext.mapUtils = { toggleClustering, isClusteringEnabled };   // Marker-Funktionen ergänzt initMarkerManager()
window.updateMapTiles = updateMapTiles;
window.json = [];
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
  window.map = appContext.map = map;
  initTiles(map);
  appContext.ready('map');
  initMarkerManager({ map, icons: window.MapIcons.icons });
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
    window.json = appContext.locations = spaces;

    const spaceAPI = new StaticSpaceAPI();
    window.spaceAPI = appContext.spaceAPI = spaceAPI;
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

    initApp({ map, json: window.json, allMarkers: getAllMarkers(), zfill });
    window.routingManager = new RoutingManager(appContext.searchFilter, appContext.searchHeader, appContext.locations);
    initGestures(map);
    initMapButtons(map);
    loadExtrasWhenIdle();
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

  whenIdle(() => preloadStyles(), 3000);   // Einstellungen, Dialoge, „+“-Fenster

  // Begrüßung: Favoriten mit Termin in ≤ 3 Std. als Karten + Glocke
  whenIdle(async () => {
    const { initGreeting } = await import('./extras/favorite-greeting.js');
    initGreeting(appContext);
  }, 3000);
}

init();
