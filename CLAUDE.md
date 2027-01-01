# CLAUDE.md — makerspac.es
> Governed by **CLAUDE MASTER** (`../CLAUDE.md`). Rules here extend it; they do not override it.

## Vor Dateiänderungen: passenden Abschnitt lesen

`docs/architektur.md` ist groß (~100 KB): **nie ganz lesen.** Bevor du eine Datei anlegst, eine Datei, Klasse oder Funktion umbenennst oder Abhängigkeiten, CSS-Variablen oder Breakpoints änderst:
Überschriften suchen (`^##`) oder nach dem Dateinamen suchen (Datei-Karte), nur diesen Abschnitt lesen.

## Pflicht nach strukturellen Änderungen

`docs/architektur.md` aktualisieren wenn:
- eine neue JS-Datei / Klasse / globale Variable hinzukommt
- eine Datei umbenannt oder gelöscht wird
- sich Abhängigkeiten zwischen Modulen ändern
- ein neuer CSS-Breakpoint oder eine neue CSS-Variable eingeführt wird
- sich der Lifecycle (AppContext-Phasen) ändert

ADR anlegen (`adr/NNN-titel.md`) wenn eine **grundlegende Designentscheidung** getroffen wird
(Framework-Wahl, Build-Step, Kommunikationsmuster, etc.).

---

## Kritische Muster — immer beachten

### Mobile/Desktop-Branching
```javascript
// Touch-Erkennung (Phone + Tablet) — IMMER über layout-mode.js (= 'ontouchstart' in window), nie window.innerWidth:
import { isTouch, isPhone, isMobileUI } from './layout-mode.js';
if (isTouch()) { ... }

// CSS-Breakpoint für Layout:
// Phone:  @media (max-width: 599px), (max-width: 767px) and (pointer: fine)   (Touch bis 599 px; schmales Desktop-Fenster bis 767 px) — SSOT layout-mode.js PHONE_QUERY

// Tablet:  @media (min-width: 600px) and (pointer: coarse)  — iPad im Hochformat mit offener Safari-Seitenleiste hat nur ~756 px (iPad mini 744 px), also UNTER 768 px!
// Mobile-UI (Tablet-Guard): window.matchMedia('(max-width: 1024px), (min-width: 600px) and (pointer: coarse)')
```
- Niemals `window.innerWidth <= 767` für Touch-Detection — Tablets (600–1024px, auch iPad Hochformat mit Seitenleiste) werden nicht erkannt
- Niemals Mobile-CSS außerhalb des Phone-Blocks (`@media (max-width: 599px), (max-width: 767px) and (pointer: fine)`) schreiben; Schwellen nie einzeln ändern (Wächter `tests/breakpoints.test.js`)

### Keine Sonderregeln für einzelne Browser
Nur Standard-CSS und Standard-APIs: keine `-webkit-`/`-moz-`-Vorsätze, keine Abfrage von `navigator.userAgent`, keine Umgehung für einen einzelnen Browser.
Kann ein Browser etwas nicht, fehlt dort die Verzierung, die Funktion bleibt. Ausnahme nur, wenn sonst eine Funktion ausfällt und es keinen Standardweg gibt: vorher den Nutzer fragen, Grund im Kommentar.

### Vorhandenes vor Eigenbau
Ein Schriftzeichen, ein vorhandenes Icon oder ein Standard-Baustein ist **immer** zu bevorzugen. Individuelle Anpassungen (selbst gezeichnete Formen,
Pixel-Nachschieben für ein einzelnes Element) zuerst **negativ** bewerten; führt kein Weg daran vorbei, vorher fragen.

Flaggen **nie** selbst malen (kein CSS-Verlauf, kein eigenes SVG): nur `libs/flag-icons` (`fi fi-xx`). Vor jedem neuen Zeichen in `libs/` nachsehen.

### Keine Tricks, wenn es natürlich geht (immer)
Was der normale Aufbau leisten kann (ein Element an der richtigen Stelle im DOM, Flex/Grid, eine animierte Größe), wird so gebaut. Nie stattdessen:
Elemente übereinanderschieben, die wie eines aussehen sollen; Kopien („Geister“) echter Elemente; Positionen in JavaScript ausrechnen; CSS, das fremde
Höhen oder Abstände ausgleicht. Was zusammen eine Zeile ist, ist **ein** Element mit Kindern. Führt kein natürlicher Weg hin, vorher fragen.

### Einmal definieren, überall aufrufen (immer)
Kommt ein Baustein ein zweites Mal vor (Knopf, Symbol, Textform, Maß, Regel), gibt es genau **eine** Definition, und alle rufen sie auf; nie abschreiben
oder nachbauen. Beispiel Schließen-×: `closeButtonHtml()` (`shared/close-button.js`) + `.close-btn` (`css/close-button.css`); ein Fenster setzt nur Größe und Platz (Wächter `tests/close-button.test.js`).

**Funktion nie uneinheitlich** (Stufen, Schwellen, Zoom-Regeln, Startwerte): eine Definition für alle Geräte; eine Abweichung je Gerät nur nach Rückfrage.

### „Das lohnt sich nicht“ nicht vorschnell (immer)
Das Urteil stimmte hier selten. Nichts allein wegen „viele Stellen“, „Kleinigkeit“ oder geschätzt kleinem Nutzen weglassen: erst messen oder nachsehen, dann den Aufwand
und den Gewinn in einem Satz nennen und es im Zweifel tun bzw. anbieten.

### Erst das Gemeinsame, dann die Unterschiede
Zeigt oder tut eine neue Anforderung etwas, das es ähnlich schon gibt (Ansicht, Formular, Ablauf): **vor** der ersten Änderung alle Stellen suchen, die dasselbe tun, den gemeinsamen Baustein
festlegen und nur die Unterschiede als Parameter ergänzen; die abgelöste Technik im selben Schritt entfernen. Nicht eine Ansicht nach der anderen nachbessern.
Mit Maß: gilt für wirklich Gleiches, nicht für zufällig Ähnliches; eine kleine Korrektur an einer Stelle braucht keinen Umbau. Wäre der Umbau deutlich größer als der Wunsch, vorher in einem Satz sagen.

### Jede Optimierung gilt allen Wegen — nie einzeln nachbessern (immer)
Für **jede** Art von Optimierung (Tempo, Ruckeln, Laden, Speicher, Größe, Layout, Bedienung):
1. **Vor** der ersten Änderung alle Wege und Stellen auflisten, die dasselbe tun (Tabelle an den Nutzer), und die eine gemeinsame Stelle festlegen.
2. Frühere Optimierungen desselben Zwecks mit einbeziehen und dorthin zusammenziehen; die abgelöste Einzellösung im selben Schritt entfernen.
3. Vorher/nachher messen, alle Wege, nicht nur den gemeldeten. Ohne messbaren Gewinn nicht einbauen.
4. Die Regel mit einem Wächter-Test festhalten und unten eintragen, damit ein neuer Weg sie nicht umgeht.

### Beispiel: Liste und Karte ändern sich gemeinsam — eine Zeitregel
Reihenfolge für **jeden** Auslöser (Tippen, Filter setzen/wegnehmen, Kreis, „‹“, neue Wege): 1. Liste und Pins neu, 2. zeichnen, 3. Karte fahren.
- Fahrten nur über den `ZoomManager` (`_whenPainted`), nie eigenes `flyTo` (Wächter `tests/map-flights.test.js`). Die Eingabepause gilt nur beim Tippen.
- Lange Listen: erst 60 Einträge (`result-list.js`, `CHUNK`), der Rest in einem Stück, wenn Karte und Pins stehen; wer Anfang bis Ende braucht, ruft `complete()` bzw. schickt `COMPLETE_LIST`.
- Ruckelt etwas: erst **alle** Wege, die dasselbe tun, mit gedrosselter CPU messen (alle Hänger zählen, solange sich etwas bewegt: Fahrt UND Pin-Animation — das längste Bild allein verbirgt viele kurze), dann die gemeinsame Stelle ändern.

### Farben
Nie Hex-Farben in JS (`AppConfig.colours.*`) und nicht in CSS, wenn eine Variable passt. **Hell und Dunkel immer gespiegelt ändern.** Alles Weitere: `.claude/rules/farben-css.md`.

### CSS-Dateien — kein Bundle
Der Browser lädt CSS-Dateien direkt (einzelne `<link>`-Tags in `index.html`).
Kein Build-Schritt nötig.

### Lifecycle-Phasen (AppContext)
`idle → services → map → data → app`
Neue Module müssen auf die passende Phase warten: `await appContext.waitFor('phase')`.
Module verbinden sich über Importe oder typisierte Felder in `app-context.js`, **nie** über eigene `window`-Variablen (nur `window.app` für Konsole/Tests; Wächter `tests/no-globals.test.js`); `tsc` meldet null Fehler (`tests/typecheck.test.js`).

### Dropdown — auf Touch-Geräten ABSOLUT NIEMALS schließen
Auf Mobile + Tablet ist das `#suggestions-dropdown` das primäre Listing-UI. Es wird **niemals** geschlossen.
- `closeDropdown()` in `search-header.js` kehrt auf **allen** Geräten sofort zurück (`return;`, harte Guard)
- Dieser Guard darf **niemals** entfernt oder umgangen werden
- `mobile-filter.js`: `close()` darf **nicht** `bar-focused` entfernen — das würde den Dropdown ausblenden
- Kein Modul darf `bar-focused` von `.search-container` entfernen außer dem Such-Header selbst
- Der Filter-Pane (`mf-overlay`) liegt im Y-Bereich oberhalb der Search-Input-Row; der Dropdown bleibt darunter sichtbar

### Ausgeliefert wird eine gebaute Fassung (ADR-016)
Online liegen nur `js/map-<PRÜFSUMME>.js` usw., keine Quelldateien; Admin als eigenes Paket, gemeinsame Module trotzdem nur einmal im Quelltext (`tools/build-site.js`, nur beim Veröffentlichen; lokal nie nötig). Deshalb im Code: Module nur mit wörtlichem Pfad
importieren (`import('./x.js')`, nie zusammengesetzt), eigene CSS-Dateien als `'css/x.css'` schreiben (wird umbenannt), nichts aus `Function.name` ableiten (wird gekürzt).
Neue Seite mit eigenem Einstieg → `PAGES` in `build-site.js`.
Neue Importe auch in die `modulepreload`-Liste (`index.html`) und in `sw.js` `STATIC_ASSETS` eintragen.

---

## Projektstruktur

**Browser-Module in `js/`, eigene Stylesheets in `css/`** (ADR-015; hier ohne Ordner genannt). In `js/` direkt nur die Einstiege, sonst Themen-Ordner:
`map/`, `search/`, `nearby/`, `overlay/`, `settings/`, `data/`, `shared/`, `extras/`; Dateinamen sind eindeutig (`find js -name x.js`). Im Hauptverzeichnis nur Seiten, `sw.js`, Daten und
Konfiguration (Wächter `tests/structure.test.js`). Pfade in JS-Strings gelten ab der Seite (`'data/…'`, `ensureCss('css/…')`), Importe ab dem Modul,
`url(…)` in `css/` mit `../`. `/embed-loader.js` steht auf fremden Seiten: Name und `.htaccess`-Regel nicht ändern.

```
js/ (Einstiege: map.js, main.js, embed.js) · map/ · search/ · nearby/ · overlay/ · settings/ · data/ · shared/ · extras/
css/ eine Datei je Bauteil, Name wie das JS-Modul    admin/ Review-Seite    tools/ Crawler, Build, Apply-Skripte
tests/ Unit + browser/    docs/ Architektur, Anleitungen (kurze Wege: so-aendere-ich.md)    adr/ Entscheidungen
```
Was welche Datei tut: `docs/architektur.md` → „Datei-Karte“.

Texte nur über `lang.json` (`i18n.js`), nie als Tabellen im Code; einzige Ausnahme `lang-once.json`. Favoriten, Farbe und Sprache stehen **nie** in der Adresse, nur im Umzugslink `#s=…`.

**Themenregeln** in `.claude/rules/` laden, sobald eine passende Datei angefasst wird: `farben-css`, `karte`, `suche-liste`, `mobil`, `ladepfad`, `admin`.

---

## Befehle

```bash
node --test 'tests/*.test.js'   # Unit-Tests (vor jedem Push, ~8 s)
npm run test:browser             # die wichtigsten Abläufe im echten Browser (~1,5 min; läuft vor jedem Deploy) — Umfang: siehe „Testumfang“
npm run perf                     # Startarbeit auf gedrosselter CPU messen; Vergleich: npm run perf -- <Ordner-alt> .
npm run visual                   # Bildvergleich mit origin/main (28 Ansichten, ~1 min; anderer Stand: npm run visual -- <commit>) — bei Umbauten Pflicht: „kein Unterschied“
node tools/lib/validate-locations.js # Locations-Validierung
npm run generate                 # Kartendaten (data/spaces-all.json) UND Sprachdateien (data/lang.<L>.json aus lang.json) neu erzeugen — nach Änderungen an lang.json nötig, nicht eingecheckt
npm run sync:forms               # nach neuem/umbenanntem Workshop-Typ: Issue-Vorlage erzeugen
npm run validate                 # locations.json + loc-enrichment.json prüfen
```

**Größen-Grenzen sind Ziele, keine Messerkante** — bis 5 % darüber nur ein Hinweis (`tests/_limits.js`). Dafür weder Kommentare streichen noch Code verrenken; mehr als das vorher fragen.

**Testumfang lokal: so wenig wie nötig** — übermäßiges Testen stört den Nutzer. `deploy.yml` prüft vor dem Veröffentlichen ohnehin alles (bei Rot geht nichts online), lokal wird das nicht verdoppelt:
- Text, Farbe, Deckkraft (ohne Bezug zu Animation, Zeiten oder Verhalten): nur die Unit-Tests — kein Browser-Test, kein Bild; `deploy.yml` lässt die Browser-Tests dann selbst weg (`tools/only-values.js`, im Zweifel mit). Nach dem Wunsch ändern, Unit-Tests, fragen, online.
- Eine CSS-Regel, ein Wert, ein Verhalten: Unit-Tests + die betroffene Browser-Datei (`node --test tests/browser/<name>.test.js`), einmal
- Neuer oder korrigierter Browser-Test: höchstens zwei Läufe seiner Datei; misst er Zeiten, einen davon mit gebremstem Rechner (CDP `Emulation.setCPUThrottlingRate` 6)
- Ganze Suite (`npm run test:browser`) und Bildvergleich (`npm run visual`) nur bei Umbau, Ladepfad oder `sw.js`, je einmal
- **Weiche:** `[ohne-tests]` in der Nachricht des obersten Commits (auch eines Merge-Commits) → `deploy.yml` veröffentlicht ohne Browser-Tests (~1 statt ~3–6 min). Nur, wenn der Nutzer das will oder die Änderung klein ist (Symbol, Abstand, Text)
- Nichts „zur Sicherheit“ wiederholen; was länger als 2 Minuten dauert, vorher in einem Satz begründen

## Deployment

- Push auf `main` → GitHub Actions baut Branch `live` → Webhook → Plesk (Netcup) holt ihn ab (ADR-013). `live` nie von Hand ändern, nie Force-Push. Online-Stand: `https://makerspac.es/version.txt`
- `status.json` wird per Cron aktualisiert, nicht per git: `update-status.yml` legt sie am Release `status-data` ab, `status/pull.php` (Plesk-Cron, 5 Min) holt sie ab (ADR-012)
- **Kleine Admin-Änderungen direkt auf `main`:** `git pull --rebase origin main`, `node --test 'tests/*.test.js'`, `git push origin main` (bei Ablehnung wiederholen). Keine Feature-Branches. Änderungen an Karte, `sw.js` und Ladepfad über Branch + `npm run validate:ci`.
- Nächste freie Makerspace-ID: **294** (`max(IDs) + 1`)
- **Bot-Änderungen (GITHUB_TOKEN) lösen weder CI noch Deploy aus.** Workflows, die nach `main` pushen/mergen, validieren vorher (`./.github/actions/validate-data`) und starten `deploy.yml` selbst (`gh workflow run deploy.yml`, `actions: write`). Apply-Skripte prüfen jeden Vorschlag vor dem Schreiben (`validateProposal`). Wächter: `tests/workflow-guards.test.js`
- Übernahme der Vorschläge: `apply-all-issues.yml` (alle Arten, 1 Commit, Issues erst nach dem Push geschlossen; Admin „Übernehmen“/Cron).
- **Status (ADR-010):** „offen“ nur bei Zeitstempel < 24 h (`STATUS_MAX_AGE_HOURS`, global), „geschlossen“ bleibt; Gedächtnis (`status-memory.json`) nur im Actions-Cache, nie in `status.json`/git. Unbekannt heißt überall „unknown“.
- Prüfen: `npm run validate` (locations + enrichment) · `npm run validate:ci` (wie CI: + erzeugen + ALLE Unit-Tests). `deploy.yml` führt es **vor** dem Veröffentlichen aus, danach `npm run test:browser` (rot = nichts geht online); `validate.yml` läuft nur für PRs
- **Gestapelte PRs nie per Squash nacheinander mergen** (erzeugt Konflikte); vor jedem Merge `node --test 'tests/*.test.js'` UND CI-Check `validate` prüfen.
