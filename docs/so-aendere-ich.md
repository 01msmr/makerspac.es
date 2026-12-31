# So ändere ich …

Kurze Wege für häufige Änderungen. Hintergründe: [`architektur.md`](architektur.md), Entscheidungen: `adr/`.
Danach immer: `node --test 'tests/*.test.js'`, bei Änderungen an der Oberfläche auch `npm run test:browser` und `npm run visual` (zeigt vorher/nachher als Bild).

| Ich möchte … | Datei | Danach |
|---|---|---|
| einen **Text** ändern | `lang.json` (alle 8 Sprachen) | `npm run generate` |
| einen Text der **Seiten für Google** (`/de/…`, `/en/…`) ändern | `tools/pages/texts.js` | – (entsteht beim Veröffentlichen) |
| einen **Space** eintragen oder ändern | `/admin/` → „Spaces“ (oder `locations.json`, `loc-enrichment.json`) | `npm run validate` |
| eine **Statusfarbe** ändern | `js/shared/colours.js` | `npm run visual` |
| eine andere **Farbe, Rundung, Ebene, Dauer** ändern | `css/tokens.css`, `css/main-layout.css` (`:root`), dunkel `css/colors-dark.css` | `npm run visual` |
| das **Popup** ändern | `js/map/popup-builder.js`, `css/popup.css` | |
| einen **Listeneintrag** ändern | `js/search/listing-core.js`, `css/listing-core.css` | |
| die **Reihenfolge der Liste** ändern | `groupByCountry()` in `js/search/result-list.js` | |
| einen **Filter** ergänzen | `js/search/filter-config.js`, `category-filters.js`, `BAR` in `category-bar.js` | |
| einen **Werkstatt-Typ** ergänzen | `js/data/workshop-types.js`, `workshop-keywords.js` | `npm run sync:forms` |
| eine Zeile in den **Einstellungen** ergänzen | `js/settings/settings-view.js` (HTML), `settings-menu.js` (Verhalten) | |
| das **Formular** „Space hinzufügen“ ändern | `js/overlay/space-form-view.js`, `space-submit.js` | |
| den **Startzoom** ändern | `js/map/zoom-manager.js` | |
| wissen, **was online ist** | `https://makerspac.es/version.txt` | |

## Regeln, die Ärger ersparen

- **Knöpfe:** am besten `<button>`. Hängt das Aussehen am `<div>`/`<span>`, dann `asButton()` aus `js/shared/keyboard.js` — sonst ist er für Tastatur und Vorlese-Programme unsichtbar (Wächter: `tests/browser/keyboard.test.js`).
- **Neue Datei in `js/`:** in `sw.js` (`STATIC_ASSETS`) und, wenn sie beim Start gebraucht wird, in die `modulepreload`-Liste von `index.html`; dazu eine Zeile in `architektur.md`. Die Tests melden, was fehlt.
- **Fehler von der ausgelieferten Seite** nennen gekürzte Dateien wie `js/map-ABC123.js:1:4567`. Daneben liegt `js/map-ABC123.js.map`: In den Entwicklerwerkzeugen des Browsers erscheinen damit die echten Dateien und Zeilen.
- **Etwas geht online nicht:** `git revert <commit>` und pushen; der vorige Stand ist nach wenigen Minuten wieder da.
