# ADR-017: Echte Seiten je Land, Stadt, Werkstatt und Space

**Status:** umgesetzt (2026-12)

## Kontext
Für Suchmaschinen bestand die Website aus einer einzigen Seite: Alles hinter `#` zählt nicht als eigene Adresse. Die `sitemap.xml` nannte 475 solche
Adressen, dazu eine, die es nicht mehr gibt. Wer „Makerspace Berlin“ oder „FabLab mit Lasercutter“ sucht, konnte die Karte nicht finden.

## Entscheidung
- `tools/build-pages.js` erzeugt beim Veröffentlichen aus `data/spaces-all.json` fertige HTML-Seiten: Übersicht, Land, Stadt, Werkstatt, Space, je auf Deutsch
  (`/de/…`) und Englisch (`/en/…`), dazu `sitemap.xml`. **Im Repo liegt davon nichts.** Neuer Space → nächste Veröffentlichung hat seine Seite.
- **Jede Sprache gleich** (`/de/`, `/en/`): keine Sprache ist der Sonderfall, eine dritte kommt ohne Umzug dazu. Kein weiterer Ordner: Worum es geht, sagt die Domain.
- **Karte und Seiten stören sich nicht:** Kurzadressen ohne Sprachkürzel wie `/open` oder `/germany?open` führen weiter zur Karte (`404.html`), ebenso Seiten, die es nicht mehr gibt.
- **Keine leeren Seiten:** Land, Stadt und Werkstatt erst ab zwei Spaces; bei einem einzigen steht alles schon auf dessen Seite.
- **Ohne JavaScript vollständig.** Ein kleines Skript in der Seite trägt nur Türstatus und „heute“ nach. Stil und Skript stehen in der Seite, es gibt keine weiteren Anfragen.
- **Gleiche Regeln wie die Karte:** Adress-Kürzel, Postleitzahl, Entfernung aus `js/shared/place.js`; Namen der Werkstätten aus `lang.json`.
- Strukturierte Daten (schema.org): `Place`, wöchentliches Treffen als `Event`, Weg zur Seite, Listen.
- `embed.html` ist `noindex`, die Startseite nennt ihre Hauptadresse (`canonical`, ohne `www`).

## Verworfen
- **Alle 7 Sprachen:** fünf davon hätten fast nur übersetzte Beschriftungen, Suchmaschinen werten das als Dubletten. Eine weitere Sprache ist ein Block in `tools/pages/texts.js`.
- **Seiten auf dem Server erzeugen (PHP):** eine zweite Stelle mit denselben Regeln.
- **Die Karte selbst unter echten Adressen:** alte Links und Lesezeichen mit `#/…` müssten umgezogen werden, ohne Gewinn für Suchmaschinen gegenüber Textseiten.

## Pflege
Texte `tools/pages/texts.js` · HTML `view.js` · Stil `page.css` · Skript `page.js`. Ansehen: leeren Ordner mit `data/spaces-all.json` anlegen, `node tools/build-pages.js <Ordner>`.
Wächter: `tests/build-pages.test.js` (jeder Verweis führt irgendwohin, nichts Unfertiges).
