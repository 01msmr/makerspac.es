---
paths:
  - "admin/**"
  - "tools/**"
  - "js/data/**"
  - "locations.json"
---

### Admin „Spaces“ — Stolperfallen
- **Zeilen nie per DOM suchen:** `show()` merkt die Eigenschaftszeilen in `state.rows` (key → `{tr, number}`); `readRows`, `rowEl` und der Stale-Check nutzen nur diese Liste. Beleg-Tabellen liegen *innerhalb* der Zeilen und haben eigene `<tr>` (ein `querySelectorAll('tr')` löste „Vorschläge haben sich inzwischen geändert“ bei jeder Entscheidung aus).
- **Scroll-Container ist `body`** (nicht `window`): Tests mit `document.body.scrollTop`; feste Leiste/Seitenfenster per `--bar-h`/`--sp-top` (`trackStickyOffsets`).
- **Deaktivierte Spaces:** `disabled: true` in `locations.json` (nur `true` oder Feld weglassen; setzt das Admin-Häkchen). Wer `locations.json` direkt liest und Spaces zeigt oder abfragt, muss mit `isActive` (enrichment-merge.js) filtern.
- **Weekly und Gründung = zwei Eigenschaften, zwei Issues.** Alte kombinierte Issues nur gemeinsam/unverändert entscheiden (`planDecision`).
