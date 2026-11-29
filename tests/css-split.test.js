// tests/css-split.test.js — main-components.css ist in Kern + settings.css + overlay.css aufgeteilt; die Lazy-Stylesheets werden vor dem Gebrauch geladen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const sel = css => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].map(m => m[1].trim());

test('1: Kern/Settings/Overlay enthalten je ihre Klassen und nicht die der anderen', () => {
  const core = read('main-components.css'), settings = read('settings.css'), overlay = read('overlay.css');
  assert.ok(/\.leaflet-popup-content-wrapper/.test(core) && /\.settings-hash-toast/.test(core) && /\.greeting-card/.test(core), 'Kern: Popup, Toast, Begrüßung');
  assert.ok(/\.settings-popover/.test(settings) && /\.sync-dialog/.test(settings) && /\.settings-more-link/.test(settings));
  assert.ok(/\.embed-modal/.test(overlay) && /\.addspace-form/.test(overlay) && /\.changes-day/.test(overlay));
  assert.ok(!/\.embed-modal|\.addspace-form|\.settings-popover|\.sync-dialog\b/.test(core), 'Kern enthält nichts von Overlay/Einstellungen');
  assert.ok(!/\.settings-popover|\.leaflet-popup-content-wrapper/.test(overlay));
  assert.ok(!/\.consent-/.test(core + settings + overlay), 'tote Consent-Regeln sind entfernt');
});

test('2: Toast-Knopf (.settings-confirm-yes) und .sync-notification bleiben im Kern (toast.js / datasync.js brauchen sie ohne Lazy-CSS)', () => {
  const core = read('main-components.css');
  assert.ok(/\.settings-confirm-yes/.test(core) && /\.sync-notification/.test(core));
});

test('3: Lazy-Stylesheets: ensureCss fügt das <link> VOR main-responsive.css ein; Overlay, Einstellungen und Sync-Dialoge warten darauf; map.js lädt im Leerlauf vor', () => {
  const loader = read('overlay-loader.js');
  assert.match(loader, /export function ensureCss\(href\)/);
  assert.match(loader, /anchor\.before\(link\)/);
  assert.match(loader, /link\.onload = link\.onerror = \(\) => resolve\(\)/, 'nie hängen bleiben');
  assert.match(loader, /ensureCss\('overlay\.css'\)/);
  assert.match(read('data-store.js'), /async toggleSettingsPopover\(\) \{\s*await ensureCss\('settings\.css'\)/);
  assert.match(read('data-store.js'), /async showSettingsQRCode\(\) \{\s*await ensureCss\('settings\.css'\)/);
  assert.match(read('datasync.js'), /async showExportDialog\(\) \{\s*await ensureCss\('settings\.css'\)/);
  assert.match(read('datasync.js'), /async showImportDialog\(\) \{\s*await ensureCss\('settings\.css'\)/);
  assert.match(read('map.js'), /requestIdleCallback\(\(\) => preloadStyles\(\)/);
});

test('4: settings.css und overlay.css stehen nicht als <link> in index.html/embed.html (lazy), aber im SW-Precache', () => {
  for (const f of ['index.html', 'embed.html']) for (const css of ['settings.css', 'overlay.css']) assert.ok(!read(f).includes(`href="${css}"`), `${f}: ${css}`);
  assert.match(read('sw.js'), /'\/settings\.css'/);
  assert.match(read('sw.js'), /'\/overlay\.css'/);
  assert.ok(existsSync(new URL('../settings.css', import.meta.url)) && existsSync(new URL('../overlay.css', import.meta.url)));
});

test('5: der Kern ist deutlich kleiner als das alte main-components.css (70 KB)', () => {
  assert.ok(read('main-components.css').length < 40 * 1024);
});
