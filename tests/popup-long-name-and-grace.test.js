import { appContext } from '../js/shared/app-context.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('Dropdown → Pin: Popup bleibt 1,5 s offen (eigene Karenz für Listeneinträge)', () => {
  assert.match(read('js/shared/config.js'), /popupGraceFromListMs:\s*1500/);
  assert.match(read('js/search/listing-core.js'), /graceMs:\s*AppConfig\.settings\.popupGraceFromListMs/);
});

test('Mobile Filter-Chips sind Kreise mit demselben Inhalt wie am Desktop', () => {
  assert.match(read('js/search/mobile-filter.js'), /mf-chip mf-chip-round\$\{statusClass\}/);
  assert.match(read('js/search/mobile-filter.js'), /valueHtml\(key, val, cfg\.icon, 'mf-country-flag'\)/);
});

import { componentsCss } from './_css.js';
import { installI18n } from './_i18n.js';
import { SUPPORTED_LANGS } from '../js/shared/i18n.js';

test('Popup: drei Spalten Werkstätten; bei langen Namen und auf schmalen Bildschirmen weniger, nie breiter als der Bildschirm', async () => {
  const { workshopColumns } = await import('../js/data/workshop-types.js');
  const measure = text => text.length * 8, names = ['Laser', 'Holz', 'VR', 'screen printing'];   // Spalten zu dritt: 138 + 50 + 34 + 2 × 8 = 238 px · zu zweit: 58 + 138 + 8 = 204 px
  assert.deepEqual([1280, 390, 313, 312, 279, 278].map(w => workshopColumns(names, w, measure)), [3, 3, 3, 2, 2, 1]);
  assert.equal(workshopColumns([], 390, measure), 3);
});

test('Workshop-Tooltip am Listeneintrag: ab 8 Einträgen zweispaltig; per Tabulator statt Multicol (WebKit)', async () => {
  installI18n();
  const { workshopsTooltipVars, getWorkshopsTooltip } = await import('../js/data/workshop-types.js');
  const n = k => Array.from({ length: k }, (_, i) => `w${i}`);
  // 10 px je Zeichen: einspaltig zählt die Überschrift; zweispaltig jede Spalte für sich, rechts beginnt nach Spalte 1 + Lücke
  const measure = text => text.length * 10;
  assert.deepEqual(workshopsTooltipVars(['lang'], measure), { '--ws-width': `${'1 Werkstätten'.length * 10 + 6}px` });
  assert.deepEqual(workshopsTooltipVars(['laaaang', ...n(7)], measure), { '--ws-width': '126px', '--ws-tab': '10' });
  assert.deepEqual([7, 8].map(k => getWorkshopsTooltip(n(k)).includes('&#9;')), [false, true]);
  assert.match(read('js/search/listing-core.js'), /workshopsTooltipVars\(/);
  const tip = componentsCss().match(/\.listing-workshops\[aria-label\]::after \{([^}]*white-space[^}]*)\}/s)[1];
  assert.match(tip, /white-space: pre !important;/);
  assert.match(tip, /tab-size: var\(--ws-tab, 40\);/);
  assert.doesNotMatch(tip, /column-count|column-fill|columns:/);      // kein Multicol: Safari setzte es auf dem ::after nicht um
  assert.match(tip, /width: var\(--ws-width, 230px\) !important;/);
});

test('getWorkshopsTooltip: Überschrift + Leerzeile (die Linie zeichnet das CSS); zweispaltig: Zeilen „links ⇥ rechts“, Werkstätten nur unterhalb der Linie', async () => {
  appContext.i18n = { t: (k) => (k === 'filter.workshops' ? 'Werkstätten' : k.replace('workshops.', '')) };
  const { getWorkshopsTooltip } = await import('../js/data/workshop-types.js');
  const ws = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  assert.equal(getWorkshopsTooltip(ws), ['7\u00A0Werkstätten', '', ...ws].join('&#10;'));
  // zweispaltig: links ⌈n/2⌉ = 4 Namen, rechts 3; jede Zeile „links ⇥ rechts“ (Tabulator als &#9;)
  assert.deepEqual(getWorkshopsTooltip(ws, 2).split('&#10;'), ['7\u00A0Werkstätten', '', 'a&#9;e', 'b&#9;f', 'c&#9;g', 'd']);
  const even = getWorkshopsTooltip(['a', 'b', 'c', 'd'], 2).split('&#10;');
  assert.deepEqual(even, ['4\u00A0Werkstätten', '', 'a&#9;c', 'b&#9;d']);
  assert.doesNotMatch(getWorkshopsTooltip(ws, 2), /–/);                          // keine Strich-Zeichen: die Linie kommt aus dem CSS
});

test('Werkstatt-Namen kurz in allen Sprachen („Fahrrad“, „Holz“ …) — überall (Tooltip, Filter, Formular); Spaltenbreite nach der längsten Beschriftung', async () => {
  const lang = JSON.parse(read('lang.json'));
  assert.equal(lang.workshopsShort, undefined, 'keine getrennten Kurzfassungen mehr');
  const want = { bike: ['Fahrrad', 'bike', 'vélo', 'bici', 'fiets', 'cykel', 'велосипед', 'Rower'], wood: ['Holz', 'wood', 'bois', 'legno', 'hout', 'træ', 'дерево', 'Drewno'] };
  const LANGS = SUPPORTED_LANGS;
  for (const [key, vals] of Object.entries(want)) LANGS.forEach((l, i) => assert.equal(lang.workshops[key][l], vals[i], `${key}/${l}`));
  // bike/wood gehören nirgends mehr zu den längsten Beschriftungen einer Sprache (sie bestimmten vorher die Spaltenbreite)
  for (const l of LANGS) {
    const longest = Math.max(...Object.entries(lang.workshops).filter(([k]) => k !== 'bike' && k !== 'wood').map(([, v]) => v[l].length));
    assert.ok(lang.workshops.bike[l].length <= longest && lang.workshops.wood[l].length <= longest, l);
  }
  appContext.i18n = {
    t: (k) => k === 'filter.workshops' ? 'Werkstätten' : k.split('.').reduce((o, p) => o?.[p], lang)?.de,
  };
  const { getWorkshopsTooltipParts } = await import('../js/data/workshop-types.js');
  const parts = getWorkshopsTooltipParts(['bike', 'wood', 'laser']);
  assert.deepEqual(parts.names, ['Fahrrad', 'Holz', 'Laser']);
  assert.equal(parts.heading, '3\u00A0Werkstätten');
});

test('„Alle Filter löschen“ steht in der Zeile der aktiven Filter vor dem ersten, nicht neben Regler oder Standort-Pfeil', () => {
  assert.match(read('js/search/mobile-filter.js'), /insertBefore\(clearAll, bar\.querySelector\('\.mf-chip\[data-key\]'\)\)/);
});
