// tests/settings-more.test.js — Einstellungen: Bereich „Mehr zu makerspac.es“ (alle Overlay-Bereiche als Liste), Übersetzungen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tabs as overlayTabs } from './_overlay.js';
import { readFileSync } from 'node:fs';
import { LANG } from './_i18n.js';
import { menuHtml, LANGUAGES } from '../js/settings/settings-view.js';
import { componentsCss } from './_css.js';
import { SUPPORTED_LANGS } from '../js/shared/i18n.js';
const CHANGES_TEXT = LANG.changes;

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const LANGS = SUPPORTED_LANGS;
const settings = JSON.parse(read('lang.json')).settings;

test('Übersetzungen: moreTitle / moreAbout / moreNews in allen Sprachen; Titel nennt makerspac.es', () => {
  for (const k of ['moreTitle', 'moreAdd', 'moreEdit', 'moreEmbed', 'moreAbout', 'moreNews']) for (const l of LANGS) assert.ok(settings[k]?.[l], `${k}.${l}`);
  assert.equal(settings.moreTitle.de, 'Mehr zu makerspac.es');
  for (const l of LANGS) assert.ok(settings.moreTitle[l].includes('makerspac.es'), l);
});

test('„news“-Beschriftung in den Einstellungen = Reiter-Name im Overlay (changes-panel.js, eine Wahrheit)', () => {
  for (const l of LANGS) assert.equal(settings.moreNews[l], CHANGES_TEXT[l].tab, l);
});

test('Liste: fünf Einträge in Reiter-Reihenfolge mit den Reiter-Icons (dieselben wie im Overlay)', () => {
  const links = [...menuHtml(k => settings[k].de).matchAll(/settings-more-link" data-tab="(\w+)">\s*<div[^>]*><i class="fas (fa-[\w-]+)"/g)].map(m => `${m[1]}:${m[2]}`);
  assert.deepEqual(links, ['changes:fa-newspaper', 'addspace:fa-square-plus', 'editspace:fa-pen-to-square', 'embed:fa-code', 'about:fa-circle-info']);
  assert.deepEqual(overlayTabs().map(t => `${t.id}:${t.icon}`), links);
});

test('Menü: jede Beschriftung und jeder Tooltip hat einen Text in allen Sprachen; alle Sprachen wählbar', () => {
  const keys = [...menuHtml(k => k).matchAll(/data-(?:label|aria)="(\w+)"/g)].map(m => m[1]);
  assert.ok(keys.length >= 20, `${keys.length} Schlüssel`);
  for (const k of keys) for (const l of LANGS) assert.ok(settings[k]?.[l], `settings.${k}.${l}`);
  assert.deepEqual(LANGUAGES.map(l => l.code).sort(), [...LANGS].sort());
});

test('Reiter-Namen im Overlay = Einträge der Liste (eine Quelle: settings.more*)', () => {
  for (const l of LANGS) assert.deepEqual(overlayTabs(l).map(t => t.name), ['moreNews', 'moreAdd', 'moreEdit', 'moreEmbed', 'moreAbout'].map(k => settings[k][l]), l);
});

test('Zeilen aus vorhandenen Klassen; Klapp-Verhalten nur auf Touch (Verhalten: tests/browser/settings.test.js)', () => {
  const css = componentsCss();
  assert.match(read('js/settings/settings-menu.js'), /if \(isTouch\(\)\) this\.makeMoreCollapsible\(\)/);
  assert.match(menuHtml(k => k), /settings-header settings-title-header settings-more-heading/, 'Überschrift = Bauart des Titels „Einstellungen“');
  assert.match(css, /\.settings-more-link\[hidden\] \{ display: none; \}/);
});

test('Schreibweise: alle Beschriftungen der fünf Bereiche klein (alle Sprachen, auch Deutsch); nur die Überschrift „Mehr zu …“ folgt „Einstellungen“ (de groß)', () => {
  for (const k of ['moreNews', 'moreAdd', 'moreEdit', 'moreEmbed', 'moreAbout']) {
    for (const l of LANGS) {
      const text = l === 'de' ? settings[k][l].replace('Makerspace', 'makerspace') : settings[k][l];   // deutsches Hauptwort bleibt groß
      assert.equal(text, text.toLowerCase(), `${k}.${l}`);
    }
  }
  for (const l of LANGS.filter(x => x !== 'de')) assert.equal(settings.moreTitle[l], settings.moreTitle[l].toLowerCase(), `moreTitle.${l}`);
  assert.deepEqual(['moreNews', 'moreAdd', 'moreEdit', 'moreEmbed', 'moreAbout'].map(k => settings[k].de),
    ['news', 'Makerspace hinzufügen', 'Makerspace bearbeiten', 'einbetten', 'über']);
  assert.deepEqual(['moreNews', 'moreAdd', 'moreEdit', 'moreEmbed', 'moreAbout'].map(k => settings[k].en),
    ['news', 'add makerspace', 'edit makerspace', 'embed', 'about']);
});

test('Overlay-Titel = Überschrift des Bereichs in den Einstellungen („Mehr zu makerspac.es“, settings.moreTitle, 7 Sprachen)', () => {
  const o = read('js/overlay/embed-overlay.js');
  assert.match(o, /<h2>\$\{brand\(ts\('moreTitle', 'more on makerspac\.es'\)\)\}<\/h2>/);
  assert.ok(!o.includes('<h2>📍 makerspac.es</h2>'));
});
