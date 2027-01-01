# ADR-020: Daten sofort aus dem Cache, Änderungen melden

**Status:** angenommen (Januar 2027)

## Lage
Der Service Worker holte die Daten-JSON zuerst aus dem Netz (höchstens 2 s, dann Cache). Beim Wiederbesuch bestimmte damit das Netz den Start:
bis zur ersten Listenzeile 489 ms bei 300 ms je Anfrage, 1242 ms bei 1 s, 2178 ms bei 3 s; aus dem Cache jeweils etwa 220 ms.

## Entscheidung
Die Kopie kommt sofort; dahinter wird beim Server nachgefragt. Weicht die Antwort ab, meldet der Service Worker das dem Fenster,
und der vorhandene „Veraltet“-Hinweis bietet „Neu laden“ an. `status.json` bleibt Netz zuerst.

## Folgen
Nach einer Datenänderung sieht der erste Aufruf noch den alten Stand, mit Hinweis. Eingebettete Karten (iFrame) zeigen den Hinweis nicht
und sind beim nächsten Aufruf aktuell. Eine Prüfsumme im Dateinamen half nicht: auch das HTML kommt aus dem Cache.
