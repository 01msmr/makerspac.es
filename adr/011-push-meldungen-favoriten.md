# ADR-011: Push-Meldungen für Favoriten ohne eigenen Server

**Status:** Akzeptiert
**Datum:** 2026-11-27

---

## Kontext

PWA-Nutzer sollen eine Meldung bekommen, wenn ein Favorit (Space mit Wochentermin) bald öffnet. Die Seite ist statisch (Netcup-Webspace per FTPS, kein Backend, keine Datenbank). Web Push braucht: ein Abo im Browser, einen Ort, an dem Abos liegen, und einen Sender mit dem privaten VAPID-Schlüssel.

## Entscheidung

- **Abos:** `push/subscribe.php` (PHP auf dem Netcup-Webspace) legt je Abo eine Datei `push/data/<sha256(endpoint)>.json` an: Endpoint, Schlüssel, Favoriten-IDs, Sprache, Zeitstempel. Kein Konto, kein Name, keine E-Mail. Nur Endpoints echter Push-Dienste (fcm, mozilla, apple, windows), nur eigene Origin, Größenlimits. `push/data/` ist per `.htaccess` gesperrt und gitignored.
- **Sender:** GitHub-Actions-Cron (`send-push.yml`, alle 15 Min.) holt die Dateien per FTPS (gleiche Secrets wie der Deploy), wählt fällige Meldungen (`tools/lib/push-due.js`, pure + getestet), sendet mit `web-push` und schreibt die „schon gemeldet“-Liste `<id>.sent.json` zurück. Abgelaufene Abos (404/410) werden gelöscht. Der Workflow schreibt nie ins Repo (kein Deploy nötig) und tut ohne `VAPID_PRIVATE_KEY` nichts.
- **Regel:** Wochentermin heute, Beginn in ≤ 3 Std. (Ortszeit des Spaces, Ukraine eigene Zeitzone), einmal je Space und Tag und Abo, nie vor 07:00 / ab 22:00 Ortszeit.
- **Client:** `push-notify.js` (Leaf, lazy), Schalter in den Einstellungen („Meldungen: Favoriten“), Erlaubnis nur per Tipp; Favoriten-Änderungen werden verzögert nachgemeldet. `sw.js` zeigt die Meldung und öffnet beim Tippen `/#/<id>`.
- **Schlüssel:** öffentlicher VAPID-Schlüssel in `push-notify.js` (eine Quelle für Browser und Sender), privater nur als GitHub-Secret `VAPID_PRIVATE_KEY`; Erzeugung `node tools/push-keygen.js`.
- **iOS:** Web Push nur in der auf den Homescreen installierten PWA (iOS ≥ 16.4); sonst zeigt die Zeile einen Hinweis.

## Konsequenzen

- Die Favoriten liegen (bei aktiver Meldung) zusätzlich auf dem Server — nur mit ausdrücklichem Einschalten; Ausschalten löscht Abo und Datei.
- Keine Zustellgarantie (Browser-/OS-Drosselung); GitHub-Cron kann Läufe verzögern; die Meldung kann bis zu ~15 Min. nach dem Fenster-Beginn kommen.
- PHP-Skript und Abo-Dateien liegen außerhalb von Git; ein Deploy überschreibt `push/data/` nicht (nur `.htaccess` und `subscribe.php`).
- Nur Wochentermine (`weekly`); Live-Status „offen“ löst keine Meldung aus.

## Nachtrag 2026-11-29: Format und manueller Test

- **Format:** Titel = Name des Spaces (iOS hängt „from <App-Name>“ selbst an, nicht beeinflussbar). Text zweizeilig: „🕖 19:00 Meeting“ / „Kommst Du auch?“ (7 Sprachen). Das Uhr-Emoji (`clockEmoji()`) zeigt die Startzeit auf die halbe Stunde gerundet. Die erste Zeile bleibt ≤ 16 Zeichen, damit sie auf iPhone, iPad und Apple Watch ohne Umbruch erscheint (auf der Watch getestet).
- **Manueller Test:** `send-push.yml` per `workflow_dispatch` mit `force_space` (Space-ID) und `dry_run` (Standard `true`). Erst Probelauf (zählt Abos, sendet nichts), echter Versand nur nach ausdrücklicher Freigabe, weil er an echte Abonnenten geht. Der Test-Tag ist eindeutig, damit iOS Wiederholungen nicht verschluckt.
- **Gerätehinweise:** Die Apple Watch zeigt eine Meldung nur, wenn das iPhone gesperrt ist. Favoriten liegen je Gerät (localStorage): eine neue Homescreen-Installation startet ohne Favoriten und braucht neues Aktivieren.
- **Deploy/FTPS:** Das Netcup-Zertifikat gilt für `*.netcup.net`, nicht für den Webspace-Host. Deshalb setzt `FTP_TLS_FLAGS` bei gesetzter Variable `FTP_CERT_NAME` ein `--connect-to`; der echte Host bleibt Secret `NETCUP_FTP_HOST`.

## Nachtrag 2026-12-23: Versand direkt vom Webspace

- **Anlass:** Der Versand über GitHub holt die Abos per FTPS. Netcup sperrt einzelne GitHub-Runner ganz (ADR-012), und der Workflow bemerkt das nicht (`|| true` beim Auflisten). Dazu startete GitHubs Zeitplan nur 4–6 von 96 Läufen am Tag.
- **Entscheidung:** `push/send.php` verschickt als Netcup-Cron alle 5 Min selbst. Die Abo-Dateien verlassen den Webspace damit nur noch verschlüsselt in Richtung Push-Dienst; GitHub ist zur Laufzeit nicht beteiligt.
- **Eine Quelle für Regel und Texte:** `tools/build-push-plan.js` erzeugt im Deploy `data/push-plan.json` (Termine, Zeitzonen, fertige Texte je Sprache, Konstanten). PHP rechnet nur „ist es fällig?“; ein Test vergleicht das über vier Wochenabschnitte samt Zeitumstellung mit `push-due.js`.
- **Ohne Bibliothek:** Verschlüsselung (RFC 8291) und Absender-Nachweis (RFC 8292) in rund 60 Zeilen mit `openssl`; geprüft mit dem Beispiel aus Anhang A der Norm und durch Entschlüsseln im Test. Composer gibt es auf dem Webspace nicht.
- **Schlüssel:** `push/data/vapid.php` (gesperrter Ordner, gibt beim Aufruf nichts aus, nicht in Git). Passt er nicht zum öffentlichen Schlüssel, wird nichts gesendet.
- **Umstieg:** Beide Versandwege nutzen dieselbe Merkliste (`<id>.sent.json`). Sobald `send.php` läuft, entfallen `send-push.yml`, `tools/send-push.js` und der Aufruf in `status/trigger.php`.
