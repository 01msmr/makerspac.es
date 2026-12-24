# ADR-014: Adresse = Ansicht, Favoriten und Einstellungen bleiben auf dem Gerät

**Status:** Akzeptiert (Dezember 2026)

## Kontext
In der Adresse standen je nach Lage ein Ort (`#/germany`), alle Favoriten (`#/bookmarks/12,234`) oder Einstellungen + Favoriten (`#s=0de-12.234`).
Die Formen verdrängten sich gegenseitig: Ein Favorit ersetzte `#/austria`, der Start überschrieb Links, und wer eine Adresse weitergab, gab Farbe, Sprache und Favoriten mit.

## Entscheidung
| Was | Wo |
|---|---|
| Was sehe ich? Ort und Filter | Adresse: `#/germany?open&laser`, `#/germany/berlin?fav`, `#/` = bewusst alle Länder |
| Was gehört mir? Favoriten, Farbe, Sprache | `localStorage` |
| Umzug und Sicherung | eigener Link `#s=0de-12.234` (QR-Code, Zwischenablage), wird beim Öffnen übernommen und verschwindet aus der Adresse |

- Ort und Filter gelten per UND. Alle Filter stehen in der Adresse (Status, Werkstätten, Wochentag, Zielgruppe, Favoriten): Karte einstellen, Adresse kopieren = fertiger Link. Nur Suchtext und PLZ nicht. Ganz ohne Adresse wird das Land erkannt.
- Der Umzugslink **ergänzt** Favoriten. Auf diesem Gerät gelöschte überspringt er (`makerspace_bookmarks_removed`); „Einstellungen löschen“ setzt auch dieses Gedächtnis zurück.
- Alte Links werden weiter gelesen, aber nicht mehr erzeugt.

## Verworfen
- **Favoriten zusätzlich in der Adresse (`#/germany?s=0de-12.234`):** Ein festes Lesezeichen brächte gelöschte Favoriten bei jedem Start zurück, und beim Weitergeben gingen eigene Daten mit.
- **Benutzerkonto mit Abgleich:** Löschen würde auf allen Geräten wirken, aber Anmeldung, Server und Datenschutz sind für diese Seite zu viel.

## Folgen
- Ein normales Lesezeichen sichert die Favoriten nicht mehr; dafür dient der Umzugslink.
- Gelöschte Favoriten bleiben auf anderen Geräten bestehen, bis man sie dort entfernt.
