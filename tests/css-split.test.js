// tests/css-split.test.js — main-components.css ist in Kern + popup.css + greeting.css + settings.css + overlay.css aufgeteilt; die Lazy-Stylesheets werden vor dem Gebrauch geladen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { within } from './_limits.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const sel = css => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].map(m => m[1].trim());

test('1: Kern/Settings/Overlay enthalten je ihre Klassen und nicht die der anderen', () => {
  const core = read('css/main-components.css'), settings = read('css/settings.css'), overlay = read('css/overlay.css') + read('css/space-form-view.css') + read('css/changes-panel.css');
  assert.ok(/\.settings-hash-toast/.test(core) && /\.marker-cluster/.test(core), 'Kern: Toast, Gruppen');
  assert.ok(/\.leaflet-popup-content-wrapper/.test(read('css/popup.css')) && /\.greeting-card/.test(read('css/greeting.css')));
  assert.ok(!/\.leaflet-popup|\.greeting-/.test(core), 'Popup und Begrüßung haben eigene Dateien');
  assert.ok(/\.settings-popover/.test(settings) && /\.sync-dialog/.test(settings) && /\.settings-more-link/.test(settings));
  assert.ok(/\.embed-modal/.test(overlay) && /\.addspace-form/.test(overlay) && /\.changes-day/.test(overlay));
  assert.ok(!/\.embed-modal|\.addspace-form|\.settings-popover|\.sync-dialog\b/.test(core), 'Kern enthält nichts von Overlay/Einstellungen');
  assert.ok(!/\.settings-popover|\.leaflet-popup-content-wrapper/.test(overlay));
  assert.ok(!/\.consent-/.test(core + settings + overlay), 'tote Consent-Regeln sind entfernt');
});

test('2: Toast-Knopf (.settings-confirm-yes) bleibt im Kern (toast.js braucht ihn ohne Lazy-CSS)', () => {
  const core = read('css/main-components.css');
  assert.ok(/\.settings-confirm-yes/.test(core));
});

test('3: Lazy-Stylesheets: ensureCss fügt das <link> VOR main-responsive.css ein; Overlay, Einstellungen und Sync-Dialoge warten darauf; map.js lädt im Leerlauf vor', () => {
  const loader = read('js/overlay/overlay-loader.js');
  assert.match(loader, /export function ensureCss\(href\)/);
  assert.match(loader, /anchor\.before\(link\)/);
  assert.match(loader, /link\.onload = link\.onerror = \(\) => resolve\(\)/, 'nie hängen bleiben');
  for (const css of ['overlay', 'space-form-view', 'changes-panel']) assert.ok(loader.includes(`ensureCss('css/${css}.css')`), css);
  assert.match(read('js/settings/data-store.js'), /await Promise\.all\(\[import\('\.\/settings-menu\.js'\), ensureCss\('css\/settings\.css'\)\]\)/);
  assert.match(read('js/settings/settings-dialogs.js'), /async function showQrDialog\(url\) \{\s*await ensureCss\('css\/settings\.css'\)/);
  assert.match(read('js/map.js'), /whenIdle\(\(\) => preloadStyles\(\)/);
});

test('4: settings.css und overlay.css stehen nicht als <link> in index.html/embed.html (lazy), aber im SW-Precache', () => {
  for (const f of ['index.html', 'embed.html']) for (const css of ['css/settings.css', 'css/overlay.css', 'css/space-form-view.css', 'css/changes-panel.css']) assert.ok(!read(f).includes(`href="${css}"`), `${f}: ${css}`);
  assert.match(read('sw.js'), /'\/css\/settings\.css'/);
  assert.match(read('sw.js'), /'\/css\/overlay\.css'/);
  assert.ok(existsSync(new URL('../css/settings.css', import.meta.url)) && existsSync(new URL('../css/overlay.css', import.meta.url)));
});

test('5: der Kern ist deutlich kleiner als das alte main-components.css (70 KB) und search.css klein bleibt', () => {
  within(read('css/main-components.css').length, 16_000, 'main-components.css');   // angehoben (Filter-Hinweis mit Kopf und Liste, abgesprochen)
  within(read('css/search.css').length, 20 * 1024, 'search.css');
});
