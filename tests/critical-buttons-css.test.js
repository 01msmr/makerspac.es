// tests/critical-buttons-css.test.js — Zahnrad/Zoom-Reset/Umschalter-Container: eine Definition in main-layout.css (blockierend), nicht in main-components.css (nicht-blockierend)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const layout = read('css/main-layout.css'), components = read('css/main-components.css'), index = read('index.html');

test('main-components.css wird nicht-blockierend geladen, main-layout.css blockierend (Grund der Verschiebung)', () => {
  assert.match(index, /<link rel="stylesheet" href="css\/main-layout\.css" \/>/);
  assert.match(index, /<link rel="stylesheet" href="css\/main-components\.css" media="print" onload="this\.media='all'" \/>/);
});

test('Basis-Regeln von Zahnrad, Zoom-Reset und .settings-switcher stehen NUR in main-layout.css', () => {
  for (const sel of ['.settings-switcher {', '.settings-gear-button-solo {', '.settings-gear-button-solo:hover {', '.settings-gear-button-solo i {', '.desktop-rezoom-btn {', '.desktop-rezoom-btn.visible {', '.desktop-rezoom-btn:hover {']) {
    assert.equal(layout.split('\n').filter(l => l === sel).length, 1, `${sel} genau einmal in main-layout.css`);
    assert.ok(!components.split('\n').includes(sel), `${sel} nicht mehr in main-components.css`);
  }
  assert.match(layout, /\.settings-gear-button-solo \{[^}]*border-radius: 50%;[^}]*\}/);
  // Varianten, die erst später entstehen (Demo-Anzeige), bleiben in main-components.css
  assert.match(components, /\.settings-gear-button-solo\.demo-indicator \{/);
});

test('Zoom-Reset gewinnt per Reihenfolge (nach den Zahnrad-Regeln), ohne !important', () => {
  const gear = layout.indexOf('.settings-gear-button-solo {');
  const rez = layout.indexOf('.desktop-rezoom-btn {');
  assert.ok(gear > -1 && rez > gear, 'Zoom-Reset-Regeln stehen nach den Zahnrad-Regeln');
  const block = layout.slice(rez, layout.indexOf('.settings-gear-button-solo.desktop-rezoom-btn:hover i'));
  assert.ok(!/!important/.test(block), 'kein !important mehr');
});

test('Dunkelmodus: Zahnrad-Hintergrund nur einmal definiert (main-responsive.css)', () => {
  const resp = read('css/main-responsive.css');
  assert.equal((resp.match(/\.settings-gear-button-solo \{\s*background: var\(--dropdown-bg\);/g) || []).length, 1);
  assert.ok(!/\.settings-gear-button-solo \{\s*background: var\(--dropdown-bg\);/.test(components));
});

test('Mobil: Rezoom-Knopf (#map-zoom-out-btn) steht immer links unten IN der Karte — an der Unterkante von #map (= --mobile-ui-height), nicht am Dropdown/Chip-Rand', () => {
  const css = readFileSync(new URL('../css/search.css', import.meta.url), 'utf8');
  const rule = css.match(/\.map-zoom-out-btn \{([^}]*)\}/s)[1];
  assert.match(rule, /position: fixed;/);
  assert.match(rule, /bottom: var\(--mobile-ui-height, 0px\);/);
  assert.match(rule, /left: 0;/);
});

test('Tablet (Touch ≥ 600 px): das 4×4-Dropdown-Grid sitzt IM Bottom-UI — kein bottom: 100% (hob die Liste auf die Karte und ließ im schwarzen Bereich eine leere Fläche; iPad Air M3)', () => {
  const css = readFileSync(new URL('../css/search.css', import.meta.url), 'utf8');
  const rule = css.match(/#suggestions-dropdown\.is-active \{\s*grid-template-columns: repeat\(4, 1fr\);([^}]*)\}/s)[1];
  assert.doesNotMatch(rule.replace(/\/\*[\s\S]*?\*\//g, ''), /bottom:/);
  assert.match(rule, /max-height: 176px;/);
});

test('Tablet (Touch ≥ 600 px): Zahnrad/Glocke-Leiste oben RECHTS in der Ecke (keine 300-px-Suchspalte reservieren — die gibt es dort nicht), Begrüßungskarten darunter rechtsbündig', () => {
  const css = readFileSync(new URL('../css/main-responsive.css', import.meta.url), 'utf8');
  const block = css.match(/@media \(min-width: 600px\) and \(pointer: coarse\) \{([\s\S]*?)\n\}\n/)[1];
  const bar = block.match(/\.settings-switcher \{([^}]*)\}/)[1];
  assert.match(bar, /right: calc\(1em \+ 12px\)/);
  assert.doesNotMatch(bar, /300px/);
  assert.match(readFileSync(new URL('../js/extras/favorite-greeting.js', import.meta.url), 'utf8'), /isPhone\(\) \? '12px' : `\$\{Math\.max\(0, window\.innerWidth - r\.right\)\}px`/);
});

test('Tablet: Tasten-Spalte links — Trenner auf den Zeilentrennern der Liste, Hoch/Runter je doppelte Zeilenhöhe (Portrait 2+2 Zeilen), Querformat 6×2 Einträge, Hoch 1 + Runter 1 Zeile; Spalte nur neben der Liste (nicht neben der Chip-Leiste)', () => {
  const css = readFileSync(new URL('../css/search.css', import.meta.url), 'utf8');
  const tablet = css.match(/@media \(min-width: 600px\) and \(pointer: coarse\) \{([\s\S]*?)\n\}\n/)[1];
  assert.match(tablet, /\.dropdown-nav \{ align-self: flex-end; \}/);
  assert.match(tablet, /\.dropdown-nav \.dropdown-nav-btn \{ flex: 0 0 88px; \}/);                     // 2 × 44 px
  const land = css.match(/@media \(min-width: 600px\) and \(pointer: coarse\) and \(orientation: landscape\) \{([\s\S]*?)\n\}\n/)[1];
  assert.match(land, /#dropdown-nav-up,\s*\.dropdown-nav #dropdown-nav-down \{ flex: 0 0 44px; \}/);   // 2 Zeilen: je 1 Zeile
  assert.match(land, /grid-template-columns: repeat\(6, 1fr\);[\s\S]*?max-height: 88px;/);          // 6 × 2 = 12 Einträge
});
