---
paths:
  - "admin/**"
  - "tools/**"
  - "js/data/**"
  - "locations.json"
---

### Admin „Spaces“ — Stolperfallen
- **Zeilen nie per DOM suchen:** `show()` merkt die Eigenschaftszeilen in `state.rows` (key → `{tr, number}`); `readRows`, `rowEl` und der Stale-Check nutzen nur diese Liste. Beleg-Tabellen liegen *innerhalb* der Zeilen und haben eigene `<tr>` (ein `querySelectorAll('tr')` löste „Vorschläge haben sich inzwischen geändert“ bei jeder Entscheidung aus).
- **Datenwege: Verhaltenstest.** Formular → Issue → Admin-Zeile → Übernehmen → Daten prüft `tests/submission-roundtrip.test.js` mit jedem Feld aus `ISSUE_LABELS`; die Logik dafür steht ohne DOM in `admin/external-lib.js`, dort bleiben. Die Eingabefelder selbst prüft `tests/browser/admin-rows.test.js` (Fixtures beider: `tests/_submission.js`). Textsuchende Wächter (`single-source`) gelten nur Kopien: trifft einer etwas anderes, den Wächter genauer machen, nie den Code passend umschreiben.
- **Scroll-Container ist `body`** (nicht `window`): Tests mit `document.body.scrollTop`; feste Leiste/Seitenfenster per `--bar-h`/`--sp-top` (`trackStickyOffsets`).
- **Deaktivierte Spaces:** `disabled: true` in `locations.json` (nur `true` oder Feld weglassen; setzt das Admin-Häkchen). Wer `locations.json` direkt liest und Spaces zeigt oder abfragt, muss mit `isActive` (enrichment-merge.js) filtern.
- **Weekly und Gründung = zwei Eigenschaften, zwei Issues.** Alte kombinierte Issues nur gemeinsam/unverändert entscheiden (`planDecision`).
- **IMMER: alle Reiter gleiche Inhalte, gleich gestaltet.** Jede Bearbeiten-Ansicht ist `spacePage()` (`admin/space-page.js`); ein Reiter liefert nur Daten und zeigt genau einen Eintrag. Neues (Feld, Knopf, Hinweis, Stil) kommt in die Seite oder in `rows.js`, nie in nur einen Reiter. Abweichung nur, wenn die Funktion sie verlangt, mit Grund im Kommentar. Von grob zu fein: Seite → Abschnitte → Zeilen → Felder (Wächter `tests/space-page.test.js`).
