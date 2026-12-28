---
paths:
  - "js/map/**"
  - "js/search/search-header.js"
  - "js/search/search-filter.js"
---

### Linie zum Pin
Schweif (Fläche) und Linie (Strich) sind ein SVG (`connection-line.js`) und folgen der Karte selbst. Bewegt sich die Liste: `listingCore.updateConnection()` — wirkt **nur wenn `listingCore.currentHoverItem` gesetzt** ist
(bei Item-Clicks im Desktop-Modus: `listingCore.currentHoverItem = activeItem`). Weg damit: `clearConnection()`.
Beim Wechsel des Eintrags sitzt der Schweif im selben Bild am neuen Eintrag (er läuft der Liste nie nach, Wächter in `map.test.js`); nur das Pin-Ende gleitet (120 ms), Pin (groß) und Popup kommen erst, wenn die Linie da ist (`glideRest()`).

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

### Marker-Updates — Diff + Batch
`updateMarkers()` in `search-filter.js`:
- Diff-basiert: vergleicht `_visibleMarkerIds` (Set) mit neuen Locations → nur Deltas ändern
- Batch: `clusterGroup.addLayers([...])` / `removeLayers([...])` statt Einzel-Calls

## Umkreis: Gruppen werden nicht geteilt (entschieden)
Pins innerhalb und außerhalb bündeln gemeinsam; **nicht** getrennt bündeln. Blass wird eine Gruppe erst, wenn alle ihre Spaces außerhalb liegen. Grund: doppelte Gruppen am Kreisrand, Springen bei jeder Größe, viel Umbau; die genaue Antwort steht in der Liste.
