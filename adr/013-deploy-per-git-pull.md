# ADR-013: Deploy per git-pull (Branch `live`) statt FTPS

**Status:** Akzeptiert, Umstieg läuft (FTPS noch parallel)
**Datum:** 2026-12-23

---

## Kontext

- `deploy.yml` lädt geänderte Dateien einzeln per FTPS hoch. Seit 12/2026 kommen einzelne GitHub-Runner nicht auf Port 21 durch (ADR-012); dann ist eine Änderung nicht online, ohne automatischen neuen Versuch.
- In Plesk (Netcup) ist das Repo bereits eingerichtet: Branch `main`, automatische Bereitstellung nach `httpdocs`. Letzter Abruf 2026-07-11, seither ohne Wirkung (vermutlich fehlt der Webhook).
- `main` allein genügt nicht: Kartendaten, Sprachdateien und Änderungsprotokoll (`data/`) werden erst beim Deploy erzeugt.

## Entscheidung

1. `tools/publish-live.sh` baut bei jedem Deploy den Branch `live`: `main` ohne Dev-/Repo-Dateien, plus erzeugte Dateien. Vor den FTP-Schritten.
2. Plesk holt `live` ab, ausgelöst durch den GitHub-Webhook. Der kommt nicht von den Runnern, deren Verbindungen scheitern.
3. **Nie Force-Push auf `live`** (sonst scheitert das Abholen). Jeder Commit nennt in `Quelle:` den Stand von `main`; ein älterer Lauf überschreibt keinen neueren.
4. Muss in `live` bleiben, obwohl FTPS es nicht hochlud: `locations.json` (SW-Precache), `sitemap.xml`, zwei Module aus `tools/lib/` (Import der Admin-Seite). Sonst entfernt Plesk sie beim Wechsel. Wächter: `tests/publish-live.test.js`.
5. `version.txt` (nur in `live`) nennt den Stand von `main`, der online ist.
6. Nur auf dem Server, nicht in Git, vom Abholen unberührt: `status.json`, `push/data/*.json`, von Hand abgelegte Schlüssel.

## Verworfen

- **Eigener HTTPS-Empfänger für den Deploy:** dürfte beliebige Dateien (auch PHP) schreiben, zu großes Risiko.
- **Erzeugte Dateien in `main`:** Bot-Commits und Merge-Konflikte bei jeder Datenänderung.
- **Status über `live`:** bis zu 288 Commits am Tag (→ ADR-012).

## Umstieg

1. ~~`live` bauen, FTPS parallel~~
2. ~~Plesk: einmal Pull ausführen (damit `live` wählbar wird), Branch auf `live` umstellen~~, Webhook bei GitHub prüfen.
3. Server mit `live` vergleichen, eine Teständerung ausrollen.
4. FTPS-Schritte, `last-deployed` und `continue-on-error` aus `deploy.yml` entfernen; Basis für den SW-Bump auf die `Quelle:` von `live` umstellen.

**Rückweg:** in Plesk wieder `main` wählen bzw. Commit auf `main` zurücknehmen; FTPS bleibt bis Schritt 4 aktiv.
