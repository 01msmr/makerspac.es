// tests/route-hash.test.js — Links wie #/austria überleben Start und Neuladen: #s=… (Einstellungen, Favoriten) ersetzt nie einen Link
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../data-store.js', import.meta.url), 'utf8');
const method = name => { const a = src.search(new RegExp(`^  ${name}\\(.*\\) \\{$`, 'm')); assert.ok(a > 0, name); return src.slice(a, src.indexOf('\n  }\n', a)); };

test('Start wendet das Farbschema an, ohne die Adresse zu ändern (sonst wird aus #/austria #s=0de und die Liste zeigt alles)', () => {
  assert.match(method('loadColorScheme'), /this\.applyColorScheme\(/);
  for (const m of ['loadColorScheme', 'applyColorScheme']) assert.doesNotMatch(method(m).replace(/\/\/.*/g, ''), /setColorScheme|updateSettingsHash|replaceState|location\.hash/);
  assert.match(method('setColorScheme'), /updateSettingsHash\(\)/);   // eigene Auswahl → Settings-Link wie bisher
});

test('Adresse: nur Favoriten kommen hinein, ein Link weicht nur einer Favoriten-Änderung', () => {
  const run = (hash, favorites, replaceLink) => {
    let out = hash;
    const src = method('keepStatusInAddress').replace(/^  keepStatusInAddress/, 'function f') + '\n  }\nreturn f;';
    const f = new Function('window', 'location', 'history', src)(
      { bookmarkManager: { getBookmarkedIds: () => favorites } }, { hash, pathname: '/', search: '' }, { replaceState: (_a, _b, url) => { out = url; } });
    f.call({ encodeSettingsHash: () => '#s=0de-12' }, replaceLink);
    return out;
  };
  for (const h of ['', '#/', '#s=2en']) assert.equal(run(h, [12]), '#s=0de-12', h);
  for (const h of ['#/austria', '#/germany/berlin', '#/12', '#/bookmarks/1,2', '#open']) { assert.equal(run(h, [12]), h); assert.equal(run(h, []), h); }
  assert.equal(run('#/austria', [12], true), '#s=0de-12');
  assert.equal(run('#s=2de-12', [], true), '/');       // letzter Favorit weg
  assert.equal(run('', []), '');
  assert.match(readFileSync(new URL('../routing.js', import.meta.url), 'utf8'), /setTimeout\(\(\) => window\.dataStore\?\.keepStatusInAddress\(\), 400\)/);
});

test('Türstatus: EINE Meldung für alle Spaces (nicht je Space ein Filterlauf)', () => {
  const api = readFileSync(new URL('../spaceapi-static.js', import.meta.url), 'utf8');
  assert.equal(api.match(/this\.fireStatusUpdate\(/g).length, 1);
  assert.match(api, /if \(updated\.length\) this\.fireStatusUpdate\(updated\)/);
});

test('Kurz-Link #/<ID> zeigt den Space sofort an (nicht erst nach dem Neuladen)', () => {
  const routing = readFileSync(new URL('../routing.js', import.meta.url), 'utf8');
  assert.match(routing, /this\.navigateToLocations\(\[id\]\);.*\n\s+this\.showLocations\(\[location\], \[id\]\);/);
});

test('Space-Link auf der geöffneten Seite: Länderfilter, alte Suche und altes Popup stören ihn nicht', () => {
  const routing = readFileSync(new URL('../routing.js', import.meta.url), 'utf8');
  const show = routing.slice(routing.indexOf('  showLocations('), routing.indexOf('  zoomToLocations('));
  assert.match(show, /_activeCountryFilter = null/);
  assert.match(show, /searchBar\.value = ''/);
  assert.match(show, /_withoutUrlUpdates\(\(\) => this\.searchManager\.pillsManager\?\.clear\(\)\)/);
  assert.match(readFileSync(new URL('../marker-manager.js', import.meta.url), 'utf8'), /clearLocationURL\(marker\.locationId\)/);
});

test('Suche: ein neuer Ort ersetzt den alten (zwei Orte zugleich ergeben immer 0 Treffer)', async () => {
  const { SearchPillsManager } = await import('../search-pills.js');
  const calls = [];
  const m = Object.assign(Object.create(SearchPillsManager.prototype), { pills: new Map(), render() {}, updateSearchBarPadding() {}, onChangeCallback: p => calls.push(p.map(x => x.text)) });
  m.addPill({ type: 'city', text: 'Berlin' });
  m.addPill({ type: 'city', text: 'Wien' });
  m.addPill({ type: 'zip', text: '1020' });
  assert.deepEqual(calls, [['Berlin'], ['Wien'], ['1020']]);
});

test('QR-Code „an ein anderes Gerät“ enthält immer Einstellungen + Favoriten, nie die aktuelle Adresse (#/germany)', () => {
  const qr = src.slice(src.indexOf('  async showSettingsQRCode() {'), src.indexOf('  showDeleteConfirmation('));
  assert.match(qr, /const url = this\.settingsLink\(\);/);
  assert.doesNotMatch(qr, /= window\.location\.href/);
});
