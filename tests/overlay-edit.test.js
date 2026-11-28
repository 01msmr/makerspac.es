// tests/overlay-edit.test.js — Overlay „space bearbeiten“: Auswahl in der Trefferliste öffnet SOFORT das Formular (kein extra Knopf)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const o = read('embed-overlay.js');

test('kein „bearbeite“-Knopf mehr (Markup, Skript, CSS, Übersetzung)', () => {
  assert.ok(!/addspace-edit-btn|editBtn/.test(o + read('main-components.css')));
  assert.ok(!('editBtn' in JSON.parse(read('lang.json')).addMakerspace));
});

test('Auswahl per Klick, per Enter und über den Stift im Popup laufen über chooseSpace = selectSpace + prefillAndEdit', () => {
  assert.match(o, /function chooseSpace\(loc\) \{\s*selectSpace\(loc\);\s*prefillAndEdit\(\);\s*\}/);
  assert.match(o, /addEventListener\('mousedown', \(e\) => \{ e\.preventDefault\(\); chooseSpace\(loc\); \}\)/);
  assert.match(o, /chooseSpace\(items\[highlightedIndex\]\._loc\)/);
  assert.match(o, /chooseSpace\(editLoc\)/);
  assert.ok(!/\bselectSpace\((?!loc\))/.test(o.replace(/function selectSpace\(loc\)/, '')), 'selectSpace wird nur noch von chooseSpace gerufen');
});

test('neue Eingabe nach einer Auswahl verwirft sie und schließt das Formular wieder (kein Absenden an den alten Space)', () => {
  assert.match(o, /if \(selectedSpace\) \{ selectedSpace = null; form\.hidden = true; \}/);
});

test('Infozeile unter den Reitern: kleiner vertikaler Abstand', () => {
  assert.match(read('main-components.css'), /\.embed-tab-intro \{\s*padding: 4px 0 8px;/);
});
