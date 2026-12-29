# Konzept: Ortseingabe und Umkreis

Stand: 29.12.2026 · **noch nicht gebaut**. Vor dem Bau Abschnitt „Offen“ klären; nach dem Bau wandert Gültiges nach `architektur.md`, diese Datei entfällt.

Kennzeichen: **[B]** bestätigt · **[V]** Vorschlag, noch nicht bestätigt.

## Begriffe
- **Orts-Pille:** Pille in der Filterleiste für einen Ort des Umkreises.
- **angeboten:** gestrichelt, ändert nichts. **aktiv:** gefüllt, Umkreis läuft.
- **Ortsangabe:** Land oder Umkreis. Kategorien („Laser“, „offen“ …) sind keine.

## Grundregeln
1. [B] Nichts wird von selbst aktiv. Umkreis beginnt oder wechselt nur durch eine Handlung: Antippen, Klick, Enter auf angewählter Pille, „Mein Standort“, Rechtsklick, langes Drücken.
2. [V] Es gilt immer nur **eine** Ortsangabe; die neue ersetzt die alte. Kategorien bleiben.
3. [B] Funktion auf allen Geräten gleich; Unterschiede nur, wo Maus und Finger sie erzwingen.
4. [V] Keine neue Form: keine Checkbox, nur gestrichelt/gefüllt wie vorhanden.
5. Die Suche findet, der Umkreis sortiert. Er filtert nicht; außerhalb steht blasser.

## Eingabe
- [V] Nur die große Suche nimmt Text an. Sie filtert wie bisher (Name, ID, Ort, Anschrift, PLZ-Anfang).
- [B] **Regionen über den PLZ-Anfang eingrenzen bleibt** („88“): Liste und Kartenausschnitt wie heute, ID-Treffer zusätzlich oben.
- [V] Findet die Suche nichts, stehen in der leeren Liste bis zu 5 Orts-Vorschläge; Antippen aktiviert den Umkreis.
- [B] Passt ein Ort, erscheint `⌖ Umkreis um 89290` (angeboten). Wann „passt“: siehe Offen 1.
- [B] Ein Ortsname setzt die **zentralste PLZ** des Ortes ein. Gleichnamige Orte weiter als 20 km auseinander sind verschiedene Orte.
- [B] Länder DE, AT, CH, NL; ohne Firmen; führende Null bleibt; `D-`, `CH ` legen das Land fest.
- [B] Andere Schreibweisen (de, en, fr, it, nl, da, uk) für Städte ab 15 000 Einwohnern; ü = ue = u; „Sankt“ = „St.“.
- [V] Rangfolge bei Mehrdeutigem: gefiltertes Land, sonst Land um die Kartenmitte.
- [V] Eine nie aktivierte Pille verschwindet, sobald die Eingabe nicht mehr passt.

## Zustände und Übergänge

| Ausgangslage | Handlung | Ergebnis |
|---|---|---|
| kein Umkreis | Ort tippen | Pille A angeboten |
| A angeboten | Text ändern oder löschen | A folgt dem Text oder verschwindet |
| A angeboten | A antippen | A aktiv, Liste nach Entfernung, Suchtext leer, Länderfilter gemerkt und aus |
| A aktiv | Ort B tippen | B angeboten neben A; Liste filtert, Kreis bleibt |
| A aktiv, B angeboten | B antippen | B aktiv, **A angeboten**, Suchtext leer, Größe bleibt |
| A aktiv, B angeboten (getippt) | Text löschen | B verschwindet |
| B aktiv, A angeboten (getauscht) | A antippen | Tausch zurück, Größe bleibt |
| zwei Pillen | dritten Ort tippen | er ersetzt die angebotene; höchstens zwei |
| aktiv | aktive Pille antippen | Menü: Größen, „Mein Standort“ |
| aktiv | × | beide Pillen weg, Länderfilter zurück, Karte zurück |
| aktiv | „alle löschen“ / Logo | wie ×, aber auf alles (kein Länderfilter zurück) |
| aktiv | Land wählen | Umkreis endet, Land gilt (Regel 2) |
| aktiv | Kategorie wählen | filtert; Umkreis bleibt |

## Aktiver Umkreis
- [B] Pille `⌖ 89290 · 65 km`. **×** links über dem Symbol, am Desktop **nur beim Überfahren**.
- [V] Handy: ohne „km“ (steht am Regler), × nur im Umkreis-Bereich (nicht zusätzlich in der Pille), Land nur als Flagge.
- [V] Tablet: wie Handy, mit km, falls Platz reicht.
- [B] Größe: Desktop über Menü und Abschnittstitel, Handy/Tablet über den Regler.
- [V] Die gestrichelte PLZ-Pille **im Suchfeld** (Desktop) entfällt.

## Esc (Desktop), ein Schritt je Druck [B]
1. offenes Menü · 2. offenes Popup bzw. angeklickter Pin-Kreis · 3. Suchtext (mit getippter angebotener Pille) · 4. Umkreis beenden (wie ×).

## Andere Startwege [V]
- „Mein Standort“: Pille `⌖ Mein Standort`, sofort aktiv. Abgelehnt oder nicht verfügbar: Hinweis wie heute, nichts ändert sich.
- Rechtsklick / langes Drücken: sofort aktiv, Beschriftung PLZ, sonst Ort, sonst Koordinaten. Bei laufendem Umkreis: alter Ort wird angeboten (wie Tausch).
- Kreis ziehen: verschiebt den aktiven Ort, **keine** zweite Pille.

## Technik
- [B] Orts-Tabelle optimieren. [V] Teilen nach den ersten 2 Zeichen (Ziffern und Buchstaben, Kyrillisch eigene), Koordinaten auf 2 Stellen; beim Veröffentlichen aus einer Quelle erzeugt (`npm run generate`), nicht eingecheckt. Gemessen ohne Kyrillisch: höchstens 18 KB statt 459 KB.
- [V] Laden erst bei Ziffern oder wenn die Suche nichts findet bzw. ein Ort passen könnte.
- Ein Baustein für Vorschläge (`js/nearby/place-field.js`, `suggest`).
- Texte nur über `lang.json` (7 Sprachen), z. B. „Umkreis um {place}“.
- Pillen per Tastatur erreichbar; Zustand für Vorleser (`aria-pressed`).
- Ortsangaben stehen nicht in der Adresse; nach Neuladen ist der Umkreis weg.
- Eingebettete Karte ohne Umkreis: keine Orts-Pille.

## Offen (vor dem Bau)
1. **Halbe und mehrdeutige Eingaben.** [V] Mit Treffern nur filtern, Orts-Pille erst bei vollständiger PLZ oder genauem Ortsnamen (bei Gleichnamigen nach Rangfolge);
   ohne Treffer Vorschläge in der Liste. Bestätigen.
2. **PLZ-Feld im Umkreis-Menü** (online seit v327): entfernen, durch Zeile „PLZ oder Ort eingeben“ ersetzen (setzt den Cursor in die Suche), oder behalten?
3. **Tausch statt Checkbox** (Zustandstabelle): bestätigen.
4. **Andere Länder / unbekannte PLZ:** heute sucht Enter beim Ortsdienst. [V] Vollständige Eingabe ohne Tabellentreffer: Pille anbieten, Ortsdienst erst beim Antippen fragen.
5. **Quellenangabe „© GeoNames“** (Pflicht): steht heute unter den Vorschlägen. Ohne Liste gehört sie in die Quellenzeile der Karte.
6. **Stadt-Vorschläge der Suche** („Ulm“ als Such-Pille) neben der Orts-Pille: beide lassen, oder nur eines?
7. **Handy:** Umkreis-Bereich (Anzahl, PLZ, Regler) und Orts-Pille zeigen die PLZ doppelt. [V] Im Bereich die PLZ streichen.

## Prüffälle für den Bau
`88` (Region) · `89290` · `8929` · `01067` · `8000` · `1020` · `D-89290` · `99998` · `10115` (Berlin, Space-los) · `Ulm` · `Buch` · `Muenchen` · `Vienna` · `Мюнхен` · `Berlin` · `Fablab Hamburg` · `Laser` · `123` (ID)
Je Desktop, Touch-Laptop, Tablet hoch/quer, Handy: anbieten, aktivieren, tauschen, ×, Esc, Länderfilter davor, Rechtsklick/langes Drücken, „Mein Standort“ abgelehnt.
