# ADR-018: Kreise zeigen keinen Türstatus

**Status:** entschieden (2026-12)

## Kontext
Kreise (Gruppen von Pins) verdecken den Türstatus der Spaces darin. Ausprobiert: Ring, Farbsektoren und zuletzt, kurz online, ein grüner Punkt
„mindestens ein Space offen“.

## Entscheidung
Kreise bleiben grau mit Zahl. Der Status steht an den Pins, in der Namensliste am Kreis und in der Ergebnisliste.

## Verworfen
- **Grüner Punkt:** wirkt auf der Karte unruhig und führt zu keiner anderen Entscheidung: welcher Space offen ist, sieht man erst nach dem Antippen.
- **Ring, Sektoren:** werden als Anteile gelesen, bei 28 px schwer zu erkennen.
- **Punkt erst ab einer Zoomstufe, Anteil oder Größe:** eine Regel, die niemand sieht.

## Falls das wieder auftaucht
Für „Was ist jetzt offen?“ eher ein Filter „offen“ als eine Markierung am Kreis.
