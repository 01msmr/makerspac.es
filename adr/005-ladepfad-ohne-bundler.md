# ADR-005: Ladepfad ohne Bundler — modulepreload, früher Start, entkoppelte Karte

**Status:** Akzeptiert
**Datum:** 2026-10-28

---

## Kontext

ADR-002 verbietet Bundler/Build-Step. Folge: `map.js` zieht ~28 ES-Module über drei Import-Ebenen —
der Browser entdeckt jede Ebene erst, wenn die vorige geladen und geparst ist (Wasserfall, auf dem Handy
≈ 1 Round-Trip pro Ebene). Zusätzlich blockierte `init()` den Kartenstart auf den Download von MapLibre
(763 KB), obwohl Marker, Liste und Suche ihn nicht brauchen. Messung im Waterfall: Daten-Fetch erst nach
~126 ms (localhost), Style-JSON nach ~165 ms, Tiles nach ~600 ms.

## Entscheidung

Der Ladepfad wird **ohne Build-Step** optimiert (ADR-002 bleibt gültig):

1. **`<link rel="modulepreload">`** in `index.html` für den kompletten Import-Graph von `map.js`
   (flacht den Wasserfall ab). Die Liste wird von Hand gepflegt und entspricht `sw.js` `STATIC_ASSETS`.
2. **Früher klassischer Inline-Script mit `import()`** (läuft sofort beim Parsen; ein Module-Script wäre deferred und startete erst nach CSS: gemessen ~5,7 s statt ~2,4 s bei Slow-4G) importiert nur dependency-freie Leaf-Module:
   `data-preload.js` (Länder-Erkennung, Preload von `markers.json`/`spaces-{cc}.json`/`lang.json`) und
   `tile-loader.js` (`loadMaplibreIfNeeded()`, idempotent, preloadet zusätzlich das Style-JSON).
3. **Karte entkoppelt von MapLibre:** `createMap()` (map-view.js) läuft sofort; `updateMapTiles()` (map-tiles.js) hängt den Vector-Layer an,
   sobald das Plugin geladen ist (Fehler → Raster-Fallback). Marker, Liste, Suche warten nicht darauf.
4. **Statisches Loading-Skeleton** in `index.html` samt Inline-Script zum Entfernen (Markup und Dismissal
   in derselben Datei → versionsgleich, auch wenn der Service Worker noch ein älteres `map.js` liefert).
5. **Service Worker** wird erst nach `window.load` registriert (Precache konkurriert nicht mit dem Erstladen).
6. **Suchleiste sofort nutzbar:** Desktop-Fokus per Inline-Script; `SearchHeader.init()` übernimmt vor Init
   getippten Text als normale Suche.

## Begründung

- Wirkt am Engpass (Round-Trips, serielle Abhängigkeit) statt an Dateigrößen; keine Toolchain.
- Leaf-Module als Einstieg → kein Zirkelrisiko, früh ausführbar, einzeln testbar (`tests/data-preload.test.js`,
  `tests/tile-loader.test.js`).

## Verworfene Alternativen

| Alternative | Abgelehnt weil |
|------------|---------------|
| Bundler (esbuild/Vite) | widerspricht ADR-002; Build-Schritt in CI |
| Raster-Tiles zuerst, Vector später | doppelte Tile-Requests, Flackern beim Wechsel |
| `lang.json` pro Sprache splitten | ~11 KB gzip Ersparnis (~50–100 ms auf 4G), aber async Sprachwechsel + Generator nötig |

## Konsequenzen

- **Neue/entfernte Imports in `map.js`-Graph → `modulepreload`-Liste in `index.html` und `sw.js` mitpflegen.**
- `loadMaplibreIfNeeded()` muss idempotent bleiben (wird aus `index.html` und `map.js` aufgerufen).
- Alles, was die Karte braucht, muss mit „noch kein Basis-Layer" funktionieren (Leaflet ohne Layer, `maxZoom` explizit).
- Bei `sw.js`-Änderungen/JS-CSS-Änderungen `VERSION` bumpen (JS/CSS sind cache-first).

---
*Unveränderlich. Neue Entscheidung → neues ADR.*

## Nachtrag 2026-10: selten gebrauchte Module per `import()`
Statt Dateien zu bündeln (Build-Schritt, siehe oben) werden Module, die nur auf Nutzeraktion oder in Sonderfällen
gebraucht werden, erst bei Bedarf geladen: das „+“-Overlay (`embed-overlay.js` + `add-space-form.js`, ≈ 70 KB roh) über
`overlay-loader.js` und `demo-mode.js` (≈ 26 KB) nach dem Start in Leerlaufzeit. Zusammen ≈ 95 KB (≈ 25 KB gzip) weniger im
kritischen Pfad. Sie bleiben im Service-Worker-Precache und fehlen in `modulepreload`.

## Nachtrag 2026-10: Karten-Kacheln — Pins zuerst, Kacheln danach
Gemessen im gedrosselten Test (200 KB/s, 150 ms, CPU 4×; lokaler Server unkomprimiert, absolute Zeiten daher zu hoch):
Erste Vektor-Kachel sichtbar nach ≈ 12,8 s statt ≈ 26 s. Maßnahmen (alle in `tile-loader.js` / `map.js`, ohne Build-Schritt):
1. **Pins zuerst:** MapLibre + Stil laden erst nach dem ersten `filterResultsChanged` (`loadMaplibreAfterPins`), damit Daten und
   Marker die Bandbreite zuerst bekommen.
2. **Relief begrenzen (`trimStyle`):** der OpenFreeMap-Stil legt ein Natural-Earth-PNG-Relief (je 130–190 KB) unter die Karte, im
   Start-Ausschnitt ≈ 15 Kacheln ≈ 2 MB bei 10 % Deckkraft → nur noch bei MapLibre-Zoom < 4 (**MapLibre-Zoom = Leaflet-Zoom − 1**).
3. **Beschriftungen nachreichen (`splitSymbolLayers`):** die 25 Symbol-Layer fehlen im ersten Stil (spart ≈ 1,2 MB Glyphen-PBFs) und
   werden nach dem ersten `idle` per `addLayer` ergänzt.
4. **Optik:** `#map` zeigt `--map-placeholder` (Hintergrundfarbe des Stils, Dark: gefiltert).
Bewusst verworfen (kein messbarer Gewinn bzw. Fehlerquelle): Service-Worker-Registrierung erst nach den Kacheln (`maptilesready`) und
ein Einblenden der GL-Ebene (`.tiles-ready` — blieb die Karte unsichtbar, wenn das Ereignis nie kam).
Die Vektor-Kacheln selbst (Drittanbieter, bereits komprimiert) lassen sich clientseitig nicht verkleinern.

## Nachtrag 2026-11: Startpfad auf dem langsamen Phone (Messung → Maßnahmen)
Gemessen (Chromium, CPU 4×/6×, 1,6 bzw. 0,8 Mbit/s, 150/300 ms, HTTP/2, gzip, kalter Cache, Median aus 3, A/B gegen den Stand davor):
erster gezeichneter Pin ≈ 3,2 → 2,9 s (4G langsam) bzw. 5,9 → 5,1 s (schwach), Desktop 0,55 → 0,49 s. Ursachen und Maßnahmen:
1. **Liste nach dem Paint der Pins:** `SearchHeader.handleFilterResults` baut beim START die Dropdown-Liste erst nach dem nächsten Paint (rAF → Timeout 0; Folgeaufrufe
   ersetzen nur die wartende Funktion, Auto-Zoom läuft danach, weil der ZoomManager die Dropdown-Fläche braucht). Vorher lief sie im selben Task wie das Setzen der Marker.
2. **Startdaten bei t≈0:** ein synchrones Inline-Skript ganz oben im `<head>` startet `fetch(…, {priority: 'high'})` für Daten und Sprachdatei (vorher dynamische
   `<link rel=preload>`, ≈ 1,3 s später und niedrig priorisiert). Übernahme per `fetchEarly()` (`data-preload.js`).
3. **Weniger Bytes vor dem ersten Pin:** `Roboto-SemiBold.woff2` (55 KB) ohne Preload (`font-display: swap`), `qrcode.min.js` erst bei Bedarf (`loadQrCode`),
   Leaflet + MarkerCluster mit `fetchpriority="high"` (defer-Skripte laden sonst mit niedriger Priorität hinter ~40 Modulen).
4. **Service Worker später:** Registrierung nach `load` UND nach dem ersten `filterResultsChanged` (im Leerlauf, Rückfall 12 s) statt bei `load`. Der Einzeleffekt ist
   nicht messbar abgegrenzt; die Verwerfung des früheren Versuchs („nach den Kacheln“, siehe oben) betraf einen späteren Zeitpunkt.
5. **Sprachdateien:** `data/lang.<L>.json` statt `lang.json` mit allen 7 Sprachen (≈ 3 KB statt 15 KB gzip), erzeugt von `tools/split-lang.js`, nicht eingecheckt.
Übrig bleibt als größter Posten die Bandbreite (≈ 300 KB komprimiert vor dem Pin: Leaflet, ~40 Module): nächster Schritt wäre, UI-Module (Nearby, Suche, Mobile-Filter)
nach dem ersten Pin nachzuladen.

## Nachtrag 2026-11: Kachel-Modus bei langsamer Verbindung
`detectTileMode()` (`tile-loader.js`) liefert zusätzlich **Raster**, wenn der Browser Datensparmodus (`saveData`) oder eine Mobilfunk-Klasse ≤ 3g meldet
(`isSlowConnection`, Network Information API — nur Chromium/Android; Safari/iOS liefert sie nicht, dort ändert sich nichts). Das Vektor-Paket (MapLibre ≈ 200 KB gzip,
Worker ≈ 350 KB, Stil, Glyphen) entfällt dann; die Raster-Ebene steht im Test (CPU 4×, 1,6 Mbit/s) ≈ 1,8 s nach dem Start im DOM, die GL-Ebene erst ≈ 3,6 s. `?tiles=raster|vector`
erzwingt einen Modus (Test/Fehlersuche). Gemessen werden konnte nur das Erscheinen der Ebenen, nicht die Kachelbilder (Kachelserver sind im Testnetz gesperrt).

## Nachtrag 2026-11: CSS aufgeteilt
`main-components.css` (70 KB) war der größte Posten der nicht-blockierenden Stylesheets. Aufgeteilt: Kern (≈ 32 KB: Popup, Cluster, Lesezeichen, Toasts, Begrüßung),
`settings.css` (≈ 13 KB: Einstellungen, „Mehr“, Sync-/QR-Dialoge) und `overlay.css` (≈ 19 KB: „+“-Overlay). Die beiden letzten lädt `overlay-loader.js ensureCss()` nach dem
ersten Pin im Leerlauf (und wartet vor dem Gebrauch darauf — kein ungestylter Aufblitzer: im Test mit künstlich 1,2 s langsamem `settings.css` erscheint das Menü erst gestylt);
das `<link>` steht vor `main-responsive.css`, die Kaskadenposition bleibt also wie vorher. Ungenutzte Consent-Regeln (≈ 8 KB, kein JS erzeugt `.consent-*`) entfernt.
Pixelvergleich vor/nachher (26 Zustände Desktop/Phone, hell/dunkel, Dialoge, Overlay-Reiter, Nearby, Popups + Embed): identisch.

## Nachtrag 2026-11: ein i18n-Mechanismus
Vorher gab es fünf Textquellen: `lang.json` und Tabellen im Code (`embed-overlay.js` ABOUT/EMBED ≈ 23 KB Text, `changes-panel.js`, `update-notice.js`, `favorite-greeting.js`,
`push-due.js`). Jetzt steht alles in `lang.json` (Blatt = `{ lang: Wert }`, Wert darf Liste/Objekt sein), `i18n.js` liefert `t()` und `get()`, `tools/split-lang.js`
erzeugt Kern-Dateien je Sprache und das Bundle `overlay` (lazy beim Öffnen des „+“-Overlays). Folge: `embed-overlay.js` 56 → 33 KB; das Overlay lädt nur den Text seiner Sprache
(≈ 3,5 KB) statt aller sieben. Der Push-Versand liest `lang.json` (Node) und nutzt dieselben Texte.

## Nachtrag 2026-12: Daten einstufig statt zweistufig
Bisher kam zuerst `markers.json` (Name, Ort, Position; bei Länder-Links `spaces-{cc}.json`) und 0,8 s (Phone: 3 s) nach dem Start `spaces-all.json` mit
PLZ, Straße, Terminen und Werkstätten. Folge: die Liste zeigte „undefined Flensburg“ und wurde nach dem Nachladen nicht neu gezeichnet (auf dem Phone fehlte die Stadt).
Jetzt lädt jeder Aufruf sofort die eine vollständige Datei. **Begründung (Messung:** Chromium, HTTP/2, gzip,
Median aus 3, alt → neu): Details 1,1 → 0,2 s (WLAN), 5,4 → 2,1 s (LTE 1,6 Mbit/s, CPU 4×), 7,7 → 4,2 s (0,8 Mbit/s, CPU 6×). **Preis:** erster Pin im WLAN gleich, bei LTE
≈ 0,1 s und bei 0,8 Mbit/s 0,2–0,3 s später (14 KB mehr vor dem Pin); bei Länder-Links ≤ 0,1 s. Entfallen: Länder-Splits, `splits-manifest.json`, Nachbarländer-Prefetch, `localStorage`-Kopien,
Ereignis `spacesEnriched`. Verworfen: `markers.json` um die Adresse erweitern (13 statt 23 KB gzip, aber weiter zwei Stufen). Alte, noch gecachte Seiten fallen von selbst
auf `spaces-all.json` zurück. **Neu prüfen**, wenn die Datei über ≈ 100 KB gzip wächst.
