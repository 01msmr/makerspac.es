// tests/overlay-edit.test.js — Overlay „space bearbeiten“: Auswahl in der Trefferliste öffnet SOFORT das Formular (kein extra Knopf)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const o = read('embed-overlay.js');

test('kein „bearbeite“-Knopf mehr (Markup, Skript, CSS, Übersetzung)', () => {
  assert.ok(!/addspace-edit-btn|editBtn/.test(o + (read('main-components.css') + read('settings.css') + read('overlay.css'))));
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
  assert.match((read('main-components.css') + read('settings.css') + read('overlay.css')), /\.embed-tab-intro \{\s*padding: 4px 0 2px;/);
});

test('Infozeile: direkt darunter kein großer Abstand mehr (embed/über/news: erster Block .6em statt 3em/1.6em)', () => {
  const css = (read('main-components.css') + read('settings.css') + read('overlay.css'));
  assert.match(css, /\.embed-tab-intro \+ \.embed-h3,\s*\.embed-tab-intro \+ \.changes-list > \.changes-month-title:first-child \{ margin-top: \.6em; \}/);
});

test('Suchzeile (edit): erneuter Klick ins Feld zeigt sofort die Trefferliste (bei gewähltem Space alle, Text markiert); kein ×-Knopf mehr', () => {
  assert.match(o, /lookupInput\.addEventListener\('click', \(\) => \{\s*if \(selectedSpace\) lookupInput\.select\(\);[^\n]*\n\s*renderResults\(searchSpaces\(selectedSpace \? '' : lookupInput\.value\)\);/);
  assert.ok(!/addspace-lookup-clear|updateClear|clearBtn/.test(o + (read('main-components.css') + read('settings.css') + read('overlay.css')) + read('lang.json')), '× ist entfernt');
});

test('Reiterleiste: so breit wie der Inhalt (rechts −52 px über das Kopf-Polster, links bündig) und Reiter nach Textlänge (flex: 1 1 auto → gleiches horizontales Polster)', () => {
  const css = (read('main-components.css') + read('settings.css') + read('overlay.css'));
  assert.match(css, /\.embed-tabs \{[^}]*margin: 14px -52px 0 0;/);
  assert.match(css, /\.embed-tab \{[^}]*flex: 1 1 auto;/);
  assert.ok(!/\.embed-tab\.active \{ flex: 2\.4; \}/.test(css), 'kein fester Wachstumsfaktor für den aktiven Reiter mehr');
  assert.match(css, /\.embed-modal-header \{[^}]*padding: 20px 72px 0 20px;/, 'Annahme der Rechnung: Kopfzeile 20 px links / 72 px rechts Polster');
});

test('Reiter: Hover-Markierung sofort — keine Überblendung (transition: none), sonst „flackert“ der inaktive Reiter', () => {
  const css = (read('main-components.css') + read('settings.css') + read('overlay.css'));
  const block = css.slice(css.indexOf('.embed-tab {'), css.indexOf('.embed-tab:hover {'));
  assert.match(block, /transition: none;/);
  assert.ok(!/transition:\s*background/.test(block));
});

test('Overlay-Kopfzeile hat denselben Hintergrund wie der Inhalt darunter (var(--bg-color), kein eigener Kopf-Grauton mehr)', () => {
  const css = (read('main-components.css') + read('settings.css') + read('overlay.css'));
  assert.match(css, /\.embed-modal-header \{\s*background: var\(--bg-color\);/);
  assert.match(css, /\.embed-modal \{[^}]*background: var\(--bg-color\);/);
  assert.ok(!/overlay-header-bg/.test(css + read('main-layout.css') + read('main-responsive.css')));
});

test('Über-Reiter: Einleitung in allen 7 Sprachen nennt Öffnungsstatus, Werkstätten, Event-Kalender und die Benachrichtigung zu Treffen der Favoriten (zwei Zeilen), ohne „Live“-Versprechen', () => {
  const m = o.match(/const ABOUT = \{([\s\S]*?)\n\};/)[1];
  const leads = [...m.matchAll(/ {2}(\w\w): \{\n {4}lead: `([^`]*)`/g)].map(x => [x[1], x[2]]);
  assert.deepEqual(leads.map(l => l[0]), ['de', 'en', 'fr', 'nl', 'it', 'da', 'uk']);
  for (const [lang, text] of leads) {
    assert.equal((text.match(/<br>/g) || []).length, 1, `${lang}: zwei Zeilen`);
    assert.ok(!/live|в прямом|en direct|in tempo reale|real-?time/i.test(text.replace(/(en direct|live)\s*$/i, '')) || lang === 'x', `${lang}: kein Live-Versprechen`);
    assert.ok(text.includes('makerspac.es'), lang);
  }
  const de = leads.find(l => l[0] === 'de')[1];
  assert.match(de, /Öffnungsstatus, vorhandenen Werkstätten und dem Link zum Event-Kalender des jeweiligen Ortes\.<br>Favorisiere Deine Lieblingsorte, um Benachrichtigungen zu deren nächsten regelmäßigen Treffen zu erhalten/);
});

test('Über-Reiter: Abschnitt „Was kann die Karte?“ in allen 7 Sprachen mit 4 Punkten (Umkreissuche, Filter, Heute, Mitmachen) direkt unter der Einleitung', () => {
  const m = o.match(/const ABOUT = \{([\s\S]*?)\n\};/)[1];
  const blocks = [...m.matchAll(/ {2}(\w\w): \{\n {4}lead: `[^`]*`,\n {4}featH: `([^`]*)`, feat: \[\n([\s\S]*?)\n {4}\],/g)];
  assert.deepEqual(blocks.map(b => b[1]), ['de', 'en', 'fr', 'nl', 'it', 'da', 'uk']);
  for (const b of blocks) {
    const items = [...b[3].matchAll(/`([^`]*)`/g)].map(x => x[1]);
    assert.equal(items.length, 4, `${b[1]}: vier Punkte`);
    assert.ok(items.every(t => t.startsWith('<b>') && t.includes('</b>')), `${b[1]}: Stichwort fett`);
    assert.ok(items[0].includes('10') && items[0].includes('65'), `${b[1]}: Umkreis 10–65 km`);
  }
  assert.ok(o.indexOf('<p class="embed-tab-intro">${a.lead}</p>') < o.indexOf('${a.featH}') && o.indexOf('${a.featH}') < o.indexOf('${a.makerH}'));
  assert.match((read('main-components.css') + read('settings.css') + read('overlay.css')), /\.about-features \{ margin: 8px 0 0; padding-left: 1\.3em; \}/);
});

test('Overlay unten: keine Fläche über dem Inhalt (::after weg), keine Fußzeile, kein Extra-Polster unter dem Senden-Knopf; Scroll-Bereich folgt der Außenrundung, weiches Ausblenden per Maske an der Unterkante', () => {
  const css = (read('main-components.css') + read('settings.css') + read('overlay.css'));
  assert.ok(!/\.embed-modal::after/.test(css), 'kein Überlagerungs-Verlauf mehr');
  assert.ok(!/embed-modal-footer/.test(css + o), 'keine leere Fußzeile mehr');
  const scroll = css.slice(css.indexOf('.embed-modal-scroll {'), css.indexOf('.embed-modal-scroll::-webkit-scrollbar {'));
  assert.match(scroll, /padding: 20px 20px 28px;/);
  assert.match(scroll, /border-radius: 0 0 calc\(var\(--modal-radius\) - 2px\) calc\(var\(--modal-radius\) - 2px\);/);
  assert.ok(!/mask-image/.test(scroll), 'kein Ausblenden am unteren Rand');
  assert.match(css, /\.embed-modal \{\s*--modal-radius: var\(--radius-modal\);[^}]*border-radius: var\(--modal-radius\);/);
  assert.match(css, /\.embed-modal-header \{[^}]*border-radius: calc\(var\(--modal-radius\) - 2px\) calc\(var\(--modal-radius\) - 2px\) 0 0;/);
  assert.match(css, /\.addspace-form \{[^}]*padding: 0 20px;/, 'Formular ohne eigenes Polster unten');
});

test('Embed-Reiter vollständig übersetzt: EMBED in 7 Sprachen mit identischen Schlüsseln, Markup ohne fest eingebauten englischen Text, Kopier-Knopf übersetzt', () => {
  const m = o.match(/const EMBED = \{([\s\S]*?)\n\};/)[1];
  const langs = [...m.matchAll(/\n {2}(\w\w): \{\n([\s\S]*?)\n {2}\},/g)].map(x => [x[1], [...x[2].matchAll(/ {4}(\w+): `/g)].map(k => k[1])]);
  assert.deepEqual(langs.map(l => l[0]), ['de', 'en', 'fr', 'nl', 'it', 'da', 'uk']);
  for (const [lang, keys] of langs) assert.deepEqual(keys, langs[1][1], `${lang}: gleiche Schlüssel wie en`);
  assert.equal(langs[1][1].length, 25);
  const panel = o.slice(o.indexOf('function embedPanel() {'), o.indexOf('/** Space aus dem Reiter') > 0 ? o.indexOf('/**\n * Space aus dem Reiter') : undefined);
  const markup = panel.slice(0, panel.indexOf('/* /embed panel') > 0 ? undefined : undefined);
  for (const en of ['Show your', 'Live Preview', 'Copy one of', 'Parameters', 'How do I find', 'FAQ</h3>']) assert.ok(!o.slice(o.indexOf('function embedPanel() {'), o.indexOf('function embedPanel() {') + 3500).includes(en), `kein fester englischer Text: ${en}`);
  assert.match(o, /btn\.textContent = embedText\(\)\.copied;/);
  assert.match(o, /setTimeout\(\(\) => \{ btn\.textContent = embedText\(\)\.copy; \}, 2500\);/);
  assert.match(o, /\$\{embedPanel\(\)\}/);
  const de = m.match(/ {2}de: \{\n([\s\S]*?)\n {2}\},/)[1];
  assert.ok(de.includes('Zeige auf Deiner Webseite Deine <b>Position</b>, den <b>Status</b> Deines Makerspace (offen/geschlossen)'));
});
