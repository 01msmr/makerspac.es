---
paths:
  - "css/**"
  - "js/shared/colours.js"
---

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

## CSS-Ebenen und Tokens

CSS-Ebenen: jede CSS-Datei liegt in `@layer vendor` (libs/) oder `@layer app` (eigene Dateien); Reihenfolge in `tokens.css`, Zuordnung `tools/wrap-css-layers.js` (neue CSS-Datei dort eintragen + ausführen; Wächter `tests/css-layers.test.js`). Kein neues `!important` (Ratsche `tests/css-debt.test.js`) — Dark-Mode-Unterschiede per Token, nicht per Gegen-Regel.

CSS-Tokens (Radien `--radius-*`, Ebenen `--z-*`, Dauern `--dur-*`, Breakpoint-Übersicht): **`tokens.css`** (blockierend zuerst; Wächter `tests/design-tokens.test.js`: z-index ≥ 100, Radien 8/12/20/30 px und Dauern .15/.2/.3/.5 s nur dort) · Grautöne `--grey-NN`: `tokens.css` · Farb-Vars: `main-layout.css` · eine Datei je Bauteil, Name wie das JS-Modul: `popup.css`, `greeting.css`, `search.css` (Eingabezeile), `result-list.css` (Liste, Raster, Blätter-Knöpfe), `category-bar.css` (Filter Desktop), `mobile-filter.css` (Filter Handy/Tablet), Rest `main-components.css` · lazy: `settings.css` (Einstellungen/Sync-Dialoge), `overlay.css` („+“-Overlay) via `ensureCss()` · Responsive: `main-responsive.css`
Listeneinträge: `listing-core.css` · Nearby: `nearby.css`
Vollständige Referenz: **`docs/architektur.md`** · Designentscheidungen: **`adr/`**
