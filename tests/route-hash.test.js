// tests/route-hash.test.js — Adresse = was man sieht; Einstellungen + Favoriten bleiben auf dem Gerät, Übergabe nur per Umzugslink #s=…
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../js/settings/data-store.js', import.meta.url), 'utf8');
const method = name => { const a = src.search(new RegExp(`^  ${name}\\(.*\\) \\{$`, 'm')); assert.ok(a > 0, name); return src.slice(a, src.indexOf('\n  }\n', a)); };

test('Start wendet das Farbschema an, ohne den Umzugslink zu kopieren', () => {
  assert.match(method('loadColorScheme'), /this\.applyColorScheme\(/);
  for (const m of ['loadColorScheme', 'applyColorScheme']) assert.doesNotMatch(method(m).replace(/\/\/.*/g, ''), /setColorScheme|copySettingsLink/);
  assert.match(method('setColorScheme'), /copySettingsLink\(\)/);   // eigene Auswahl → Umzugslink in die Zwischenablage
});

test('Adresse enthält nie Einstellungen oder Favoriten: nur routing.js schreibt sie', () => {
  assert.doesNotMatch(src.replace(/\/\/.*/g, ''), /replaceState|location\.hash/);
  const mgr = readFileSync(new URL('../js/data/bookmark-manager.js', import.meta.url), 'utf8');
  assert.doesNotMatch(mgr, /replaceState|location\.hash/);
});

test('Türstatus: EINE Meldung für alle Spaces (nicht je Space ein Filterlauf)', () => {
  const api = readFileSync(new URL('../js/data/spaceapi-static.js', import.meta.url), 'utf8');
  assert.equal(api.match(/this\.fireStatusUpdate\(/g).length, 1);
  assert.match(api, /if \(updated\.length\) this\.fireStatusUpdate\(updated\)/);
});

test('Space-Link auf der geöffneten Seite: Länderfilter, alte Suche und altes Popup stören ihn nicht', () => {
  const routing = readFileSync(new URL('../js/shared/routing.js', import.meta.url), 'utf8');
  const show = routing.slice(routing.indexOf('  showLocations('), routing.indexOf('  zoomToLocations('));
  assert.match(show, /_activeCountryFilter = null/);
  assert.match(show, /searchBar\.value = ''/);
  assert.match(show, /pillsManager\?\.clear\(\)/);
  assert.match(readFileSync(new URL('../js/map/marker-manager.js', import.meta.url), 'utf8'), /clearLocationURL\(marker\.locationId\)/);
});

test('Suche: ein neuer Ort ersetzt den alten (zwei Orte zugleich ergeben immer 0 Treffer)', async () => {
  const { SearchPillsManager } = await import('../js/search/search-pills.js');
  const calls = [];
  const m = Object.assign(Object.create(SearchPillsManager.prototype), { pills: new Map(), render() {}, updateSearchBarPadding() {}, onChangeCallback: p => calls.push(p.map(x => x.text)) });
  m.addPill({ type: 'city', text: 'Berlin' });
  m.addPill({ type: 'city', text: 'Wien' });
  m.addPill({ type: 'zip', text: '1020' });
  assert.deepEqual(calls, [['Berlin'], ['Wien'], ['1020']]);
});

test('QR-Code „an ein anderes Gerät“ enthält immer Einstellungen + Favoriten, nie die aktuelle Adresse (#/germany)', () => {
  const menu = readFileSync(new URL('../js/settings/settings-menu.js', import.meta.url), 'utf8');
  assert.match(menu, /showQrDialog\(store\.settingsLink\(\)\)/);
  const dialogs = readFileSync(new URL('../js/settings/settings-dialogs.js', import.meta.url), 'utf8');
  assert.doesNotMatch(dialogs, /location\.href/);
});

const sync = readFileSync(new URL('../js/settings/datasync.js', import.meta.url), 'utf8');
/** Öffnet einen Link mit den gespeicherten Daten `start`; liefert Speicher + Adresse danach */
const openLink = (hash, start = {}, search = '') => {
  const store = { ...start };
  let address = '/' + search + hash;
  const fn = sync.slice(sync.indexOf('(function applySettingsLink'), sync.indexOf('})();') + 5);
  new Function('location', 'localStorage', 'history', 'REMOVED_KEY', fn)({ hash, search, pathname: '/' },
    { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, { replaceState: (_a, _b, url) => { address = url; } }, 'makerspace_bookmarks_removed');
  return { store, address };
};

test('Umzugslink öffnen: Farbe + Sprache übernehmen, Favoriten ergänzen, danach ist die Adresse leer', () => {
  const r = openLink('#s=2en-12.40', { makerspace_bookmarks: '[40,77]', 'color-scheme': 'light', preferred_language: 'de' });
  assert.deepEqual(r, { store: { makerspace_bookmarks: '[40,77,12]', 'color-scheme': 'dark', preferred_language: 'en' }, address: '/' });
  assert.equal(openLink('#s=0de', { makerspace_bookmarks: '[40]' }).store.makerspace_bookmarks, '[40]');
  assert.equal(openLink('#s=0de-12', { makerspace_bookmarks: 'kaputt' }).store.makerspace_bookmarks, '[12]');
  assert.deepEqual(openLink('#/germany?fav', {}), { store: {}, address: '/#/germany?fav' });
  assert.deepEqual(openLink('#/austria', { makerspace_bookmarks: '[40]' }, '?bookmarks=12,234'), { store: { makerspace_bookmarks: '[40,12,234]' }, address: '/#/austria' });
});

test('Gelöschte Favoriten bringt ein Umzugslink nicht zurück; das Lesezeichen-Symbol schon', async () => {
  const store = { makerspace_bookmarks: '[12,234]' };
  global.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } };
  global.location ??= { hash: '', search: '', pathname: '/' };
  global.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), dispatchEvent() {} };
  global.document ??= { querySelectorAll: () => [], documentElement: { style: { setProperty() {} } }, addEventListener() {} };
  const { BookmarkManager } = await import('../js/data/bookmark-manager.js');
  const m = new BookmarkManager();
  m.toggleBookmark(12); m.saveBookmarks(true);
  assert.equal(openLink('#s=0de-12.234.7', store).store.makerspace_bookmarks, '[234,7]');
  m.toggleBookmark(12); m.saveBookmarks(true);
  assert.equal(store.makerspace_bookmarks_removed, undefined);
  m.toggleBookmark(12); m.clearAllBookmarks();   // „Einstellungen löschen“ = Gerät wie neu
  assert.equal(openLink('#s=0de-12.234', store).store.makerspace_bookmarks, '[12,234]');
});
