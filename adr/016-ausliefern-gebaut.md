# ADR-016: Beim Veröffentlichen zusammenfassen und verkleinern

**Status:** umgesetzt (2026-12) · ändert ADR-002 nur für die Auslieferung, nicht für die Entwicklung

## Kontext
Die Karte lud beim Start 31 einzelne Module (133 KB gzip). Und weil Dateien bei neuem Inhalt ihren Namen behielten, konnten sich nach einem
Deploy alte und neue Dateien mischen; deshalb durfte der Browser sie auch nicht lange behalten.

## Entscheidung
- **Entwickelt wird weiter ohne Build:** Dateien ändern, Seite neu laden, fertig. Der Quelltext in `js/` und `css/` bleibt unverändert.
- `tools/publish-live.sh` ruft für den Branch `live` **`tools/build-site.js`** auf (esbuild, eine devDependency, feste Version):
  Startpfad in 6 statt 31 Skripten (≈ 53 KB), Lazy-Module einzeln, CSS verkleinert, Namen mit Prüfsumme (`js/map-O7DRD3SJ.js`), dazu `.map` für die Fehlersuche.
- **CSS wird nicht zusammengefasst:** Die Reihenfolge der `<link>` entscheidet, welche Regel gewinnt; ein gemeinsames Paket änderte das Aussehen.
- **Online liegt nur die gebaute Fassung** von Karte, Einbettung und Admin-Seite. Einzige feste Adresse: `embed-loader.js` (steht auf fremden Seiten).
  Der Quelltext steckt in den `.map`-Dateien und auf GitHub.
- **Alte Fassungen bleiben nicht auf dem Server.** Nach einem Update läuft beim ersten Aufruf noch die alte Seite (HTML kommt sofort aus dem Cache des
  Service Workers); was sie nachlädt, nimmt er aus dem App-Cache der Vorversion, den er deshalb eine Version länger behält (`sw.js`, activate/`cacheFirst`).
- **Geprüft wird das Gebaute:** `deploy.yml` lässt die Browser-Tests gegen genau den Stand laufen, der online geht (`SITE_DIR`).

## Zurückschalten
In `deploy.yml` beim Schritt „Branch live aktualisieren“ (und beim Browser-Test) `NO_BUILD: 1` setzen: Dann gehen die Quelldateien online wie früher.

## Verworfen
- **Vite/Webpack:** mehr Konfiguration, eigener Entwicklungsserver, kein Gewinn für diese Seite.
- **Auch lokal bauen:** nimmt den größten Vorteil des Projekts, ohne den Besuchern zu nützen.
- **Gebaute Dateien 30 Tage auf dem Server aufheben:** erste Fassung; mehr Logik beim Veröffentlichen für dasselbe Ergebnis.
