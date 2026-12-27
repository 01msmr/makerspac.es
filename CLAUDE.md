# CLAUDE.md — makerspac.es
> Governed by **CLAUDE MASTER** (`../CLAUDE.md`). Rules here extend it; they do not override it.

## Pflichtlektüre vor Dateiänderungen

**Immer zuerst `docs/architektur.md` lesen**, bevor du:
- eine neue Datei erstellst
- eine bestehende Klasse oder Funktion umbenennst
- Abhängigkeiten zwischen Modulen änderst
- CSS-Variablen oder Breakpoints anpasst

## Pflicht nach strukturellen Änderungen

`docs/architektur.md` aktualisieren wenn:
- eine neue JS-Datei / Klasse / globale Variable hinzukommt
- eine Datei umbenannt oder gelöscht wird
- sich Abhängigkeiten zwischen Modulen ändern
- ein neuer CSS-Breakpoint oder eine neue CSS-Variable eingeführt wird
- sich der Lifecycle (AppContext-Phasen) ändert

ADR anlegen (`adr/NNN-titel.md`) wenn eine **grundlegende Designentscheidung** getroffen wird
(Framework-Wahl, Build-Step, Kommunikationsmuster, etc.).

---

## Kritische Muster — immer beachten

### Mobile/Desktop-Branching
```javascript
// Touch-Erkennung (Phone + Tablet) — IMMER über layout-mode.js (= 'ontouchstart' in window), nie window.innerWidth:
import { isTouch, isPhone, isMobileUI } from './layout-mode.js';
if (isTouch()) { ... }

// CSS-Breakpoint für Layout:
// Phone:  @media (max-width: 599px), (max-width: 767px) and (pointer: fine)   (Touch bis 599 px; schmales Desktop-Fenster bis 767 px) — SSOT layout-mode.js PHONE_QUERY

// Tablet:  @media (min-width: 600px) and (pointer: coarse)  — iPad im Hochformat mit offener Safari-Seitenleiste hat nur ~756 px (iPad mini 744 px), also UNTER 768 px!
// Mobile-UI (Tablet-Guard): window.matchMedia('(max-width: 1024px), (min-width: 600px) and (pointer: coarse)')
```
- Niemals `window.innerWidth <= 767` für Touch-Detection — Tablets (600–1024px, auch iPad Hochformat mit Seitenleiste) werden nicht erkannt
- Niemals Mobile-CSS außerhalb des Phone-Blocks (`@media (max-width: 599px), (max-width: 767px) and (pointer: fine)`) schreiben; Schwellen nie einzeln ändern (Wächter `tests/breakpoints.test.js`)

### Keine Sonderregeln für einzelne Browser
Nur Standard-CSS und Standard-APIs: keine `-webkit-`/`-moz-`-Vorsätze, keine Abfrage von `navigator.userAgent`, keine Umgehung für einen einzelnen Browser.
Kann ein Browser etwas nicht, fehlt dort die Verzierung, die Funktion bleibt. Ausnahme nur, wenn sonst eine Funktion ausfällt und es keinen Standardweg gibt: vorher den Nutzer fragen, Grund im Kommentar.

### Vorhandenes vor Eigenbau
Ein Schriftzeichen, ein vorhandenes Icon oder ein Standard-Baustein ist **immer** zu bevorzugen. Individuelle Anpassungen (selbst gezeichnete Formen,
Pixel-Nachschieben für ein einzelnes Element) zuerst **negativ** bewerten; führt kein Weg daran vorbei, vorher fragen.

### Einmal definieren, überall aufrufen (immer)
Kommt ein Baustein ein zweites Mal vor (Knopf, Symbol, Textform, Maß, Regel), gibt es genau **eine** Definition, und alle rufen sie auf; nie abschreiben
oder nachbauen. Beispiel Schließen-×: `closeButtonHtml()` (`shared/close-button.js`) + `.close-btn` (`css/close-button.css`); ein Fenster setzt nur Größe und Platz (Wächter `tests/close-button.test.js`).

### Farben — Single Source of Truth
`colours.js` definiert alle Status-/Marker-Farben: `STATUS_COLOURS` (offen, geschlossen, unbekannt, hover), Rest in `COLOURS`.
`applyCssColours()` setzt daraus die CSS-Vars passend zu Hell/Dunkel. **Zwei Rollen, nie mischen:**

| Wo steht die Farbe? | je Element | fest |
|---|---|---|
| Schrift, Symbol, Linie auf dem Grund der Seite | `--status-color` | `--space-open` / `-closed` / `-unknown` / `-hover` |
| Fläche mit weißer Schrift, oder Schrift auf Weiß | `--status-fill` | `--space-open-fill` usw. |

JS setzt nur `--status-color: var(--space-…)`; `--status-fill` folgt daraus (`main-components.css`). Nie dunkle Farben per `@media` nachbessern, sondern in `STATUS_COLOURS` (Wächter `tests/status-fill.test.js`).

**Hell und Dunkel immer gespiegelt behandeln:** jede Farbänderung in beiden machen, mit gleichem Abstand zum Grund (hell dunkler ↔ dunkel heller); nie nur einen Modus ändern.

**Alle übrigen Farben, hell und dunkel: `main-layout.css`, drei Blöcke direkt untereinander** (Karte, eingebettete Karte und Admin laden sie):
`:root` = hell · `@media (prefers-color-scheme: dark)` = Gerät dunkel und nicht „Hell“ eingestellt · `[data-color-scheme="dark"]` = „Dunkel“ eingestellt (dieselben Werte).
Neue Farbe → Variable in alle drei, im Bauteil nur `var(--…)`. Kein weiteres `@media (prefers-color-scheme)`, sonst gilt dort die Einstellung nicht (Wächter `tests/color-scheme.test.js`).
Dunkle Karte = dieselben Kacheln mit `--map-filter`; Umschalten baut nichts neu.

**Regel:** Niemals Hex-Farben in JS hardcoden — immer `AppConfig.colours.*` verwenden.
Niemals Hex-Farben in CSS hardcoden wenn eine passende CSS-Var existiert.

### CSS-Dateien — kein Bundle
Der Browser lädt CSS-Dateien direkt (einzelne `<link>`-Tags in `index.html`).
Kein Build-Schritt nötig.

### Lifecycle-Phasen (AppContext)
`idle → services → map → data → app`
Neue Module müssen auf die passende Phase warten: `await appContext.waitFor('phase')`.
Module verbinden sich über Importe oder typisierte Felder in `app-context.js`, **nie** über eigene `window`-Variablen (nur `window.app` für Konsole/Tests; Wächter `tests/no-globals.test.js`); `tsc` meldet null Fehler (`tests/typecheck.test.js`).

### Linie zum Pin
Schweif (Fläche) und Linie (Strich) sind ein SVG (`connection-line.js`) und folgen der Karte selbst. Bewegt sich die Liste: `listingCore.updateConnection()` — wirkt **nur wenn `listingCore.currentHoverItem` gesetzt** ist
(bei Item-Clicks im Desktop-Modus: `listingCore.currentHoverItem = activeItem`). Weg damit: `clearConnection()`.
Beim Wechsel des Eintrags sitzt der Schweif im selben Bild am neuen Eintrag (er läuft der Liste nie nach, Wächter in `map.test.js`); nur das Pin-Ende gleitet (120 ms), Pin (groß) und Popup kommen erst, wenn die Linie da ist (`glideRest()`).

### Dropdown — auf Touch-Geräten ABSOLUT NIEMALS schließen
Auf Mobile + Tablet ist das `#suggestions-dropdown` das primäre Listing-UI. Es wird **niemals** geschlossen.
- `closeDropdown()` in `search-header.js` kehrt auf **allen** Geräten sofort zurück (`return;`, harte Guard)
- Dieser Guard darf **niemals** entfernt oder umgangen werden
- `mobile-filter.js`: `close()` darf **nicht** `bar-focused` entfernen — das würde den Dropdown ausblenden
- Kein Modul darf `bar-focused` von `.search-container` entfernen außer dem Such-Header selbst
- Der Filter-Pane (`mf-overlay`) liegt im Y-Bereich oberhalb der Search-Input-Row; der Dropdown bleibt darunter sichtbar

### Mobile Filter-Pane — Z-Index-Hierarchie
```
.search-container          z-index: 1001   (inkl. Dropdown)
.mf-overlay (Filter-Pane)  z-index: 10001  (über search-container → überlagert Dropdown)
```
- Filter-Pane `bottom` = `window.innerHeight - searchInputRow.getBoundingClientRect().top`
- Filter-Pane wird an `document.body` gehängt (nicht in search-container)
- Tabellen-Borders: CSS Grid `gap:1px; padding:1px; background:black` auf `.mf-sections-track`
- Kürzere Spalten: Ghost-Cells (`.mf-ghost-cell`) mit `background: var(--dropdown-bg)` füllen den Track auf

### ZoomManager — `_isAutoZooming` / `_userMoved`
```
_userMoved = true   → gesetzt bei dragstart / zoomstart (wenn !_isAutoZooming)
_userMoved = false  → gesetzt bei filterResultsChanged, reZoom-Button-Click, resetUserMoved()
_isAutoZooming      → true während executeZoom() + executeThreeFrameZoom() (Desktop)
                       und setupAutoZoom() Mobile-Pfad
```
- `_isAutoZooming = true` verhindert, dass Leaflet's `zoomstart` `_userMoved` setzt
- **Desktop-Rezoom-Button** (`#desktop-rezoom-btn`): zeigt wenn `_userMoved && previousZoomBounds`
  - Klick: ruft `searchHeader.reZoom()` → `zoomManager.setupAutoZoom()` direkt (kein Debounce, keine Guards)
  - `filterResultsChanged`-Event setzt `_userMoved = false` und versteckt Button sofort

### Search-Filter — State & Events
- `searchFilter.lastFilteredLocations` — letztes Filter-Ergebnis (alle gefilterten Locations)
- `searchFilter.lastLocationsForZoom` — letztes Zoom-Ziel (kann Subset sein, z.B. einzelner ID-Match)
- `searchFilter.lastFilteredIds` — Set der IDs aus lastFilteredLocations (O(1)-Lookup für Marker-Icon-Updates)
- `searchFilter.circle` — angeklickter Kreis (IDs): schränkt nur Liste und Zoom ein, die übrigen Pins bleiben (`lastFilteredIds` = Pins, nicht Liste); Chip „9 in Hamburg ×“ (`groupPlace`), auf mit `leaveCircle()`
- `document.dispatchEvent(new Event('filterResultsChanged'))` — feuert nach jedem `_notifyResultsChange()`
- Dropdown: alle gefilterten Locations werden gerendert (kein Cap) — `CONFIG.settings.maxListItems` gilt nur noch für das Nearby-Popover (nearby-popover.js), nicht für das Dropdown

### Mobile-Layout — Seite nie breiter als das Gerät
`document.documentElement.scrollWidth` muss `window.innerWidth` entsprechen. Unsichtbare Überhänge
(`::after`-Tooltips mit `opacity: 0`, absolut positionierte Elemente) lassen iOS WebKit (Safari **und** Vivaldi iOS)
die Seite skalieren → schwarzer Streifen rechts nach Tastatur auf/zu. Der „+"-Tooltip ist deshalb im
im Phone-Block ausgeblendet. Karte: `#map` folgt `--mobile-ui-height`, `updateMapBottom()`
(mobile-filter.js) ruft danach `map.invalidateSize()` — nicht an anderer Stelle duplizieren.
Details + Schnellprüfung: `docs/architektur.md` → „Mobile-Layout-Invarianten".

### Phone-Suche — Eingabezeile nur im Filter-Pane
Auf Phone (Touch ≤599px) liegt die Eingabezeile nur im geöffneten Filter-Pane (wird dorthin verschoben); die Lupe sitzt in der
Nav-Spalte, das Pane liegt per z-index über der Liste, Chip-Leiste über der Liste, kein Auto-Fokus, Startzoom (`showArea`) ohne `--mobile-ui-height`-Padding
(`#map` endet bereits über der Bottom-UI). Details: `docs/architektur.md` → „Phone-Suche".

### Ladepfad (ADR-005)
`index.html` hält `modulepreload`-Liste (= Import-Graph von `map.js`, mit `sw.js` `STATIC_ASSETS` abgleichen),
früher klassischer Inline-Script-Start per `import()` (`data-preload.js`, `tile-loader.js`; kein `type="module"` — deferred, startet erst nach CSS), statisches Skeleton. `loadMaplibreIfNeeded()` bleibt
idempotent; die Karte darf **nie** auf MapLibre warten. Neue Imports → Liste in `index.html` + `sw.js` pflegen.
Karte: MapLibre erst **nach den Pins** (`loadMaplibreAfterPins`), Stil über `loadTrimmedStyle` (Relief gestutzt) +
`splitSymbolLayers` (Beschriftungen nach `idle`), Platzhalterfarbe `--map-placeholder` (ADR-005 Nachtrag).
Selten gebrauchte Module (`embed-overlay.js` samt Formular via `overlay-loader.js`, `demo-mode.js` nach dem Start in
Leerlaufzeit) werden per `import()` nachgeladen und stehen **nicht** in `modulepreload`, aber im SW-Precache
(Wächter: `tests/load-path-guards.test.js`).

### Ausgeliefert wird eine gebaute Fassung (ADR-016)
Online liegen nur `js/map-<PRÜFSUMME>.js` usw., keine Quelldateien; Admin als eigenes Paket, gemeinsame Module trotzdem nur einmal im Quelltext (`tools/build-site.js`, nur beim Veröffentlichen; lokal nie nötig). Deshalb im Code: Module nur mit wörtlichem Pfad
importieren (`import('./x.js')`, nie zusammengesetzt), eigene CSS-Dateien als `'css/x.css'` schreiben (wird umbenannt), nichts aus `Function.name` ableiten (wird gekürzt).
Neue Seite mit eigenem Einstieg → `PAGES` in `build-site.js`.

### Listener auf persistenten Containern — idempotent halten
`setupItemListeners()` läuft bei **jedem** Dropdown-Rebuild (jede Eingabe). Alles, was dort/davon auf den
(persistenten) Container gehängt wird, muss die alte Referenz vorher entfernen (`container._tapHandlers`) oder
nur einmal gesetzt werden (`container._tooltipDirection`). Sonst summieren sich Listener (war: 176 Scroll-Listener nach dem Laden, +1 je Render →
~43ms pro Scroll-Event, doppelte Eingabe-Latenz beim Löschen). Prüfen: Anzahl Aufrufe pro Event nach mehreren Renders.

### Admin „Spaces“ — Stolperfallen
- **Zeilen nie per DOM suchen:** `show()` merkt die Eigenschaftszeilen in `state.rows` (key → `{tr, number}`); `readRows`, `rowEl` und der Stale-Check nutzen nur diese Liste. Beleg-Tabellen liegen *innerhalb* der Zeilen und haben eigene `<tr>` (ein `querySelectorAll('tr')` löste „Vorschläge haben sich inzwischen geändert“ bei jeder Entscheidung aus).
- **Scroll-Container ist `body`** (nicht `window`): Tests mit `document.body.scrollTop`; feste Leiste/Seitenfenster per `--bar-h`/`--sp-top` (`trackStickyOffsets`).
- **Deaktivierte Spaces:** `disabled: true` in `locations.json` (nur `true` oder Feld weglassen; setzt das Admin-Häkchen). Wer `locations.json` direkt liest und Spaces zeigt oder abfragt, muss mit `isActive` (enrichment-merge.js) filtern.
- **Weekly und Gründung = zwei Eigenschaften, zwei Issues.** Alte kombinierte Issues nur gemeinsam/unverändert entscheiden (`planDecision`).
- **Gestapelte PRs nie per Squash nacheinander mergen** (erzeugt Konflikte); vor jedem Merge `node --test 'tests/*.test.js'` UND CI-Check `validate` prüfen.

### Listen-Leistung — nicht wieder verlieren
- Einträge außerhalb des sichtbaren Bereichs werden weder gestaltet noch layoutet (`content-visibility: auto`, `result-list.css`; Desktop: am Eintrag, außer unter der Maus;
  Handy/Tablet: am Inhalt). Wer Tooltips/Überhänge an Einträgen ergänzt: nur unter `:hover`/`:focus-within` sichtbar machen, sonst werden sie abgeschnitten.
- Raster (Linien, Ecken, Nummern, Seitenanfänge) macht das CSS mit `:nth-child(… of .listing-item, .mf-ghost-item)`, nicht JavaScript; Maße = `gridSpec()` (Wächter `tests/list-grid.test.js`).
- Nach dem Aufbau der Liste nichts sofort messen (`scrollTop`, `getBoundingClientRect` über alle Einträge) — das erzwingt ein zusätzliches Layout.

### Marker-Updates — Diff + Batch
`updateMarkers()` in `search-filter.js`:
- Diff-basiert: vergleicht `_visibleMarkerIds` (Set) mit neuen Locations → nur Deltas ändern
- Batch: `clusterGroup.addLayers([...])` / `removeLayers([...])` statt Einzel-Calls

---

## Projektstruktur auf einen Blick

**Browser-Module in `js/`, eigene Stylesheets in `css/`** (ADR-015; hier ohne Ordner genannt). In `js/` direkt nur die Einstiege, sonst Themen-Ordner:
`map/`, `search/`, `nearby/`, `overlay/`, `settings/`, `data/`, `shared/`, `extras/`; Dateinamen sind eindeutig (`find js -name x.js`). Im Hauptverzeichnis nur Seiten, `sw.js`, Daten und
Konfiguration (Wächter `tests/structure.test.js`). Pfade in JS-Strings gelten ab der Seite (`'data/…'`, `ensureCss('css/…')`), Importe ab dem Modul,
`url(…)` in `css/` mit `../`. `/embed-loader.js` steht auf fremden Seiten: Name und `.htaccess`-Regel nicht ändern.

```
map.js              → Einstieg: Dienste, Karte + Daten + Texte parallel laden, Oberfläche starten (AppContext-Lifecycle)
map-view.js         → legt die Leaflet-Karte an; map-tiles.js = Kacheln (Vektor/Raster, Hell/Dunkel), map-clusters.js = Pins bündeln,
                       map-gestures.js = Klick ins Leere, Doppeltippen; popup-peek.js = flaches Popup unter der Maus (popup-morph.js = Wachsen/Schrumpfen, lazy; popup-scale.js = aus der Pfeilspitze heraus und zurück, lazy), popup-place.js = Popup-Platzierung, cluster-names.js = Namensliste am Kreis; map-buttons.js = „‹“ zurück (Ausschnitt, Kreise), Logo; pin-halo.js = Schein um den Pin; connection-line.js = Linie mit Schweif vom Listeneintrag zum Pin (Leaf); marker-state.js = Zustand je Pin (Leaf)
main.js             → Orchestrierung, Module verknüpfen
app-context.js      → Shared State, Phase-Barrieren
tile-loader.js      → Tile-Mode-Erkennung, lazy MapLibre-Loader (map.js + embed.js)
data-preload.js     → fetchEarly(): übernimmt die vom Inline-Skript in index.html beim Parsen gestarteten Fetches (Daten + Sprachdatei; Leaf)
push-notify.js      → Web-Push-Abo (Einstellungen → „Meldungen: Favoriten“; Leaf, lazy; Server: push/subscribe.php (PHP), Versand: push/send.php als Netcup-Cron, Termine/Texte aus data/push-plan.json; ADR-011)
favorite-greeting.js → Meldung für Favoriten mit Termin in ≤ 3 Std.: Karte (bleibt bis ×), weitere als „+2“/Stapelkanten, geschlossen = roter Kreis unter dem Zahnrad (Leaf, lazy aus map.js; Regel: push-due.js, gleiche wie Push)
push-due.js         → Regel „fällige Favoriten“ (pure; Browser + Server, tools/lib/push-due.js re-exportiert)
toast.js            → Info-Toast unter dem Logo (Leaf; Optionen quiet/center/sticky/action)
update-notice.js    → „Veraltet“-Hinweis (neue SW-Version) als mittiger, bleibender Toast mit „Neu laden“ (lazy aus index.html; Knopf = normales Neuladen; Notausgang admin/reset.html)
marker-manager.js   → Marker/Popup/Sticky-Logik

config.js           → Zentrale Config (assembliert aus Sub-Modulen)
colours.js          → Farbdefinitionen, applyCssColours(), Dark-Mode-Helpers
filter-config.js    → Filter-Kategorien, IGNORED_STYLES_SET, FILTER_ORDER_SET
workshop-keywords.js → Stichwörter je Workshop-Typ (SSOT; Crawler + /admin/)
workshop-types.js   → Workshop-Definitionen, WORKSHOP_ORDER_MAP, getSortedWorkshops()
types.js            → JSDoc-Typen (MakerSpace, Pill, AppPhase, …)
date-utils.js       → Weekday-SSOT: WEEKDAY_NAMES, todayWeekday, isWeeklyToday (pure)

search-filter.js    → Filter-Logik (kein DOM), updateMarkers(), lastFilteredLocations
search-header.js    → Such-Kopf: Eingabe, Tastatur, Ablauf Eingabe → Filter → Liste/Zähler/Zoom, handleItemClick(), reZoom()
category-filters.js → Filter je Kategorie (aktiv/wählen/löschen/Name/Symbol, kein DOM) = searchHeader.filters; category-bar.js = Filter-Leiste (Desktop/Tablet)
result-list.js      → Trefferliste (#suggestions-dropdown): Ländergruppen, Höhe; search-counter.js = Trefferzahl + Chips in der Karte
admin-shortcut.js   → „/admin“ im Suchfeld öffnet das Admin-Review sofort in neuem Tab (wie /demo; Leaf)
search-cursor.js    → Cursor blinkt am Desktop im Suchfeld, solange ihn nichts anderes braucht; kehrt nur nach Klick/Buchstabe zurück, nie von selbst (Leaf)
search-pills.js     → Filter-Pills in der Suchleiste (SearchPillsManager)
autocomplete-manager.js → Autocomplete-Dropdown, Städte/PLZ-Vorschläge
listing-core.js     → Item-Rendering, Hover, i18n-Cache
layout-mode.js      → isMobileUI()/isTablet()/isPhone() + Grid-Maße (SSOT der Media-Queries, Leaf)
dropdown-pager.js   → Blättern/Snap-Grid/Nummern im Dropdown (Phone/Tablet)
mobile-filter.js    → Mobile Filter-Sheet
nearby-header.js    → „In der Nähe“ (Rechtsklick / langes Tippen): Ablauf + Zustand; mit Maus allein nearest-mode.js = Trefferliste nach Entfernung,
                       der Kreis filtert nichts (kein Fenster); nearby-popover.js = Tablet/Touch-Laptop, nearby-panel.js = Handy,
                       nearby-circle.js = Kreis, nearby-radius.js = Regler, nearby-hint.js = Hinweis am Mauszeiger, long-press.js (Leaf)
keyboard.js         → Knöpfe ohne Maus bedienbar: asButton() für jedes klickbare <div>/<span> (Wächter tests/browser/keyboard.test.js)
place.js            → reine Regeln: Adress-Kürzel (slug), PLZ, Entfernung, escapeHtml (Karte UND tools/build-pages.js)
routing.js          → Adresse ↔ Ansicht: Ort + Filter #/germany?open&laser&fav (viewHash/handleRoute; Namen: FILTER_LINKS); Favoriten/Farbe/Sprache stehen NIE in der Adresse, nur im Umzugslink #s=…
zoom-manager.js     → Auto-Zoom, Three-Frame-Zoom, _isAutoZooming/_userMoved
smooth-zoom.js      → Mausrad/Trackpad zoomen stufenlos (lazy aus map.js)

data-store.js       → Einstellungen: Zustand (Sprache, Farbschema), Zahnrad + Rezoom-Button, Umzugslink #s=…
settings-menu.js    → Einstellungs-Menü (lazy beim ersten Klick): öffnen/schließen, Verhalten; settings-view.js = HTML (neue Zeile nur dort, Texte per data-label/data-aria); settings-dialogs.js = QR-Code, „Alle löschen?“
datasync.js         → ConsentManager, Umzugslink #s=… beim Laden übernehmen
bookmark-manager.js → Bookmark-State, debounced saveBookmarks()
spaceapi-static.js  → SpaceAPI-Status-Verarbeitung
popup-builder.js    → Leaflet-Popup HTML
i18n.js             → Internationalisierung: EIN Mechanismus (lang.json → data/lang.<L>.json + Bundle overlay; t()/get()/loadBundle()); Texte NIE als Tabellen im Code; einzige Ausnahme von lang.json: die einmaligen News-Texte in `lang-once.json`
embed.js            → Embed-Modus (iframe)
embed-loader.js     → Lädt Embed-Modus (tile-loader.js-Pendant für embed.js)
embed-overlay.js    → „+“-Fenster: Rahmen und Reiter (lazy); overlay-panels.js = HTML der übrigen Reiter, overlay-texts.js = Text-Kurzformen
space-editor.js     → Formular add/edit: Suche, Vorbelegen, Modus; space-form-view.js = HTML; space-submit.js = GitHub-Issue
address-fields.js   → Vorschläge für Ort/PLZ/Straße im Formular; address-lookup.js = Abfragen (OpenPLZ, Photon; kein DOM); location-map.js = Pin ↔ Adresse
debounce.js         → debounce(fn, ms) mit cancel() (Leaf)
changes-panel.js    → Overlay-Reiter „news“: letzte Änderungen nach Monaten (Daten: data/changes.json aus tools/build-changelog.js)
demo-mode.js        → Attract-/Kiosk-Demo (DemoMode, OpenDemoMode, TodayDemoMode)
error-monitor.js    → Dev-Tool, Fehler-Overlay
sw.js               → Service Worker (Cache-First / SWR; Daten-JSON Netz zuerst; `/admin/` ausgenommen)
admin/              → Review-Seite für SpaceAPI-Issues (index.html, admin.js, admin-lib.js, admin.css; ADR-006)
                       + Reiter „Spaces“ (Standard): spaces.js/css/spaces-lib.js, läuft in index.html (ein Space = eine Karte, je Eigenschaft eine Zeile; ADR-009);
                       admin.js = Rahmen (Anmeldung, Datenstand, Listen/Probleme, „Übernehmen“); 404.html = Fehlerseite → Karte
tools/              → Crawler, Apply-Skripte (`apply-*-issues.js`, gemeinsamer Lauf `.github/workflows/apply-all-issues.yml`), Changelog-Bau;
                       `tools/lib/status-adapters.js` + `status-freshness.js` = Status ohne SpaceAPI + Alters-Regel (ADR-010);
                       `tools/lib/crawl-original.js` = ursprünglicher Crawler-Fund eines im Admin geänderten Vorschlags (kein erneuter Vorschlag)
docs/               → `architektur.md` (Pflichtlektüre), `architecture-diagram.md` (nur Abläufe), `CONTRIBUTING.md`, `so-aendere-ich.md` (kurze Wege für häufige Änderungen), `readability-plan.md`, Vorlagen (`spaceapi-anfrage.md`, `add-makerspace.md`)
tools/build-spaces.js → erzeugt `data/spaces-all.json` = alle Daten der Karte in einer Datei, keine zweite Stufe (`npm run generate`; ADR-005 Nachtrag 2026-12)
tools/fetch-spaceapi-status.js → fragt die Türstatus-Endpunkte aus loc-enrichment.json ab, schreibt status.json (update-status.yml); tools/build-pages.js + tools/pages/ → erzeugte Seiten /de|en/… (Land, Stadt, Werkstatt, Space; de/en) + sitemap.xml, nur beim Veröffentlichen, nie eingecheckt (ADR-017)
```

CSS-Ebenen: jede CSS-Datei liegt in `@layer vendor` (libs/) oder `@layer app` (eigene Dateien); Reihenfolge in `tokens.css`, Zuordnung `tools/wrap-css-layers.js` (neue CSS-Datei dort eintragen + ausführen; Wächter `tests/css-layers.test.js`). Kein neues `!important` (Ratsche `tests/css-debt.test.js`) — Dark-Mode-Unterschiede per Token, nicht per Gegen-Regel.

CSS-Tokens (Radien `--radius-*`, Ebenen `--z-*`, Dauern `--dur-*`, Breakpoint-Übersicht): **`tokens.css`** (blockierend zuerst; Wächter `tests/design-tokens.test.js`: z-index ≥ 100, Radien 8/12/20/30 px und Dauern .15/.2/.3/.5 s nur dort) · Grautöne `--grey-NN`: `tokens.css` · Farb-Vars: `main-layout.css` · eine Datei je Bauteil, Name wie das JS-Modul: `popup.css`, `greeting.css`, `search.css` (Eingabezeile), `result-list.css` (Liste, Raster, Blätter-Knöpfe), `category-bar.css` (Filter Desktop), `mobile-filter.css` (Filter Handy/Tablet), Rest `main-components.css` · lazy: `settings.css` (Einstellungen/Sync-Dialoge), `overlay.css` („+“-Overlay) via `ensureCss()` · Responsive: `main-responsive.css`
Listeneinträge: `listing-core.css` · Nearby: `nearby.css`
Vollständige Referenz: **`docs/architektur.md`** · Designentscheidungen: **`adr/`**

---

## Befehle

```bash
node --test 'tests/*.test.js'   # Unit-Tests (vor jedem Push, ~8 s)
npm run test:browser             # die wichtigsten Abläufe im echten Browser (~1,5 min; läuft vor jedem Deploy) — Umfang: siehe „Testumfang“
npm run perf                     # Startarbeit auf gedrosselter CPU messen; Vergleich: npm run perf -- <Ordner-alt> .
npm run visual                   # Bildvergleich mit origin/main (28 Ansichten, ~1 min; anderer Stand: npm run visual -- <commit>) — bei Umbauten Pflicht: „kein Unterschied“
node tests/validate-locations.js # Locations-Validierung
npm run generate                 # Kartendaten (data/spaces-all.json) UND Sprachdateien (data/lang.<L>.json aus lang.json) neu erzeugen — nach Änderungen an lang.json nötig, nicht eingecheckt
npm run sync:forms               # nach neuem/umbenanntem Workshop-Typ: workshop-labels.json + Issue-Vorlage erzeugen
npm run validate                 # locations.json + loc-enrichment.json prüfen
```

**Größen-Grenzen sind Ziele, keine Messerkante** — bis 5 % darüber nur ein Hinweis (`tests/_limits.js`). Dafür weder Kommentare streichen noch Code verrenken; mehr als das vorher fragen.

**Testumfang lokal: so wenig wie nötig** — übermäßiges Testen stört den Nutzer. `deploy.yml` prüft vor dem Veröffentlichen ohnehin alles (bei Rot geht nichts online), lokal wird das nicht verdoppelt:
- Text, Farbe, Deckkraft (ohne Bezug zu Animation, Zeiten oder Verhalten): nur die Unit-Tests — kein Browser-Test, kein Bild; `deploy.yml` lässt die Browser-Tests dann selbst weg (`tools/only-values.js`, im Zweifel mit). Nach dem Wunsch ändern, Unit-Tests, fragen, online.
- Eine CSS-Regel, ein Wert, ein Verhalten: Unit-Tests + die betroffene Browser-Datei (`node --test tests/browser/<name>.test.js`), einmal
- Neuer oder korrigierter Browser-Test: höchstens zwei Läufe seiner Datei; misst er Zeiten, einen davon mit gebremstem Rechner (CDP `Emulation.setCPUThrottlingRate` 6)
- Ganze Suite (`npm run test:browser`) und Bildvergleich (`npm run visual`) nur bei Umbau, Ladepfad oder `sw.js`, je einmal
- Nichts „zur Sicherheit“ wiederholen; was länger als 2 Minuten dauert, vorher in einem Satz begründen

## Deployment

- Push auf `main` → GitHub Actions baut Branch `live` → Webhook → Plesk (Netcup) holt ihn ab (ADR-013). `live` nie von Hand ändern, nie Force-Push. Online-Stand: `https://makerspac.es/version.txt`
- `status.json` wird per Cron aktualisiert, nicht per git: `update-status.yml` legt sie am Release `status-data` ab, `status/pull.php` (Plesk-Cron, 5 Min) holt sie ab (ADR-012)
- **Kleine Admin-Änderungen direkt auf `main`:** `git pull --rebase origin main`, `node --test 'tests/*.test.js'`, `git push origin main` (bei Ablehnung wiederholen). Keine Feature-Branches. Änderungen an Karte, `sw.js` und Ladepfad über Branch + `npm run validate:ci`.
- Nächste freie Makerspace-ID: **279** (`max(IDs) + 1`)
- **Bot-Änderungen (GITHUB_TOKEN) lösen weder CI noch Deploy aus.** Workflows, die nach `main` pushen/mergen, validieren vorher (`./.github/actions/validate-data`) und starten `deploy.yml` selbst (`gh workflow run deploy.yml`, `actions: write`). Apply-Skripte prüfen jeden Vorschlag vor dem Schreiben (`validateProposal`). Wächter: `tests/workflow-guards.test.js`
- Übernahme der Vorschläge: `apply-all-issues.yml` (alle Arten, 1 Commit, Issues erst nach dem Push geschlossen; Admin „Übernehmen“/Cron).
- **Status (ADR-010):** „offen“ nur bei Zeitstempel < 24 h (`STATUS_MAX_AGE_HOURS`, global), „geschlossen“ bleibt; Gedächtnis (`status-memory.json`) nur im Actions-Cache, nie in `status.json`/git. Unbekannt heißt überall „unknown“.
- Prüfen: `npm run validate` (locations + enrichment) · `npm run validate:ci` (wie CI: + erzeugen + ALLE Unit-Tests). `deploy.yml` führt es **vor** dem Veröffentlichen aus, danach `npm run test:browser` (rot = nichts geht online); `validate.yml` läuft nur für PRs
