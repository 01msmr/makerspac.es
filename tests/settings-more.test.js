// tests/settings-more.test.js — Einstellungen: Bereich „Mehr zu makerspac.es“ (alle Overlay-Bereiche als Liste), Übersetzungen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHANGES_TEXT } from '../changes-panel.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const LANGS = ['de', 'en', 'fr', 'it', 'nl', 'da', 'uk'];
const settings = JSON.parse(read('lang.json')).settings;

test('Übersetzungen: moreTitle / moreAbout / moreNews in allen 7 Sprachen; Titel nennt makerspac.es', () => {
  for (const k of ['moreTitle', 'moreAdd', 'moreEdit', 'moreEmbed', 'moreAbout', 'moreNews']) for (const l of LANGS) assert.ok(settings[k]?.[l], `${k}.${l}`);
  assert.equal(settings.moreTitle.de, 'Mehr zu makerspac.es');
  for (const l of LANGS) assert.ok(settings.moreTitle[l].includes('makerspac.es'), l);
});

test('„news“-Beschriftung in den Einstellungen = Reiter-Name im Overlay (changes-panel.js, eine Wahrheit)', () => {
  for (const l of LANGS) assert.equal(settings.moreNews[l], CHANGES_TEXT[l].tab, l);
});

test('Liste: fünf Einträge in Reiter-Reihenfolge mit den Reiter-Icons; öffnet den jeweiligen Reiter; Popup schließt', () => {
  const s = read('data-store.js');
  const body = s.slice(s.indexOf('createMoreSection() {'), s.indexOf('/** Einstellungs-Zeile „Meldungen'));
  const tabs = [...body.matchAll(/\{ tab: '(\w+)',\s+icon: '(fa-[\w-]+)'/g)].map(m => `${m[1]}:${m[2]}`);
  assert.deepEqual(tabs, ['addspace:fa-square-plus', 'editspace:fa-pen-to-square', 'embed:fa-code', 'about:fa-circle-info', 'changes:fa-newspaper']);
  assert.match(body, /openOverlayTab\(btn\.dataset\.tab\)/);
  assert.match(body, /this\.closeSettingsPopover\?\.\(\)/);
  // Overlay-Reiter und Liste nutzen dieselben Icons
  const overlay = read('embed-overlay.js');
  for (const t of tabs) { const [tab, icon] = t.split(':'); assert.match(overlay, new RegExp(`data-tab="${tab}"[^>]*><i class="fas ${icon}"`), tab); }
});

test('Touch: Bereich eingeklappt (Klasse is-collapsible aus isTouch), Desktop offen; hidden wird nicht von display:flex überstimmt', () => {
  const s = read('data-store.js'), css = read('main-components.css');
  assert.match(s, /const open = !isTouch\(\)/);
  assert.match(s, /is-collapsible/);
  assert.match(css, /\.settings-more-list\[hidden\] \{ display: none; \}/);
  assert.ok(!/settings-links-row|settings-add-link|settings-about-link/.test(s + css), 'alte Link-Leiste ist entfernt');
});

test('Schreibweise wie die übrigen Einstellungen: außer Deutsch (Substantive) alle Beschriftungen des Bereichs klein', () => {
  for (const k of ['moreTitle', 'moreAdd', 'moreEdit', 'moreEmbed', 'moreAbout', 'moreNews']) {
    for (const l of LANGS.filter(x => x !== 'de')) assert.equal(settings[k][l], settings[k][l].toLowerCase(), `${k}.${l}`);
  }
  assert.equal(settings.moreAdd.en, 'add makerspace');
  assert.equal(settings.moreEdit.en, 'edit makerspace');
  assert.equal(settings.moreEmbed.en, 'embed in website');
});
