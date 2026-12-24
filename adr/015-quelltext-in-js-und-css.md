# ADR-015: Quelltext in `js/` und `css/`

**Status:** umgesetzt (2026-12)

## Kontext
Im Hauptverzeichnis lagen über 70 Dateien: Seiten, Daten, Konfiguration und der ganze Quelltext durcheinander.

## Entscheidung
- Alle Browser-Module liegen flach in `js/`, alle eigenen Stylesheets in `css/`. Keine Unterordner nach Thema: `docs/architektur.md` ordnet sie.
- Im Hauptverzeichnis bleibt, was dort liegen **muss** oder von außen angesprochen wird: `index.html`, `embed.html` (iframes auf fremden Seiten),
  `404.html`, `sw.js` (sein Geltungsbereich ist sein Ordner), `locations.json`, `loc-enrichment.json`, `lang.json` (Admin, Bots, Werkzeuge),
  `manifest.json`, `sitemap.xml`, `robots.txt`, `.htaccess` und die Repo-Konfiguration.
- *(Seit ADR-016 nur noch für `/embed-loader.js`; alles andere heißt online ohnehin anders.)* **Alte Adressen bleiben gültig:** `.htaccess` reicht `/<name>.js|css` intern an `js/` bzw. `css/` weiter, wenn es die Datei im Hauptverzeichnis
  nicht gibt. Nötig für die veröffentlichten Einbett-Adressen (`/embed.js`, `/embed.css`, `/embed-loader.js`) und für Fenster, die beim Deploy
  offen waren und erst danach ein Modul nachladen. Bewusst **keine** 301: Der Browser hielte `/x.js` und `/js/x.js` für zwei Module mit
  getrenntem Zustand.

## Folgen
- Pfade in JS-Strings (`fetch('data/…')`, `ensureCss('css/…')`, `libs/…`) gelten weiter ab der **Seite**, Importe (`./x.js`) ab dem Modul.
  `url(…)` in `css/` braucht `../`.
- Neue Datei: `js/` oder `css/`, dazu wie bisher `modulepreload`, `sw.js`, `tools/wrap-css-layers.js`.
- Wächter: `tests/structure.test.js` (Ordnung, jede Adresse existiert, alte Adressen) — die übrigen Wächter lesen `js/` und `css/`.
- Kein Build-Schritt, keine Änderung für Besucher (ADR-002, ADR-005 gelten weiter).
