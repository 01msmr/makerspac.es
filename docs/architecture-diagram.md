# Abläufe als Diagramm

Nur Abläufe, die man dem Code nicht auf einen Blick ansieht. Module, Abhängigkeiten, CSS und Regeln stehen in
**[architektur.md](architektur.md)**, Datentypen in `types.js`, Filter-Kategorien in `filter-config.js` — nicht hier wiederholen.

1. [Start](#1-start) · 2. [Suche → Filter → Zoom](#2-suche--filter--zoom) · 3. [Popup am Pin](#3-popup-am-pin) ·
4. [Adresse](#4-adresse) · 5. [Service Worker](#5-service-worker)

---

## 1. Start

Phasen: `idle → services → map → data → app` (ADR-003), Ladepfad: ADR-005.

```mermaid
sequenceDiagram
    participant html as index.html
    participant map as map.js
    participant AC as appContext
    participant main as main.js
    participant RT as routing.js

    html->>html: Inline-Skript beim Parsen: fetch spaces-all.json + lang.L.json, Tile-Loader
    map->>AC: ready('services') – Sprache, Favoriten, Einstellungen
    map->>AC: ready('map') – Karte + Cluster, noch ohne Kacheln
    map->>map: loadData(): fetchEarly() übernimmt den frühen Fetch, Marker in Häppchen
    map->>AC: ready('data')
    map-)map: status.json nachladen → isOpen, Pin-Farben
    map->>main: initApp()
    main->>AC: ready('app')
    AC-->>RT: handleRoute() → erster Filterlauf, Pins erscheinen
    Note over html,map: MapLibre erst nach den Pins (loadMaplibreAfterPins); die Karte wartet nie darauf
    Note over main: im Leerlauf: nearby-header, demo-mode, favorite-greeting
```

---

## 2. Suche → Filter → Zoom

```mermaid
flowchart TB
    IN["Eingabe, Pill oder Filter"] --> TFU["searchHeader.triggerFilterUpdate()"]
    TFU --> R{"einzelner Space offen<br/>und keine Suche, kein Land?"}
    R -->|ja| AF
    R -->|nein| FBT["filterByText(query, pills)<br/>Land, ID, PLZ, Wortanfang"] --> AF["applyFilters()"]
    AF --> UM["updateMarkers()<br/>nur Unterschiede, gebündelt"]
    AF --> ADR["routing.onFiltersApplied()<br/>Adresse nachführen"]
    AF --> EV["Event filterResultsChanged<br/>_userMoved = false"]
    AF --> CB["Callback: Liste neu bauen"]
    CB --> ZQ{"Klick auf einen Space<br/>(_manualSpaceClick)?"}
    ZQ -->|ja| STOP["kein Auto-Zoom"]
    ZQ -->|nein| DEB["triggerAutoZoom() (verzögert)"] --> MOB{"isMobileUI()?"}
    MOB -->|ja| FIT["fitBounds, 0,35 s<br/>(nicht, wenn _userMoved)"]
    MOB -->|nein| BIG{"> ZOOM_THRESHOLD Stufen<br/>oder weiter als ein Bildschirm?"}
    BIG -->|ja| THREE["executeThreeFrameZoom()"]
    BIG -->|nein| NORM["executeNormalZoom()"]
```

- Zwischen den Kategorien gilt **UND**. Innerhalb: Status, Wochentag, Zielgruppe **ODER**, Werkstätten **UND** (`matchesAllWorkshops`).
- `applyFilters()` liest das Land direkt vom Routing (`_activeCountryFilter`), weil es auch ohne vorheriges `filterByText()` läuft.

---

## 3. Popup am Pin

```mermaid
stateDiagram-v2
    [*] --> Zu
    Zu --> Flach : Desktop, Maus auf dem Pin (nur Name und Tür)
    Flach --> Zu : Maus weg (peekHideMs)
    Flach --> Fest : Klick, oder Maus verweilt auf dem flachen Popup (peekOpenMs)
    Zu --> Kurz : Desktop, Maus auf dem Listeneintrag
    Kurz --> Zu : Maus weg (Karenz popupGraceFromListMs)
    Kurz --> Fest : Maus im Popup oder Klick
    Zu --> Fest : Antippen
    Fest --> Zu : Esc, Klick daneben, anderer Pin oder Kreis
    Fest --> Fest : nochmal derselbe Pin
```

- **Nie `marker.openPopup()` im eigenen Klick-Handler:** Er läuft vor Leaflets `_openPopup`; das sähe ein offenes Popup und schlösse es
  sofort wieder. Leaflets Umschalter ist am Pin ersetzt (`_openPopup` in `createMarkerForLocation`): Ein weiterer Klick schließt das Popup, in den ersten 0,4 s nicht (Doppelklick).
- **Hover-Handler gibt es nur ohne Touch** (`isTouch()`): Ein Tap löst `mouseover` aus, aber nie `mouseout` → `isHovering` bliebe hängen.

---

## 4. Adresse

ADR-014: Die Adresse zeigt immer, was man sieht (`viewHash()`).

```mermaid
flowchart TD
    HASH["hashchange / Start: handleRoute()"] --> OWN{"selbst geschrieben<br/>(_ownHash)?"}
    OWN -->|ja| NIX["nichts tun"]
    OWN -->|nein| S{"#s=… ?"}
    S -->|ja| REL["neu laden, datasync.js übernimmt die Einstellungen"]
    S -->|nein| E{"leer?"}
    E -->|ja| AUTO["Land aus der Browsersprache"]
    E -->|nein| ID{"nennt Spaces?<br/>#/12, alt: #/bookmarks/12,234"}
    ID -->|ja| ONE["genau diese zeigen, einer → Popup"]
    ID -->|nein| PLACE["_showPlace(): Stadt oder Land, dazu Filter<br/>#/ = alle Länder"]
    AUTO --> UPD["updateAddress(): Adresse = Ansicht"]
    PLACE --> UPD
```

Filter stehen hinter `?` (`#/germany?open&laser`) oder als Pfadteil (`#/germany/open/laser`); Namen: `FILTER_LINKS`.

---

## 5. Service Worker

```mermaid
flowchart LR
    REQ["GET"] --> A{"was?"}
    A -->|"Kartenkacheln, Schriften, JS, CSS, Bilder"| CF["Cache zuerst"]
    A -->|"HTML, Kartenstil"| SWR["Cache sofort, im Hintergrund erneuern"]
    A -->|"spaces-all, locations, changes, lang"| NFF["Netz zuerst, nach 2 s Cache"]
    A -->|"status.json"| NF["Netz, Cache nur offline"]
    A -->|"/admin/, fremde Adressen"| NO["nicht angefasst"]
```

Jeder Deploy mit geänderten App-Dateien erhöht `VERSION` → neuer Cache + „Veraltet“-Hinweis. Kacheln haben eine eigene Version.
