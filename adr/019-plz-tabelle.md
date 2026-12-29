# ADR-019: Eigene PLZ-Tabelle für „PLZ oder Ort“

**Entscheidung.** Die Ortsvorschläge an der Suche kommen aus `data/plz.json` (GeoNames, CC BY 4.0; alle Länder mit Spaces; Städte ab 15 000 Einwohnern auch in den Sprachen der Seite), eingecheckt und erst beim Tippen geladen.

**Warum.** Vorschläge von vorn, sofort und je Land. Eine Abfrage beim Ortsdienst je Tastendruck wäre langsam, gäbe Eingaben nach außen und kann PLZ-Anfänge nicht.

**Folgen.** Die Datei altert langsam; erneuern mit `node tools/build-plz.js`. Andere Länder und Unbekanntes sucht Enter wie bisher über den Ortsdienst.
Die Namensnennung steht unter den Vorschlägen („© GeoNames“). Firmen-PLZ und Firmennamen aus den Rohdaten filtert das Werkzeug heraus.
