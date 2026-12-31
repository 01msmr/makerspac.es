// tests/overlay-edit.test.js — Overlay „space bearbeiten“: Auswahl in der Trefferliste öffnet SOFORT das Formular (kein extra Knopf)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANG } from './_i18n.js';
import { aboutPanel, embedPanel, inLang, brand } from './_overlay.js';
import { SUPPORTED_LANGS } from '../js/shared/i18n.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const editor = read('js/overlay/space-editor.js');

const ORDER = SUPPORTED_LANGS;

test('Über-Reiter: Einleitung ist in allen Sprachen ein Satz mit der Marke', () => {
  assert.deepEqual(Object.keys(LANG.about).sort(), [...ORDER].sort());
  for (const lang of ORDER) {
    const text = LANG.about[lang].lead;
    assert.ok(text.startsWith('makerspac.es') && text.endsWith('.') && !text.includes('<br>'), lang);
  }
  assert.match(LANG.about.de.lead, /^makerspac\.es ist die interaktive Karte aller Makerspaces, FabLabs und Hackerspaces in Europa\.$/);
});

test('Über-Reiter: Abschnitt „Was kann die Karte?“ in allen Sprachen mit 9 Punkten (Suchen, Umkreis, Filter, Farben, Treffen, Weg, Favoriten, Anpassen, Mitmachen) direkt unter der Einleitung', () => {
  for (const lang of ORDER) {
    const a = LANG.about[lang];
    assert.ok(a.featH && Array.isArray(a.feat), lang);
    assert.equal(a.feat.length, 9, `${lang}: neun Punkte`);
    assert.ok(a.feat.every(t => t.startsWith('<b>') && t.includes('</b>')), `${lang}: Stichwort fett`);
    assert.ok(a.feat[1].includes('5') && a.feat[1].includes('100'), `${lang}: Umkreis 5–100 km`);
  }
  const panel = aboutPanel(), a = LANG.about.de;
  assert.ok(panel.indexOf('embed-tab-intro') < panel.indexOf(a.featH) && panel.indexOf(a.featH) < panel.indexOf(a.kindsH), 'Reihenfolge: Einleitung, Funktionen, Begriffe');
  for (const lang of ORDER) assert.equal(LANG.about[lang].kinds.length, 3, `${lang}: drei Begriffe`);
});

test('Embed-Reiter vollständig übersetzt: embedGuide in allen Sprachen mit identischen Schlüsseln, Markup ohne fest eingebauten englischen Text, Kopier-Knopf übersetzt; Texte kommen aus lang.json (Bundle overlay)', () => {
  assert.deepEqual(Object.keys(LANG.embedGuide).sort(), [...ORDER].sort());
  const enKeys = Object.keys(LANG.embedGuide.en);
  for (const lang of ORDER) assert.deepEqual(Object.keys(LANG.embedGuide[lang]), enKeys, `${lang}: gleiche Schlüssel wie en`);
  assert.equal(enKeys.length, 33);
  for (const lang of ORDER) for (const [k, text] of Object.entries(LANG.embedGuide[lang])) if (k !== 'copied') for (const t of [text].flat()) assert.ok(inLang(lang, embedPanel).includes(brand(t)), `${lang}.${k} steht im Reiter`);
  assert.ok(JSON.stringify(LANG.embedGuide.de).includes('Zeige mit makerspac.es auf Deiner Webseite Deine <b>Position</b>, den <b>Status</b> Deines Makerspace (offen/geschlossen)'));
  assert.match(read('js/overlay/overlay-loader.js'), /loadBundle\?\.\('overlay'\)/);
});
