# ADR-012: Status-Abruf — Takt nach Status und Tageszeit, HTTPS-Upload statt FTP

**Status:** Entwurf, 3. Fassung (vereinfacht). Schritt 1 umgesetzt, HTTPS-Upload gebaut (FTP als Reserve), Port-Test läuft
**Datum:** 2026-12-23

---

## Kontext

- `update-status.yml` läuft alle 15 Min (cron-job.org → `workflow_dispatch`), fragt 102 Endpunkte ab und lädt `status.json` per FTPS zu Netcup.
- Seit ca. 17.12.2026 scheitern 9–20 von 96 Uploads am Tag: `curl: (28) … port 21` (TCP-Timeout, vor TLS und Login). Der Workflow war seit 29.11. unverändert. `--retry` läuft auf demselben Runner und hilft nicht. Ursache ungeklärt (Anfrage bei Netcup offen).
- In sechs Läufen vom 23.12. scheiterten je Lauf rund 55 der 102 ersten Versuche, fast alle nach etwa 10 s, die meisten klappten im zweiten. Vermutete Ursache: 102 Verbindungen auf einmal.
- Ziel: früh den richtigen Status zeigen, auch bei kurzem Öffnen und direktem Schließen (Putzdienst), ohne die oft kleinen Space-Server stärker zu belasten.

### Was die Statistik sagt

Stichprobe: 40 unserer Spaces, Jahresansicht der Heatmap von mapall.space (Folkert van Heusden, Dave Borghuis; CC BY-ND 4.0), 32 davon auswertbar.

- **Geöffnet wird über den ganzen Tag:** gut 90 % zwischen 7 und 20 Uhr, danach kaum noch.
- **Geschlossen wird spät:** rund drei Viertel zwischen 21 und 4 Uhr, Spitze um Mitternacht.

Der richtige Takt hängt also vom **aktuellen Status** ab. Modellrechnung (mittlere Zeit bis zur nächsten Abfrage, ohne Laufzeit):

| Variante | Abfragen je Space und Tag | Öffnung | Schließung |
|---|---|---|---|
| heute, fest 15 Min | 96 | 7,5 Min | 7,5 Min |
| **Schichten (gewählt)** | 94 | 8,0 Min | 3,4 Min |

Grenzen: Jahresmittel zeigen nur den Netto-Wechsel je Stunde; Bestätigungen und Fehler-Abstände sind nicht enthalten.

## Entscheidung

### A. Takt

Auslöser alle **5 Min**. Gerechnet wird in Zeitschlitzen (`floor(Laufbeginn / 5 Min)`), sonst macht die Startschwankung (24–48 s) aus 5 Min leicht 10. Die erste zutreffende Regel gilt:

1. **Nach einem Fehler:** ein Versuch im nächsten Lauf, dann nach 15, 30, 60 Min. Ein Fehler ist kein Statuswechsel.
2. **Nach einem Wechsel:** Bestätigung nach 5 Min, eine weitere nach 10 Min. Eine kurze Öffnung mit direktem Schließen wird so nach etwa 5 Min korrigiert. Liegt beides zwischen zwei Abfragen, erscheint sie gar nicht; „geschlossen“ bleibt dann richtig.
3. **Schicht** (Ortszeit des Space):

| Status | Zeit | Intervall |
|---|---|---|
| geschlossen | 7–20 Uhr | 15 Min |
| geschlossen | 20–24 Uhr | 30 Min |
| geschlossen | 0–7 Uhr | 60 Min |
| offen | 19–4 Uhr | 5 Min |
| offen | 4–19 Uhr | 15 Min |

Status „unknown“ ohne Fehler (Quelle liefert `null`) zählt wie geschlossen. Ortszeit über `tzForCountry`/`localParts` aus `push-due.js`, Intervalle in UTC.

### B. Status fortschreiben

- `status.json` enthält **immer alle Spaces**; nicht fällige behalten ihren letzten bestätigten Status.
- **Ausnahme:** Ein „offen“ ohne neue Bestätigung bleibt zwischen 19 und 4 Uhr (wahrscheinliche Schließzeit) nicht stehen: Scheitert die Abfrage samt Wiederholung im nächsten Lauf, wird es „unknown“. Sonst gilt es höchstens 30 Min, „geschlossen“ höchstens 24 Std. weiter.
- **Alters-Regel (ADR-010):** unverändert, aber in jedem Lauf auf den gespeicherten Stand angewendet, nicht nur nach einer Abfrage.

### C. Transport: HTTPS-POST vom Runner

1. Der Workflow sendet `status.json` per HTTPS (Port 443) an `status/receive.php` auf dem Webspace. Kein Zwischenlager, kein CDN-Cache; es bleibt die Laufzeit des Workflows. **FTP entfällt für den Status.**
2. **Klären im Betrieb:** HTTPS läuft zuerst, FTP nur bei Fehlschlag (Log-Zeile `UPLOAD https=…`). Ein befristeter Schritt in `update-status.yml` prüft je Lauf den Verbindungsaufbau zu Port 443 und 21 (Log-Zeile `PORTTEST`, keine Anmeldung). Scheitert 443 zusammen mit 21, sind ganze Runner-IPs gesperrt. Dann **Plan B:** Ablage auf einem Branch `status-data`, Netcup holt die Datei ab (bis ca. 8 Min mehr Verzögerung).
3. **Absicherung:** HMAC-SHA-256 über Zeitstempel + Inhalt im Header, `hash_equals`, Zeitfenster ± 5 Min, Größenlimit ca. 200 KB, PHP ≥ 7.1. Schlüssel als GitHub-Secret und in einer von Hand abgelegten Datei `status/private/key.php` (Repo ist öffentlich; Ordner gesperrt, PHP gibt nichts aus; außerhalb von `httpdocs` verbietet `open_basedir`).
4. **Prüfen vor dem Ersetzen:** gültiges JSON, alle erwarteten Spaces vorhanden (umgesetzt: mindestens halb so viele wie im Bestand), `stats.lastUpdate` neuer als der Bestand und nicht > 10 Min in der Zukunft. Dann temporäre Datei im selben Ordner, `flock`, `chmod 0644`, `rename`.
5. `concurrency` mit `cancel-in-progress: false`, `timeout-minutes: 4`; `X-Accel-Expires "1"` auch für `status.json`.

### D. Speicher für den Zustand

Letzter Status, `message`, Signalzeit, letzte Abfrage, letzter Wechsel, Fehlerzähler je Space. Actions-Caches öffentlicher Repos sind für PRs aus Forks lesbar und verfallen, deshalb: **gesperrter Ordner auf dem Webspace** (wie `push/data/`), Lesen und Schreiben mit derselben HMAC. Zustand nicht lesbar → alle Spaces abfragen.

### E. Weniger Last je Lauf (umgesetzt)

`tools/lib/fetch-pool.js`: höchstens 15 Abfragen gleichzeitig, 15 s je Versuch einschließlich Antworttext mit echtem Abbruch, 2 Versuche, 90 s je Lauf. Ist kein einziger Space erreichbar, endet das Skript mit Fehler, und die letzte `status.json` bleibt stehen.

### F. Überwachung

- Ein einzelner fehlgeschlagener Upload ist nur eine Warnung, erst der dritte in Folge lässt den Lauf scheitern (Fehlermail).
- **Wächter als Cron bei Netcup** (läuft ohne GitHub): Daten > 30 Min alt → eine Mail je Ausfall; > 2 Std. alt → alle „offen“ auf „unknown“. Bietet der Tarif keinen Cron, ruft cron-job.org die Datei auf.

## Zurückgestellt

**Profil je Space** (Takt nach den gewohnten Wechselzeiten, Startwerte aus mapall): im Modell 71 Abfragen und ca. 4 Min bei Öffnungen, aber deutlich mehr Zustand, Code und eine fremde Datenquelle unter ND-Lizenz. Wieder aufnehmen, wenn die Last sinken oder Öffnungen schneller erscheinen sollen. Herleitung in der 2. Fassung (Commit `f6adec2`).

## Verworfen

- **Pull als erste Wahl:** mehr Verzögerung, zweiter Zeitplan, zusätzlicher Branch. Bleibt Plan B.
- **Berechnung komplett in PHP auf dem Webspace:** doppelte Logik für Adapter und Alters-Regel.
- **Status im Browser direkt von GitHub laden:** nicht steuerbare Caches.
- **Auslöser unter 5 Min:** mehr Last, kaum Nutzen.

## Konsequenzen

- Schließungen erscheinen im Mittel nach rund 5 statt 9 Min (einschließlich ca. 1,5 Min Laufzeit), Öffnungen unverändert nach knapp 10 Min, bei etwa gleicher Last.
- 288 statt 96 Läufe am Tag; das Repo ist öffentlich, Actions-Minuten kosten nichts.
- `send-push.yml` nutzt weiter FTPS (`deploy.yml` nicht mehr, ADR-013) und verschluckt Fehler beim Auflisten der Abos (`|| true`), ein Timeout fällt dort nicht auf.

## Reihenfolge

1. ~~Abfrage-Skript härten (E)~~
2. ~~Transport (C)~~ mit FTP als Reserve; läuft HTTPS 2–3 Tage stabil, Port-Test und FTP-Schritt entfernen. Wächter (F).
3. Zustand, Fortschreiben, Schichten (A, B, D), Auslöser auf 5 Min. Reine Funktion `planSpace(state, now)` mit Tests: Startschwankung, ausgelassener Lauf, leerer Zustand, Zeitumstellung, Kyiv gegen Berlin, kurzes Auf und Zu, Fehler zwischen zwei „offen“.

## Offen

- Ursache der Port-21-Timeouts (Netcup).
- ~~Cronjobs im Netcup-Tarif?~~ Ja (Plesk „Geplante Aufgaben“, auch PHP-Skripte).
