// tests/overlay-edit.test.js — Overlay „space bearbeiten“: Auswahl in der Trefferliste öffnet SOFORT das Formular (kein extra Knopf)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANG } from './_i18n.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const o = read('js/embed-overlay.js');

test('kein „bearbeite“-Knopf mehr (Markup, Skript, CSS, Übersetzung)', () => {
  assert.ok(!/addspace-edit-btn|editBtn/.test(o + (read('css/main-components.css') + read('css/settings.css') + read('css/overlay.css'))));
  assert.ok(!('editBtn' in JSON.parse(read('lang.json')).addMakerspace));
});

test('Auswahl per Klick, per Enter und über den Stift im Popup laufen über chooseSpace = selectSpace + prefillAndEdit', () => {
  assert.match(o, /function chooseSpace\(loc, \{ refocus = false \} = \{\}\) \{\s*selectSpace\(loc\);\s*prefillAndEdit\(\);[\s\S]*?if \(refocus\) \{ lookupInput\.focus\(\{ preventScroll: true \}\); lookupInput\.select\(\); \}/);
  assert.match(o, /addEventListener\('mousedown', \(e\) => \{ e\.preventDefault\(\); chooseSpace\(loc, \{ refocus: true \}\); \}\)/);
  assert.match(o, /chooseSpace\(items\[highlightedIndex\]\._loc, \{ refocus: true \}\)/);
  assert.match(o, /chooseSpace\(editLoc\)/);
  assert.ok(!/\bselectSpace\((?!loc\))/.test(o.replace(/function selectSpace\(loc\)/, '')), 'selectSpace wird nur noch von chooseSpace gerufen');
});

test('neue Eingabe nach einer Auswahl verwirft sie und schließt das Formular wieder (kein Absenden an den alten Space)', () => {
  assert.match(o, /if \(selectedSpace\) \{ selectedSpace = null; form\.hidden = true; \}/);
});

test('Infozeile unter den Reitern: kleiner vertikaler Abstand', () => {
  assert.match((read('css/main-components.css') + read('css/settings.css') + read('css/overlay.css')), /\.embed-tab-intro \{\s*padding: 4px 0 2px;/);
});

test('Infozeile: direkt darunter kein großer Abstand mehr (embed/über/news: erster Block .6em statt 3em/1.6em)', () => {
  const css = (read('css/main-components.css') + read('css/settings.css') + read('css/overlay.css'));
  assert.match(css, /\.embed-tab-intro \+ \.embed-h3,\s*\.embed-tab-intro \+ \.changes-list > \.changes-month-title:first-child \{ margin-top: \.6em; \}/);
});

test('Suchzeile (edit): erneuter Klick ins Feld zeigt sofort die Trefferliste (bei gewähltem Space alle, Text markiert); kein ×-Knopf mehr', () => {
  assert.match(o, /lookupInput\.addEventListener\('click', \(\) => \{\s*if \(selectedSpace\) lookupInput\.select\(\);[^\n]*\n\s*renderResults\(searchSpaces\(selectedSpace \? '' : lookupInput\.value\)\);/);
  assert.ok(!/addspace-lookup-clear|updateClear|clearBtn/.test(o + (read('css/main-components.css') + read('css/settings.css') + read('css/overlay.css')) + read('lang.json')), '× ist entfernt');
});

test('Reiterleiste: so breit wie der Inhalt (rechts −52 px über das Kopf-Polster, links bündig) und Reiter nach Textlänge (flex: 1 1 auto → gleiches horizontales Polster)', () => {
  const css = (read('css/main-components.css') + read('css/settings.css') + read('css/overlay.css'));
  assert.match(css, /\.embed-tabs \{[^}]*margin: 14px -52px 0 0;/);
  assert.match(css, /\.embed-tab \{[^}]*flex: 1 1 auto;/);
  assert.ok(!/\.embed-tab\.active \{ flex: 2\.4; \}/.test(css), 'kein fester Wachstumsfaktor für den aktiven Reiter mehr');
  assert.match(css, /\.embed-modal-header \{[^}]*padding: 20px 72px 0 20px;/, 'Annahme der Rechnung: Kopfzeile 20 px links / 72 px rechts Polster');
});

test('Reiter: Hover-Markierung sofort — keine Überblendung (transition: none), sonst „flackert“ der inaktive Reiter', () => {
  const css = (read('css/main-components.css') + read('css/settings.css') + read('css/overlay.css'));
  const block = css.slice(css.indexOf('.embed-tab {'), css.indexOf('.embed-tab:hover {'));
  assert.match(block, /transition: none;/);
  assert.ok(!/transition:\s*background/.test(block));
});

test('Overlay-Kopfzeile hat denselben Hintergrund wie der Inhalt darunter (var(--bg-color), kein eigener Kopf-Grauton mehr)', () => {
  const css = (read('css/main-components.css') + read('css/settings.css') + read('css/overlay.css'));
  assert.match(css, /\.embed-modal-header \{\s*background: var\(--bg-color\);/);
  assert.match(css, /\.embed-modal \{[^}]*background: var\(--bg-color\);/);
  assert.ok(!/overlay-header-bg/.test(css + read('css/main-layout.css') + read('css/main-responsive.css')));
});

const ORDER = ['de', 'en', 'fr', 'nl', 'it', 'da', 'uk'];

test('Über-Reiter: Einleitung in allen 7 Sprachen nennt Öffnungsstatus, Werkstätten, Event-Kalender und die Benachrichtigung zu Treffen der Favoriten (zwei Zeilen), ohne „Live“-Versprechen', () => {
  assert.deepEqual(Object.keys(LANG.about).sort(), [...ORDER].sort());
  for (const lang of ORDER) {
    const text = LANG.about[lang].lead;
    assert.equal((text.match(/<br>/g) || []).length, 1, `${lang}: zwei Zeilen`);
    assert.ok(!/live|в прямом|en direct|in tempo reale|real-?time/i.test(text.replace(/(en direct|live)\s*$/i, '')) || lang === 'x', `${lang}: kein Live-Versprechen`);
    assert.ok(text.includes('makerspac.es'), lang);
  }
  assert.match(LANG.about.de.lead, /Öffnungsstatus, vorhandenen Werkstätten und dem Link zum Event-Kalender des jeweiligen Ortes\.<br>Favorisiere Deine Lieblingsorte, um Benachrichtigungen zu deren nächsten regelmäßigen Treffen zu /);
});

test('Über-Reiter: Abschnitt „Was kann die Karte?“ in allen 7 Sprachen mit 4 Punkten (Umkreissuche, Filter, Heute, Mitmachen) direkt unter der Einleitung', () => {
  for (const lang of ORDER) {
    const a = LANG.about[lang];
    assert.ok(a.featH && Array.isArray(a.feat), lang);
    assert.equal(a.feat.length, 4, `${lang}: vier Punkte`);
    assert.ok(a.feat.every(t => t.startsWith('<b>') && t.includes('</b>')), `${lang}: Stichwort fett`);
    assert.ok(a.feat[0].includes('10') && a.feat[0].includes('65'), `${lang}: Umkreis 10–65 km`);
  }
  const panel = o.slice(o.indexOf('function aboutPanel() {'));
  assert.ok(panel.indexOf('a.lead') < panel.indexOf('a.featH') && panel.indexOf('a.featH') < panel.indexOf('a.makerH'), 'Reihenfolge: Einleitung, Funktionen, Makerspace …');
});

test('Embed-Reiter vollständig übersetzt: embedGuide in 7 Sprachen mit identischen Schlüsseln, Markup ohne fest eingebauten englischen Text, Kopier-Knopf übersetzt; Texte kommen aus lang.json (Bundle overlay)', () => {
  assert.deepEqual(Object.keys(LANG.embedGuide).sort(), [...ORDER].sort());
  const enKeys = Object.keys(LANG.embedGuide.en);
  for (const lang of ORDER) assert.deepEqual(Object.keys(LANG.embedGuide[lang]), enKeys, `${lang}: gleiche Schlüssel wie en`);
  assert.equal(enKeys.length, 25);
  for (const en of ['Show your', 'Live Preview', 'Copy one of', 'Parameters', 'How do I find', 'FAQ</h3>']) assert.ok(!o.slice(o.indexOf('function embedPanel() {'), o.indexOf('function embedPanel() {') + 3500).includes(en), `fester englischer Text: ${en}`);
  assert.match(o, /btn\.textContent = embedText\(\)\.copied;/);
  assert.match(o, /setTimeout\(\(\) => \{ btn\.textContent = embedText\(\)\.copy; \}, 2500\);/);
  assert.match(o, /\$\{embedPanel\(\)\}/);
  assert.ok(JSON.stringify(LANG.embedGuide.de).includes('Zeige auf Deiner Webseite Deine <b>Position</b>, den <b>Status</b> Deines Makerspace (offen/geschlossen)'));
  assert.match(o, /const embedText = \(\) => window\.i18n\?\.get\('embedGuide'\)/);
  assert.match(read('js/overlay-loader.js'), /loadBundle\?\.\('overlay'\)/);
});
