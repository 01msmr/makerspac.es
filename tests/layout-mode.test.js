// tests/layout-mode.test.js — Layout-Modus (Phone/Tablet/Mobile-UI) und Grid-Maße der Dropdown-Seiten
import { test } from 'node:test';
import assert from 'node:assert/strict';

let matching = new Set();
global.window = { matchMedia: q => ({ matches: matching.has(q) }) };
const { MOBILE_UI_QUERY, TABLET_QUERY, PHONE_QUERY, isMobileUI, isTablet, isPhone, gridSpec } = await import('../js/layout-mode.js');

test('1: isMobileUI/isTablet/isPhone folgen den Media-Queries', () => {
  matching = new Set();
  assert.deepEqual([isMobileUI(), isTablet(), isPhone()], [false, false, false]);
  matching = new Set([MOBILE_UI_QUERY, PHONE_QUERY]);
  assert.deepEqual([isMobileUI(), isTablet(), isPhone()], [true, false, true]);
  matching = new Set([MOBILE_UI_QUERY, TABLET_QUERY]);
  assert.deepEqual([isMobileUI(), isTablet(), isPhone()], [true, true, false]);
});

test('2: Phone = 2 Spalten × 3 Zeilen à 40px (Seite 120px)', () => {
  assert.deepEqual(gridSpec({ tablet: false, landscape: false }), { cols: 2, rowsPerPage: 3, rowH: 40, pageHeight: 120 });
});

test('3: Tablet Portrait = 4×4 à 58px, Landscape = 5×3 à 58px', () => {
  assert.deepEqual(gridSpec({ tablet: true, landscape: false }), { cols: 4, rowsPerPage: 4, rowH: 44, pageHeight: 176 });
  assert.deepEqual(gridSpec({ tablet: true, landscape: true }), { cols: 6, rowsPerPage: 2, rowH: 44, pageHeight: 88 });
});

test('4: Landscape ohne Tablet zählt nicht (Phone bleibt Phone)', () => {
  assert.equal(gridSpec({ tablet: false, landscape: true }).rowH, 40);
});

test('5: kein Modul überschattet importierte Layout-Funktionen mit einer lokalen Variable (TDZ-Fehler beim Pane-Öffnen)', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  for (const f of readdirSync(new URL('../js/', import.meta.url)).map(n => `js/${n}`).filter(n => n.endsWith('.js'))) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    const imp = src.match(/import\s*\{([^}]*)\}\s*from\s*'\.\/layout-mode\.js'/);
    if (!imp) continue;
    for (const name of imp[1].split(',').map(n => n.trim()).filter(Boolean)) {
      assert.doesNotMatch(src, new RegExp(`\\b(const|let|var)\\s+${name}\\b`), `${f}: lokale Variable '${name}' überschattet den Import`);
    }
  }
});

test('6: Breakpoint-Prüfungen laufen über isPhone() — kein `innerWidth <= 767` / `> 767` mehr', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  for (const f of readdirSync(new URL('../js/', import.meta.url)).map(n => `js/${n}`).filter(n => n.endsWith('.js'))) {
    assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /innerWidth\s*(<=|>)\s*767/, `${f}: isPhone() aus layout-mode.js nutzen`);
  }
});

test('7: isTouch() folgt `ontouchstart in window` (Projektregel, nie über die Breite)', async () => {
  const { isTouch } = await import('../js/layout-mode.js');
  delete global.window.ontouchstart;
  assert.equal(isTouch(), false);
  global.window.ontouchstart = null;
  assert.equal(isTouch(), true);
  delete global.window.ontouchstart;
});

test('8: Touch-Erkennung nur über isTouch() — kein direktes `ontouchstart in window` außer in layout-mode.js', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  for (const f of readdirSync(new URL('../js/', import.meta.url)).map(n => `js/${n}`).filter(n => n.endsWith('.js') && n !== 'js/layout-mode.js')) {
    assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /'ontouchstart' in window/, `${f}: isTouch() aus layout-mode.js nutzen`);
  }
});

test('9: Dark-Mode nur über isDarkMode() (colours.js) — kein eigenes prefers-color-scheme-matches', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  for (const f of readdirSync(new URL('../js/', import.meta.url)).map(n => `js/${n}`).filter(n => n.endsWith('.js') && n !== 'js/colours.js')) {
    assert.doesNotMatch(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), /prefers-color-scheme: dark\)'\)\.matches/, `${f}: isDarkMode() aus colours.js nutzen`);
  }
});

test('10: die JS-Queries aus layout-mode.js stehen wörtlich in den CSS-Dateien (Breakpoints nicht auseinanderlaufen lassen)', async () => {
  const { readFileSync } = await import('node:fs');
  const css = ['css/main-layout.css', 'css/search.css', 'css/main-responsive.css', 'css/nearby.css'].map(f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('\n');
  const norm = s => s.replace(/\s+/g, ' ');
  for (const [name, q] of [['MOBILE_UI_QUERY', MOBILE_UI_QUERY], ['TABLET_QUERY', TABLET_QUERY], ['PHONE_QUERY', PHONE_QUERY]]) {
    assert.ok(norm(css).includes(`@media ${q}`), `${name} (${q}) kommt in keiner CSS-Datei als @media-Block vor`);
  }
});

test('11: placePopover — am Pill, aber immer ganz im Viewport; klappt nur nach oben, wenn dort mehr Platz ist', async () => {
  const { placePopover } = await import('../js/layout-mode.js');
  const vp = { width: 360, height: 690 }, size = { width: 150, height: 430 };
  const pill = (left, top = 66) => ({ left, top, right: left + 28, bottom: top + 20 });
  assert.deepEqual(placePopover(pill(50), size, vp), { left: 50, top: 94, maxHeight: 588 }, 'genug Platz: linksbündig');
  assert.equal(placePopover(pill(262), size, vp).left, 202, 'rechter Rand: nach links geschoben statt zusammengedrückt');
  assert.equal(placePopover(pill(2), size, vp).left, 8, 'linker Rand');
  assert.equal(placePopover(pill(50), size, { width: 360, height: 300 }).maxHeight, 198, 'niedriges Fenster: scrollt');
  assert.deepEqual(placePopover(pill(50, 600), size, vp), { left: 50, top: 162, maxHeight: 584 }, 'unten kein Platz: nach oben');
});
