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
  assert.match(body, /openOverlayTab\(e\.tab\)/);
  assert.match(body, /this\.closeSettingsPopover\?\.\(\)/);
  // Overlay-Reiter und Liste nutzen dieselben Icons
  const overlay = read('embed-overlay.js');
  for (const t of tabs) { const [tab, icon] = t.split(':'); assert.match(overlay, new RegExp(`data-tab="${tab}"[^>]*><i class="fas ${icon}"`), tab); }
});

test('Reiter-Namen im Overlay = Einträge der Liste (eine Quelle: settings.more*)', () => {
  const o = read('embed-overlay.js');
  const bar = o.slice(o.indexOf('<!-- Fünf feste Reiter'), o.indexOf('class="embed-close-btn"'));
  for (const k of ['moreAdd', 'moreEdit', 'moreEmbed', 'moreAbout']) assert.ok(bar.includes(`ts('${k}'`), k);
});

test('Desktop: Überschrift ohne Klapp-Verhalten (nur bei isTouch: role=button, Pfeil, zugeklappt); Zeilen aus vorhandenen Klassen', () => {
  const s = read('data-store.js'), css = read('main-components.css');
  const body = s.slice(s.indexOf('createMoreSection() {'), s.indexOf('/** Einstellungs-Zeile „Meldungen'));
  assert.match(body, /const collapsible = isTouch\(\)/);
  assert.match(body, /if \(!collapsible\) return;[\s\S]*role', 'button'/, 'Klapp-Logik erst NACH dem frühen Return für Desktop');
  assert.match(body, /settings-header settings-title-header settings-more-heading/, 'Überschrift = Bauart des Titels „Einstellungen“');
  assert.match(body, /settings-header settings-more-link/, 'Zeilen = .settings-header');
  assert.match(css, /\.settings-more-link\[hidden\] \{ display: none; \}/);
  assert.ok(!/settings-links-row|settings-add-link|settings-about-link|settings-more-list|settings-more-title/.test(s + css), 'alte Link-Leiste und eigene Listen-Optik sind entfernt');
});

test('Schreibweise: alle Beschriftungen der fünf Bereiche klein (alle Sprachen, auch Deutsch); nur die Überschrift „Mehr zu …“ folgt „Einstellungen“ (de groß)', () => {
  for (const k of ['moreAdd', 'moreEdit', 'moreEmbed', 'moreAbout', 'moreNews']) {
    for (const l of LANGS) assert.equal(settings[k][l], settings[k][l].toLowerCase(), `${k}.${l}`);
  }
  for (const l of LANGS.filter(x => x !== 'de')) assert.equal(settings.moreTitle[l], settings.moreTitle[l].toLowerCase(), `moreTitle.${l}`);
  assert.deepEqual(['moreAdd', 'moreEdit', 'moreEmbed', 'moreAbout', 'moreNews'].map(k => settings[k].de),
    ['space hinzufügen', 'space bearbeiten', 'einbetten', 'über', 'news']);
  assert.deepEqual(['moreAdd', 'moreEdit', 'moreEmbed', 'moreAbout', 'moreNews'].map(k => settings[k].en),
    ['add space', 'edit space', 'embed', 'about', 'news']);
});

test('Links im Bereich „Mehr“: Optik wie die Namen in der Liste (600, --space-hover; Überfahren = markierter Eintrag: Fläche --space-hover, Text/Icon weiß), Maße unverändert', () => {
  const css = read('main-components.css');
  const block = css.slice(css.indexOf('.settings-more-link {'), css.indexOf('.settings-more-link[hidden]'));
  assert.match(block, /\.settings-more-link \.settings-header-content i \{\s*color: var\(--space-hover\);/);
  assert.match(block, /\.settings-more-link \.settings-header-content \{ font-weight: 600; \}/);
  assert.match(block, /\.settings-more-link:hover,\s*\.settings-more-link:focus-visible \{ background: var\(--space-hover\);/);
  assert.match(block, /:hover \.settings-header-content i,[\s\S]*\{ color: white; \}/);
  assert.ok(!/padding|height|font-size|margin/.test(block), 'nur Optik: keine Maße in der Link-Regel');
  // Vorbild in der Liste
  assert.match(css, /\.space-name-default \{\s*color: var\(--space-hover\);/);
});
