# ADR-012: Status-Abruf — adaptiver Takt je Space und Pull statt FTP-Push

**Status:** Entwurf (zur Prüfung, noch nicht umgesetzt)
**Datum:** 2026-12-23

---

## Kontext

- `update-status.yml` läuft alle 15 Min (Auslöser: cron-job.org → `workflow_dispatch`): `fetch-spaceapi-status.js` fragt alle ~102 Endpunkte parallel ab und lädt `status.json` per `curl` über FTPS (Port 21) zum Netcup-Webspace.
- Seit ca. 17.12.2026 scheitert der Upload bei 9–20 von 96 Läufen/Tag: `curl: (28) Failed to connect … port 21` (TCP-Timeout, kein TLS-/Login-Fehler). Der Workflow ist seit 29.11. unverändert. `--retry 3` bleibt wirkungslos (gleicher Runner, je 133 s) → ein Fehllauf dauert > 11 Min und löst eine Fehlermail aus. Ursache vermutlich bei Netcup (Firewall/Limit für GitHub-IPs); Klärung beim Support läuft separat.
- Alle Spaces werden gleich oft abgefragt (Tag und Nacht, offen und geschlossen, Space mit und ohne Wochentermin). Wunsch: möglichst früh den richtigen Status zeigen (auch schnelles Öffnen und direktes Schließen, z. B. Putzdienst), ohne die Space-Server (oft Raspberry Pi/Vereinsserver) zu überfordern.
- mapall.space fragt dieselben Spaces ohnehin alle 10 Min ab; unsere Abfragen kommen zusätzlich dazu.

## Entscheidung

### A. Transport: Pull statt Push

1. `update-status.yml` berechnet `status.json` wie bisher (Node-Code, ADR-010 unverändert) und legt sie **nicht mehr per FTP ab**, sondern als einzelne Datei auf einem eigenen Branch `status-data` (Force-Push eines frischen Commits, keine wachsende Historie; löst weder CI noch Deploy aus).
2. Ein kleines PHP-Skript auf dem Webspace (PHP ≥ 7.1 wie `push/subscribe.php`) holt die Datei per HTTPS, **prüft** (gültiges JSON, plausible Größe, `stats.lastUpdate` neuer als die vorhandene Datei) und ersetzt `status.json` **atomar** (temporäre Datei + `rename`). Schlägt eine Prüfung fehl, bleibt die alte Datei liegen.
3. Auslöser des Skripts: Cron des Webspace oder cron-job.org (URL mit Geheimnis), alle 2 Min. Ob `raw.githubusercontent.com` (bis ~5 Min CDN-Cache) oder die GitHub-API (ETag, ungecacht, Token nötig) genutzt wird, wird vor der Umsetzung gemessen.
4. `concurrency`-Gruppe im Workflow (keine überlappenden Läufe). Der FTP-Schritt entfällt aus `update-status.yml`.

### B. Takt: das Skript entscheidet je Space, ob er fällig ist

Der Workflow läuft alle **5 Min** (kleinster möglicher Takt). Je Space gibt es einen Zustand (`lastChecked`, `lastChange`, aktuelles Intervall) im Actions-Cache (neben dem bestehenden Gedächtnis, **nie** in `status.json`/git). Nur fällige Spaces werden abgefragt. Jeder Space bekommt einen festen Versatz aus seiner ID, damit nicht alle im selben Lauf dran sind; höchstens 15–20 Abfragen gleichzeitig.

**Ebene 1 — Schichten** (Ortszeit nach Land, `loc.country`; Intervall = Obergrenze für einen **stabilen** Space):

| Schicht | geschlossen | offen |
|---|---|---|
| 16–24 Abend | 10 Min | 5 Min |
| 0–8 Nacht | 40 Min | 10 Min; nach 3 Std. unverändert 20 Min |
| 8–16 Tag | 20 Min | 20 Min |

**Ebene 2 — Staffelung nach Verhalten:** Nach einer Statusänderung Bestätigung nach 5 Min (fängt flatternde Sensoren und kurzes Öffnen/Schließen), danach schrittweise länger bis zum Wert der Schicht. Bei jeder Änderung zurück auf 5 Min.

**Ebene 3 — Profil je Space** (7 Wochentage × 24 Stunden, „heiß“/„ruhig“): Stunden, in denen der Status erfahrungsgemäß wechselt (oder die Nachbarstunde einen anderen Zustand hat), gelten samt ±1 Std. als heiß → kurzes Intervall (5–10 Min), auch wenn die Schicht länger erlaubt. Ruhige Stunden dürfen bis höchstens 40 Min. Das Profil entsteht aus dem **eigenen** Histogramm der Änderungsstunden (im Gedächtnis); es hat Vorrang vor der 3-Stunden-Regel der Nacht (Beispiel Toolbox Bodensee: offen von Sa abend bis So ~06 Uhr → So 06 Uhr ist heiß).

**Ebene 4 — Wochentermin:** Für Spaces mit `weekly` (loc-enrichment): 1 Std. vor bis 4 Std. nach dem Termin kurzes Intervall.

**Zusammenführung:** der **kürzeste** Wert gewinnt. Sicherungen: jeder Space mindestens 1×/Std.; kein Profil → Schichtwert; Profile nur bei ausreichender Datenmenge (≥ 4 Wochen, Mindestanzahl Messungen je Zelle). Konstanten (Schichten, Intervalle, Nacht 0–8) an einer Stelle als Konfiguration. ADR-010 bleibt unverändert (Alters-Regel < 24 h für „offen“, „unknown“).

### C. Startdaten für das Profil (mapall.space)

- Die Heatmap-API (`https://www.mapall.space/heatmap/json.php?id=<Name>&period=year`, im mapall-Repo dokumentiert) liefert je Space Anteil „offen“ je Wochentag/Stunde in Ortszeit. Die Daten stehen unter **CC BY-ND 4.0** (Code: GPLv3).
- **Nur als Starthilfe:** höchstens einmal im Monat, gedrosselt (ein Space alle paar Sekunden, `period=year`), nur in den Actions-Cache — **nicht ins Repo/nicht veröffentlichen** (ND: keine weitergegebene Bearbeitung). Nach ~4 Wochen übernimmt das eigene Histogramm; danach kein Abruf mehr. Namensnennung in `architektur.md`; Rückfrage beim Betreiber vor dem ersten Abruf.
- Optionale spätere Veröffentlichung eigener Aggregate (7×24, Mindestmenge, Ausnahme auf Wunsch) nur aus eigenen Messungen, nie vermischt mit mapall; eigener ADR.

## Verworfen

- **Anderer FTP-Port/Server:** verschiebt das Problem, solange die Ursache bei Netcup ungeklärt ist.
- **Status direkt von GitHub Pages/raw im Browser:** nicht steuerbare Edge-Caches (5–10 Min), anderer Service-Worker-/CORS-Pfad; `status.json` ist bewusst ungecacht (`.htaccess`).
- **Berechnung komplett auf dem Webspace (PHP):** doppelte Logik (Adapter, Alters-Regel, Gedächtnis aus ADR-010), ausgehende Abfragen an 102 Fremdserver vom Shared-Hosting.
- **Dauerhafte Abhängigkeit von mapall-Daten:** Hobbyprojekt einer Person, aufwendige Abfrage, kennt keine Adapter-Spaces, ND-Lizenz.
- **Takt unter 5 Min / Bestätigung nach 3 Min:** bräuchte häufigeren Auslöser; kaum Nutzen, mehr Last.
- **Fester Takt für alle** (5 oder 15 Min): entweder zu viel Last oder zu spät.

## Konsequenzen

- Keine FTP-Timeouts/Fehlermails für den Status mehr; ein verpasster Lauf kostet nur wenige Minuten. `deploy.yml` und `send-push.yml` nutzen weiter FTPS und bleiben von der Netcup-Ursache betroffen.
- Stabil geschlossener Space: ca. 60–85 Abfragen/Tag (heute 96); offene und „heiße“ Spaces öfter, durchschnittlich etwas mehr Last auf offenen Spaces, dafür schnellere Anzeige abends und an Übergängen.
- 5-Min-Auslöser: ~288 Läufe/Tag × ~1,5 Min (dreifach so viele Actions-Minuten wie heute; bei öffentlichem Repo kostenlos — zu prüfen).
- Mehr Zustand im Actions-Cache. Geht er verloren, fragt das Skript wieder alle Spaces mit Schichtwerten ab (sicher, vorübergehend teurer). Das Profil muss sich neu aufbauen.
- Mehr Code mit Zeit-/Zeitzonenlogik → Tests (reine Funktion `nextInterval(state, now, tz, profile)`, Zeitumstellung, Zeitzonen je Land).

## Offene Punkte für die Prüfung

1. Reicht ein 5-Min-Auslöser (cron-job.org → `workflow_dispatch`) zuverlässig? Verzögerungen/Auslassungen?
2. `raw`-Cache vs. GitHub-API (ETag/Token) vs. Release-Asset für den Pull: Frische, Rate-Limits.
3. Tageszeit nach Landeszeitzone: Länder mit mehreren Zonen? Zeitumstellung? Spaces ohne Länderangabe?
4. Bleibt die Bestätigung nach 5 Min wirksam, wenn Spaces im selben Lauf versetzt werden?
5. Profil-Heißfenster ±1 Std.: zu breit/zu schmal? Mindestdatenmenge?
6. Race Conditions: gleichzeitiger Cache-Schreibzugriff, doppelte Läufe, Force-Push auf `status-data`.
7. Wie wird „kürzester Wert gewinnt“ so getestet, dass Regressionen auffallen (Simulation mit echten Verläufen)?
