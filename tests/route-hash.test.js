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

test('Status kommt erst nach dem Routing in die Adresse und nur, wenn dort kein Link steht', () => {
  const m = method('keepStatusInAddress');
  const re = new RegExp(m.match(/if \(!\/(.+)\/\.test\(location\.hash\)\) return;/)[1]);
  for (const h of ['', '#', '#/', '#s=0de', '#s=2en-12.40']) assert.ok(re.test(h), h);
  for (const h of ['#/austria', '#/germany/berlin', '#/12', '#/bookmarks/1,2', '#/a+b', '#open']) assert.ok(!re.test(h), h);
  const routing = readFileSync(new URL('../routing.js', import.meta.url), 'utf8');
  assert.match(routing, /handleRouteWithPills\(\);\n      \}\n      setTimeout\(\(\) => window\.dataStore\?\.keepStatusInAddress\(\), 400\)/);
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
