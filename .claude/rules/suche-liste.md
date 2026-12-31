---
paths:
  - "js/search/**"
  - "css/result-list.css"
  - "css/search.css"
  - "css/category-bar.css"
  - "css/listing-core.css"
---

### Search-Filter — State & Events
- `searchFilter.lastFilteredLocations` — letztes Filter-Ergebnis (alle gefilterten Locations)
- `searchFilter.lastLocationsForZoom` — letztes Zoom-Ziel (kann Subset sein, z.B. einzelner ID-Match)
- `searchFilter.lastFilteredIds` — Set der IDs aus lastFilteredLocations (O(1)-Lookup für Marker-Icon-Updates)
- `searchFilter.circle` — angeklickter Kreis (IDs): schränkt nur Liste und Zoom ein, die übrigen Pins bleiben (`lastFilteredIds` = Pins, nicht Liste); Chip „9 in Hamburg ×“ (`groupPlace`), auf mit `leaveCircle()`
- `document.dispatchEvent(new Event('filterResultsChanged'))` — feuert nach jedem `_notifyResultsChange()`
- Dropdown: alle gefilterten Locations werden gerendert (kein Cap) — `CONFIG.settings.maxListItems` gilt nur noch für das Nearby-Popover (nearby-popover.js), nicht für das Dropdown

### Listener auf persistenten Containern — idempotent halten
`setupItemListeners()` läuft bei **jedem** Dropdown-Rebuild (jede Eingabe). Alles, was dort/davon auf den
(persistenten) Container gehängt wird, muss die alte Referenz vorher entfernen (`container._tapHandlers`) oder
nur einmal gesetzt werden (`container._tooltipDirection`). Sonst summieren sich Listener (war: 176 Scroll-Listener nach dem Laden, +1 je Render →
~43ms pro Scroll-Event, doppelte Eingabe-Latenz beim Löschen). Prüfen: Anzahl Aufrufe pro Event nach mehreren Renders.

### Listen-Leistung — nicht wieder verlieren
- Einträge außerhalb des sichtbaren Bereichs werden weder gestaltet noch layoutet (`content-visibility: auto`, `result-list.css`; Desktop: am Eintrag, außer unter der Maus;
  Handy/Tablet: am Inhalt). Wer Tooltips/Überhänge an Einträgen ergänzt: nur unter `:hover`/`:focus-within` sichtbar machen, sonst werden sie abgeschnitten.
- Raster: `gridLayout()` (`dropdown-pager.js`) füllt Zeilen auf und setzt Klassen für Linien, Ecken und Seitenanfänge; Länderzeilen (`.country-header`) sind ganze Zeilen. Maße = `gridSpec()` (Wächter `tests/list-grid.test.js`).
- Nach dem Aufbau der Liste nichts sofort messen (`scrollTop`, `getBoundingClientRect` über alle Einträge) — das erzwingt ein zusätzliches Layout.
