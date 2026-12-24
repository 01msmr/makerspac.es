// tests/settings-more.test.js — Einstellungen: Bereich „Mehr zu makerspac.es“ (alle Overlay-Bereiche als Liste), Übersetzungen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANG } from './_i18n.js';
const CHANGES_TEXT = LANG.changes;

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
  const s = read('js/data-store.js');
  const body = s.slice(s.indexOf('createMoreSection() {'), s.indexOf('/** Einstellungs-Zeile „Meldungen'));
  const tabs = [...body.matchAll(/\{ tab: '(\w+)',\s+icon: '(fa-[\w-]+)'/g)].map(m => `${m[1]}:${m[2]}`);
  assert.deepEqual(tabs, ['addspace:fa-square-plus', 'editspace:fa-pen-to-square', 'embed:fa-code', 'about:fa-circle-info', 'changes:fa-newspaper']);
  assert.match(body, /openOverlayTab\(e\.tab\)/);
  assert.match(body, /this\.closeSettingsPopover\?\.\(\)/);
  // Overlay-Reiter und Liste nutzen dieselben Icons
  const overlay = read('js/embed-overlay.js');
  for (const t of tabs) { const [tab, icon] = t.split(':'); assert.match(overlay, new RegExp(`data-tab="${tab}"[^>]*><i class="fas ${icon}"`), tab); }
});

test('Reiter-Namen im Overlay = Einträge der Liste (eine Quelle: settings.more*)', () => {
  const o = read('js/embed-overlay.js');
  const bar = o.slice(o.indexOf('<!-- Fünf feste Reiter'), o.indexOf('class="embed-close-btn"'));
  for (const k of ['moreAdd', 'moreEdit', 'moreEmbed', 'moreAbout']) assert.ok(bar.includes(`ts('${k}'`), k);
});

test('Desktop: Überschrift ohne Klapp-Verhalten (nur bei isTouch: role=button, Pfeil, zugeklappt); Zeilen aus vorhandenen Klassen', () => {
  const s = read('js/data-store.js'), css = (read('css/main-components.css') + read('css/settings.css') + read('css/overlay.css'));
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

test('Links im Bereich „Mehr“: schwarzer Text, blaues Icon (--space-hover), 600; Überfahren = markierter Listeneintrag (Fläche --space-hover, Text/Icon weiß), Maße unverändert', () => {
  const css = (read('css/main-components.css') + read('css/settings.css') + read('css/overlay.css'));
  const block = css.slice(css.indexOf('.settings-more-link {'), css.indexOf('.settings-more-link[hidden]'));
  assert.match(block, /\.settings-more-link \.settings-header-content \{ color: var\(--text-color\); \}/);
  assert.match(block, /\.settings-more-link \.settings-header-content i \{ color: var\(--space-hover\); \}/);
  assert.match(block, /\.settings-more-link \.settings-header-content \{ font-weight: 600; \}/);
  assert.match(block, /\.settings-more-link:hover,\s*\.settings-more-link:focus-visible \{ background: var\(--space-hover\);/);
  assert.match(block, /:hover \.settings-header-content i,[\s\S]*\{ color: white; \}/);
  assert.ok(!/padding|height|font-size|margin/.test(block), 'nur Optik: keine Maße in der Link-Regel');
  // Vorbild in der Liste
  assert.match(css, /\.space-name-default \{\s*color: var\(--space-hover\);/);
});

test('Überschriften ohne Funktion (Titel, Zahnrad, „Mehr zu …“) leiser: --heading-muted (hell #707070 ≥ 4,5 : 1 auf #f6f6f6, dunkel #a0a0a0 ≥ 4,5 : 1 auf #333); × der Schließen-Knöpfe dauerhaft rot', () => {
  const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const layout = read('css/main-layout.css'), resp = read('css/main-responsive.css'), css = (read('css/main-components.css') + read('css/settings.css') + read('css/overlay.css'));
  assert.match(layout, /--heading-muted: #707070;/);
  assert.ok(ratio('#707070', '#f6f6f6') >= 4.5);
  assert.ok((resp.match(/--heading-muted: #a0a0a0;/g) || []).length === 2, 'beide Dunkel-Blöcke (Media + data-color-scheme)');
  assert.ok(ratio('#a0a0a0', '#333333') >= 4.5);
  assert.match(css, /\.settings-title-header \.settings-header-content,\s*\.settings-more-heading \.settings-header-content \{\s*color: var\(--heading-muted\);/);
  assert.match(css, /\.settings-title-header \.settings-header-content i \{\s*color: var\(--heading-muted\);/);
  assert.match(css, /\.settings-close-btn \{[^}]*color: var\(--close-hover-bg\);/);
  assert.match(css, /\.embed-close-btn \{[^}]*color: var\(--close-hover-bg\);/);
});

test('Bereich „Mehr“: Trenner unter der Überschrift (zugeklappt aus), Link-Zeilen etwas flacher (7 px, Touch 10 px)', () => {
  const css = (read('css/main-components.css') + read('css/settings.css') + read('css/overlay.css'));
  assert.match(css, /\.settings-more-heading \{ border-bottom: 1px solid var\(--dropdown-border\); \}/);
  assert.match(css, /\.settings-more-heading\.is-collapsed \{ border-bottom: none;/);
  assert.match(css, /\.settings-more-link \{ padding-top: 7px; padding-bottom: 7px; \}/);
  assert.match(css, /@media \(pointer: coarse\) \{\s*\.settings-more-link \{ padding-top: 10px; padding-bottom: 10px; \}\s*\}/);
});

test('Overlay-Titel = Überschrift des Bereichs in den Einstellungen („Mehr zu makerspac.es“, settings.moreTitle, 7 Sprachen)', () => {
  const o = read('js/embed-overlay.js');
  assert.match(o, /<h2>\$\{ts\('moreTitle', 'more on makerspac\.es'\)\}<\/h2>/);
  assert.ok(!o.includes('<h2>📍 makerspac.es</h2>'));
});
