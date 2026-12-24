# Plan: Lesbarkeit & Struktur (Stand 2026-12)

Ziel: Code, der für Menschen **und** KI schnell zu erfassen ist — kleine Module mit einer Aufgabe, eine Quelle pro Regel, wenig
Duplikate. Reihenfolge = Nutzen/Risiko. Jeder Schritt für sich: erst ein Test für das heutige Verhalten, dann teilen, dann im Browser
**öffnen/schließen/erneut öffnen** (ein verdeckter Import brach schon das Filter-Pane). Kein Verhaltenswechsel.

**Erledigt:** `layout-mode.js` als einzige Quelle für Touch/Phone/Tablet (Wächter `layout-mode.test.js`), `isDarkMode()` nur in `colours.js`,
`dropdown-pager.js` aus `mobile-filter.js`, Event-Bindung im Such-Header zerlegt, Nachladen seltener Module, Adresse = Ansicht (ADR-014),
Doku gestrafft, Quelltext in `js/` und `css/` (ADR-015), ausgeliefert wird gebaut (ADR-016), „+“-Fenster samt Formular in 9 Module geteilt.

## 1. Sehr lange Funktionen (kapseln schon einen Bereich, also leicht zu teilen)

| Funktion | Zeilen | Schnitt |
|---|---|---|
| `data-store.js` `createSettingsPopover` | 225 | je Abschnitt (Farbe, Sprache, Favoriten, Meldungen) eine Funktion |
| `map.js` `setupMap` | 167 | Karte, Kacheln, Farbwechsel |

Danach, wenn man ohnehin dran ist: `listing-core.setupItemListeners` (138), `mobile-filter.renderSection` (135), `search-filter.applyFilters` (133).

## 2. `nearby-header.js` (1367 Zeilen) aufteilen
Eine Klasse mit vier Aufgaben, Schnitt entlang der Methoden:
- **Popover Desktop** (`showPopover`, `positionPopover`, `setupPopoverDrag/Resize`, Slider) → `nearby-popover.js`
- **Phone-Panel** (`showMobileNearby`, `updateMobileNearby`, `_renderMobileList`, `_fitMobileToCircle`) → `nearby-mobile.js`
- **Suchkreis** (`drawSearchCircle`, `setupCircleDrag`) → `nearby-circle.js`
- Rest (Daten, Geocoding, Radius) bleibt in `NearbyHeader`.

Vorher Tests für Radius und Abstand; danach im Browser: Rechtsklick/Long-Press, Radius ändern, Kreis ziehen.

## 3. `search-header.js` (1263 Zeilen) entschlacken
- Kategorie-Pills und Popover (`createCategoryPill`, `createActiveFiltersSection`, `selectCategoryOption`, …) → `category-filter-ui.js`.
- `handleItemClick`: Desktop- und Touch-Pfad trennen.

## 4. `search.css` (1555 Zeilen)
Nach Verantwortung gliedern: Register als Kommentar oben, Phone-Regeln zusammen.

## Nicht tun
Framework, TypeScript-Umstellung, Build-Step für die Entwicklung (ADR-001/002) oder Dateien aus Prinzip zusammenlegen.
Nach jedem Schnitt mitpflegen: `docs/architektur.md`, `CLAUDE.md`, `sw.js`, `modulepreload` in `index.html`.
