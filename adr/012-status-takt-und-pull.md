# ADR-012: Status-Abruf — adaptiver Takt je Space und HTTPS-Upload statt FTP

**Status:** Entwurf, 2. Fassung (nach Review; noch nicht umgesetzt)
**Datum:** 2026-12-23

---

## Kontext

- `update-status.yml` läuft alle 15 Min (cron-job.org → `workflow_dispatch`), fragt 102 Endpunkte gleichzeitig ab und lädt `status.json` per FTPS zu Netcup.
- Seit ca. 17.12.2026 scheitern 9–20 von 96 Uploads am Tag: `curl: (28) … port 21` (TCP-Timeout, also vor TLS und Login). Der Workflow ist seit 29.11. unverändert. `--retry` läuft auf demselben Runner und hilft nicht; ein Fehllauf dauert > 11 Min. Ursache ungeklärt (Anfrage bei Netcup offen).
- Im Lauf vom 23.12. (laut Review): 19 von 102 Spaces „unknown“, 61 erste Versuche gescheitert, davon fast alle im zweiten erfolgreich (Verdacht: 102 Abfragen auf einmal). Abfrage 41,5 s, Schritt 77 s (nie gelöschter 45-s-Timer in `fetchWithTimeout`).
- Ziel: früh den richtigen Status zeigen, auch bei kurzem Öffnen und direktem Schließen (Putzdienst), ohne die oft kleinen Space-Server zu belasten.

### Was die Statistik sagt

Stichprobe: 40 unserer Spaces, Jahresansicht der Heatmap von mapall.space (Folkert van Heusden, Dave Borghuis; CC BY-ND 4.0). 32 davon haben vollständige Daten und echten Wechsel, 6 sind praktisch nie offen.

- **Geöffnet wird über den ganzen Tag:** gut 90 % der Öffnungen zwischen 7 und 20 Uhr, Spitze um 17 Uhr, nach 20 Uhr kaum noch.
- **Geschlossen wird spät:** rund drei Viertel der Schließungen zwischen 21 und 4 Uhr, Spitze um Mitternacht.
- Der richtige Takt hängt also vom **aktuellen Status** ab: geschlossene Spaces tagsüber dicht, offene abends und nachts dicht.

Modellrechnung (Abfragen je Space und Tag; mittlere Verzögerung bis zur nächsten Abfrage, ohne Transport):

| Variante | Abfragen | Öffnung | Schließung |
|---|---|---|---|
| heute, fest 15 Min | 96 | 7,5 Min | 7,5 Min |
| erste Fassung (Abend 10/5, Nacht 40/10→20, Tag 20/20) | 106 | 8,4 Min | 5,0 Min |
| **neue Schichten** | 94 | 8,0 Min | 3,4 Min |
| **Profil je Space** (max. 40 Min) | 71 | 4,2 Min | 3,2 Min |

Grenzen: Jahresmittel zeigen nur den Netto-Wechsel je Stunde, kurzes Auf und Zu ist unsichtbar. Das Profil wurde an denselben Daten bewertet, aus denen es stammt, ist also zu günstig gerechnet. Bestätigungen, Fehler-Abstände und Zeitschlitze fehlen. Mit um 1 bzw. 2 Std. verschobenem Profil (max. 60 Min): 73 bzw. 81 Abfragen, Öffnung 4,4 bzw. 6,7 Min; bei 3 Std. ist der Vorteil bei der Öffnung weg (9,8 Min).

## Entscheidung

### A. Transport: HTTPS-POST vom Runner (Plan B: Pull)

1. Der Workflow sendet `status.json` per HTTPS-POST (Port 443) an `status/receive.php` auf dem Webspace. Kein Zwischenlager, kein CDN-Cache, kein Abhol-Takt: Es bleibt die Laufzeit des Workflows (heute ca. 1,5 Min).
2. **Voraussetzung:** 2–3 Tage Test vom Runner aus, ob Port 443 zuverlässig antwortet. Belegt ist bisher nur die Störung auf Port 21; sperrt Netcup ganze Runner-IPs, hilft der POST nicht. Dann **Plan B:** Ablage auf einem Branch `status-data`, Netcup holt sie ab (`raw.githubusercontent.com` cacht 5 Min → bis ca. 8 Min zusätzlich).
3. **Absicherung:** HMAC-SHA-256 über Zeitstempel + Inhalt im Header, Vergleich mit `hash_equals`, Zeitfenster ± 5 Min. Schlüssel als GitHub-Secret und in einer von Hand abgelegten Datei auf dem Webspace (Repo ist öffentlich). Keine URL-Parameter, Größenlimit ca. 200 KB, PHP ≥ 7.1.
4. **Prüfen vor dem Ersetzen:** gültiges JSON, alle erwarteten Spaces vorhanden, `stats.lastUpdate` neuer als der Bestand und nicht > 10 Min in der Zukunft. Dann temporäre Datei im selben Ordner, `flock`, `chmod 0644`, `rename`.
5. Workflow: `concurrency` mit `cancel-in-progress: false`, `timeout-minutes: 4`, nur `refs/heads/main` veröffentlicht. Das Abfrage-Skript muss bei Fehlern mit Exit ≠ 0 enden (heute `main().catch(console.error)`).
6. `.htaccess`: `X-Accel-Expires "1"` auch für `status.json` (wie bei den Karten-Splits).

### B. Speicher für den Zustand je Space

Das Repo ist öffentlich, Actions-Caches sind für PRs aus Forks lesbar und werden nach 7 Tagen ohne Zugriff gelöscht. Deshalb:

- **Gewählt:** gesperrter Ordner auf dem Webspace (wie `push/data/`, per `.htaccess` zu). Der Runner holt den Zustand mit HMAC und schickt ihn mit dem Ergebnis im selben POST zurück. Privat, dauerhaft, vom Deploy ausgenommen.
- **Alternative** (nötig bei Plan B): Actions-Cache, verschlüsselt mit AES-256-GCM und einem GitHub-Secret. Fork-PRs bekommen keine Secrets. Privat, aber nicht dauerhaft.
- Kein Zustand lesbar → alle Spaces abfragen (sicher, einmalig teurer).
- Der Zustand liegt getrennt vom Gedächtnis aus ADR-010 (`status-memory.json`), weil jenes bei „geschlossen“ gelöscht wird.

Inhalt je Space: letzter Status, `message`, Signalzeit, letzte Abfrage, letzter Wechsel, Fehlerzähler, Zähler für das Profil.

### C. Status fortschreiben

1. `status.json` enthält **immer alle Spaces**. Nicht fällige behalten ihren letzten bestätigten Status.
2. **Ausnahme — auffällige Zeit:** Der Status wird nicht einfach fortgeschrieben, sondern der Space ist **sofort fällig**, wenn
   - sein Profil in dieser Stunde einen Wechsel erwarten lässt, oder
   - er länger offen ist als an ≥ 95 % seiner bisherigen Öffnungen, oder
   - er in einer Stunde offen ist, in der er sonst fast nie offen ist (< 2 %).

   Solange das gilt: alle 5 Min, nach 1 Std. mit unverändertem Ergebnis alle 15 Min. Bestätigt die Quelle den Status, bleibt er stehen (Statistik überstimmt keine Messung). Scheitert die Abfrage, wird „offen“ sofort „unknown“.
3. **Alters-Regel (ADR-010):** Regel unverändert, aber in **jedem Lauf** auf den gespeicherten Stand angewendet, nicht nur nach einer Abfrage.
4. **Fehler sind kein Wechsel.** Nur offen ↔ geschlossen zählt für Takt und Profil. Nach einem Fehler: ein Versuch im nächsten Lauf, dann 15, 30, 60 Min. Ein bestätigtes „offen“ bleibt außerhalb auffälliger Zeiten höchstens 30 Min ohne neue Bestätigung stehen, „geschlossen“ höchstens 24 Std., danach „unknown“.

### D. Takt

Auslöser alle **5 Min** (kleinster Wert). Gerechnet wird in Zeitschlitzen (`floor(Laufbeginn / 5 Min)`), sonst macht die Startschwankung (24–48 s) aus 5 Min leicht 10.

Reihenfolge, die erste zutreffende Regel gilt:

1. **Fehler-Abstand** (C.4).
2. **Nach einem Wechsel:** Bestätigung nach 5 Min, eine weitere nach 10 Min. Das zeigt Putzdienst und flatternde Sensoren.
3. **Auffällige Zeit** (C.2).
4. **Wochentermin** (`weekly`): 1 Std. vor bis 1 Std. nach Beginn 5 Min, solange der Space noch geschlossen ist.
5. **Profil je Space**, falls belastbar (E): Intervall ∝ 1/√(Wechselrate der Stunde), 5 bis 40 Min.
6. **Schicht** (Ortszeit) als Rückfall:

| Status | Zeit | Intervall |
|---|---|---|
| geschlossen | 7–20 Uhr | 15 Min |
| geschlossen | 20–24 Uhr | 30 Min |
| geschlossen | 0–7 Uhr | 60 Min |
| offen | 19–4 Uhr | 5 Min |
| offen | 4–19 Uhr | 15 Min |

Das Profil **ersetzt** die Schicht. „Der kürzeste Wert gewinnt“ (erste Fassung) entfällt: Damit konnten ruhige Stunden nie seltener abgefragt werden, die Last stieg nur.

Ortszeit über `tzForCountry`/`localParts` aus `push-due.js`; Intervalle in UTC, damit die Zeitumstellung nichts doppelt oder auslässt.

### E. Profil

- 7 × 24 Stunden je Space, getrennt nach Öffnungs- und Schließrate. Zeitpunkt des Wechsels aus `state.lastchange`, sonst Zeitpunkt der Entdeckung.
- **Belastbar** ab 8 beobachteten Wochen; vorher Startwerte aus mapall, sonst Schicht. Ältere Wochen verlieren an Gewicht (Halbwertszeit ca. 12 Wochen), damit neue Öffnungszeiten ankommen.
- **Startwerte aus mapall.space:** einmalig über die dokumentierte Schnittstelle (`heatmap/json.php?period=year`), gedrosselt, nur im privaten Speicher (B), nie im Repo (CC BY-ND). Per Name eindeutig zuzuordnen sind 71 von 102 Spaces. Nur Spaces mit Datenqualität ≥ 80 %. Vorher kurze Nachricht an den Betreiber.
- **Praktisch nie offen** (< 1 % in 8 Wochen): Obergrenze 60 statt 40 Min, außer am Wochentermin.

### F. Weniger Last je Lauf

- Höchstens 15 Abfragen gleichzeitig, je Host nur eine.
- Timeout 10 s einschließlich Antworttext, mit echtem Abbruch (`AbortSignal.timeout`), ein zweiter Versuch, Gesamtbudget 90 s.
- `If-None-Match`/`If-Modified-Since`, wo die Quelle es unterstützt.
- Kaltstart: fester Versatz aus der ID. Nach einem Wechsel kein Versatz.

### G. Überwachung

- Der POST meldet Fehler als HTTP-Status. Ein einzelner Fehlschlag ist nur eine Warnung im Lauf, erst der dritte in Folge lässt ihn scheitern (Fehlermail).
- **Wächter als Cron bei Netcup** (`status/watchdog.php`, alle 10 Min, läuft ohne GitHub): Daten > 30 Min alt → eine Mail je Ausfall; > 2 Std. alt → alle „offen“ in `status.json` auf „unknown“. Bietet der Tarif keinen Cron, ruft cron-job.org die Datei auf und meldet HTTP 500.

## Verworfen

- **Pull als erste Wahl:** bis ca. 8 Min mehr Verzögerung, zweiter Zeitplan, zusätzlicher Branch. Bleibt Plan B.
- **Berechnung komplett in PHP auf dem Webspace:** doppelte Logik für Adapter und Alters-Regel.
- **Status im Browser direkt von GitHub laden:** nicht steuerbare Caches.
- **mapall als dauerhafte Quelle:** Hobbyprojekt, kennt unsere Adapter-Spaces nicht, ND-Lizenz.
- **Klartext-Zustand im Actions-Cache:** nicht privat, nicht dauerhaft.
- **Auslöser unter 5 Min:** mehr Last, kaum Nutzen.

## Konsequenzen

- Kein FTP mehr für den Status. `deploy.yml` und `send-push.yml` bleiben betroffen; `send-push.yml` verschluckt Fehler beim Auflisten der Abos (`|| true`), ein Timeout fällt dort nicht auf.
- Verzögerung beim Besucher = halbes Intervall im Mittel + ca. 1,5 Min Laufzeit.
- Die Schichten senken die Last kaum (94 statt 96), verkürzen aber die Verzögerung beim Schließen deutlich. Die Entlastung bringt erst das Profil.
- 288 statt 96 Läufe am Tag; das Repo ist öffentlich, Actions-Minuten kosten nichts.
- Zusätzlicher Code: zwei PHP-Dateien, ein Planungsmodul, Tests.

## Tests

Reine Funktionen `planSpace(state, now, config)` → `{ due, interval, reason }`, `applyResult()`, `buildStatus()`:

- Startschwankung ± 60 s, ausgelassener Lauf, leerer oder defekter Zustand
- 28.03. und 31.10.2027 (Zeitumstellung), Kyiv gegen Berlin, So 23 Uhr → Mo 0 Uhr
- Auf und Zu innerhalb von 10 Min, Fehler zwischen zwei „offen“, „offen“ überschreitet 24 Std. ohne neue Abfrage
- Eigenschaft: Intervall nie < 5 und nie > 60 Min; alle Spaces in jeder Ausgabe
- Wiedergabe aufgezeichneter eigener Verläufe mit Grenzwerten für Abfragen und Verzögerung

## Reihenfolge

1. Abfrage-Skript härten (F, Exit-Code) — sofort nützlich, unabhängig vom Rest.
2. Port 443 testen, dann Transport und Überwachung (A, G).
3. Zustand, Fortschreiben und Schichten (B, C, D ohne Profil); ab hier Wechsel mitzählen.
4. Startwerte aus mapall, nach 8 Wochen eigenes Profil (E). Vorher und nachher Abfragen und Verzögerung messen.

## Offen

- Ursache der Port-21-Timeouts (Netcup).
- Cronjobs im Netcup-Tarif?
- Zustimmung des mapall-Betreibers.
