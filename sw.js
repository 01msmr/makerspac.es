// Service Worker – makerspac.es
// Strategie:
//   Cache-First  → Libs, Fonts, Icons, CSS (statische Assets)
//   Daten-JSON   → sofort aus dem Cache, im Hintergrund nachladen; haben sie sich geändert, zeigt die Seite „Veraltet“ (ADR-020)
//   Network-First → HTML (immer aktuelle Version)

// Strategie-Update: status.json → Network-First (immer aktuell); Rest s.o.
const VERSION = 'v427'; // Deploy-Bot erhöht sie bei JEDEM Deploy mit geänderten App-Dateien → neues sw.js → Geräte installieren neu + „Veraltet“-Hinweis
const TILES_VERSION = 'v1'; // Kartenkacheln unabhängig von VERSION: ein Deploy löscht sie NICHT (nur bei geänderter Kachel-Strategie von Hand erhöhen)
const CACHE_STATIC = `ms-static-${VERSION}`;
const CACHE_DATA = `ms-data-${VERSION}`;
const CACHE_TILES = `ms-tiles-${TILES_VERSION}`;
const TILES_MAX = 300;   // grob 40–100 MB (eine Kachel hat 130–800 KB); ohne Grenze wuchs der Cache mit jedem Ausschnitt, und bei vollem Speicher verwirft der Browser alles der Seite
const TILE_PATH = /\/\d+\/\d+\/\d+\.(pbf|png)$/;   // …/z/x/y — nicht die Schriften (…/0-255.pbf)
let newTiles = 0;

const STATIC_ASSETS = [
  // HTML
  '/',
  '/index.html',
  // App CSS
  '/css/tokens-UC4QNR5M.css',
  '/css/main-layout-V3XGLYEN.css',
  '/css/colors-dark-RHYVVG5F.css',
  '/css/main-components-LDPDFTFR.css',
  '/css/popup-6Y6GQLU4.css',
  '/css/greeting-GCDLOQ7U.css',
  '/css/settings-W2G65AJ7.css',
  '/css/overlay-4VTJML5R.css',
  '/css/space-form-view-TN7AMHY4.css',
  '/css/changes-panel-J7BQGPWS.css',
  '/css/main-responsive-BFR736D7.css',
  '/css/listing-core-NWUHVFS2.css',
  '/css/search-XS6BKW7Y.css',
  '/css/result-list-IJLGHUDZ.css',
  '/css/category-bar-3SWATPRP.css',
  '/css/mobile-filter-PT3VH4W6.css',
  '/css/nearby-OVUDE2JS.css',
  '/css/nearest-mode-U2KKNT3P.css',
  '/css/place-picker-EQ3J43R3.css',
  '/css/close-button-Y2GDAPDU.css',
  '/css/search-pills-EH3XCJF7.css',
  // Libs CSS
  '/libs/leaflet/leaflet.css',
  '/libs/leaflet-markercluster/MarkerCluster.css',
  '/libs/leaflet-markercluster/MarkerCluster.Default.css',
  // maplibre-gl.css: lazy-loaded in tile-loader.js (vector mode only)
  // → not precached here; SW caches it on first fetch via cacheFirst fallback
  '/libs/microtip.css',
  '/libs/flag-icons/css/flag-icons.min.css',
  '/libs/fontawesome/css/subset.min.css',
  // Libs JS
  '/libs/leaflet/leaflet.js',
  '/libs/leaflet-markercluster/leaflet.markercluster.js',
  // maplibre-gl.js + leaflet-maplibre-gl.js: lazy-loaded in map.js (vector mode only)
  // → not precached here; SW caches them on first fetch via cacheFirst fallback
  '/libs/qrcode.min.js',
  // App JS
  '/js/smooth-zoom-D7GJLNYL.js',
  '/js/popup-scale-Y7NZWJWO.js',
  '/js/favorite-greeting-K4KTK4CW.js',
  '/js/pill-motion-KLJUNTDW.js',
  '/js/place-picker-OQSJROEM.js',
  '/js/nearest-mode-N2KJ5BCR.js',
  '/js/nearby-header-47CFS3FG.js',
  '/js/chunk-MEX2TPFG.js',
  '/js/offer-chip-PQYFQQ2S.js',
  '/js/popup-morph-NVJWUBEO.js',
  '/js/region-layer-3DZQBZKK.js',
  '/js/demo-mode-SZUS4XP5.js',
  '/js/map-2KHSE3OH.js',
  '/js/map/tile-loader-S5UPQJFU.js',
  '/js/chunk-YRL2P3AG.js',
  '/js/extras/update-notice-JX3T76IG.js',
  '/js/embed-overlay-OEFU2QSO.js',
  '/js/chunk-S5NBMGUI.js',
  '/js/push-notify-KWXFOWOZ.js',
  '/js/settings-menu-LP6GEVTD.js',
  '/js/chunk-F65QWLKJ.js',
  '/js/chunk-YBX7HN32.js',
  '/js/chunk-LGYCSCDF.js',
  '/js/error-overlay-FWAWSBYG.js',
  '/js/list-rewind-62PQCOBZ.js',
  '/js/chunk-WJDCIRZV.js',
  '/js/chunk-YH2ALMYA.js',
  '/js/chunk-2J2OB4GX.js',
  '/css/regions-XENEZR4U.css',
  '/css/error-overlay-HRRM74EN.css',
  '/js/embed-loader.js',
  // Fonts
  '/fonts/Roboto-SemiBold.woff2',
  '/fonts/Roboto-Regular.woff2',
  // FA Fonts
  '/libs/fontawesome/webfonts/fa-solid-900.woff2?v=47329019',
  '/libs/fontawesome/webfonts/fa-regular-400.woff2',
  '/libs/fontawesome/webfonts/fa-brands-400.woff2',
];

const DATA_URLS = [
  '/loc-enrichment.json',
  '/locations.json',
  '/status.json',
  '/data/spaces-all.json',
  '/data/changes.json',
];

// ─── Install: alle statischen Assets precachen ────────────────────────────────
// Einzelne Requests mit Catch statt cache.addAll() — ein 404 bricht nicht alles ab.
// cache: 'reload' umgeht den HTTP-Cache: JS/CSS haben dort 48 h max-age (.htaccess); mit cache.add() holte ein neuer Service Worker
// sonst die ALTEN Dateien aus dem Browser-Cache in seinen frischen Cache → Änderungen blieben nach einem Deploy unsichtbar.
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_STATIC)
      .then(cache => Promise.all(
        STATIC_ASSETS.map(url =>
          fetch(new Request(url, { cache: 'reload' }))
            .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return cache.put(url, res); })
            .catch(() => console.warn(`SW: Precache miss – ${url}`))
        )
      ))
      // Spaces gleich mit ablegen: schon der zweite Besuch startet dann auch offline oder bei sehr langsamem Netz
      .then(() => caches.open(CACHE_DATA))
      .then(cache => fetch(new Request('/data/spaces-all.json', { cache: 'reload' })).then(res => { if (res.ok) return cache.put('/data/spaces-all.json', res); }))
      .catch(() => console.warn('SW: Precache miss – Daten'))
      .then(() => self.skipWaiting())
  );
});

// ─── Activate: alte Cache-Versionen löschen, bis auf den App-Cache direkt davor ─
// Beim ersten Aufruf nach einem Update läuft noch die alte Seite (HTML kommt sofort aus dem Cache). Sie lädt später nach („+“-Fenster, Einstellungen …),
// und ihre gebauten Dateien (Name mit Prüfsumme, ADR-016) gibt es auf dem Server nicht mehr → cacheFirst() nimmt sie aus der Vorversion.
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      const version = k => Number(k.split('-v').pop());
      const previous = keys.filter(k => k.startsWith('ms-static-') && k !== CACHE_STATIC).sort((a, b) => version(b) - version(a))[0];
      const keep = [CACHE_STATIC, CACHE_DATA, CACHE_TILES, previous];
      return Promise.all(keys.filter(k => !keep.includes(k)).map(k => caches.delete(k)));
    })
    // Kein clients.claim() — iOS Safari/PWA würde sonst bei SW-Update in einen Reload-Loop geraten.
    // Neue Navigationen (Reload, neuer Tab) nutzen automatisch den neuen SW.
  );
});

// ─── Fetch: Strategie je nach URL ─────────────────────────────────────────────
self.addEventListener('fetch', event => {
  const { request } = event;
  // Nur GET behandeln: POST & Co. (z. B. push/subscribe.php) gehen unverändert ans Netz. Ohne diese Zeile lief jede POST-Antwort in
  // cacheFirst() in cache.put(POST) → TypeError → Netzwerkfehler, obwohl der Server geantwortet hatte (Meldungs-Schalter blieb auf „aus“).
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const path = url.pathname;

  // 1. Kartenserver (Vektor: openfreemap, Raster-Rückfall: OSM): Kacheln → Cache-First mit Obergrenze (ihre Adresse nennt den Stand, sie ändern
  //    sich nie). Alles andere (Stil, Kachelverzeichnis /planet, Schriften) → SWR: /planet nennt den neuen Kartenstand, Cache-First fror ihn ein.
  if (url.hostname.includes('tiles.openfreemap.org') || url.hostname === 'tile.openstreetmap.org') {
    event.respondWith(TILE_PATH.test(path) ? tileFirst(request) : staleWhileRevalidate(request, CACHE_TILES));
    return;
  }

  // Nur eigene Origin abfangen (außer Tiles)
  if (url.origin !== self.location.origin) return;

  // Admin-Review (/admin/) nie cachen — immer frisch vom Netz
  if (path.startsWith('/admin/')) return;
  // submit/issue.php: „ist Einsenden ohne Konto möglich?“ immer frisch beim Server
  if (path.startsWith('/submit/')) return;

  // Erzeugte Seiten (ADR-017): direkt vom Netz, der Browser fragt selbst nach — sonst sammelte der App-Cache Hunderte Seiten an
  if (/^\/(de|en)\//.test(path)) return;

  // Daten zuerst prüfen — VOR dem HTML-Test: Öffnet man eine Daten-URL direkt im Browser-Tab (Navigation, Accept: text/html),
  // darf sie nicht als HTML per SWR aus dem Cache kommen (zeigte den alten Stand).
  // status.json → Network-First: Live-Öffnungsstatus muss immer aktuell sein
  // (SWR würde erst den Cache zeigen); Cache nur als Offline-Fallback
  if (path.endsWith('/status.json')) {
    event.respondWith(networkFirst(request, CACHE_DATA));
    return;
  }

  // JSON-Daten → Cache zuerst, dahinter erneuern und bei Änderung melden (cacheThenReport, ADR-020).
  // DATA_URLS: exakte Pfad-Matches; zusätzlich die Sprachdateien /data/lang.<L>[.<bundle>].json per Regex
  if (DATA_URLS.some(u => path.endsWith(u)) || /^\/data\/lang(?:\.[a-z]+){1,2}\.json$/.test(path)) {
    event.respondWith(cacheThenReport(event, CACHE_DATA));
    return;
  }

  // HTML → Stale-While-Revalidate: Start sofort aus dem Cache (kein Warten auf langsames Netz).
  // Passt zu JS/CSS (cache-first, pro SW-VERSION neu vorgecacht) → HTML und Assets bleiben konsistent.
  if (request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(staleWhileRevalidate(request, CACHE_STATIC));
    return;
  }

  // Alles andere (JS, CSS, Fonts, Bilder) → Cache-First
  event.respondWith(cacheFirst(request, CACHE_STATIC));
});

// ─── Strategien ───────────────────────────────────────────────────────────────

/** Cache der aktuellen Version → Netz → Vorversion (nur wenn der Server die Datei nicht mehr hat oder offline; siehe activate) */
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request).catch(() => null);
  if (response?.ok) {
    cache.put(request, response.clone());
    return response;
  }
  return await caches.match(request) ?? response ?? Response.error();
}

async function tileFirst(request) {
  const cache = await caches.open(CACHE_TILES);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await cacheFirst(request, CACHE_TILES);
  if (newTiles++ % 50 === 0) trimTiles(cache).catch(() => {});   // nicht je Kachel: keys() liest alle Einträge
  return response;
}

/** Die ältesten Kacheln über der Grenze löschen (keys() liefert in Ablage-Reihenfolge) */
async function trimTiles(cache) {
  const tiles = (await cache.keys()).filter(r => TILE_PATH.test(new URL(r.url).pathname));
  await Promise.all(tiles.slice(0, Math.max(0, tiles.length - TILES_MAX)).map(r => cache.delete(r)));
}

async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return caches.match(request);
  }
}

/** Fenster, die aus dem Cache Daten bekamen, die inzwischen überholt sind */
const outdated = new Set();
const DATA_CHANGED = { type: 'data-changed' };

/**
 * Daten: die Kopie sofort, dahinter beim Server nachfragen (cache: 'no-cache' umgeht auch den HTTP-Cache, ETag/304 hält es billig).
 * Weicht die Antwort ab, erfährt es das Fenster (update-notice.js). Ohne Kopie wartet es aufs Netz.
 */
async function cacheThenReport(event, cacheName) {
  const { request } = event;
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const before = cached?.clone();   // jetzt: die Seite liest `cached` selbst leer
  const fresh = fetch(request, { cache: 'no-cache' }).then(async response => {
    if (!response.ok) return response;
    const copy = response.clone();
    const changed = before && await before.text() !== await response.clone().text();
    await cache.put(request, copy);
    if (changed) {
      outdated.add(event.clientId);
      (await self.clients.get(event.clientId))?.postMessage(DATA_CHANGED);
    }
    return response;
  });
  // Noch keine Kopie genau dieser Adresse: aufs Netz warten; offline hilft bei Sprachdateien notfalls die vorige Fassung (?v=…, data-preload.js withTexts)
  if (!cached) return fresh.catch(async () => await cache.match(request, { ignoreSearch: true }) ?? Response.error());
  event.waitUntil(fresh.catch(() => {}));
  return cached;
}

// Die Seite lädt update-notice.js erst nach den Daten und fragt deshalb nach, ob ihr etwas entgangen ist
self.addEventListener('message', event => {
  const source = /** @type {any} */ (event.source);   // hier immer ein Fenster (mit id)
  if (event.data?.type === 'data-changed?' && source && outdated.has(source.id)) source.postMessage(DATA_CHANGED);
});

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const fetchPromise = fetch(request).then(response => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => null);

  return cached ?? await fetchPromise;
}

// ─── Web Push: Favoriten, die bald öffnen (Versand: push/send.php; Payload { title, body, tag, url }) ─────────
self.addEventListener('push', event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(d.title || 'makerspac.es', {
    body: d.body || '',
    tag: d.tag,                                   // gleicher Space = ersetzt statt zu stapeln
    icon: '/icons/android-chrome-192x192.png',
    badge: '/icons/favicon-32x32.png',
    data: { url: d.url || '/' },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  // Nur eigene Adressen öffnen (Payload kommt zwar von uns, aber nie blind navigieren)
  const target = new URL(event.notification.data?.url || '/', self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin + '/';
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => c.url.startsWith(self.location.origin));
    if (open) { open.navigate(url).catch(() => {}); return open.focus(); }
    return self.clients.openWindow(url);
  }));
});
