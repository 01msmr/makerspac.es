# Plan: Lesbarkeit & Struktur (Stand 2026-12)

Ziel: Code, der für Menschen **und** KI schnell zu erfassen ist — kleine Module mit einer Aufgabe, eine Quelle pro Regel, wenig
Duplikate. Reihenfolge = Nutzen/Risiko. Jeder Schritt für sich: erst ein Test für das heutige Verhalten, dann teilen, dann im Browser
**öffnen/schließen/erneut öffnen** (ein verdeckter Import brach schon das Filter-Pane). Kein Verhaltenswechsel.

**Erledigt:** `layout-mode.js` als einzige Quelle für Touch/Phone/Tablet (Wächter `layout-mode.test.js`), `isDarkMode()` nur in `colours.js`,
`dropdown-pager.js` aus `mobile-filter.js`, Event-Bindung im Such-Header zerlegt, Nachladen seltener Module, Adresse = Ansicht (ADR-014),
Doku gestrafft, Quelltext in `js/` und `css/` (ADR-015), ausgeliefert wird gebaut (ADR-016), „+“-Fenster samt Formular in 9 Module geteilt, Einstellungs-Menü (3 Module, lazy),
„In der Nähe“ (7 Module, 1367 → 244 Zeilen im Ablauf), Such-Kopf (5 Module, 1268 → 455 Zeilen), `map.js` (7 Module, 876 → 166 Zeilen), Themen-Ordner in `js/`,
keine eigenen `window`-Variablen mehr (nur `window.app`), Typprüfung ohne Meldung (vorher 162), eine Regel für Startzoom und Popups auf allen Geräten,
CSS nach Bauteilen geteilt (`search.css` 1586 → 452 Zeilen, `main-components.css` 1171 → 408), Grautöne als Variablen (76 → 6 feste Farben laut Ratsche).

## 1. Lange Funktionen, wenn man ohnehin dran ist
`listing-core.setupItemListeners` (138 Zeilen), `mobile-filter.renderSection` (135), `search-filter.applyFilters` (133).

## Nicht tun
Framework, TypeScript-Umstellung, Build-Step für die Entwicklung (ADR-001/002) oder Dateien aus Prinzip zusammenlegen.
Nach jedem Schnitt mitpflegen: `docs/architektur.md`, `CLAUDE.md`, `sw.js`, `modulepreload` in `index.html`.
