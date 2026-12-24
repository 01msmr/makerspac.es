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

## 2. Vorgemerkt: Schweif ohne SVG (gewünscht, zurückgestellt; vor dem Onlinestellen zeigen)
Heute baut `config.js` (`createConnectorSVG`) zwei `<svg>` im Code. Ziel: zwei einfache Elemente, Form nur im CSS, Farbe `var(--status-fill)` wie der Eintrag.
- Je Teil ein Element mit `overflow: hidden`, darin `::before` (80 px breit, volle Höhe, `background`, `clip-path`): links Versatz 0, rechts −40 px. So steht die Form nur einmal da.
- Bleibt: zwei Teile (der linke liegt unter den Popups, z 690), Position per JavaScript, 1 px Überlappung an der Naht. `::before` direkt am Eintrag geht nicht: die scrollende Liste schneidet es ab.
- Danach heißen `createHoverSVG`, `updateHoverSVGPosition` usw. falsch → umbenennen (auch in `CLAUDE.md`, `docs/architektur.md`, `tests/favorite-greeting.test.js`, `tests/browser/map.test.js`); `images/schweif3-erw.svg` ist unbenutzt und kann weg, die Vorlagen in `images/origin/` bleiben.
- Umriss, aus dem heutigen Pfad umgerechnet (Abweichung rechnerisch < 0,1 px):
  `polygon(52px 100%, 49.2px 99.8%, 46.7px 99.4%, 44.2px 98.7%, 41.7px 97.6%, 39.3px 96.3%, 37px 94.7%, 35.1px 93.1%, 33.1px 91%, 31.8px 89.4%, 30.4px 87.3%, 29.1px 85.1%, 28px 82.9%, 27.3px 80.9%, 26.6px 79%, 25.4px 74.1%, 24.8px 72%, 24px 69.9%, 23px 67.9%, 21.6px 65.3%, 20.3px 63.5%, 18.8px 61.8%, 17.2px 60.3%, 15.4px 58.9%, 13.5px 57.6%, 11.4px 56.6%, 9.5px 55.8%, 7.2px 55.1%, 4.8px 54.6%, 2.2px 54.3%, 0px 54.3%, 0px 45.8%, 3.1px 45.7%, 6px 45.2%, 8.8px 44.5%, 11.7px 43.3%, 14.1px 42%, 16.6px 40.3%, 18.8px 38.2%, 20.7px 36%, 21.6px 34.7%, 22.7px 32.8%, 24.3px 29.5%, 25.2px 26.7%, 26.9px 20.3%, 27.7px 18%, 28.6px 16.1%, 29.7px 13.8%, 31.1px 11.7%, 32.6px 9.7%, 34px 8.2%, 35.7px 6.4%, 38px 4.7%, 40px 3.4%, 42.4px 2.1%, 44.6px 1.3%, 47.1px 0.6%, 49.6px 0.2%, 52px 0.1%, 52px 72.9%, 80px 100%)`

## Nicht tun
Framework, TypeScript-Umstellung, Build-Step für die Entwicklung (ADR-001/002) oder Dateien aus Prinzip zusammenlegen.
Nach jedem Schnitt mitpflegen: `docs/architektur.md`, `CLAUDE.md`, `sw.js`, `modulepreload` in `index.html`.
