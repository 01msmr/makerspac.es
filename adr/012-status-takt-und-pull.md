# ADR-012: Status-Abruf — Takt nach Status und Tageszeit, Abholen statt Hochladen

**Status:** Akzeptiert (3. Fassung), umgesetzt (Netcup-Crons aktiv seit 2026-12-23, FTP für den Status entfernt)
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

**Auslöser:** `status/trigger.php` als Netcup-Cron alle 5 Min statt cron-job.org (ein externer Dienst weniger; fällt Netcup aus, ist auch die Website weg). Der Takt funktioniert auch mit einem Auslöser alle 15 Min. Startet zusätzlich `send-push.yml` jede Viertelstunde. Dafür liegt ein GitHub-Token auf dem Webspace, der nur Läufe dieses Repos starten darf. `status/pull.php` läuft um 3 Min versetzt, damit es den Lauf desselben Schlitzes holt.

### B. Status fortschreiben

- `status.json` enthält **immer alle Spaces**; nicht fällige behalten ihren letzten bestätigten Status.
- **Ausnahme:** Ein „offen“ ohne neue Bestätigung bleibt zwischen 19 und 4 Uhr (wahrscheinliche Schließzeit) nicht stehen: Scheitert die Abfrage samt Wiederholung im nächsten Lauf, wird es „unknown“. Sonst gilt es höchstens 30 Min, „geschlossen“ höchstens 24 Std. weiter.
- **Alters-Regel (ADR-010):** unverändert bei jeder Abfrage; ein „offen“ wird spätestens nach 15 Min neu abgefragt.

### C. Transport: Der Webspace holt ab

- **Messung (23.12., 15:32 Uhr):** Beim ersten Ausfall mit Port-Test war vom Runner aus weder Port 21 noch 443 erreichbar, auch nicht `makerspac.es:443`. Es sind also ganze Runner-IPs gesperrt; jeder Upload vom Runner (auch der kurz erprobte HTTPS-POST) scheitert dann.
1. `update-status.yml` legt `status.json` als Anhang am Release `status-data` ab: keine Historie, kein Branch, kein Webhook, kein Deploy, kein CDN-Cache unter fester Adresse.
2. `status/pull.php` holt sie alle 5 Min (Plesk „Geplante Aufgaben“). Mehr Verzögerung: im Mittel 2–3, höchstens gut 5 Min.
3. **Prüfen vor dem Ersetzen:** Größe, Aufbau, mindestens halb so viele Spaces wie bisher, `stats.lastUpdate` neuer als der Bestand und nicht > 10 Min in der Zukunft. Dann temporäre Datei im selben Ordner und `rename`.
4. Kein Geheimnis nötig: Quelle ist das eigene öffentliche Repo über TLS. Per Web aufrufbar (Prüfung von außen), gedrosselt auf einmal je Minute.
5. `concurrency` mit `cancel-in-progress: false`, `timeout-minutes`; `X-Accel-Expires "1"` auch für `status.json`.

### D. Speicher für den Zustand

Letzter Status, `message`, Signalzeit, letzte Abfrage, letzter Wechsel, Fehlerzähler je Space. Actions-Caches öffentlicher Repos sind für PRs aus Forks lesbar und verfallen, trotzdem dort, unter `#state` in `status-memory.json`: kein Geheimnis, keine zweite Ablage, bei Verlust reicht eine volle Abfrage. Zustand nicht lesbar → alle Spaces abfragen.

### E. Weniger Last je Lauf (umgesetzt)

`tools/lib/fetch-pool.js`: höchstens 15 Abfragen gleichzeitig, 15 s je Versuch einschließlich Antworttext mit echtem Abbruch, 2 Versuche, 90 s je Lauf. Ist kein einziger Space erreichbar, endet das Skript mit Fehler, und die letzte `status.json` bleibt stehen.

### F. Überwachung

- **Mail nur bei Totalausfall**, einmal je Ausfall, durch den Wächter in `status/pull.php` (läuft ohne GitHub, Versand über „Nur Fehler“ in Plesk): Datei > 45 Min alt oder seit > 90 Min kein einziger Space erreichbar (`stats.lastOk`). Einzelne Spaces, Läufe (`continue-on-error`) und Auslöser-Fehler melden nichts.
- Daten > 2 Std. alt → alle „offen“ auf „unknown“.

## Zurückgestellt

**Profil je Space** (Takt nach den gewohnten Wechselzeiten, Startwerte aus mapall): im Modell 71 Abfragen und ca. 4 Min bei Öffnungen, aber deutlich mehr Zustand, Code und eine fremde Datenquelle unter ND-Lizenz. Wieder aufnehmen, wenn die Last sinken oder Öffnungen schneller erscheinen sollen. Herleitung in der 2. Fassung (Commit `f6adec2`).

## Verworfen

- **Hochladen per HTTPS-POST (HMAC):** gebaut und wieder entfernt, siehe Messung in C.
- **Ablage auf einem Branch:** Historie oder Force-Push, und jeder Push löst den Webhook von Plesk aus.
- **Berechnung komplett in PHP auf dem Webspace:** doppelte Logik für Adapter und Alters-Regel.
- **Status im Browser direkt von GitHub laden:** nicht steuerbare Caches.
- **Auslöser unter 5 Min:** mehr Last, kaum Nutzen.

## Konsequenzen

- Schließungen erscheinen im Mittel nach rund 5 statt 9 Min (einschließlich ca. 1,5 Min Laufzeit), Öffnungen unverändert nach knapp 10 Min, bei etwa gleicher Last.
- 288 statt 96 Läufe am Tag; das Repo ist öffentlich, Actions-Minuten kosten nichts.
- `send-push.yml` nutzt weiter FTPS (`deploy.yml` nicht mehr, ADR-013) und verschluckt Fehler beim Auflisten der Abos (`|| true`), ein Timeout fällt dort nicht auf.

## Reihenfolge

1. ~~Abfrage-Skript härten (E)~~
2. ~~Transport und Wächter (C, F)~~, FTP-Schritt entfernt.
3. ~~Zustand, Fortschreiben, Schichten (A, B, D)~~ (`tools/lib/status-plan.js`), Auslöser auf 5 Min (Netcup-Cron).

## Offen

- Warum Netcup einzelne Runner-IPs sperrt.
- ~~Cronjobs im Netcup-Tarif?~~ Ja (Plesk „Geplante Aufgaben“, auch PHP-Skripte).
