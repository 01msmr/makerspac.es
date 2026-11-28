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
  assert.match(read("main-components.css"), /\.embed-tab-intro \{\s*padding: 4px 0 2px;/);
});

test('Infozeile: direkt darunter kein großer Abstand mehr (embed/über/news: erster Block .6em statt 3em/1.6em)', () => {
  const css = read('main-components.css');
  assert.match(css, /\.embed-tab-intro \+ \.embed-h3,\s*\.embed-tab-intro \+ \.changes-list > \.changes-month-title:first-child \{ margin-top: \.6em; \}/);
});

test('Suchzeile (edit): × am hinteren Ende innen, nur mit Text; leert wie Tippen (Auswahl verwerfen, Formular zu, Liste neu), Fokus bleibt', () => {
  assert.match(o, /class="addspace-lookup-clear" hidden tabindex="-1"/);
  assert.match(o, /function updateClear\(\) \{ lookupClear\.hidden = lookupInput\.value === ''; \}/);
  assert.match(o, /lookupClear\.addEventListener\('mousedown', \(e\) => \{\s*e\.preventDefault\(\);\s*lookupInput\.value = '';\s*lookupInput\.dispatchEvent\(new Event\('input'\)\);[^\n]*\n\s*lookupInput\.focus\(\);/);
  assert.ok((o.match(/updateClear\(\)/g) || []).length >= 4, 'Zustand wird bei Tippen, Auswahl und Zurücksetzen nachgeführt');
  const css = read('main-components.css');
  assert.match(css, /\.addspace-lookup-input \{[^}]*padding-right: 44px;/);
  assert.match(css, /\.addspace-lookup-clear\[hidden\] \{ display: none; \}/);
  const l = JSON.parse(read('lang.json')).addMakerspace.clearBtn;
  for (const k of ['de', 'en', 'fr', 'it', 'nl', 'da', 'uk']) assert.ok(l[k], k);
});
