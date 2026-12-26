# Architektur — makerspac.es
*Living Documentation · bei Änderungen aktualisieren · Stand: 2026-12*

> **Abläufe als Diagramm** (Start, Suche → Zoom, Popup, Adresse, Service Worker):
> → **[architecture-diagram.md](architecture-diagram.md)**

---

## C4 Level 1 — System Context

```
┌─────────────┐         HTTPS           ┌──────────────────────┐
│   Benutzer  │ ──────────────────────▶ │   makerspac.es SPA   │
│  (Browser)  │ ◀────────────────────── │  (Statisches Hosting)│
└─────────────┘                         └──────────┬───────────┘
                                                   │
                   ┌───────────────────────────────┼──────────────────────┐
                   │                               │                      │
                   ▼                               ▼                      ▼
         ┌─────────────────┐          ┌────────────────────┐   ┌──────────────────┐
         │  SpaceAPI-      │          │  MapTile-Server    │   │  Netcup (Plesk)  │
         │  Endpunkte      │          │  (OpenStreetMap /  │   │  (Deploy-Target) │
         │  (Makerspaces)  │          │   MapLibre)        │   │                  │
         └─────────────────┘          └────────────────────┘   └──────────────────┘
```

---

## C4 Level 2 — Container

```
┌──────────────────────────── Browser ────────────────────────────────────────┐
│                                                                             │
│  ┌──────────────┐   lädt    ┌────────────────────────────────────────────┐  │
│  │  index.html  │ ────────▶ │  JavaScript ES-Module-Baum                 │  │
│  │  (Bootstrap) │           │  Einstieg: map.js                          │  │
│  └──────────────┘           └────────────────────────────────────────────┘  │
│                                          │                                  │
│  ┌──────────────┐                        │ fetch()                          │
│  │  CSS-Stack   │                        ▼                                  │
│  │  (7 Dateien) │           ┌────────────────────────┐                      │
│  └──────────────┘           │  Datenschicht (JSON)   │                      │
│                             │  data/spaces-all.json  │ ← Build aus          │
│  ┌──────────────┐           │  status.json (live)    │   locations.json +   │
│  │  sw.js       │           │  data/lang.<L>.json    │   loc-enrichment.json│
│  │  (Service    │           │                        │                      │
│  │   Worker)    │           └────────────────────────┘                      │
│  └──────────────┘                                                           │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Kein Backend, kein Build-Step, kein Framework.**

**Design-Tokens:** `tokens.css` (erstes, blockierendes App-Stylesheet in `index.html` und `embed.html`, im SW-Precache) hält Radien (`--radius-panel/-modal/-card/-small`), die z-index-Leiter (`--z-map-ui` … `--z-overlay-top`; Leaflet-Panes 400–700 bleiben Leaflet), Dauern (`--dur-fast/-quick/-base/-slow`) und dokumentiert die Breakpoints (CSS kann Variablen nicht in `@media`; JS-SSOT: `layout-mode.js`). Wächter `tests/design-tokens.test.js`: z-index ≥ 100, die Radien 8/12/20/30 px und die Dauern .15/.2/.3/.5 s stehen nur dort. Außerdem `--flag-border`: ein Rand (1 px mittelgrau) für jede Flagge, gesetzt als `.fi { border: … }` in `main-layout.css` (Karte und Einbettung). Bekannte Abweichung: 4 Regeln nutzen `(max-width: 768px)` statt 767.

**Cascade Layers:** `tokens.css` beginnt mit `@layer vendor, app;`. Jede CSS-Datei steckt unverändert in `@layer vendor { … }` (libs/: Leaflet, MarkerCluster, microtip, flag-icons, FontAwesome, MapLibre) oder `@layer app { … }` (alle eigenen Dateien inkl. lazy `settings.css`/`overlay.css`, `embed.css`, `admin/*.css`); Marker `/* layer:<name> */`, Zuordnung + Werkzeug: `tools/wrap-css-layers.js` (`LAYER_OF`, idempotent), Wächter `tests/css-layers.test.js`. Wirkung: eigene Regeln schlagen Fremd-CSS ohne Spezifitäts-Tricks; Ladereihenfolge der Fremd-Dateien ist egal. **Neue CSS-Datei:** in `LAYER_OF` eintragen, `node tools/wrap-css-layers.js`, tokens.css vor ihr laden. Bewusst EINE `app`-Ebene: bei `!important` kehrt sich die Ebenen-Reihenfolge um (frühere Ebene gewinnt) — eine Aufteilung je Datei wäre seit 12/2026 möglich (die konkurrierenden `!important` sind beseitigt; übrig sind nur die gegen Inline-Stile aus JS), hätte aber derzeit keinen Nutzen (Muster: Token statt Gegen-`!important`, z. B. `--popup-field`). Browser < Safari 15.4 / Chrome 99 ignorieren `@layer`-Blöcke (Seite ungestylt; < 1 % der Geräte). **Sicherheits-Header:** `.htaccess` setzt `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (Standort nur Self; Kamera/Mikrofon/Zahlung/USB aus) und HSTS (180 Tage, ohne includeSubDomains/preload). **Bewusst nicht:** `X-Frame-Options`/`frame-ancestors` (embed.html wird fremd eingebettet) und CSP (Inline-Skripte; ohne Hashes/Build nicht sinnvoll) — Wächter `tests/security-headers.test.js`. **Leistungs-Grenze:** `tests/perf-budget.test.js` begrenzt den Startpfad (Anzahl/Größe der `modulepreload`-Module roh + Brotli, blockierendes CSS, `index.html`); neue Module/CSS lazy laden statt Grenze anheben. Schuldenstand: `tests/css-debt.test.js` (Ratsche für `!important`/Hex). **Abbau-Werkzeug:** `tools/css-debt/` (`dump.js` = berechnete Stile in ~40 UI-Zuständen + Chromium-CSS-Coverage, `diff.js`; `dump.js --cascade <out>` (`cascade.js`) listet je `!important` die Regeln und Inline-Stile, die ohne es gewinnen würden — leer = überflüssig; `--only p,t` nur einzelne Geräte; Playwright global: `NODE_PATH=$(npm root -g)`). Danach Pixelvergleich, Ratsche senken.

**Sprachdateien:** `lang.json` (von Hand gepflegt, alle 7 Sprachen) ist die **einzige** Textquelle — auch die früher im Code stehenden Tabellen (Overlay-Texte `about`/`embedGuide`, News-Reiter `changes`, `greeting`, `updateNotice`, Push-Meldungen `push`) liegen jetzt dort (Blatt = `{ lang: Text | Liste | Objekt }`). `tools/split-lang.js` (`npm run split:lang`, Teil von `npm run generate`, im Deploy-Workflow wie die Karten-Splits) erzeugt daraus je Sprache `data/lang.<L>.json` (Kern) und `data/lang.<L>.overlay.json` (Bundle `overlay`: about, embedGuide, changes — nur beim Öffnen des „+“-Overlays geladen, `overlay-loader.js`); `push` (Server: `tools/lib/push-due.js` liest `lang.json`) gelangt nie in Browser-Dateien. Die Dateien sind **erzeugt und nicht eingecheckt** (`.gitignore`); Service Worker: Netz zuerst (`networkFirstFresh`), `.htaccess`: no-cache. In der gebauten Fassung trägt jede Sprachdatei die Prüfsumme der Texte in der Adresse (`<html data-texts>` aus `tools/build-site.js`, `?v=…` über `withTexts()` in `data-preload.js`): Neuer Code wartet auf seine Texte, statt bei langsamem Netz eine alte Kopie zu nehmen. Wächter: `tests/lang-split.test.js`; Test-Attrappe für `appContext.i18n`: `tests/_i18n.js`.


**Ladepfad (index.html, Begründung: [ADR-005](../adr/005-ladepfad-ohne-bundler.md)):** `<link rel="modulepreload">` für den kompletten Import-Graph von `map.js` (flacht den Wasserfall ab — bei neuen/entfernten Imports die Liste mitpflegen) · früher Inline-Module-Script startet `preloadInitialData()` + `loadMaplibreIfNeeded()` vor `map.js` · MapLibre blockiert den Start nicht: `setupMap()` läuft sofort, `updateMapTiles()` zieht den Vector-Layer nach (Fehler → Raster-Fallback) · statisches Loading-Skeleton in index.html (`#loading-backdrop`/`#loading-stack`), samt Inline-Script zum Entfernen beim ersten `filterResultsChanged` (bewusst in index.html, versionsgleich auch bei altem gecachtem map.js) · Service-Worker-Registrierung erst nach `window.load`.

---

## Datei-Karte

> Browser-Module liegen in **`js/`**, eigene Stylesheets in **`css/`** (ADR-015); in `js/` direkt nur die Einstiege, sonst ein Themen-Ordner (`map`, `search`, `nearby`, `overlay`, `settings`, `data`, `shared`, `extras`). Dateinamen sind eindeutig, in dieser Doku stehen sie ohne Ordner. Im Hauptverzeichnis bleiben Seiten,
> `sw.js`, Daten und Konfiguration. Online liegt nur die gebaute Fassung (ADR-016); feste Adresse für fremde Seiten: `/embed-loader.js` (`.htaccess` reicht sie intern weiter). Wächter: `tests/structure.test.js`.

### JavaScript

| Datei | Verantwortung | Exportiert / Globale |
|-------|--------------|----------------------|
| `map.js` | Einstiegspunkt: Dienste bereitstellen (Phase `services`), Karte, Daten und Texte parallel laden, dann `initApp()`; Nebensachen (Demo, Begrüßung, Lazy-Stylesheets) im Leerlauf | `window.app`, `appContext.locationById`, `appContext.markerById`, `appContext.i18n` |
| `map-view.js` | Leaflet-Karte anlegen: Bedienung je Gerät, Startausschnitt, feste Karte als eingebetteter Hintergrund (iFrame) | `createMap` |
| `map-tiles.js` | Kachel-Ebene: Vektor nach den Pins, Raster als Rückfall, Beschriftungen nach `idle`; Hell/Dunkel macht das CSS (`--map-filter`) | `initTiles` |
| `map-clusters.js` | Pins bündeln; Klick/Tippen auf einen Kreis fährt hinein, bis seine Pins einzeln an ihrem echten Ort stehen (nie Auffächern: das setzt Pins neben ihren Ort), Touch auch bis 22 px neben der Mitte (halbe Fingerbreite, der nächste Kreis gewinnt); Bündelung ein/aus (Einstellungen) | `initClusters`, `toggleClustering`, `isClusteringEnabled` |
| `cluster-names.js` | Maus auf einem kleinen Kreis (bis `MAX_NAMES` = 12 Spaces, dieselbe Grenze wie die Kreisgröße in `map-clusters.js`): die Namen, davor das Türsymbol, wo es einen Türstatus gibt; rechts daneben, ohne Platz links; ein Kegel verbindet Liste und Kreis (`conePath`: Kegel und Rand der Liste als ein Stück, Verlauf aus der Kreisfarbe; alles durchscheinend, 66 %), wächst in 0,1 s aus der Kreismitte. Klick auf einen Namen öffnet den Space, der Klick auf den Kreis fährt hinein und schränkt die Liste auf diese Spaces ein (`searchHeader.showCircle`, `searchFilter.circle`) | `enterCircle`, `leaveCircle`, `hideNames`, `doorIcon`, `conePath` |
| `popup-peek.js` | Maus auf einem Pin: flaches Popup (Name, Tür). Wächst per Klick (Pin oder flaches Popup) oder nach 0,15 s Verweilen darauf zum ganzen, immer auf derselben Seite des Pins; ein Klick auf den Pin lässt es wieder zum flachen schrumpfen. `popup-morph.js` (`morph`, beim ersten flachen Popup nachgeladen, nicht in `modulepreload`) bewegt die echte Größe der Fläche (`popupMorphMs`), nicht `scale`: Rand und Ecken bleiben scharf, die Spitze steht. Leaflets Ein- und Ausblenden ist dabei aus, beides zusammen flackerte | `showPeek`, `hidePeek`, `hidePeekSoon`, `growFromPeek`, `shrinkToPeek` |
| `popup-place.js` | wohin ein Popup kommt: über/unter den Pin, seitlich verschoben, frei von Logo, Zahnrad, Suche | `adjustPopupPosition` |
| `map-gestures.js` | Klick/Rechtsklick ins Leere schließt das Popup (Touch: erst, wenn innerhalb 0,3 s kein zweiter Tipp folgt; `popupdismiss`/`popupstay` lassen das Popup solange schon schrumpfen) und meldet `singletap` für „In der Nähe“; Touch: Doppeltippen (1 Finger hinein, 2 heraus); Doppeltippen und ziehen zoomt stufenlos (runter hinein) | `initGestures` |
| `map-buttons.js` | „Zurück zum Ausschnitt“ (Phone, Desktop), Logo-Klick setzt alles zurück | `initMapButtons` |
| `marker-state.js` | Leaf: Zustand je Pin (Hover am Pin/Listeneintrag, Timer); `onChange` → Pin-Größe | `markerStateManager` |
| `pin-halo.js` | Schein um den Pin ab Stadt-Zoom (eigene Ebene unter Linie und Pins) | `withHalo`, `initPinHalo` |
| `connection-line.js` | Schweif und Linie vom markierten Listeneintrag zum Pin (ein SVG: Fläche + Strich); folgt der Karte selbst, beim Wechsel des Eintrags sitzt der Schweif sofort dort, das Pin-Ende gleitet zum nächsten Pin (`glideRest`: so lange wartet `listing-core` mit dem Popup) (Desktop) | `initConnectionLine` (legt `linePane` an), `connect`, `disconnect`; `tailPath`, `linePath`, `guidePoints` (rein, getestet) |
| `app-context.js` | Lifecycle-Phasen, Shared State | `appContext` (import) |
| `main.js` | Orchestrierung, Leaflet-Icons, Module verknüpfen | `initApp()`, `appContext.mobileFilterUI`, `appContext.nearbyHeader` |
| `tile-loader.js` | Tile-Mode-Erkennung, lazy MapLibre-Loader; genutzt von map.js + embed.js | `detectTileMode`, `getTileMode`, `loadMaplibreIfNeeded` (idempotent, memoisiert; früh aus index.html angestoßen, lädt auch Style-JSON per Preload), `MAPLIBRE_STYLE_URL` (export); `detectTileMode()` wählt **Raster** auch bei langsamer Verbindung/Datensparmodus (`isSlowConnection`: Network Information API, nur Chromium/Android — Safari/iOS liefert sie nicht); `?tiles=raster\|vector` erzwingt einen Modus |
| `data-preload.js` | Leaf-Modul: `fetchEarly(url)` — übernimmt die Fetches, die ein **Inline-Skript GANZ OBEN im `<head>` von `index.html`** beim Parsen mit `priority: 'high'` startet (`window.__early[<url>]`: `data/spaces-all.json` + `data/lang.<L>.json`; vorher dynamische `<link rel=preload>`, die erst nach ≈ 1,3 s losliefen). Das Inline-Skript spiegelt `resolveLanguage` (Gleichlauf-Test `tests/data-preload.test.js`) | `fetchEarly`, `earlyUrls` (export) |
| `admin/reset.html` + `admin/reset.js` | **„App zurücksetzen“:** meldet alle Service Worker ab, leert alle Caches und die Daten-Zwischenspeicher in `localStorage` (`ms-markers-cache`, `ms-split-*`) und leitet zurück (`?next=`, nur eigene Pfade). **Token, Lesezeichen, Einstellungen bleiben.** Liegt unter `/admin/` → kein Service Worker (auch keine alte Version) fängt die Seite ab, sie kommt immer frisch vom Server; per `robots.txt` gesperrt. Aufgerufen von „App zurücksetzen“ im Admin (Notausgang; der „Veraltet“-Toast lädt nur noch normal neu) | `resetApp`, `safeNext`, `isDataCacheKey` |
| `update-notice.js` | „Veraltet“-Hinweis: erkennt per `index.html` (nach der SW-Registrierung, `import()`) eine neu installierte Service-Worker-Version bzw. fragt beim Zurückkehren zum Tab (`visibilitychange`) nach; zeigt über `toast.js` einen **mittigen, bleibenden Toast** „Veraltet · neue Version verfügbar · geöffnet vor 3 Std.“ mit Knopf „Neu laden“ (normales `location.reload()` — der neue Service Worker ist per `skipWaiting` schon aktiv; 7 Sprachen; `/admin/reset.html` bleibt Notausgang). Wartet, solange das Overlay (Formular) offen ist | `initUpdateNotice`, `formatAge`, `toastSubtitle` |
| `favorite-greeting.js` | Meldung beim Seitenbesuch (lazy aus `map.js` per `import()` in Leerlaufzeit nach Phase `app`, im SW-Precache, **nicht** in `modulepreload`; nicht in Embed/Demo, nicht mit `?noui`): Favoriten mit Wochentermin in ≤ 3 Std. (Regel = Push, `dueSpaces(…, {ignoreQuiet:true})`, keine Ruhezeit). Ein Element `.greeting` in der Leiste `.settings-switcher`, drei Zustände: **Karte** = die nächste Meldung, bleibt stehen, bis sie geschlossen wird oder der Termin beginnt; weitere als „+2“ und Stapelkanten (`.greeting-edge`, je in ihrer Statusfarbe, durchsichtiger Spalt) · **Liste** = „+2“ oder die Kanten angetippt („−“ klappt zu) · jede Fläche hat eine Aufgabe: Text öffnet den Space, „+2“/Kanten den Stapel, × schließt · **Kreis** `.greeting-dot` = geschlossen (× oder Space geöffnet), unter dem Zahnrad, immer rot, Anzahl ab 2, holt die Meldungen zurück. Offen steht an genau derselben Stelle das × im weißen Kreis (Ecke der Karte; Maße `--greeting-top`, `--greeting-circle`). Geschlossen gilt je Space und Tag (`localStorage greetShown`); kommt ein weiterer Favorit dazu, erscheint wieder die Karte. Platz nur per CSS (`greeting.css`: auf allen Geräten unter dem Zahnrad, in der installierten App auch unter dem Logo). Verdeckt ein Popup die Stelle, ist die Meldung solange ausgeblendet (`dimCovered()` in marker-manager.js, wie beim Logo). Die System-Push-Meldung bleibt unabhängig (`sw.js` zeigt sie immer). |
| `push-due.js` | Regel „welche Favoriten sind fällig?“ (pure; in js/, weil Browser **und** Server sie nutzen: `favorite-greeting.js` / `tools/build-push-plan.js` über den Re-Export `tools/lib/push-due.js`; im SW-Precache). |
| `push-notify.js` | Web-Push-Abo der PWA (Leaf, lazy aus `data-store.js` per `import()`, im SW-Precache): `pushState()` (unsupported / needs-install (Handy/Tablet ohne Push-Schnittstelle, noch nicht installiert) / denied / off / on), `enable()` (Erlaubnis per Tipp, abonnieren, an `push/subscribe.php` melden), `disable()`, `syncNow()`, `initSync()` (Favoriten-/Sprachänderungen verzögert nachmelden); `PUSH_PUBLIC_KEY` (öffentlicher VAPID-Schlüssel, auch vom Versand genutzt). ADR-011 | `pushState`, `enable`, `disable`, `initSync`, `PUSH_PUBLIC_KEY` |
| `toast.js` | Leaf-Modul: Info-Toast unter dem Logo (Kopier-Bestätigungen, Auto-Land-Hinweis); Optionen `quiet` (ohne Gelb, Land-Hinweis), `center` / `sticky` / `action` für mittige, bleibende Toasts mit Knopf | `showToast` (export) |
| `marker-manager.js` | Marker/Popup/Sticky-Logik, aus map.js extrahiert | `initMarkerManager`, `createMarkerForLocation`, `clearStickyPopup`, `updateMarkerIconForLocation` u.a. (export) |
| `config.js` | ICONS, COLOURS, SETTINGS, WORKSHOP_TYPES, COUNTRY_CODES, Helper | `AppConfig` |
| `colours.js` | Farbdefinitionen, `isDarkMode()` (Einstellung Hell/Dunkel, sonst System), `applyCssColours()`, `statusColorVar()` (Statusfarbe als CSS-Variable, einzige Stelle), `STATUS_COLOURS` = Statusfarben in zwei Rollen (Schrift `--space-*`, Fläche `--space-*-fill`; Regel und Tabelle: CLAUDE.md „Farben“, Wächter `tests/status-fill.test.js`), Dark-Mode-Helpers; `getDynamicSpaceColor` (Statusfarbe, sonst Hover-Blau) und `statusIconKey` (Status → Icon-Schlüssel, einzige Stelle) | `COLOURS`, `isDarkMode`, `applyCssColours`, `statusIconKey` (export) |
| `types.js` | JSDoc-Typdefinitionen (MakerSpace, Pill, AppPhase, …) — kein Runtime-Export | `export {}` |
| `enrichment-merge.js` | SSOT der Verschmelzung `locations.json` + `loc-enrichment.json` (`locations.json` = Grunddaten, `loc-enrichment.json` ergänzt Workshops/Events/SpaceAPI/Weekly — keine Überschneidung, daher keine Vorrang-Regel) — von `tools/build-spaces.js` (Karte), `/admin/` (Spalte „Aktuell“) genutzt; Crawler/Apply-Tools sollen denselben Stand sehen | `applyEnrichment` |
| `workshop-keywords.js` | Stichwörter je Workshop-Typ (SSOT, pure) — vom Crawler (`tools/workshop-crawler.js`) und von `/admin/` (Freitext → Typen) genutzt | `WORKSHOP_KEYWORDS`, `detectTypes` |
| `workshop-types.js` | Workshop-Typen (15, u. a. `repair` = Repair-Café/Reparatur-Treff, Icon `fa-screwdriver-wrench`), **SSOT inkl. englischem Formular-Label** (`label`), `getSortedWorkshops()`, Icons, Tooltip. **Neuer Typ:** Eintrag hier (`label`, `icon`) → `npm run sync:forms` (erzeugt `.github/workshop-labels.json` und die Checkboxen der Issue-Vorlage) → von Hand zusätzlich `types.js` (Typedef), `lang.json` (`workshops.<typ>`, 7 Sprachen), `workshop-keywords.js`. Formular `space-form-view.js` und die Workflows `add-/update-makerspace-pr.yml` lesen die Liste aus derselben Quelle (Formular: `WORKSHOP_TYPES`; Workflows: `workshop-labels.json`). Wächter: `tests/workshop-types-sync.test.js` (Teil von `validate:ci`) schlägt an, wenn erzeugte Dateien veraltet sind oder ein Typ fehlt. Networking ist bewusst **kein** Typ (Format statt Werkstatt, Stichwort zu unspezifisch) | `WORKSHOP_TYPES`, `getSortedWorkshops`, `getWorkshopIcon` (export) |
| `tools/sync-workshop-forms.js` | **Node.js** — erzeugt aus `WORKSHOP_TYPES` die Datei `.github/workshop-labels.json` (Label → Schlüssel, von den PR-Workflows gelesen; `.github/` wird nicht deployt) und den Block zwischen `# BEGIN/END workshop-options` in `.github/ISSUE_TEMPLATE/add-makerspace.yml` (statisches YAML, kann nichts importieren). `npm run sync:forms` schreibt, `--check` prüft nur | `renderLabelsJson`, `renderTemplate` (export) |
| `filter-config.js` | Filter-Kategorien, `IGNORED_STYLES_SET`, `FILTER_ORDER_SET`, `getStyleIcon`; Sonderwerte `WEEKLY_ANY` (`'weekly-any'`, „irgendein Wochentag“) und `STATUS_ANY` (`'status-any'`, Status-Filter „mit Status“ = offen **oder** geschlossen, d. h. SpaceAPI-Status vorhanden). Beide Werte leben in derselben Auswahlliste (`selectedStyles`) und müssen verschieden sein, sonst würde ein gemeinsames `'any'` beide Pillen aktivieren | exports |
| `status/trigger.php` | **PHP (Netcup, Plesk-Cron alle 5 Min, im Web gesperrt):** startet `update-status.yml` per GitHub-API; Token in `status/private/token.php`. Ersetzt cron-job.org. Tests: `tests/status-trigger-php.test.js` | — |
| `push/send.php` | **PHP (Netcup, Plesk-Cron alle 5 Min, im Web gesperrt, PHP ≥ 7.3):** verschickt die Push-Meldungen direkt vom Webspace (RFC 8291/8292 ohne Abhängigkeiten); Schlüssel `push/data/vapid.php` (ohne ihn passiert nichts). Termine und Texte aus `data/push-plan.json` (`tools/build-push-plan.js`, Deploy). Tests: `tests/push-send-php.test.js` (vergleicht die Regel mit `push-due.js`) | `push/data/`, `data/push-plan.json` |
| `status/pull.php` | **PHP (Netcup, Plesk-Cron alle 5 Min):** holt `status.json` vom Release `status-data` ab (Aufbau- und Altersprüfung, atomares Ersetzen) und überwacht sie: > 45 Min alt oder > 90 Min kein Space erreichbar → eine Mail je Ausfall, > 2 Std. → „offen“ wird „unbekannt“. Zustand in `status/private/` (gesperrt). Tests: `tests/status-pull-php.test.js` (ADR-012) | — |
| `push/subscribe.php` | **PHP (Netcup):** Abo-Verwaltung für Web Push — POST anlegen/aktualisieren/abmelden, speichert `push/data/<sha256>.json` (Endpoint, Schlüssel, Favoriten, Sprache), nur Push-Dienst-Endpoints und eigene Origin; `push/data/` per `.htaccess` gesperrt, gitignored. Tests: `tests/push-subscribe-php.test.js` (eingebauter PHP-Server) | – |
| `tools/build-push-plan.js` + `tools/lib/push-due.js` + `tools/push-keygen.js` | **Node.js:** erzeugt im Deploy `data/push-plan.json` (Wochentermine, Zeitzonen, Meldungstexte je Sprache aus `lang.json`, Regel-Konstanten) für `push/send.php`; Schlüsselerzeugung. Tests: `tests/push-due.test.js`, `tests/push-send-php.test.js` | `push-due.js` |
| `libs/fontawesome/` | Font-Awesome-**Subset** (`css/subset.min.css` + `webfonts/fa-solid-900.woff2`, nur die benutzten Glyphen; Originale in `tools/fontawesome-originals/`, nicht online). Neues Icon: Glyphe per `fonttools` (`fontTools.subset`, Unicodes des aktuellen Subsets + neuer Codepoint, Quelle `tools/fontawesome-originals/fa-solid-900.woff2`, `flavor='woff2'`) neu erzeugen **und** die Regel `.fa-<name>{--fa:"\f…"}` (Codepoint aus `tools/fontawesome-originals/all.min.css`) in `subset.min.css` ergänzen | – |
| `date-utils.js` | Weekday-SSOT: `WEEKDAY_NAMES`, `todayWeekday`, `isWeeklyToday` (pure, keine Browser-Deps) | exports |
| `search-filter.js` | Filter-Logik (kein DOM) | `SearchFilter` class |
| `search-header.js` | Such-UI, Dropdown, Item-Clicks, Orchestrierung. Suchfeld-Befehle: `/admin` (Admin-Tab), `/demo` (Demo-Modus), **`/zoom`** (Zoom-Anzeige ein/aus; beim Tippen `/`…`/zoom` und beim Absenden bleibt die Suche unberührt — `isZoomCommandPrefix`, kein Filter, kein Auto-Zoom; Phone: Filter-Pane wird geschlossen, damit die Karte sichtbar ist; `syncZoomChip`/`renderMapTerms` zeigen den Chip „zoom“ solange die Anzeige an ist) | `SearchHeader` (export) |
| `category-filters.js` | Filter je Kategorie ohne DOM (`searchHeader.filters`): `options`, `active`, `select`, `deselect`, `toggle`, `clear`, `label`, `icon`; Einzel-/Mehrfachauswahl laut `filter-config.js`. Genutzt von `category-bar.js` und `mobile-filter.js`. Tests: `category-filters.test.js`, `tests/browser/search.test.js` | `CategoryFilters` |
| `category-bar.js` | Filter-Leiste (Desktop/Tablet): Pille je Kategorie, Auswahl-Popover, „alles löschen“ | `CategoryBar` |
| `result-list.js` | Trefferliste `#suggestions-dropdown`: Gruppen nach Land (größtes zuerst, darin Nord → Süd); ohne Treffer: Grund + Knöpfe „Filter löschen“/„Suche löschen“, Länder-Überschriften, Desktop-Höhe | `ResultList`, `groupByCountry` |
| `search-counter.js` | Trefferzahl im Suchfeld und in der Karte, Suchbegriffe als Chips in der Karte (Handy) | `SearchCounter` |
| `admin-shortcut.js` | Leaf: „/admin“ (auch „/admin/“) im Suchfeld öffnet das Admin-Review **sofort beim Tippen** in einem neuen Tab (wie `/demo`, ohne Enter; `window.open`, `opener` wird gekappt); `search-header.js` leert das Suchfeld danach. Blockt der Pop-up-Schutz den Tab, bleibt der Text stehen und **Enter** öffnet ihn (Tastendruck = Nutzeraktion). Steht im `modulepreload` und im SW-Precache | `isAdminCommand`, `openAdminTab` |
| `list-rewind.js` | Leaf, **lazy** (bei der ersten Pfeiltaste, `listing-core.js`): Umbruch Ende ↔ Anfang als geraffte Fahrt (0,6 s): anfahren, unter einem verwischten Symbolbild (`.rush-veil`, Bild und Stil in der Datei selbst) über die Mitte springen, ausrollen. Nicht bei Rasten und „Bewegung reduzieren“. Steht im SW-Precache, nicht im `modulepreload` | `rewind(list, remaining)` → `stop` |
| `search-cursor.js` | Leaf: Am Desktop blinkt der Cursor im Suchfeld, solange ihn nichts anderes braucht — das Zeichen „hier kannst du tippen“. Er kehrt nur auf eine Handlung zurück (nach einem Mausklick; per Tastatur beim ersten Buchstaben), **nie von selbst** (z. B. nach einer Kartenfahrt: das schloss „In der Nähe“ und riss die Tastatur aus der Filter-Auswahl). Ausgenommen: andere Felder, offene Fenster/Menüs, markierter Text. Der Fokus allein löst am Desktop nichts aus (kein Filterlauf, „zurück zum Ausschnitt“ bleibt stehen); neue Fenster mit eigener Tastatur in `WINDOWS` eintragen, sofern sie nicht `aria-modal` sind |
| `search-pills.js` | Filter-Pills in der Suchleiste (Stadt, Land, Style). **Werkzeug-Pills** (`setToolPill`/`updateToolPillText`/`removeToolPill`, `data-type="tool"`, z. B. „zoom“): sehen aus wie Pills, sind aber keine Filter — nicht in `pills`, kein `onChange`, überstehen `clear()`, stehen immer hinter den Filter-Pills, Klick entfernt sie | `SearchPillsManager` (export) |
| `autocomplete-manager.js` | Autocomplete-Dropdown, Städte/PLZ-Vorschläge | `AutocompleteManager` (export) |
| `listing-core.js` | Item-Rendering, Hover-Effekte (`updateConnection`/`clearConnection` → `connection-line.js`) | `ListingCore` class |
| `keyboard.js` | Bedienung ohne Maus (Leaf): `asButton()` macht `<div>`/`<span>` zu benannten Knöpfen mit Tabulator-Halt, `initKeyboard()` = Enter/Leertaste → Klick, `arrowKeys()` für Auswahlfelder, `announce()` für Vorlese-Programme. Wächter: `tests/browser/keyboard.test.js` | `asButton`, `initKeyboard`, `arrowKeys`, `announce` |
| `place.js` | Reine Regeln: Adress-Kürzel (`slug`, `citySlug`), Postleitzahl (`zfill`), Entfernung, `escapeHtml` — gemeinsam für Karte und erzeugte Seiten (Leaf, kein DOM) | exports |
| `routing.js` | Adresse ↔ Ansicht, Auto-Geolocation. **Adresse = was man sieht** (`viewHash()`): `#/land`, `#/land/stadt`, `#/` = bewusst alle Länder, dazu alle aktiven Filter `?open&laser&mon&for-youth&fav` (UND mit dem Ort; Namen: `FILTER_LINKS` in `filter-config.js`; Kurzform `#/open`, `#/germany/laser`, auch `makerspac.es/open` über `404.html`; neuer Filterwert → Name kommt automatisch, darf aber keiner Stadt gleichen), offener Space `#/land/stadt/ID/name` (Link darauf = wie ein Tipp in der Liste, `showSpace()`: Karte hin, Popup auf; die Liste wird **nie** auf ihn eingeschränkt, sondern zeigt beim Laden sein Land); ganz ohne Adresse wird das Land automatisch erkannt. **Was mir gehört** (Favoriten, Farbe, Sprache) bleibt in `localStorage` und steht **nie** in der Adresse. Suchtext und PLZ stehen bewusst nicht darin; Demos schreiben keine Adresse. **Umzugslink** `#s=<0 auto\|1 hell\|2 dunkel><Sprache>-<IDs mit Punkt>` (QR-Code, Zwischenablage: `dataStore.settingsLink()`): `datasync.js` übernimmt ihn beim Laden (Farbe + Sprache gelten, Favoriten werden ergänzt, auf diesem Gerät gelöschte übersprungen) und entfernt ihn aus der Adresse. Nur gelesen, nie mehr erzeugt: `#/bookmarks/12,234` (zeigt genau diese Spaces, speichert nichts), `?bookmarks=12,234` (Favoriten ergänzen), Kurz-Link `#/<ID>` (Push, Begrüßungskarte), `#/stadt`. Ablauf: `handleRoute()` liest, `updateAddress()` schreibt; eigene Änderungen erkennt `_ownHash`, zusammengehörige Änderungen klammert `_withoutAddress()` (ein Verlaufseintrag). Entscheidung: ADR-014. Wächter: `tests/routing.test.js`, `tests/route-hash.test.js` | `RoutingManager`, `appContext.routingManager` |
| `data-store.js` **Zahnrad, Zoom-Reset und `.settings-switcher` (Leiste oben rechts; Teil des Settings-Designs, enthält Zoom-Reset, Zahnrad und die Meldung (`.greeting`); das aufgeklappte Menü darin heißt `.settings-popover`) sind Teil des ersten Paints:** ihre Basis-Regeln stehen in `main-layout.css` (blockierend), nicht in `main-components.css` (lädt nicht-blockierend) — sonst erscheinen die per JS angelegten Knöpfe kurz als eckige Standard-Knöpfe oben links. | Zustand der Einstellungen (Sprache, Farbschema), Knöpfe oben rechts, Umzugslink `#s=…`; lädt das Menü beim ersten Klick nach | `DataStore` |
| `settings-menu.js` | Einstellungs-Menü (lazy, `SettingsMenu`): öffnen/schließen (×, Escape, Klick daneben), Klicks über `onPick('mode', …)` je `data-<name>`, `refresh()` setzt Texte und aktive Knöpfe nach Zustand. Zeilen: Sprache, Farbschema, Clustern, Navigation, **Meldungen**, gespeicherte Einstellungen, **„Mehr zu makerspac.es“** (fünf Overlay-Bereiche, gleiche Icons und Namen wie die Reiter; Desktop immer offen, nur Touch eingeklappt). Test: `tests/browser/settings.test.js` | `SettingsMenu` |
| `settings-view.js` | HTML des Menüs (Leaf, ohne Verhalten); Texte tragen ihren Schlüssel als `data-label`/`data-aria` — eine neue Zeile braucht nur hier einen Eintrag | `menuHtml`, `LANGUAGES` |
| `settings-dialogs.js` | QR-Code-Dialog (Umzugslink) und Rückfrage „Alle löschen“ | `showQrDialog`, `confirmAt` |
| `bookmark-manager.js` | Favoriten (`makerspace_bookmarks`) + Gedächtnis der hier gelöschten (`makerspace_bookmarks_removed`, damit ein Umzugslink sie nicht zurückbringt; „Einstellungen löschen“ leert beides) | `BookmarkManager`, `appContext.bookmarks` |
| `datasync.js` | ConsentManager (localStorage-Wrapper); übernimmt beim Laden den Umzugslink `#s=…` (vor BookmarkManager und i18n) | `consent`, `REMOVED_KEY`, `appContext.consent` |
| `nearby-header.js` | „Spaces in der Nähe“ (lazy im Leerlauf): Auslöser (Rechtsklick, Klick, langes Tippen), Ablauf und Zustand (Mittelpunkt, Umkreis, Treffer nach Entfernung, Adresse über Photon). Start-Umkreis = kleinster mit ≥ 2 Treffern; Öffnen löscht Suche und alle Filter. Test: `tests/browser/nearby.test.js` | `NearbyHeader`, `appContext.nearbyHeader` |
| `nearby-popover.js` | Desktop/Tablet: Fenster mit Regler und Liste (verschieben, Höhe, Tastatur); `placeClear` hält es neben oder unter der Suchspalte. **Verkleinern des Umkreises** (`reselect`): bleibt der markierte Space in der Liste, bleibt er markiert; fällt er heraus, wird nichts anderes markiert — die Liste zeigt alles von oben, wenn sie hineinpasst, sonst scrollt sie zum letzten verbliebenen Eintrag | `NearbyPopover`, `placeClear` |
| `nearby-panel.js` | Handy: Panel im `.search-container` + Treffer im Dropdown (`searchHeader._nearbyMode` unterdrückt dort das Filter-Rendering) | `NearbyPanel` |
| `nearby-radius.js` | **Umkreis-Regler** „Umkreis (km)“, Werte und Pille ohne „km“; **Pfeile ‹ ›** (Buttons in der Pille) an den Enden weg, beim Ziehen aus; ein Schritt = `steppedRadius` (auch ← →); `PILL_EDGE` (21 px) richtet Pille und Beschriftungen aus | `radiusSliderHtml`, `connectSlider`, `moveSliderTo`, `steppedRadius` |
| `nearby-circle.js` · `nearby-hint.js` · `long-press.js` | Suchkreis (zeichnen, animieren, mit der Maus verschieben; beim Ziehen bleiben alle Mausereignisse bei ihm, der Klick nach dem Loslassen wird geschluckt: Über einem Pin gälte er sonst der Karte und schlösse „In der Nähe“) · Hinweis am Mauszeiger · langes Tippen (iOS-fest, Leaf) | `SearchCircle` · `NearbyHint` · `onLongPress` |
| `overlay-loader.js` | Lazy-Loader für das „+“-Overlay (Add Space / Embed / About): `initOverlayTrigger()` (Klick auf „+“, Vorladen bei pointerdown/hover) und `openOverlayTab(tab, { editId })` (`editId`: Space direkt im Bearbeiten-Modus vorbelegt, z. B. vom Popup-Stift) (Einstellungs-Links); lädt `embed-overlay.js` (+ Formular, siehe `space-editor.js`) erst bei Bedarf **`/?overlay=changes`** (Link „Änderungen“ im Admin) öffnet das Overlay direkt auf dem Reiter „new“ (`openEditFromUrl`, Parameter wird entfernt). | `openOverlayTab`, `initOverlayTrigger` · **`openEditFromUrl()`**: `/?edit=ID` öffnet das Overlay im Bearbeiten-Modus für diesen Space (wartet auf die im Hintergrund nachgeladenen Details; aufgerufen aus `map.js` nach Phase `app`; Link „Eintrag bearbeiten“ im Admin-Reiter „Spaces“); **`loadQrCode()`** lädt `libs/qrcode.min.js` erst für die QR-Dialoge (Einstellungen, Favoriten-Sync) — nicht mehr bei jedem Start |
| `layout-mode.js` | SSOT der Layout-Modi: `isTouch()` (= `'ontouchstart' in window`), `isMobileUI()`/`isTablet()`/`isPhone()` (Media-Queries wie im CSS, per Test mit dem CSS abgeglichen) `placePopover()` (Platz der Filter-Popover am Pill, immer ganz im Viewport) und `gridSpec()` (Grid-Maße der Dropdown-Seiten: Phone 2×3 à 40px, Tablet Hochformat 4×4, Querformat 6×2, Zeilenhöhe `TABLET_ROW_H` = 44px); Leaf, keine Abhängigkeiten | `isTouch`, `isMobileUI`, `isTablet`, `isPhone`, `gridSpec`, `currentGridSpec` |
| `dropdown-pager.js` | Seitenweises Blättern im Dropdown (füllt die letzte Zeile auf; Raster, Nummern und Snap-Punkte macht `result-list.css`; Hoch/Runter 1×/2×/3×, Rand-Indikatoren, Mausrad) | `DropdownPager` (init aus `MobileFilterUI.init`) |
| `mobile-filter.js` | Mobile Filter-Sheet, Chip-Bar; setzt `--mobile-ui-height` und ruft danach `map.invalidateSize()` (rAF-koalesziert) — einziger Pfad, der die Kartengröße an die Bottom-UI-Höhe koppelt (auch bei visualViewport-Resize) | `MobileFilterUI`, `appContext.mobileFilterUI` |
| `i18n.js` | **Ein Mechanismus für alle Texte.** `t(pfad)` (Texte), `get(pfad[, sprache])` (strukturierte Werte: Listen/Objekte wie `about`, `changes`, `greeting`, `updateNotice`), `setLanguage()` (async, synchron wenn schon geladen). Lädt beim Start nur `data/lang.<L>.json` der gewählten Sprache (≈ 10 KB statt 65 KB `lang.json`), Bundles bei Bedarf (`loadBundle('overlay')` → `data/lang.<L>.overlay.json`), weitere Sprachen beim Wechsel (in dasselbe `translations`-Objekt gemischt); Rückfall auf `lang.json`; `load('./lang.json')` lädt wie früher alles (Embed) | `I18n`, `SUPPORTED_LANGS`, `langFileUrl`, `resolveLanguage`, `appContext.i18n` |
| `zoom-manager.js` | Map-Zoom-Steuerung, Auto-Zoom; ein Polygon-Fit für alle Geräte (`fitView`): alle Pins einzeln in der Freifläche (Karte minus Logo minus Suche/Liste/Zahnrad). **Zoom-Anzeige** (`/zoom` im Suchfeld oder Rechtsklick/Long-Press aufs Zahnrad): `#zoom-indicator` zeigt die Stufe (`formatZoom`: ganze Stufen ohne, sonst eine Nachkommastelle — auch am Desktop kann der Zoom nach Auto-Zoom gebrochen sein) **am Mauszeiger** (rechts unten) bzw. **am letzten Berührpunkt auf der Karte** (Touch: über dem Finger, bei Pinch die Mitte beider Finger; Kompatibilitäts-Mausereignisse nach Touch werden 800 ms ignoriert); Start in der Kartenmitte. Nur für die aktuelle Sitzung (nichts gespeichert: nach Neuladen aus). Änderungen als Event `zoomIndicatorChange` (`detail.active`); der Chip „zoom“ in der Suchleiste bzw. Phone-Karte zeigt nur den Zustand und schaltet aus (Zahl steht nicht im Chip: die Suchzeile ist nicht immer sichtbar). Beim Ausschalten `map.off('zoom zoomend', handler)` nur mit Handler (ohne würde Leaflet alle Listener dieser Events entfernen) | `ZoomManager`, `appContext.zoomManager`, `computePolygonFit()`, `findFitTranslation()`, `isZoomCommand()`, `isZoomCommandPrefix()`, `formatZoom()` |
| `embed.js` | Embed-Karte (iframe-Standalone, lädt nur in embed.html) `#embed-sidebar` hat rundum ein Schatten-Polster `--embed-pad` (32 px, ≥ Schattenreichweite des Logos), um das Polster nach links/oben versetzt; Polster ist `pointer-events: none`, damit es die Karte nicht blockiert. **Maus/Tastatur-Mutex** (`setupInputMutex`, wie `listing-core.js`): in der Liste ist nur EIN Eintrag markiert, das zuletzt benutzte Gerät gewinnt (Tastatur: `pointer-events: none` auf den Einträgen; Maus: überfahrener Eintrag trägt `.active`, beim Verlassen zurück zum gewählten Space). **Sprache:** `&lang=` (de, en, fr, it, nl, da, uk; `embed-loader.js`: `data-lang`), sonst Sprache des Landes, in dem der Space liegt; die Vorschau im „+“-Fenster übergibt die eingestellte Sprache. Eigene Texte in `lang.json` → `embedMap` (Bundle `overlay`), Ländernamen aus `countries`. | `EmbedMapExtended` |
| `embed-overlay.js` | Overlay (lazy über `overlay-loader.js`) mit **fünf festen Reitern**: `addspace` (add), `editspace` (edit), `embed`, `about`, `changes` (news, Icon Zeitung). **add und edit sind zwei Reiter, ein Panel** (`PANEL_OF`): der Reiter bestimmt den Modus (`setEditMode` in `space-editor.js`); es gibt keinen Umschalter mehr, die Reiter behalten ihren Namen. Einstieg über den Popup-Stift: `openOverlayTab('editspace', { editId })`. **Suchzeile (edit):** Fokus und erneuter Klick zeigen sofort die Trefferliste (bei gewähltem Space alle Spaces, Text markiert) — kein ×-Knopf. **Auswahl in der Trefferliste öffnet sofort das Formular** (`chooseSpace`, kein extra Knopf; neue Eingabe verwirft die Auswahl). Bis 899 px (Phone + Tablet hochkant) zeigen die Reiter nur Icons, nur der aktive sein Wort (`aria-label`/`title` an allen) **Unterkante:** `--modal-radius` (40 px) bestimmt Außen- und Kopf-Radius; der Scroll-Bereich reicht bis zum unteren Rand und folgt der Rundung (`border-radius`), weiches Ausblenden per `mask-image` nur an seiner Unterkante (28 px, gleiches Polster unten) — keine Überlagerungsfläche, keine Fußzeile, kein Extra-Polster unter dem Senden-Knopf. Inhalte der Reiter: `overlay-panels.js`, `space-form-view.js`, `changes-panel.js`. | `openOverlayTab` |
| `popup-builder.js` | Gemeinsamer Popup-HTML-Builder (main map + embed); `editable: true` (nur Hauptkarte) rendert in der Titelzeile (`.popup-title-row`, direkt hinter dem Namen-Link, vor dem Lesezeichen) den Stift `.popup-edit`. Aufbau nach Bedeutung: Was? = Name + Werkstätten, Wann/Wo? = weißes Feld `.popup-visit` | `buildPopupHTML()` |
| `popup-scale.js` | lazy: Popups wachsen aus der Pfeilspitze und schrumpfen dorthin (nur über `popupopen`/`popupclose`/`popupdismiss`/`popupstay`, ohne Bedienlogik; `.popup-leaving` fängt nichts ab) | `initPopupScale` |
| `smooth-zoom.js` | Lazy: Mausrad/Trackpad zoomen stufenlos (setzt `zoomSnap` auf 0); nutzt interne Leaflet-Funktionen (`_move` u. a.) | `initSmoothZoom` |
| `demo-mode.js` | Attract-/Kiosk-Demo (DemoMode, OpenDemoMode, TodayDemoMode) | `DemoMode`, `OpenDemoMode`, `TodayDemoMode` (export) |
| `error-monitor.js` | Dev-Tool, Fehler-Overlay, globales Error-Logging | `errorMonitor` (export) |
| `spaceapi-static.js` | SpaceAPI-Status-Verarbeitung | `StaticSpaceAPI` (export) |
| `space-form-view.js` | HTML des Formulars, aus wenigen Bausteinen (`heading`, `label`, `requiredText`, `options`) und einer Funktion je Abschnitt; `WORKSHOPS` aus `workshop-types.js` | `spacePanel`, `WORKSHOPS` |
| `space-editor.js` | Verhalten des Formulars: `searchSpaces` (ID, PLZ, Name, Stadt), Trefferliste, `chooseSpace` (merken und sofort vorbelegt öffnen; neue Eingabe verwirft die Auswahl und blendet das Formular aus), `setEditMode` (vom Reiter), Schnappschuss für den Vergleich beim Absenden | `initSpaceEditor`, `searchSpaces` |
| `space-submit.js` | Absenden als GitHub-Issue. Mit Admin-Token (`localStorage['admin-pat']`, FGT/PAT aus `/admin/`; Issues-Write genügt) direkt per REST (`createIssueWithToken`), sonst öffnet sich der vorbefüllte GitHub-Issue-Tab; schlägt der Token-Weg fehl → Tab. Änderung: nur geänderte Felder | `submitSpace`, `adminToken`, `createIssueWithToken` |
| `address-fields.js` · `address-lookup.js` · `location-map.js` | Adresse im Formular: Vorschläge und gegenseitiges Ergänzen von Ort, PLZ, Straße (DOM) · Abfragen an OpenPLZ und Photon (kein DOM, Fehler → leeres Ergebnis) · Karte mit Pin ↔ Koordinaten ↔ Adresse. Abläufe mit nachgebauten Diensten: `tests/browser/add-space.test.js` | `initAddressFields` · `citiesLike`, `postcodesOfCity`, … · `initLocationMap` |
| `overlay-panels.js` · `overlay-texts.js` · `debounce.js` | HTML von Reiterleiste, „embed“, „über“, „news“ samt Kopier-Vorlagen · Text-Kurzformen `t`/`ti`/`ts` · `debounce(fn, ms)` mit `cancel()` (Leafs) | `tabBar`, `embedPanel`, `snippets` … |
| `sw.js` | Service Worker: Cache-First (Libs/CSS/JS; der App-Cache der **Vorversion** bleibt als Rückfall, weil nach einem Update beim ersten Aufruf noch die alte Seite läuft und nachlädt; Wächter `sw-previous-version.test.js`), SWR (HTML), **Netz zuerst mit Cache-Rückfall `networkFirstFresh`** für Daten-JSON (`spaces-all`, `changes`, `locations`; Timeout 2 s, `cache: 'no-cache'`) und `status.json`. Install legt `spaces-all.json` gleich mit ab. `.htaccess`: Daten `no-cache` (ETag/304) statt 10 Min. **Push:** `push`/`notificationclick` zeigen/öffnen die Meldungen (ADR-011). **Update-Kette:** `deploy.yml` erhöht `VERSION` bei JEDEM Deploy mit geänderten App-Dateien (nicht nur 1× täglich) → neues `sw.js` → Install/Precache + „Veraltet“-Toast, „Neu laden“ genügt (PWA nie neu installieren). Kachel-Cache hat eigene `TILES_VERSION` (bleibt bei Deploys erhalten). | `networkFirstFresh` |
| `tools/fetch-spaceapi-status.js` | **Node.js** Cron-Script — SpaceAPI-Endpunkte abfragen → status.json (höchstens 15 gleichzeitig, 15 s je Versuch, 2 Versuche, 90 s je Lauf; nur fällige Spaces, `tools/lib/status-plan.js`; kein Space erreichbar → Exit 1, kein Upload) | — |
| `tools/lib/fetch-pool.js` | **Node.js** — Abfragen mit begrenzter Parallelität, Zeitlimit inkl. Antworttext, echtem Abbruch (Nutzer: `tools/fetch-spaceapi-status.js`; ADR-012) | `mapLimit`, `fetchText`, `errorText` (export) |
| `tools/build-spaces.js` | **Node.js** Build-Script — locations.json + loc-enrichment.json → data/*.json | — |
| `tools/spaceapi-directory-sync.js` | **Node.js** Cron-Script (wöchentlich) — directory.spaceapi.io mit loc-enrichment.json abgleichen → Issues `SpaceAPI: <Name>` (Label `data-update`) | `normalizeUrl`, `matchSpace`, `buildProposals`, `isAlreadyProposed`, `buildIssueBody` (export) |
| `tools/lib/crawl-original.js` | **Ursprünglicher Crawler-Fund (pure, Admin + Crawler):** ändert der Admin einen Vorschlag, merkt `markOriginal` den Originalblock einmalig als Zeile `**Crawler-Fund:** "…"` im Issue; `decideProposal` vergleicht neue Funde auch damit (`originalOf`) → derselbe Fund wird nach einer Änderung nicht erneut vorgeschlagen | `markOriginal`, `originalOf` |
| `tools/weekly-crawler.js` + `tools/lib/weekly-extract.js` | **Regelbasiert, ohne KI:** Weekly-Treffen (Wochentag 0=So…6=Sa, HHMM) und **Vereinsgründungsdatum** (nicht erstes Treffen/erster offener Tag/Umzug – `NOT_FOUNDING_RE`; „Eröffnung“ bleibt erlaubt; Jahr → YYYY0101) aus Website + Unterseiten; nur Konfidenz „high“ wird vorgeschlagen; füllt standardmäßig nur Platzhalter (`--force`: auch Abweichungen). Issues `Treffen-Daten: <Name>` (Label `weekly-data`), Entscheidung über `decideProposal` (kind `weekly`, `deltaKey`) | `crawlSpace`, `buildIssue`, `extractWeeklyCandidates`, `extractInit`, `weeklyDelta` |
| `tools/apply-weekly-issues.js` | `Treffen-Daten:`-Issues → `weekly` in loc-enrichment.json, `space.init` in locations.json (+ `space.edited.latest`); prüft jeden Vorschlag vorher (`validateWeekly`); Modi dry-run / apply / `--only-ok` | `parseIssue`, `validateWeekly` |
| `tools/dead-site-crawler.js` | Findet Spaces, deren Website es nicht mehr gibt (Domain weg, geparkt, Seite 404) → Issue `Deaktiviert:` **ohne** `ok`, Grund steht im `/admin/` unter dem Häkchen. Erst nach 5 nicht direkt aufeinander folgenden Tagen, je Tag zwei Prüfungen (`countDay`; Tage nur im Actions-Cache `dead-sites-memory`). Störungen und umgezogene Adressen nur im Bericht des Laufs. Antwortet die Website wieder, schließt der nächste Lauf den eigenen Vorschlag. Workflow `dead-site-crawler.yml`, jeden zweiten Tag | `judge`, `checkSite`, `countDay`, `buildIssue` |
| `tools/apply-disabled-issues.js` | `Deaktiviert:`-Issues (Label `data-update` + `ok`, aus dem Admin) → `disabled: true` in locations.json bzw. Feld löschen; Schritt in `apply-all-issues.yml`. **Wirkung von `disabled`:** `isActive` (enrichment-merge.js) filtert in `tools/build-spaces.js` (Karte, Liste, Embed, Push-Plan) und `loadMergedLocations` (Crawler); auch Status-Abfrage, SpaceAPI-Verzeichnisabgleich, Changelog und Sitemap lassen deaktivierte Spaces weg. Daten bleiben gespeichert. |
| `changes-panel.js` | Overlay-Reiter **„new“** (Leaf, lazy über `embed-overlay.js`): Texte in 7 Sprachen (en = „new“), `groupByMonth`, `renderChanges` — Einträge nach Monaten wie ein Blog; je Tag das Datum einmal, darunter eine je Tag nummerierte Liste, mehrere Änderungen an einem Space am selben Tag in EINER Zeile (Komma getrennt, z. B. „Wöchentliches Treffen ergänzt, 8 Werkstätten ergänzt“; Genus/Plural je Sprache); Klick auf den Space-Namen schließt das Overlay und öffnet den Space (`searchHeader.handleItemClick`). Am Smartphone steht der kurze Text (wie bei add/embed/about) | `renderChanges`, `groupByMonth`, `changeLabel` |
| `tools/only-values.js` | Nur Farben, Deckkraft oder Texte seit dem letzten Stand? Dann veröffentlicht `deploy.yml` ohne Browser-Tests (im Zweifel mit; Wächter `tests/only-values.test.js`) | `reasonAgainst`, `maskCss` |
| `tools/build-changelog.js` + `tools/lib/changelog.js` | Dazu besondere neue Funktionen aus `lang-once.json` (je Eintrag `d` und der Text je Sprache; einmalige Texte, darum nicht in `lang.json`; ohne Link; nur wirklich Besonderes mit direktem Nutzen eintragen, nichts Technisches wie Suchmaschinen-Seiten). Erzeugt **`data/changes.json`** (Reiter „new“) bei jedem Deploy (`deploy.yml`, `fetch-depth: 0`) aus der Git-Historie von `locations.json`/`loc-enrichment.json`: neuer Space, Name, Adresse (nur Adressfelder; Koordinaten werden nie genannt), Website, Zielgruppe, Weekly, Workshops (mit Anzahl `n`), Kalender, SpaceAPI (hinzu/geändert/entfernt); Datumsstempel zählen nicht, Massenänderungen (> 25 Spaces je Commit) und der Import-Commit werden ausgelassen. Nur echte Änderungen ab Beginn der Historie (22.11.2026) | `diffSpaces`, `buildEntries`, `buildFromGit` |
| `tools/lib/edit-stamp.js` | Setzt `dates['space.edited.latest']` (Berliner Datum, YYYYMMDD); genutzt von allen drei Apply-Skripten und `.github/workflows/stamp-edit-date.yml` (stempelt beim Merge von `add-space-id-*`-PRs; Update-PRs stempelt `update-makerspace-pr.yml`) | `berlinToday`, `stampEntries`, `stampLocationsFile` |
| `tools/apply-calendar-issues.js` | **Node.js** — `Kalenderlink:`-Issues → `events` in loc-enrichment.json; füllt nur Lücken, außer das Issue trägt `**Modus:** ersetzen` (vom Admin): dann ersetzen bzw. bei leerer URL entfernen; stempelt `space.edited.latest` | `parseIssue` (export) |
| `tools/apply-workshop-issues.js` | **Node.js** — freigegebene (Checkbox oder Label `ok`) `[Workshop-Daten]`-Issues → `workshops` in loc-enrichment.json; füllt nur Lücken, außer das Issue trägt `**Modus:** ersetzen` (vom Admin): dann ersetzen/entfernen (leere Liste löscht den Schlüssel) | `parseIssue`, `isApproved` (export) |
| `tools/apply-spaceapi-issues.js` | **Node.js** — offene `SpaceAPI:`-Issues → `spaceapi.endpoint` in loc-enrichment.json, Issues schließen; `--only-ok` = nur Label `ok` + Live-Check des Endpoints (ungültig → Kommentar, Label entfernt) | `parseIssue`, `applyProposal`, `filterOk`, `isValidSpaceApi`, `checkEndpoint` (export) |
| `404.html` | Fehlerseite (`.htaccess` `ErrorDocument 404`): Adressen ohne Dateiendung (`/germany`) → Karte (`/#/germany`); fehlende Dateien und interne Ordner zeigen nur die Meldung. Wächter: `tests/error-page.test.js` | — |
| `admin/index.html` + `admin.js` + `admin.css` | Rahmen der Review-Seite `/admin/` (statisch, `noindex`, nicht verlinkt, SW fängt sie nicht ab; ADR-006): Anmeldung (PAT im localStorage → GitHub-REST), Prüfer/Rolle, Datenstand, Toasts, **„Übernehmen“** (`apply-all-issues.yml`; ok-Zahl `state.ok` aus den offenen Issues, Selbststart ab 10 oder nach 1 h, frühestens 15 min nach dem letzten Start, damit ein fehlgeschlagener Lauf nicht in Schleife neu beginnt) und Listen-Reiter (Pull Requests, Neu, Änderung, Daten, Kalender ohne Fund, Sonstige) sowie **„Probleme“** (Workflow-Fehler 24 h, >2 h hängende `ok`-Issues) — nur Anzeige + Link, nur sichtbar wenn etwas offen ist. Geprüft wird ausschließlich im Reiter „Spaces“ (`spaces.js`). Daten direkt über die GitHub-API (nicht `raw.githubusercontent.com`, dort ~5 min CDN-Cache), Aktualisierung bei Fokus, alle 2 min, nach „Übernehmen“ und per ↻. Vor dem Start fragt `index.html` alle Admin-Module beim Server nach (Liste `files` = Import-Graph) | — |
| `tools/scan-workshop-url.js` | **Node.js** — liest eine URL mit dem Workshop-Crawler (`crawlSpace`, exportiert) aus und kommentiert das Issue mit den erkannten Typen (Workflow `scan-workshop-url.yml`, gestartet von `/admin/`; die Seite löscht den Kommentar wieder) | `summarize` (export) |
| `tests/validate-enrichment.js` | Schema-Prüfung von `loc-enrichment.json` (IDs, Workshop-Typen, URLs, weekly); `validateProposal` prüft einen Vorschlag isoliert (nur Fehler der eigenen ID) — von den Apply-Skripten **vor** dem Schreiben/Schließen genutzt; Teil von `npm run validate` | `validateEnrichment`, `validateAfterPatch`, `validateProposal`, `rejectionComment`, `isHttpUrl` |
| `tools/measure-start.js` | `npm run perf`: Startarbeit (blockierte Zeit, längste Aufgabe, Zeit bis zur Liste) auf 4× gedrosselter CPU, mehrere Stände abwechselnd. `DEVICE=desktop`, `RUNS=n` | — |
| `fonts/` · `tools/subset-font.sh` | Roboto SemiBold, auf die genutzten Zeichenbereiche verkleinert (lateinisch 24 KB; kyrillisch 11 KB, lädt nur bei Bedarf per `unicode-range`). Vollständige Schrift: `tools/font-originals/` | — |
| `tools/build-site.js` | **Ausgelieferte Fassung (ADR-016):** baut in einer Kopie der Website `js/<name>-<PRÜFSUMME>.js` (Startpfad in 6 Dateien, Lazy-Module einzeln) und `css/<name>-<PRÜFSUMME>.css`, ein eigenes Paket für Admin (`admin/admin-<PRÜFSUMME>.js`, teilt online kein JS mit der Karte), passt die Seiten und `sw.js` an und entfernt die Quelldateien aus der Kopie (außer `embed-loader.js`, `admin/reset.js`). Ansehen: `mkdir /tmp/site && OUT=/tmp/site DRY_RUN=1 tools/publish-live.sh`. Wächter: `tests/build-site.test.js` | `buildSite` (export) |
| `tests/browser/` · `tools/visual-diff.js` | **Sicherheitsnetz:** `app.test.js` bedient die Seite im echten Browser wie ein Besucher (Start, Suche, Filter + Adresse, Popup, Favoriten, Umzugslink, Overlay, Umkreis, Phone, Tablet, Einbettung, Admin, offline); jeder Skriptfehler und jede fehlende Datei zählt als Fehler; prüft nur Sichtbares und sucht seine Beispiele in den Daten. `_site.js` = Browser, Webserver (wie `.htaccess`), fester Status und Uhrzeit; `SITE_DIR=<Ordner>` prüft einen gebauten Stand. `visual-diff.js` vergleicht 28 Ansichten Bildpunkt für Bildpunkt mit einem anderen Stand. Braucht `playwright-core` (devDependency) und das Chrome der Maschine | — |
| `.github/actions/validate-data/` | Composite-Action: installiert die Pakete, dann `npm run validate:ci` (Daten + **alle** Unit-Tests), Log nach `$RUNNER_TEMP`; von `deploy.yml` (vor dem Veröffentlichen), `validate.yml` (nur PRs), `apply-all-issues.yml`, `stamp-edit-date.yml`, `update-makerspace-pr.yml`, `add-makerspace-pr.yml` genutzt | — |
| `tools/lib/crawl-selection.js` | Gemeinsame Crawler-Logik: verschmolzener Ist-Stand (`enrichment-merge.js`) und **inhaltliche Entscheidung** `decideProposal` — ein Fund wird nur vorgeschlagen, wenn er vom integrierten Stand UND vom jüngsten früheren Vorschlag abweicht (jede Art von Änderung: dazu/weg/anders); offene ältere Vorschläge mit anderem Inhalt werden ersetzt. Genutzt von `workshop-crawler.js` und `calendar-crawler.js` | `loadMergedLocations`, `decideProposal`, `proposalFromIssue`, `loadSpaceIssues`, `closeSuperseded`, `normalizeUrl`, `sameWorkshops` |
| `tools/auto-apply-check.js` | **Node.js** Cron-Script (alle 15 Min, `auto-apply-spaceapi.yml`) — startet `apply-all-issues.yml` (alle Arten in einem Lauf) ab 10 `ok`-Issues (alle Arten zusammen) oder 1 h nach der letzten Änderung | `decide`, `decideAll` (export) |
| `tools/lib/status-adapters.js` | **Node.js (pure)** — Status für Spaces **ohne SpaceAPI** (ADR-010): Adapter `html-style` (Pilot Fabulous St. Pauli, ID 43: `<body style="…background:red/green">November 25 03:01</body>`). Gilt nur als **offen/geschlossen** (grün/rot), nur der aktuelle Stand, kein Verlauf. Konfiguration in `loc-enrichment.json`: `spaceapi: { endpoint, adapter }`; `tools/fetch-spaceapi-status.js` (Cron) wählt den Parser nach `adapter`; Client unverändert. | `parseHtmlStyleStatus`, `adapterFor`, `parseChangeTime`, `STATUS_MAX_AGE_HOURS` |
| `tools/lib/status-plan.js` | **Node.js (pure)** — Takt der Statusabfragen (ADR-012): `isDue()` (Fehler-Abstände → Bestätigung nach Wechsel → Schichten nach Status und Ortszeit), `afterQuery()` (Zustand fortschreiben), `shownStatus()` (wie lange ein unbestätigter Status gilt). Zustand unter `#state` in `status-memory.json` (Actions-Cache). Tests: `tests/status-plan.test.js` | `push-due.js` |
| `tools/lib/status-freshness.js` | **Node.js (pure)** — **Alters-Regel für alle Status-Quellen** (ADR-010): ein „offen“ gilt nur, wenn der Sende-/Zeitstempel der Quelle jünger als `STATUS_MAX_AGE_HOURS` (**24 h, global, nicht je Space**) ist, sonst wird der Wert verworfen → unbekannt; „geschlossen“ wird nie verworfen. Zeitstempel: SpaceAPI `state.lastchange`, ThingSpeak `created_at`, Hamburg-Datum — **ohne Gedächtnis**; **Lebenszeichen:** ist `state.lastchange` alt, aber ein **Anwesenheits**-Sensor-`lastchange` (`sensors.people_now_present` / `door_locked`; Temperatur & Co. zählen nicht) jünger als 24 h, bleibt „offen“ gültig (`extractSensorTime`, `rescuedBy: 'sensor'`). Nur wo ein „offen“ gar keinen Zeitstempel liefert (unumgänglich): Gedächtnis der **letzten zwei Signaturen** (Last-Modified bzw. Prüfsumme) mit Erstsehen; unverändert > 24 h → unbekannt. Das Gedächtnis ist **nicht öffentlich** (`status-memory.json` nur im Actions-Cache von `update-status.yml`, gitignored, weder in `status.json` noch per FTP). Der Cron prüft bei jedem Lauf neu; ein wieder frischer Zeitstempel macht „offen“ wieder gültig. | `decideFreshness`, `extractSignalTime`, `applyOpenAgeRule`, `updateMemory` |
| `tools/lib/issue-close.js` · `tools/close-deferred.js` | **Node.js** — `closeOrDefer(nr, text)`: mit `DEFERRED_CLOSE_FILE` nur vormerken (JSON-Zeilen), sonst sofort `gh issue close`; `close-deferred.js` schließt die vorgemerkten Issues erst nach Validierung + Push (apply-all) | `closeOrDefer`, `parseDeferred` |
| `admin/admin-lib.js` | Pure Logik der Review-Seite (Issue parsen, Body-JSON ersetzen, Vergleichszeilen) | `parseIssue`, `replaceEndpoint`, `buildComparison`, `distanceMeters`, `autoApplyDelay`, `parseWorkshopIssue`, `parseWorkshopList`, `replaceWorkshops`, `detectFromText`, `parseCalendarIssue`, `replaceEvents`, `classifyItem`, `groupInbox`, `parseScanComment` |
| `tools/enrich-newspace-issues.js` | Füllt offene Kandidaten (Workflow `enrich-newspace.yml`, von Hand): SpaceAPI-Verzeichnis, OSM `start_date`, Website (Werkstätten nur „high“, Treffen nur „high“, Gründung, Kalender, SpaceAPI). Nur leere Felder, unter `found` genannt; freigegebene Issues bleiben unberührt. „Kandidaten“ zeigt alle Eigenschaften unter „Weitere Eigenschaften (auch später)“; `apply-newspace-issues.js` schreibt sie nach `locations.json` und `loc-enrichment.json` | `matchDirectory`, `findLinks`, `mergeFound` |
| `admin/pane.js` | **Seitenfenster** rechts mit ziehbarem Trenner, eines für alle Reiter: `movePane` hängt es ins Layout (`.sp-layout`) des aktiven Reiters. „Spaces“: Webseite des Space; „Kandidaten“: die eingetragene Website; Listen-Reiter (z. B. „Sonstige“): Seite des genannten Space bzw. erster fremder Link (`itemPage`). Unter 1100 px / Touch keines, Links öffnen im neuen Tab | `loadPane`, `clearPane`, `pageLink`, `movePane`, `initPane` |
| `admin/swap.js` | Nach jeder Entscheidung (Reiter „Spaces“ und „Kandidaten“) ist die Seite 300 ms leer, dann steht der nächste Eintrag da; bis dahin nimmt die Seite keine weitere Entscheidung an | `swap` |
| `admin/candidates.js` | **Reiter „Kandidaten“** (nur sichtbar, wenn offen): neue Spaces aus „Neuer Space:“-Issues (Label `new-space`, JSON-Block, flach) nacheinander prüfen; **Pflicht: Name, Website, Adresse** (Straße, PLZ, Ort, Land; Hausnummer nicht) **und Koordinaten** — sichtbar mit Karte (`admin/candidate-map.js`, lädt Leaflet erst hier: Pin ziehen/klicken, „Pin aus Adresse“); nur die Art ist eingeklappt; Fehlendes wird per Photon-Umkehrsuche aus den Koordinaten vorgeschlagen. `y` freigeben (Label `ok`) · `ä` später · `n` verwerfen. Prüfregeln in `admin-lib.js` (`newSpaceErrors`: Pflichtfelder, Europa, Dublette = gleicher Name + Stadt, oder < 50 m mit gleicher Website bzw. gleichem Namen; sonst im selben Haus nur ein Hinweis). `tools/apply-newspace-issues.js` vergibt die IDs erst beim Übernehmen (höchste + 1, offene Zweige `add-space-id-N` zählen mit) und läuft in `apply-all-issues.yml` mit; Titel „Neuer Space:“ ist von der Formular-Prüfung ausgenommen | `renderCandidates` |
| `admin/spaces.js` · `spaces.css` · `spaces-lib.js` | **Reiter „Spaces“ (erster Reiter, Standard; ADR-009):** ein Space = eine Karte mit allen Eigenschaften (Workshops, Kalender, SpaceAPI, Treffen/Gründung), offene Vorschläge vorbelegt, jede Eigenschaft änderbar; Entscheidung pro Space (`y` übernehmen · `n` verwerfen · `ä` später · `z` rückgängig · `←` `→` Bearbeiten-Auswahl durchschalten, ohne Umbruch); Quell-Icons, gelbe Hervorhebung wichtiger leerer Felder (> 35 % gefüllt), Freitext (`analyzeFreeText`) wertet eingefügten Text/URLs sofort aus: Workshops, Treffen (nur 30-Minuten-Raster), Gründung, Kalender-/SpaceAPI-URL; einzelne Website-URL per Server-Scan. **„Deaktiviert“ (letzte Zeile, Häkchen je Space)** blendet den Space überall aus; das Häkchen ist selbst die Eingabe (kein zweites „übernehmen“), keine eigene Bearbeiten-Auswahl (`noMode`). **Suche `#sp-find`** öffnet jeden Space per Name/ID, auch ohne offenen Vorschlag (`findSpaceId`, `state.pinned`). Läuft in `admin/index.html` (`#spaces-view` mit Seitenfenster `#sp-pane` + ziehbarem Trenner `#sp-split`: ID + Name und Quell-Icons öffnen dort die Webseite; Workshop-Typen als Raster, höchstens 5 Spalten; Login, Daten, Toasts, Übernehmen kommen von `admin.js`, Aufruf `initSpaces({ gh, toast, me, audit, data, bumpOk, onChange })`). Schreibt nur Issues (Body/Label/schließen/neu anlegen im Crawler-Format); Rückgängig stellt GitHub-Stand **und** Formular (Häkchen + Werte) wieder her. `spaces-lib.js` = reine Logik (`displayValue`/`weeklyWriteValue`: Teil-Vorschläge beim Treffen mit aktuellem Rest anzeigen, aber nur Geändertes schreiben; Wochentag `none` = „kein weekly“ → Issue `"weekly": null` → `applyWeeklyChanges` entfernt es; `groupBySpace`, `buildQueue`, `planDecision`, `newIssueBody`, `fillRates`, …), getestet in `tests/spaces-lib.test.js`. **Breite (≥ 768 px):** links eine schmale Spalte mit Eigenschaft, „Aktuell“, „übernehmen“ untereinander, der Rest gehört Eingaben und Belegen; Workshop-Raster bis 5 Spalten je nach Platz; Fundstellen = eine Zeile je Typ mit Textstelle (`evidenceByType` in `admin-lib.js`); jeder Vorschlag ist mit „Bisher“ (links) und „Neu“ (über der Eingabe) beschriftet, SpaceAPI zeigt darunter getrennt, was die neue Adresse meldet (`liveCompareRows`); schwach belegte Workshop-Typen (nur Vortrags-/Terminseite oder alter Einzeltermin, `weakEvidence`) sind gelb und nicht vorab angehakt, jede Fundstelle verlinkt ihre Quelle; Zeilen-Raster nur für `tr[data-key]` (Beleg-Tabellen sind verschachtelt). | `initSpaces`, `activate`, `planDecision` **Zeilen als Liste:** `show()` merkt die Eigenschaftszeilen in `state.rows` (key → `{tr, number}`); `readRows`, `rowEl` und der Stale-Check nutzen nur diese Liste, nie eine DOM-Abfrage nach `<tr>` (Beleg-Tabellen innerhalb der Zeilen haben eigene `<tr>`). **Feste Kopfzeile (Desktop):** `#bar` und `#sp-modebar` (Bearbeiten-Auswahl + Zähler/Prüfer/Stand/↻) bleiben beim Scrollen oben stehen; `trackStickyOffsets` (spaces.js) setzt `--bar-h`/`--sp-top`, das Seitenfenster klebt darunter. Phone: Leiste scrollt mit. (Der Scroll-Container ist `body`, nicht `window`.) **Kopfzeile im Spaces-Reiter:** Der Reiter-Knopf „Spaces“ ist dort ausgeblendet (nur als Rückweg aus Listen/Probleme sichtbar); Zähler („1 / 104“), Prüfer, Datenstand und ↻ stehen per `placeMeta` rechts in der zweiten Zeile (`#sp-modebar`/`#sp-meta-slot`), auf Phone darunter (Datenstand im Tooltip von ↻). Per `placeMeta` stehen der Titel „#ID Name“ (`#sp-title`, `#sp-link`) und **direkt dahinter** die Bearbeiten-Auswahl (`#sp-mode`) ganz links in der **ersten** Zeile von `#bar` (rechts Erledigt/Änderungen/…); die Meta-Angaben bleiben rechts in `#sp-modebar`; beide Zeilen bleiben beim Scrollen fest. Die Entscheider-Knöpfe (`.sp-actions`) kleben auf Desktop, Tablet und Phone unten (`position: sticky; bottom: 0`). **Weekly und Gründung sind getrennte Eigenschaften** (Zeilen „Wöchentliches Treffen“ und „Gründung“, je eigener Aktuell-Wert, eigenes Häkchen, eigene Bearbeiten-Radio-Option) mit **je eigenem Issue**: der Crawler legt `Treffen-Daten: <Name>` (nur `weekly`) und `Treffen-Daten: <Name> (Gründung)` (nur `space.init`) getrennt an und entscheidet je Eigenschaft (`decideProposal` kind `weekly`/`init`, `proposalFromIssue`). Alte kombinierte Issues werden beiden Zeilen zugeordnet und nur gemeinsam/unverändert entschieden (`planDecision`). **Belege & Prüfhinweise (`evidenceFor`):** direkt unter der Eingabe der jeweiligen Eigenschaft (in `#sp-rows`, Spalte „Eingabe“; dadurch zeigt jede Bearbeiten-Ansicht automatisch nur ihre eigenen Belege) – Fundstellen der Vorschläge (Workshops: Tabelle mit Zitat je Typ, Treffen/Vereinsgründung: Zitate mit Confidence), Kalender-Confidence, „zuvor nicht übernommen“ (letzter Bot-Kommentar, Label `problem`) und der SpaceAPI-Live-Vergleich (Name/Website/Koordinaten, gelb ab > 300 m, „space fehlt“) – dieselben Infos wie die Alt-Reiter, damit diese entfallen können. Nur `textContent`. **Buttons** (`y`/`ä`/`n`) nutzen die Status-Farben `--space-open/-unknown/-closed` unverändert. **Weitere Prüfer (ADR-009):** `claim`/`release` weisen den offenen Vorschlägen den Bearbeiter zu (Sperre 30 min), `buildQueue(…, locked)` schiebt fremd bearbeitete Spaces ans Ende; Identität/Rolle (`loadMe`: `/user` + `permissions`) und Prüfpfad-Kommentare (`audit`) kommen von `admin.js`, Reviewer ohne Schreibrecht sehen weder „Übernehmen“ noch „Probleme“. |

### Erzeugte Seiten (ADR-017)

`tools/publish-live.sh` ruft `tools/build-pages.js` auf: aus `data/spaces-all.json` entstehen `/de/…` (deutsch) und `/en/…` (englisch), je Land, Stadt, Werkstatt und Space,
dazu `sitemap.xml`. Texte `tools/pages/texts.js`, HTML `view.js`, Stil `page.css`, Skript für Status und „heute“ `page.js`. Nichts davon liegt im Repo; der Service Worker fasst sie nicht an.
Adressen, die es nicht mehr gibt, führen über `404.html` zur Karte. Die Startseite verweist per Tastatur-Link (`.skip-links`) und im „+“-Fenster (Über) auf die Übersicht.

### CSS

| Datei | Verantwortung | Definiert CSS-Vars? |
|-------|--------------|---------------------|
| `main-layout.css` | Basis-Layout, `#map`, `.title-bar`, `.search-container` | **Ja — zentrale Vars** (`--space-hover`, `--dropdown-bg`, etc.; Overlay add/embed/about: `--overlay-header-bg`, `--overlay-tab-bg`, `--overlay-tab-border`, `--overlay-intro-text`, `--overlay-sep` ; **hell und dunkel in drei Blöcken**, Regel: CLAUDE.md „Farben“, Wächter `tests/color-scheme.test.js`) |
| `tokens.css` | Design-Tokens (Radien, z-index-Leiter, Dauern, Grautöne `--grey-NN`, Breakpoint-Übersicht) | **Ja** (zuerst) |
| `main-components.css` | Sprechblasen (Microtip), Pins, Gruppen, Verbindungslinie, Statusfarben, Toasts, Zoom-Anzeige | Nein |
| `popup.css` | Popup am Pin (`popup-builder.js`): Rahmen, Titelzeile, Werkstätten, Termin, Adresse, Lesezeichen — auch `embed.html` | Nein |
| `greeting.css` | Meldung: Karte, Stapelkanten, Kreis (`favorite-greeting.js`) | Nein |
| `settings.css` | Einstellungs-Menü, „Mehr zu makerspac.es“, Sync-/QR-Dialoge — **lazy** (`overlay-loader.js ensureCss`: nach dem ersten Pin im Leerlauf, sonst vor dem ersten Öffnen; im DOM vor `main-responsive.css`, SW-Precache) | lazy |
| `overlay.css` | „+“-Overlay (add/edit/embed/about/news) — **lazy** (`ensureCss` beim Öffnen bzw. im Leerlauf) | lazy |
| `main-responsive.css` | Responsive Overrides (`@media`) | Nein |
| `search.css` | Eingabezeile, Treffer-Zähler, Anzeige + Knopf in der Karte (Handy) | Nein |
| `result-list.css` | Trefferliste `#suggestions-dropdown` (`result-list.js`, `dropdown-pager.js`): Länder-Überschriften, Raster, Blätter-Knöpfe — blockierend, weil sie das Startbild formt | Nein |
| `category-bar.css` | Filter-Leiste am Desktop (`category-bar.js`) | Nein |
| `mobile-filter.css` | Filter-Fenster und Chip-Leiste auf Handy/Tablet (`mobile-filter.js`) | Nein |
| `listing-core.css` | Listing-Items, Hover-Animationen | Nein |
| `nearby.css` | Nearby-Popover, Radius-Slider, Cursor-Hint | Nein |
| `styles-autocomplete.css` | Autocomplete-Vorschlagsliste | Nein |

**Aufteilung:** eine Datei je Bauteil, Name wie das JS-Modul. In jeder Datei: Grundregeln (Desktop) → Mobile-UI → Tablet → Handy. Neue Datei: `index.html` (Link + `noscript`),
`sw.js`, `LAYER_OF` in `tools/wrap-css-layers.js`, Ratsche `tests/css-debt.test.js`.
**Umbau absichern:** `tools/css-debt/dump.js` hält die berechneten Stile in 184 Zuständen fest (Desktop, schmales Fenster, Handy, Tablet, Einbettung; hell/dunkel), `diff.js` vergleicht zwei Fassungen.

---

## Datenschicht — Drei-Tier-Architektur

| Datei | Inhalt | Gepflegt durch | Im Git |
|-------|--------|---------------|--------|
| `locations.json` | **Nur Grunddaten**: `name, ID, loc, style, link, dates` (`dates`: `space.init`, `space.edited.latest`, je YYYYMMDD; strikt validiert) | Mensch | ✅ |
| `loc-enrichment.json` | Crawler-pflegbare Felder (workshops, events, spaceapi, weekly) — keine Datumsfelder | Crawler-Tools | ✅ |
| `status.json` | Live Open/Closed-Status | Cron (alle 5 Min, nur fällige Spaces) | ❌ |

**Merge-Regel:** `tools/build-spaces.js` kombiniert beide JSON-Dateien zur Build-Zeit.
Die Felder überschneiden sich nicht: `locations.json` enthält nur Grunddaten, `loc-enrichment.json` nur Ergänzungen (Validator lehnt Enrichment-Felder in `locations.json` ab, siehe ADR-008).

**Datumsfelder:** `dates.space.init` (**Gründung des Vereins bzw. Trägers**, nicht die Eröffnung eines Standorts; Platzhalter 20010000 = unbekannt) und `dates.space.edited.latest` (letzte Bearbeitung, Berliner Datum, kein Zeitanteil). Setzen: Update-/Add-Workflow beim PR, bestätigte Admin-Änderungen beim Übernehmen. `/admin/` zeigt den alten Stand als „Zuletzt bearbeitet“.

**Platzhalter-Erkennung:**
- `weekly.weekday === 9 && weekly.time === 0` → kein echter Wert
- `dates['space.init'] === 20010000` → kein echter Wert

**Workflow für neue Crawler-Daten:**
```
node tools/workshop-crawler.js --dry-json   → schreibt loc-enrichment.json
node tools/workshop-crawler.js --missing    → nur Spaces ohne Werkstätten und ohne offenen Vorschlag; folgt Ausstattungs-Links der Startseite (8 Websites parallel)
node tools/build-spaces.js                 → baut data/ neu (Merge findet hier statt)
git add loc-enrichment.json && git commit       → Commit
git push                                    → Deploy (CI baut data/ automatisch neu)
```

---

## CSS-Konventionen

### CSS Custom Properties (alle in `main-layout.css` definiert)

| Variable | Bedeutung |
|----------|-----------|
| `--space-hover` | Primärfarbe Hover/Akzent (Grün) |
| `--space-closed` | Rot (geschlossen) |
| `--dropdown-bg` | Dropdown-Hintergrund |
| `--popup-bg`, `--popup-text`, `--popup-muted`, `--popup-field` | Popup am Pin, flaches Popup, Namensliste am Kreis: Fläche, Schrift (hell schwarz, dunkel weiß), Werkstätten, Feld für Termin und Adresse |
| `--cluster-color` | Kreise auf der Karte (ohne Rand; 60–80 % Deckkraft je Größe) |
| `--dropdown-border` | Dropdown-Rand |
| `--dropdown-hover-bg` | Hover-Zustand |
| `--text-color` | Haupttext |
| `--text-muted` | Gedimmter Text |
| `--shadow-color` | Box-Shadow-Farbe |
| `--nearby-title` | Nearby-Header-Hintergrund |
| `--font-family` | Roboto SemiBold |
| `--mobile-ui-height` | Per ResizeObserver in mobile-filter.js gesetzt |
| `--focus-color` | Fokus-Umrandung, aktive Pills, Autocomplete-Highlights |

### Media Queries

| Breakpoint | Dateien |
|-----------|---------|
| Phone: `@media (max-width: 599px), (max-width: 767px) and (pointer: fine)` | mobile-filter.js, search.css, result-list.css, mobile-filter.css, main-responsive.css, nearby.css, overlay.css, styles-autocomplete.css |
| Tablet: `@media (min-width: 600px) and (pointer: coarse)` | main-layout.css, main-responsive.css, search.css, result-list.css, mobile-filter.css (Touch ab 600 px: auch iPad Hochformat mit Safari-Seitenleiste 756 px / iPad mini 744 px) |
| `@media (max-width: 899px)` | overlay.css — Overlay-Reiter nur Icons (aktiver zeigt sein Wort); eigene Schwelle, weil die vollen Reiter-Wörter ≈ 790 px Modalbreite brauchen und auf Tablets hochkant überliefen |
| `@media (prefers-color-scheme: dark)` | nur main-layout.css (Variablen, je ein Block für Gerät und Einstellung); Bauteile nutzen `var(--…)` |

**Regel:** Alle Mobile-only CSS-Änderungen im Phone-Block (Touch ≤ 599 px bzw. ohne Touch ≤ 767 px); Tablet ab 600 px Touch. Wächter `tests/breakpoints.test.js` (CSS = `layout-mode.js`). JS-Touch-Guards: `'ontouchstart' in window`.

---

## Kritische Muster

### Mobile/Desktop-Branching (JS)
```javascript
// Touch-Erkennung (Phone + Tablet) — IMMER so, nie window.innerWidth:
if ('ontouchstart' in window) { ... }
```

### Phase-Barrier (auf Daten warten)
```javascript
await appContext.waitFor('data');  // Blockiert bis locations.json geladen
```

### Module verbinden: Import oder `appContext`, nie `window`
Feste Abhängigkeiten werden **importiert**. Was erst zur Laufzeit entsteht (Karte, Daten, Oberflächen-Teile), steht als typisiertes Feld in `js/shared/app-context.js`.
Eigene `window`-Variablen gibt es nur noch eine: `window.app` = `appContext`, für Konsole, Browser-Tests und das Inline-Skript der Lupe in `index.html`
(Wächter `tests/no-globals.test.js`). Die Typprüfung (`jsconfig.json`, `globals.d.ts`) meldet nichts und muss bei null bleiben (`tests/typecheck.test.js`) — sie findet
umbenannte oder vergessene Felder, bevor jemand sie im Browser bemerkt.

### Schein um den Pin (Halo), Linie und Pins: drei Ebenen
| Ebene | z-index | Inhalt |
|---|---|---|
| Leaflets Schatten-Ebene | 500 | Schein (`pin-halo.js`) |
| `linePane` | 550 | Linie zwischen Listeneintrag und Pin mit Schweif (`connection-line.js`) |
| Leaflets Pin-Ebene | 600 | Pins und Kreise |

- **Schein:** `withHalo(icon)` gibt ihn als Leaflet-Schatten mit (`icon.createShadow`), ein SVG-Kreis mit Verlauf, 220 px, mittig hinter dem Pin-Kopf (Lage: `.pin-halo-box` in `main-layout.css`). Früher steckte er im Pin-SVG und lag damit über der Linie und über Nachbar-Pins. **SVG statt CSS-Verlauf:** ein `span` mit `z-index:-1`, Farbfunktion im Verlauf und `visibility`-Übergang war auf iOS-Safari nicht zu sehen.
- Farbe `--pin-halo-color` (hell 25 % Schwarz, dunkel 25 % Weiß), Deckkraft je Stützstelle aus `haloOpacity` (Smoothstep 0,7 → 0, ohne Knick). Sichtbar nur mit `.halo-on` am Karten-Container: `initPinHalo` schaltet bei `zoomend` ab `haloMinZoom` (14, wie `disableClusteringAtZoom`). Einblenden 0,8 s, Ausblenden 0,4 s. Beim Farbwechsel des Pins bleibt das Element.
- **Pin-Transparenz** (`AppConfig.settings.pinOpacity`) steckt als `<g opacity>` im Pin-SVG, nicht als `opacity`-Option am `L.marker`: die gäbe Leaflet auch an den Schein weiter. Die weiße 1-px-Kontur liegt ebenfalls im Pin-SVG.

### Linie vom Listeneintrag zum Pin (`connection-line.js`, Desktop)
Früher vier Teile (Eintrag, zwei SVG-Schweife, SVG-Linie), heute zwei: der Eintrag und **ein** `<svg class="connection-line">` in `linePane` mit zwei Pfaden: der Schweif als gefüllte Fläche, die Linie als Strich (`stroke-width` = Liniendicke, Farbe über `currentColor`).

**Beim Rollen der Liste (Rad, Trackpad) rollt das Skript selbst** (`rollInStep`, `search-header.js`): Sonst schiebt der Browser die Liste weiter, bevor gezeichnet ist, und der Schweif reißt ab (bei schnellem Rollen weit über eine Eintragshöhe). Preis: ein gerastetes Mausrad springt je Raste, statt weich zu gleiten. Nicht bei Listen mit Rasten (Handy, Tablet, Fenster bis 1024 px, „In der Nähe“).
- **Form:** `tailPath` = je Seite eine S-Kurve (an der Liste kurz, zur Linie hin ein langer runder Auslauf), 82 px, beginnt genau an der Listenkante. Die Linie ist **eine** Bézierkurve über die vier `guidePoints`. Sie beginnt schon `OVERLAP` = 28 px vor dem Ende der Verengung: diesen Teil (`linePath().bend`) zeichnet die Fläche mit abnehmender Dicke, den Rest (`linePath().stroke`, ein einziges `C`, per de Casteljau abgeschnitten) der Strich. `guidePoints`: an beiden Enden waagerecht, ohne gerades Stück. Erster Griff = ganze Breite; der zweite wird aus der sichtbaren Breite des zweiten Bogens berechnet (Wendepunkt bis Pin: 20 % der Breite, mindestens 60 px, höchstens die Hälfte). Ohne Breite (Pin unter, über, rechts vom Schweif) eine runde Kehre, stufenlos gemischt. Länger oder kürzer: `TAIL_WIDTH` und die zwei Griffe (−32, −30) in `tailPath`.
- **Rand und Schatten der Liste** liegen über der Karte und würden den Anfang des Schweifs abdunkeln. Dieses Stück malt der Rahmen selbst: `::after` an `.dropdown-main`/`.nearby-popover` mit derselben Form (`--tail`, `--tail-color`). Ein `::before` am Eintrag ginge nicht: die scrollende Liste schneidet es ab. Ein Dreieck unten links füllt die runde Ecke der Liste, wenn der Eintrag ganz unten steht.
- **Farbe** = Fläche des markierten Eintrags (`statusFillVar`), sonst sähe man die Naht.
- **Bewegung:** Die Linie zeichnet sich selbst direkt in Leaflets `move` neu (nicht erst im nächsten Bild, sonst reißt beim Ziehen eine Lücke auf), beim Zoomen in jedem Bild an der gezeigten Lage des Pins. Bewegt sich die **Liste** (Rollen, Verschieben), ruft diese `listingCore.updateConnection()` auf.
- `updateConnection()` braucht `listingCore.currentHoverItem`; nach einem Klick auf einen Eintrag also setzen. Eintrag aus der Liste gerollt = keine Linie.

### Popup: Hover-Karenz und Bearbeiten-Stift
- **Pin-Größe (Hover/Popup, `marker-manager.js` `syncPinBig`, `tests/pin-big.test.js`):** Es gibt **einen** Pin, keinen Hover-Icon-Tausch. Der Pin-Körper steckt im SVG in `<g class="pin-body">`; die Klasse `.pin-big` am Marker skaliert ihn per CSS (`main-layout.css`, 0,15 s) um die **Pin-Spitze** auf `PIN_BIG_SCALE` (1,4); der Schein bleibt fest. **Groß** ist ein Pin, solange die Maus auf dem Pin **oder** dem Listeneintrag ist **oder** das Popup offen ist (auch per Tap auf Touch); es gibt nur diese zwei Größen. Mit der Maus auf dem Pin erscheint das flache Popup (`popup-peek.js`), am selben Anker wie das ganze: beim Wachsen verrutscht nichts. `syncPinBig` ist der einzige Ort, der das entscheidet; aufgerufen aus `markerStateManager.setState` (`onChange`), `popupopen`/`popupclose` (`marker._popupShown`), `add` und nach jedem `setIcon` (Wrapper pro Marker; **gleiches Icon → nichts tun**, damit laufende Animationen nicht durch einen Neuaufbau des Elements abbrechen). Spaces ohne SpaceAPI (`.pin-nostatus`) färben sich beim Vergrößern in `--space-hover` (Blau), alle anderen behalten die Statusfarbe. **Verweilen auf dem Pin öffnet das Popup nie**, nur der Klick oder das Verweilen auf dem flachen Popup; ein weiterer Klick auf den Pin schließt es (Desktop: schrumpft zum flachen). In den ersten 0,4 s (`CLICK_GUARD_MS`) schließt der Klick nicht (Doppelklick) und die Links darin reagieren nicht (ein Klick, der noch dem flachen galt). Zu geht es auch per Esc, Klick ins Leere, anderen Pin oder Kreis. (Früher öffnete schon das Überfahren, und der Klick schloss es sofort wieder.) Beim Überfahren der Liste öffnet es weiterhin sofort (`popupDelayMs` 0). Embed: `.pin-big`, solange das Popup offen ist. **Status → Icon:** eine Funktion `statusIconKey(location)` (`colours.js`, via `AppConfig`) für `updateMarkerIcon`, `updateMarkerIconForLocation` und `SearchFilter._iconForLocation` (früher vier Kopien); `highlightIcon` ist dasselbe Objekt wie `defaultIcon`.
- **Popup-Pfeil (im Stamm hergeleitet, `config.js` `POPUP_GEOMETRY`/`PIN_GEOMETRY`):** Die Pfeilspitze liegt von Haus aus **exakt auf dem Anker** des Popups: `POPUP_OFFSET = [0, 8]` (Leaflets eigenes `offset`, an jedem `bindPopup` mit diesen Pins — Hauptkarte `marker-manager.js` und `embed.js`) = `MARGIN_BOTTOM 20 − TIP_CONTAINER_MARGIN_TOP(−1) − 12,935` (Spitze des um 45° gedrehten 19-px-Quadrats unter der Container-Oberkante), auf ganze Pixel gerundet (Rest 0,065 px). `popupAnchor` ist nur Pin-Geometrie und gilt für den **großen** Pin (bei offenem Popup ist der Pin immer groß, auch während der Animation): `[0, −(41 + 16,3)·scale]` gerundet = **`[0, −57]`**; 16,3 = Überstand des um die Spitze (y 39) mit 1,4 skalierten Pins über die SVG-Oberkante (Pfad y 1 → 39 − 38·1,4 = −14,2, dazu Außenkontur 1,5·1,4). Gespiegeltes Popup (unter dem Pin): `popupFlipGap(scale)` = `20 − 6,065 + 0,1·scale` = **14,035** (der große Pin ragt mit Kontur 0,1 unter den Marker-Punkt), in `adjustPopupPosition` aus der Icon-Höhe des Markers berechnet → Spitze genau an der Pin-Spitze. Alle Maße stammen aus Leaflet 1.9.4 (`Popup._updatePosition`: `bottom = −offset.y`) und dem Popup-CSS; **ändert sich das Popup-Design oder `PIN_BIG_SCALE`, nur `POPUP_GEOMETRY`/`PIN_*` anpassen** — `tests/marker-halo.test.js` (1c) prüft die Herleitung. Gemessen (Chromium-Emulation): waagerecht 0 px, senkrecht ≤ 0,4 px.
- **Popup-Spitze waagerecht auf der Pin-Mitte:** Pin (Breite 25, Anker 12), Spitzen-Container (41 px, `popup.css`) und Popup liegen auf ganzen Pixeln, Pin-Mitte und Spitze beide bei + 0,5. Dafür ist das Popup immer gerade breit (`useEvenPopupWidth()` in `config.js`, aufgerufen von `main.js` und `embed.js`). Halbe Pixel rundet der Browser je Element verschieden → 1 px Versatz.
- **Unschärfe unter dem Popup:** `.leaflet-popup::before` (`backdrop-filter`, 3 px), eine eigene Ebene **unter** Fläche und Spitze; am Wrapper selbst gäbe es eine Naht an der Spitze. `--tip-dx` (Versatz am Kartenrand) steht am Popup-Element, damit Ausschnitt und Unschärfe-Ebene mitgehen.
- **Navigations-Symbol** (`.popup-street-line.navigation-icon i::before`, vor der Adresse): folgt der gewählten Karten-App — OSM = Karte (`\f279`, Standard), Google Maps = Google-Logo (`\f1a0`), Apple Karten = Apple-Logo (`\f179`; Brands-Subset). `popup-builder.js` setzt `data-service` schon beim Aufbau (aus `consent.get('mapService')`, sonst `osm`), weil Leaflet den Inhalt bei `popup.update()` neu aufbaut und der `popupopen`-Handler den Wert sonst nur beim Öffnen setzt. Ohne/mit unbekanntem Wert gilt ebenfalls das Karten-Symbol (früher `\f5eb`, im Font-Subset nicht vorhanden → leeres Kästchen mit X).
- **Hover-Intent (Desktop):** Verlässt die Maus Listeneintrag (`listing-core.js` → `removeHoverEffects(location, { graceMs })`, `_schedulePopupGrace`/`_flushPopupGrace`), bleibt ein offenes, nicht-stickies Popup `AppConfig.settings.popupGraceFromListMs` stehen; temporär entclusterte Marker werden erst danach entfernt. Betritt die Maus das Popup, macht `handlePopupEnter` es sticky und löscht `closeTimeout`. Ein Hover auf einen anderen Eintrag beendet die Karenz sofort.
- **Werkstätten im Popup** (`.popup-workshops`): stehen immer vollständig da, Symbol und Name, direkt unter dem Space-Namen, Symbole auf gleicher Linie wie die Namensfläche (2. Spalte von `.popup-body-grid`); kein Tooltip, keine zweite Ebene. Drei Spalten, bei langen Namen/schmalem Bildschirm weniger (`workshopColumns()`, workshop-types.js → `--ws-cols`).
- **Wann und Wo** (`.popup-visit`): zwei getrennte Flächen `.popup-visit-row` mit durchsichtiger Trennlinie (`gap`), jede für sich ein Link mit eigener Hervorhebung: Termin → Kalender (ohne `events` nur Text), Adresse → Route. Text in `--text-color`, Symbol in der Farbe des Namens, Feld `--popup-field` (dunkel: fast durchsichtig).
- **Platz:** Passt das Popup weder über noch unter den Pin (viele Werkstätten, kleines Fenster), setzt `adjustPopupPosition` `.popup-tight` (engere Abstände). Die Karte bewegt sich dafür nicht, der Pin bleibt in der Mitte.
- **Workshop-Tooltip am Listeneintrag** (Desktop, `.listing-workshops`): Microtip (`::after` von `aria-label`): Überschrift + gestrichelte Linie, darunter die Namen; ab `WORKSHOP_TIP_TWO_COLS_FROM` = 8 zwei Spalten per Tab (`workshopsTooltipVars`: `--ws-width`, `--ws-tab`; erst beim Überfahren gemessen). Kurzformen `workshops.bike`/`wood` („Fahrrad“, „Holz“) in 7 Sprachen.
- **Meldungskarten** (`favorite-greeting.js`): Hintergrund = Türstatus des Spaces über `--status-color` (`statusColorVar`), weiße Schrift, kein Rand; Breite `max-content`, höchstens `min(16rem, 100vw − 24px)`.
- **Stift `.popup-edit`** (`fa-pen-to-square`, im FA-Subset vorhanden; Tooltip `tooltips.editSpace` „Eintrag #57 bearbeiten“, links am Stift angesetzt — die einzige Stelle im Popup, an der sie steht; 7 Sprachen): in der Titelzeile direkt hinter dem Namen-Link (1. Zeile), der `gap` der Zeile (8 px) ist links und rechts zurückgenommen (`margin: 0 -8px`): der Stift sitzt am Namen, zum Lesezeichen bleibt genau 1 em (`.popup-edit + .popup-bookmark { margin-left: 1em }`). Klick (am Popup-Container delegiert, weil `popup.update()` den Inhalt neu aufbaut) → `openOverlayTab('addspace', { editId })` → Overlay im Bearbeiten-Modus, Space gewählt, Formular vorbelegt, kein Fokus im Suchfeld (keine Bildschirmtastatur). Touch: Trefferfläche 32 × 44 px (`pointer: coarse`) per Innenabstand + gegenläufigem Außenabstand — **nicht** per `::before`/`::after`, die gehören der Microtip-Sprechblase (eine eigene `::after`-Regel machte den Tooltip auf Touch leer). Embed (`embed.js`) bleibt ohne Stift.

### Daten laden: einstufig (`loadData` in map.js)
- **Eine Datei für alles:** `data/spaces-all.json` (≈ 23 KB gzip; `tools/build-spaces.js`), per Inline-Skript in `index.html` beim Parsen gestartet, mit `fetchEarly()` übernommen — auch bei Länder-Links wie `#/germany`. Es gibt **keine zweite Stufe**: Liste, Popups, Filter und Termine sind von Anfang an vollständig, nichts springt (Messung: ADR-005 Nachtrag 2026-12). Offline/langsames Netz: Service Worker legt die Datei schon bei der Installation ab und liefert sie nach 2 s Wartezeit aus dem Cache.
- `createMarkerForLocation()` fügt Marker ausschließlich in `allMarkers[]` ein — **nie direkt** in `clusterGroup`. Die clusterGroup wird allein durch `updateMarkers()` befüllt (nach `triggerFilterUpdate`), damit aktive Filter gelten.
- **Regel:** Kein Code darf `clusterGroup.addLayer(marker)` direkt aufrufen.
- **Listeneintrag:** die Straßenzeile wird immer gerendert (leer = `&nbsp;`), sonst rückt die Stadt nach oben bzw. verschwindet auf dem Phone (dort blendet CSS die erste Adresszeile aus).

### `triggerFilterUpdate` — Country-Filter-Guard (search-header.js)
Wenn `_isOnLocationRoute = true` und kein Query/Pill aktiv → Fast-Path: nur `applyFilters()` (kein `filterByText`).
**Ausnahme:** `hasCountryFilter` überspringt den Fast-Path — `filterByText` muss laufen, damit `preFilteredLocations` aktuell bleibt.
`applyCountryFilter()` setzt zusätzlich `_isOnLocationRoute = false`.

### Phone-Suche (Phone-Block, 2026-10)
- Untere Leiste: Nav-Spalte **Hoch | Runter | Lupe** (`#search-open-btn`, je 40px) neben dem Grid mit **3 Zeilen × 40px**
  (Snap-Seite = 6 Items; `gridSpec()` in `layout-mode.js`, Tablet: Hochformat 4×4, Querformat 6×2, Zeile 44px, Up/Down-Tasten doppelt so hoch wie ein Element).
- Eingabezeile (`.search-input-row`) liegt **nur im geöffneten Filter-Pane** (ganz unten): `MobileFilterUI` verschiebt
  sie beim Öffnen ins Overlay und beim Schließen zurück in den Container (dort `display: none`). **Kein Auto-Fokus** —
  Tastatur erst beim Tippen ins Feld. Der Filter-Button links in der Zeile schließt das Pane.
- Chip-Leiste (`#mobile-active-filters`) steht über der Liste (Wrapper `.dropdown-main`), nicht über der Nav-Spalte.
- Kachel-Adresszeile (`.listing-city-line`): PLZ (`.loc-plz`) fällt weg, wenn PLZ + Stadt nicht passen (flex row-reverse +
  wrap); Status-Icon-Spalte 15px → Text beginnt auf der x-Position des Titeltexts.
- Filter-Pane (`.mf-overlay`, z-index 10001) liegt **über** der Liste (z-Achse), Unterkante = unterer Rand
  (Phone; Tablet: Oberkante der Eingabezeile, `MobileFilterUI._positionSheet()`). Es schließt nicht beim Tippen ins Feld;
  `resize` schließt nur bei Breitenänderung (Tastatur ändert nur die Höhe). Von selbst schließt es 8 s nach dem Öffnen bzw. 4 s nach der letzten Auswahl
  (dann 1,75 s Hinweis); Tippen und Wischen starten die Zeit neu, Cursor im Suchfeld hält sie an (`_resetAutoClose()`).
- Karten-Status (nur Phone): `#map-status` rechts unten direkt über der Attribution = schwarze Suchbegriff-Chips
  (`.map-term`: Suchtext + Stadt-Pills) vor dem Treffer-Zähler `#map-counter` (`SearchCounter.update` /
  `renderMapTerms`). Tippen löscht die Suchbegriffe (`clearSearchTerms()`), nicht die Filter. Der Zähler in der
  Eingabezeile ist auf Phone ausgeblendet. Stadt-Vorschläge (`.autocomplete-container`) hängen im Pane absolut über der Zeile.
- Früher Klick-Handler für die Lupe inline in `index.html` (zeigt die Eingabezeile, bevor die Module geladen sind).
- Auto-Zoom (`zoom-manager.js`): `#map` endet bereits über der Bottom-UI → **kein** `--mobile-ui-height`-Padding in
  der Einpassung (sonst doppelt abgezogen). Wächter: `tests/mobile-layout-guards.test.js`.
- **App oder Browser-Tab:** nicht abfragen, sondern `--safe-top` nutzen (`tokens.css`): installierte App = Höhe der Statusleiste über der Karte, Browser-Tab = 0. Logo und Zahnrad (Handy) rücken damit im Tab an den oberen Rand.
- **Startzoom — EINE Regel für Handy, Tablet und Desktop (`ZoomManager.fitView`):** Die Karte reicht bis zur Displaykante; eingepasst werden die Pins aber in ein
  kleineres Feld (`FIT_MARGINS`): seitlich `POPUP_PIN_MARGIN` (44 px, `config.js`) zum Rand, zu Logo, Zahnrad und Suche — so passt jedes Popup, ohne dass die Karte
  beim Antippen verrutscht (der Pfeil kann nur bis zur Popup-Rundung wandern) —, oben Statusleiste/Dynamic Island (`--safe-top` in `tokens.css`, `safeTop()`) plus Höhe
  des großen Pins. Unterschiedlich ist nur die Anfahrt (Handy/Tablet `showArea` direkt, Desktop `flyToBoundsTight` mit Flug). Popups platziert allein
  `adjustPopupPosition`: Sie weichen Statusleiste, Logo, Zahnrad und Suche aus, solange Platz ist; sonst dürfen sie über das Logo (es wird blass: `dimCovered`).
  Eingepasst wird beim Öffnen und nach jeder Kartenfahrt (nicht nach dem Ziehen von Hand); am Handy/Tablet öffnet ein Link das Popup erst, wenn die Karte steht (`zoomManager.isBusy`).
  Das Logo liegt nie über Pins. Wächter: `tests/browser/map.test.js`.

### Mobile-Layout-Invarianten (iOS-Streifen-Bug, 2026-10)
Auf dem Handy müssen immer gelten:
- `document.documentElement.scrollWidth === window.innerWidth` — die Seite darf **nie breiter als das Gerät** sein.
  Schon ein unsichtbarer Überhang (z.B. `::after` eines Microtip-Tooltips mit `opacity: 0`) lässt iOS WebKit
  (Safari **und** Vivaldi/Chrome auf iOS) die Seite skalieren/verschieben → absolut positionierte Karte schmaler als
  fixierte UI → schwarzer Body-Streifen rechts, besonders nach Tastatur auf/zu.
  Ursache damals: `.title-bar .tool-add::after` (~200px). Fix: im `@media (max-width: 767px)` ausgeblendet.
- `map.getSize()` entspricht der Box von `#map` — `#map` folgt `bottom: var(--mobile-ui-height)`;
  `mobile-filter.js updateMapBottom()` ist der **einzige** Pfad, der danach `map.invalidateSize()` auslöst.
- `#search-bar` hat auf Mobile ≥ 16px Schrift (sonst zoomt iOS beim Fokus).

Schnellprüfung (Konsole / Remote-Inspector am Gerät):
`[innerWidth, document.documentElement.scrollWidth, map.getSize().x, document.getElementById('map').offsetWidth]`
— alle vier gleich. Statische CI-Wächter: `tests/mobile-layout-guards.test.js`.
Test-Falle: der Service Worker liefert cache-first alte CSS/JS — beim Testen SW deregistrieren
(DevTools → Application) oder in CDP `Network.setBypassServiceWorker`.

---

## Deployment & CI/CD

```
git push main
     │
     ▼
.github/workflows/deploy.yml
     ├── validate-data (Daten + ALLE Tests; erzeugt Kartendaten + Sprachdateien) — schlägt etwas fehl, bleibt online alles, wie es ist
     ├── Änderungsprotokoll/Push-Plan erzeugen
     ├── Website bauen + npm run test:browser (Abläufe im echten Chrome, 2 Versuche) — ebenso
     ├── SW-Version erhöhen
     ├── tools/publish-live.sh → Branch `live`  (fertige Website inkl. data/, ohne Tests/Tools/Doku; ADR-013)
     │        ├── tools/build-site.js: JS zusammengefasst, CSS verkleinert, Namen mit Prüfsumme (ADR-016; lokal nie nötig)
     │        └── GitHub-Webhook → Plesk (Netcup) holt `live` nach httpdocs
     └── prüft https://makerspac.es/version.txt  (Stand von main, der online ist)

.github/workflows/update-status.yml  (nur workflow_dispatch: Netcup-Cron status/trigger.php alle 5 Min)
     ├── actions/cache/restore  status-memory.json  (nicht öffentlich; nur letzte zwei Signaturen je „offen“-Space ohne Zeitstempel)
     ├── node tools/fetch-spaceapi-status.js  (SpaceAPI-/Adapter-Endpunkte abfragen; Alters-Regel: „offen“ nur < 24 h, „geschlossen“ bleibt; Sensor-Lebenszeichen — ADR-010)
     ├── actions/cache/save  status-memory.json
     ├── status.json → Release-Anhang `status-data`  (nur status.json; Gedächtnis/Zeitstempel nie öffentlich)
     │        └── Plesk-Cron (5 Min) → status/pull.php holt sie ab
     └── kein git commit (status.json und status-memory.json in .gitignore)

.github/workflows/spaceapi-directory-sync.yml  (cron Mo 06:00 UTC)
     └── node tools/spaceapi-directory-sync.js --create-issues
         Match: gleicher Endpoint → Website-Host → Koordinaten ≤ 300 m (eindeutig)
         Dedup: kein Issue, wenn gleiche ID + URL schon als Issue existiert (auch geschlossen = abgelehnt)

.github/workflows/apply-all-issues.yml  (Admin „Übernehmen“ / Cron / manuell; mode dry-run | apply)
     ├── je Art ein Schritt (continue-on-error): apply-spaceapi (--apply --only-ok) · apply-workshop (--apply) · apply-calendar (--apply --only-ok) · apply-disabled (--apply) · apply-weekly (--apply --only-ok)
     │   Skripte schließen NICHT selbst: DEFERRED_CLOSE_FILE → closeOrDefer merkt nur vor
     ├── validate-data  →  EIN Commit  →  EIN gh workflow run deploy.yml
     ├── tools/close-deferred.js  (nur nach erfolgreichem Commit/Push; Fehler → Issues bleiben offen)
     └── Abschluss-Schritt schlägt fehl, wenn eine Art fehlgeschlagen ist (andere Arten wurden trotzdem übernommen)
     Freigegeben = Label ok (Workshops auch: Checkbox „Freigegeben“). Einziger Übernahme-Workflow; von Hand: „Run workflow“, mode dry-run oder apply.

.github/workflows/auto-apply-spaceapi.yml  (cron */15)
     └── node tools/auto-apply-check.js  (alle Arten zusammen ≥10 ok-Issues oder 1 h Ruhe → apply-all-issues.yml (apply) starten)

.github/workflows/update-makerspace-pr.yml / add-makerspace-pr.yml  (Label update-space / add-space am Formular-Issue)
     ├── Daten ändern → validate-data (npm run validate:ci) → erst dann schreiben
     ├── ungültig: nichts geschrieben, Kommentar mit Fehlern am Issue, Job rot
     └── update: direkter Commit nach main (kein PR) + `gh workflow run deploy.yml` (Bot-Pushes lösen KEINEN Deploy/CI aus); add: PR bleibt offen (Merge durch Mensch → stamp-edit-date.yml → Deploy)

push/send.php  (Netcup-Cron alle 5 Min; Schlüssel push/data/vapid.php, ADR-011)
     ├── data/push-plan.json  (Termine + Texte, aus dem Deploy)
     ├── fällige Favoriten je Abo → verschlüsselt an den Push-Dienst; 404/410 → Abo löschen
     └── push/data/<id>.sent.json  (schon gemeldet; Test von Hand: --space <ID>, echt mit --send)

.github/workflows/scan-workshop-url.yml  (workflow_dispatch aus /admin/: url + issue + scan_id)
     └── node tools/scan-workshop-url.js  → Kommentar `<!-- scan:ID -->` + JSON am Issue (Admin pollt, liest, löscht ihn)
```

---

## Nächste freie Makerspace-ID
siehe `CLAUDE.md` → Deployment (`max(IDs) + 1`)

---
*Aktualisieren bei: neuen Dateien, Umbenennung von Klassen/Methoden, neuen globalen Variablen, CSS-Breakpoint-Änderungen, Lifecycle-Änderungen.*

- Mobile Filter-Pane: Überschriften 21 px; Zeilenhöhe `--mf-row-h` setzt `MobileFilterUI._fitRows()` beim Öffnen so klein wie nötig (max. 32, min. 20 px), damit alle Zeilen ohne Scrollen ins Pane passen.
