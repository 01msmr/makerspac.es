# Konzept: Ortseingabe und Umkreis

Stand: 29.12.2026. **Noch nicht gebaut.** Nach dem Bau wandert Gültiges nach `architektur.md`, diese Datei entfällt.

## Begriffe
- **Orts-Pille:** die Pille für einen Ort des Umkreises.
- **Ortspfeil:** ▾ direkt hinter dem letzten getippten Zeichen. Er ändert nichts, er öffnet die Auswahl.
- **Aktive Pille:** gefüllte Orts-Pille in der Filterleiste. Der Umkreis läuft.
- **Auswahl:** das Menü mit den passenden Orten, Überschrift „Umkreis um …“.
- **Mit Maus:** Desktop und Touch-Laptop. **Ohne Maus:** Handy und Tablet.

## Regelwerk

### Eingabe
1. Postleitzahlen und Orte werden in die große Suche eingegeben. Sie filtert wie heute, auch Regionen wie „88“; die ID 88 steht zusätzlich oben.
2. Orte werden für Deutschland, Österreich, die Schweiz und die Niederlande erkannt, ohne Firmen. Städte ab 15 000 Einwohnern auch in den Sprachen der Seite.
3. Bei einem Ortsnamen ist die zentralste Postleitzahl des Ortes der Mittelpunkt. Gleichnamige Orte, die mehr als 20 km auseinander liegen, sind verschiedene Orte.

### Ortspfeil und Auswahl
4. Der Pfeil erscheint ab drei Zeichen, wenn ein Ort dazu passt. Ein Ortsname mit nur zwei Buchstaben zählt, sobald er vollständig ist.
5. Antippen öffnet die Auswahl, auch wenn nur ein Ort passt. Es gibt dafür weder Pille noch Fadenkreuz im Suchfeld.
6. 10 Orte sind sichtbar; Rollen oder Wischen springt um 10 vor oder zurück (am Handy so viele, wie über der Tastatur Platz haben).
7. Reihenfolge: vollständige Treffer zuerst, dann das gefilterte Land, ohne Filter das Land in der Kartenmitte.
8. Enter startet den Umkreis nur bei einer vollständigen Postleitzahl, zu der genau ein Ort passt.
9. Passt die Eingabe nicht mehr, verschwinden Pfeil und Auswahl.
10a. Technik: nur das rahmenlose Textfeld in der Suchleiste ist so breit wie sein Inhalt (`field-sizing: content`); der Pfeil ist ein `<button>`.
     Wo das fehlt, steht er rechts. Ein Klick in die freie Fläche setzt den Cursor ins Feld.

### Umkreis
10. Er beginnt nur durch eine Handlung: Ort in der Auswahl wählen, Enter nach Regel 8, Karte (Regel 18), „Mein Standort“.
11. Es gibt nur einen Umkreis. Ein neuer Ort ersetzt den alten.
12. Beim Start wird das Suchfeld leer, und der Länderfilter wird ausgesetzt. Beim Beenden kommt er zurück. Andere Filter wie „Laser“ gelten weiter.
13. Der Umkreis sortiert nach Entfernung und filtert nicht. Spaces außerhalb stehen blasser.
14. Tippen während eines Umkreises filtert die Liste; Kreis und Karte bleiben stehen.
15. Ein Land wählen oder „alle löschen“ beendet den Umkreis.

### Darstellung
16. Aktive Pille: eingegebener Ortsname bzw. Postleitzahl und Größe, z. B. „Ulm, 25 km“. Ohne Maus am Handy ohne km. Auch bei „Mein Standort“ und beim Start über die Karte steht dort die Postleitzahl (ohne sie der Ort, ohne Netz die Koordinaten).
17. Mit Maus erscheint das × beim Überfahren der aktiven Pille. Ohne Maus steht das × im Umkreis-Bereich; dessen Überschrift nennt den Ort nicht mehr.

### Start über die Karte (wie heute)
18. Mit Maus: Klick oder Rechtsklick auf eine freie Stelle. Tablet: Tipp oder langes Drücken. Handy: nur langes Drücken.

### Esc (wie heute, Reihenfolge bleibt)
19. Offenes Menü schließen, dann Suchtext leeren, dann Popup oder angeklickten Pin-Kreis schließen, dann Umkreis beenden.

### Sonstiges
20. Die Stadt-Pille und die PLZ-Pille im Suchfeld entfallen. Ein Link auf eine Stadt schreibt den Stadtnamen in das Suchfeld. Die Zoom-Pille bleibt.
21. „© GeoNames“ steht in der Quellenzeile der Karte.

## Ablauf
1. „892“ tippen: Die Liste filtert, hinter „892“ steht ▾.
2. ▾ antippen, „89231 Neu-Ulm“ wählen.
3. Die Pille steht gefüllt in der Filterleiste, der Kreis erscheint, die Liste ist nach Entfernung sortiert.
4. Größe ändern: mit Maus über das Menü der Pille oder die Überschriften der Liste, ohne Maus über den Regler.
5. „Berlin“ tippen: Die aktive Pille bleibt unten, oben erscheint ▾. Wählen verschiebt den Kreis, die alte Pille verschwindet.
6. × beendet: Liste und Karte wie vorher.

## Umbauten gegenüber heute (leicht zu übersehen)
- **Ohne Maus beendet heute schon das Antippen des Suchfelds den Umkreis** (`nearby-header.js`). Für Regel 14 und Ablauf 5 muss das weg.
- **Ohne Maus gibt es heute weder eine Orts-Pille in der Filterleiste noch „Mein Standort“** (beides nur in `nearest-mode.js`). Beides ist neu zu bauen.
- Das Feld „PLZ oder Ort“ im Menü (online seit v327) entfällt; `place-field.js` liefert weiter die Vorschläge.
- Orts-Tabelle nach den ersten 2 Zeichen teilen, beim Veröffentlichen erzeugen (höchstens 18 KB statt 459 KB, ohne Kyrillisch gemessen).
- Texte in `lang.json` (7 Sprachen).

## Offen
1. Andere Länder und unbekannte Postleitzahlen: Vorschlag ist ein Angebot bei vollständiger Eingabe, das erst beim Antippen den Kartendienst fragt.
2. „Mein Standort“ ohne Maus: Wo? Vorschlag: Fadenkreuz-Pille in der Filterleiste wie mit Maus.
3. Mit Bildern zu prüfen: Platz für das Angebot im schmalen Suchfeld (sonst eigene Zeile darunter), Auswahl über der Handy-Tastatur, Quellenzeile am Handy.

## Prüffälle für den Bau
`88` · `892` · `89290` · `8929` · `01067` · `8000` · `1020` · `D-89290` · `99998` · `10115` · `Au` · `Ulm` · `Buch` · `Muenchen` · `Vienna` · `Мюнхен` · `Berlin` · `Fablab Hamburg` · `Laser` · `123`
Je Desktop, Touch-Laptop, Tablet hoch und quer, Handy: Angebot, Auswahl, Start, Ortswechsel, ×, Esc, Länderfilter davor, Karte, „Mein Standort“ abgelehnt, Link auf eine Stadt.
