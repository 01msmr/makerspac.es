---
paths:
  - "js/search/mobile-filter.js"
  - "js/shared/layout-mode.js"
  - "css/mobile-filter.css"
  - "css/main-responsive.css"
  - "css/search.css"
---

### Mobile Filter-Pane — Z-Index-Hierarchie
```
.search-container          z-index: 1001   (inkl. Dropdown)
.mf-overlay (Filter-Pane)  z-index: 10001  (über search-container → überlagert Dropdown)
```
- Filter-Pane `bottom` = `window.innerHeight - searchInputRow.getBoundingClientRect().top`
- Filter-Pane wird an `document.body` gehängt (nicht in search-container)
- Tabellen-Borders: CSS Grid `gap:1px; padding:1px; background:black` auf `.mf-sections-track`
- Kürzere Spalten: Ghost-Cells (`.mf-ghost-cell`) mit `background: var(--dropdown-bg)` füllen den Track auf

### Mobile-Layout — Seite nie breiter als das Gerät
`document.documentElement.scrollWidth` muss `window.innerWidth` entsprechen. Unsichtbare Überhänge
(`::after`-Tooltips mit `opacity: 0`, absolut positionierte Elemente) lassen iOS WebKit (Safari **und** Vivaldi iOS)
die Seite skalieren → schwarzer Streifen rechts nach Tastatur auf/zu. Der „+"-Tooltip ist deshalb im
im Phone-Block ausgeblendet. Karte: `#map` folgt `--mobile-ui-height`, `updateMapBottom()`
(mobile-filter.js) ruft danach `map.invalidateSize()` — nicht an anderer Stelle duplizieren.
Details + Schnellprüfung: `docs/architektur.md` → „Mobile-Layout-Invarianten".

### Phone-Suche — Eingabezeile immer sichtbar
Die Eingabezeile steht auf allen Geräten unten in `.search-container`; `#filter-toggle-btn` (▴/▾, links in der Zeile) öffnet und schließt das Filter-Pane,
das darüber liegt (nichts wird verschoben). Spalte links = `--nav-col` (`tokens.css`). Kein Auto-Fokus; Startzoom (`showArea`) ohne `--mobile-ui-height`-Padding
(`#map` endet bereits über der Bottom-UI). Details: `docs/architektur.md` → „Phone-Suche".
