// tests/routing.test.js
// Testet RoutingManager: Slug-Logik, Länder/Städte-Extraktion, Route-Generierung
// Läuft mit: node --test tests/routing.test.js

// ─── Browser-Stubs (vor allen Imports) ────────────────────────────────────
const noop = () => {};
global.location  = { hash: '', hostname: 'localhost' };
global.window = {
  location:       global.location,
  history:        { pushState: noop, replaceState: noop },
  addEventListener:    noop,
  removeEventListener: noop,
  innerWidth:     1024,
  matchMedia:     () => ({ matches: false, addEventListener: noop }),
};
global.document = {
  createElement:      () => ({ style: {}, classList: { add: noop, remove: noop }, remove: noop }),
  getElementById:     () => null,
  querySelector:      () => null,
  querySelectorAll:   () => [],
  addEventListener:   noop,
  body:               { appendChild: noop, classList: { contains: () => false } },
  documentElement:    { style: { setProperty: noop }, classList: { contains: () => false } },
};
global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
Object.defineProperty(global, 'navigator', {
  value: { languages: ['de-DE'], language: 'de-DE' },
  writable: true,
});
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);

// ─── Mock-Daten ───────────────────────────────────────────────────────────
const MOCK_LOCATIONS = [
  { ID: 1, name: 'Fablab Berlin',        loc: { city: 'Berlin',  country: 'Germany',     plz: 10115 } },
  { ID: 2, name: 'Hackerspace Berlin',   loc: { city: 'Berlin',  country: 'Germany',     plz: 10245 } },
  { ID: 3, name: 'Makerspace München',   loc: { city: 'München', country: 'Germany',     plz: 80331 } },
  { ID: 4, name: 'Metalab Wien',         loc: { city: 'Wien',    country: 'Austria',     plz: 1010  } },
  { ID: 5, name: 'Happylab Wien',        loc: { city: 'Wien',    country: 'Austria',     plz: 1020  } },
  { ID: 6, name: 'Makerspace Zürich',    loc: { city: 'Zürich',  country: 'Switzerland', plz: 8001  } },
  // Sentinel-Werte (werden gefiltert)
  { ID: 7, name: 'TEMPLATE', loc: { city: 'CITY_CITY', country: 'COUNTRY_COUNTRY', plz: 0 } },
];

// ─── Imports ──────────────────────────────────────────────────────────────
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FILTER_LINKS, FILTER_CATEGORIES } from '../js/search/filter-config.js';

let RoutingManager, appContext;
let rm;

before(async () => {
  const m = await import('../js/shared/routing.js');
  RoutingManager = m.RoutingManager;
  ({ appContext } = await import('../js/shared/app-context.js'));
  // styleFilterManager=null, searchManager=null → werden durch appContext ersetzt
  // json=MOCK_LOCATIONS → wird verwendet statt appContext.locations
  rm = new RoutingManager(null, null, MOCK_LOCATIONS);
});

// ─── normalizeSlug ────────────────────────────────────────────────────────

test('normalizeSlug: Leerzeichen → Bindestrich', () => {
  assert.equal(rm.normalizeSlug('for all'), 'for-all');
});

test('normalizeSlug: Großschreibung → Kleinschreibung', () => {
  assert.equal(rm.normalizeSlug('Germany'), 'germany');
});

test('normalizeSlug: Umlaute ä ö ü ß', () => {
  assert.equal(rm.normalizeSlug('München'), 'muenchen');
  assert.equal(rm.normalizeSlug('Zürich'),  'zuerich');
  assert.equal(rm.normalizeSlug('Österreich'), 'oesterreich');
  assert.equal(rm.normalizeSlug('Straße'),  'strasse');
});

test('normalizeSlug: Sonderzeichen werden entfernt', () => {
  // é→e via NFD, '&' und '.' werden entfernt
  assert.equal(rm.normalizeSlug('Café & Co.'), 'cafe--co');
});

test('normalizeSlug: führende/nachfolgende Leerzeichen', () => {
  assert.equal(rm.normalizeSlug('  Berlin  '), 'berlin');
});

// ─── countryToSlug / cityToSlug ───────────────────────────────────────────

test('countryToSlug: Germany → germany', () => {
  assert.equal(rm.countryToSlug('Germany'), 'germany');
});

test('countryToSlug: Switzerland → switzerland', () => {
  assert.equal(rm.countryToSlug('Switzerland'), 'switzerland');
});

test('cityToSlug: Wien → vienna (via Übersetzungs-Map)', () => {
  assert.equal(rm.cityToSlug('Wien'), 'vienna');
});

test('cityToSlug: München → munich', () => {
  assert.equal(rm.cityToSlug('München'), 'munich');
});

test('cityToSlug: Berlin → berlin (kein Mapping nötig)', () => {
  assert.equal(rm.cityToSlug('Berlin'), 'berlin');
});

test('cityToSlug: Zürich → zurich', () => {
  assert.equal(rm.cityToSlug('Zürich'), 'zurich');
});

// ─── _findAllCountries ────────────────────────────────────────────────────

test('_findAllCountries: findet 3 eindeutige Länder', () => {
  const countries = rm._findAllCountries();
  assert.equal(countries.length, 3);
  assert.ok(countries.includes('Germany'));
  assert.ok(countries.includes('Austria'));
  assert.ok(countries.includes('Switzerland'));
});

test('_findAllCountries: COUNTRY_COUNTRY wird gefiltert', () => {
  const countries = rm._findAllCountries();
  assert.ok(!countries.includes('COUNTRY_COUNTRY'));
});

test('_findAllCountries: alphabetisch sortiert', () => {
  const countries = rm._findAllCountries();
  const sorted = [...countries].sort();
  assert.deepEqual(countries, sorted);
});

// ─── findCountryBySlug ────────────────────────────────────────────────────

test('findCountryBySlug: germany → Germany', () => {
  assert.equal(rm.findCountryBySlug('germany'), 'Germany');
});

test('findCountryBySlug: austria → Austria', () => {
  assert.equal(rm.findCountryBySlug('austria'), 'Austria');
});

test('findCountryBySlug: unbekannter Slug → null', () => {
  assert.equal(rm.findCountryBySlug('xyzland'), null);
});

// ─── Adresse = was man sieht ──────────────────────────────────────────────

/** Oberfläche ohne DOM: Pills + Style-Filter; jede Änderung meldet sich wie im Browser (onChange → Filterlauf → Adresse) */
function ui({ favorites = [] } = {}) {
  const bar = { value: '' }, runs = [], written = [];
  const changed = () => { runs.push(1); rm.onFiltersApplied(); rm.updateAddress(); };
  const styles = new Set();
  rm.styleFilterManager = { selectedStyles: styles, setStyleFilter: (s, on) => (on ? styles.add(s) : styles.delete(s)), clearAllStyleFilters: () => styles.clear(), applyPreFilters: noop };
  rm.searchManager = {
    searchBar: bar, showOnly: noop, placeChanged: changed, showFound: (/** @type {any} */ l) => { bar.value = l.name; },
  };
  appContext.bookmarks = { getCount: () => favorites.length, getBookmarkedIds: () => favorites };
  appContext.locationById = new Map(MOCK_LOCATIONS.map(l => [l.ID, l]));
  let hash = '';
  global.document.head = { appendChild: noop };   // updatePageMeta
  Object.defineProperty(global.location, 'hash', { configurable: true, get: () => hash, set: v => { hash = v; written.push(['neu', v]); } });
  window.history.replaceState = (_a, _b, url) => { hash = url; written.push(['ersetzt', url]); };
  Object.assign(rm, { _linkCity: null, _addressLocked: false, _ownHash: null, _activeCountryFilter: null, _isOnLocationRoute: false });
  return { bar, runs, written, styles, open: h => { hash = h; written.length = 0; runs.length = 0; rm.handleRoute(); }, hash: () => hash };
}

test('Links stellen Ort und Favoriten-Filter her; die Adresse bleibt, wie sie war', () => {
  const u = ui({ favorites: [2] });
  for (const [link, country, city, fav] of [
    ['#/germany', 'Germany', undefined, false], ['#/germany?fav', 'Germany', undefined, true],
    ['#/germany/berlin', null, 'Berlin', false], ['#/austria/vienna?fav', null, 'Wien', true],
    ['#/', null, undefined, false], ['#/?fav', null, undefined, true],
  ]) {
    u.open(link);
    assert.deepEqual([rm._activeCountryFilter, (u.bar.value || undefined), u.styles.has('bookmarked'), u.hash()], [country, city, fav, link], link);
    assert.equal(u.runs.length, 1, `${link}: ein Filterlauf`);
    assert.deepEqual(u.written, [], `${link}: Adresse unberührt`);
  }
});

test('Ohne Adresse: Land automatisch (ohne Verlaufseintrag); #/ = bewusst alle Länder', () => {
  const u = ui();
  u.open('');
  assert.equal(rm._activeCountryFilter, 'Germany');
  assert.deepEqual(u.written, [['ersetzt', '#/germany']]);
  rm.applyCountryFilter('Germany');   // abwählen
  assert.deepEqual([rm._activeCountryFilter, u.hash()], [null, '#/']);
  u.open('#/');
  assert.equal(rm._activeCountryFilter, null);
});

test('Alte und unbekannte Links: Kurzformen werden vervollständigt, Unbekanntes zeigt alles, ?fav ohne Favoriten filtert nicht', () => {
  const u = ui();
  for (const [link, result] of [['#/berlin', '#/germany/berlin'], ['#/germany/', '#/germany'], ['#/quatsch', '#/'], ['#/open', '#/?open'], ['#/germany/laser', '#/germany?laser'], ['#/austria/open?mon', '#/austria?open&mon'], ['#/?fav&wood&3d', '#/?3d&wood'], ['#/Germany?OPEN&closed&fbclid=x', '#/germany?open'], ['#/germany/berlin+austria/wien', '#/germany'], ['#/austria?fav', '#/austria']]) {
    u.open(link); assert.equal(u.hash(), result, link); assert.ok(u.written.every(w => w[0] === 'ersetzt'), link);
  }
  u.open('#/4'); assert.equal(u.hash(), '#/austria/wien/4/metalab-wien');
  u.open('#/bookmarks/1,4'); assert.equal(u.hash(), '#/bookmarks/1,4');
  rm.onFiltersApplied(); assert.equal(u.hash(), '#/bookmarks/1,4', 'Statusmeldungen lassen die Liste stehen');
  u.open('#/austria'); assert.equal(rm._activeCountryFilter, 'Austria');
});

test('Eigene Änderungen: genau ein Verlaufseintrag, ihr hashchange startet nichts (keine Endlosschleife)', () => {
  const u = ui({ favorites: [2] });
  u.open('#/germany/berlin'); u.runs.length = 0;
  rm.applyCountryFilter('Austria');
  assert.deepEqual(u.written, [['neu', '#/austria']]);
  const n = u.runs.length;
  rm.handleRoute();
  assert.equal(u.runs.length, n);
  u.open('#/germany/berlin');   // „Zurück“
  assert.equal(u.bar.value, 'Berlin');
});

test('Favoriten-Filter: UND mit dem Ort, beim Aus- und Einschalten bleibt der Ort', () => {
  const favorites = () => { rm.styleFilterManager.setStyleFilter('bookmarked', true); rm.onFiltersApplied(); };
  const u = ui({ favorites: [2] });
  u.open('#/germany/berlin');
  favorites();
  assert.equal(u.hash(), '#/germany/berlin?fav');
  u.styles.delete('bookmarked'); rm.onFiltersApplied();
  assert.equal(u.hash(), '#/germany/berlin');
  u.open('#/austria'); favorites();
  assert.deepEqual([rm._activeCountryFilter, u.hash()], ['Austria', '#/austria?fav']);
});

test('Filter-Links: jeder Filter hat einen Namen; Link → Filter → derselbe Link', () => {
  const u = ui({ favorites: [2] });
  for (const [name, { value }] of FILTER_LINKS) {
    u.open(`#/germany?${name}`);
    assert.deepEqual([...u.styles], [value], name);
    assert.equal(u.hash(), `#/germany?${name}`);
    assert.match(name, /^[a-z0-9-]+$/);
  }
  const all = Object.entries(FILTER_CATEGORIES).filter(([c]) => c !== 'country').flatMap(([, c]) => c.options);
  assert.deepEqual(all.filter(v => ![...FILTER_LINKS.values()].some(f => f.value === v)), []);
  u.open('#/?open&laser&wood&fav');
  assert.deepEqual([...u.styles], ['open', 'laser', 'wood', 'bookmarked']);
  u.open('#/austria');
  assert.equal(u.styles.size, 0, 'der Link gilt vollständig');
  u.styles.add('laser'); rm.onFiltersApplied();   // Klick auf einen Filter
  assert.deepEqual([u.hash(), u.written], ['#/austria?laser', [['neu', '#/austria?laser']]]);
  rm.applyCountryFilter('Germany');
  assert.equal(u.hash(), '#/germany?laser', 'Filter bleiben beim Länderwechsel');
});

test('Beim Laden eines Links: kurzer Hinweis auf Ort und aktive Filter; bei einem einzelnen Space keiner', () => {
  const u = ui({ favorites: [2] });
  rm.searchManager.filters = { label: (c, v) => `${c}:${v}` };
  const toasts = [], create = document.createElement;
  document.createElement = () => ({ style: {}, classList: { add: noop, remove: noop }, remove: noop, set innerHTML(v) { toasts.push(v); } });
  const list = (head, ...lines) => `<strong class="toast-head">${head}</strong><ul class="toast-list">${lines.map(l => `<li>${l}</li>`).join('')}</ul>`;
  const say = link => { toasts.length = 0; u.open(link); toasts.length = 0; rm._announceFilters(); return toasts[0]; };
  assert.equal(say('#/germany?wood&laser&open&fav'), list('', 'country:Germany', 'doorState:open', 'workshops:laser • workshops:wood', 'bookmarks:bookmarked'));
  assert.equal(say('#/germany/berlin?mon'), list('', 'Berlin', 'weekly:1'));
  assert.equal(say('#/'), undefined);
  assert.equal(say('#/germany/berlin/2/x'), undefined);
  const before = appContext.i18n;
  appContext.i18n = /** @type {any} */ ({ t: key => key, get: path => ({ 'countriesIn.Switzerland': 'in der Schweiz', 'filter.inPlace': 'in {place}' })[path] });
  assert.equal(say('#/switzerland'), list('filter.active', 'in der Schweiz'));
  assert.match(say('#/germany/berlin?mon'), /<li>in Berlin<\/li>/);
  appContext.i18n = before;
  document.createElement = create;
});

test('Filternamen kollidieren mit keinem Land und keiner Stadt', () => {
  const spaces = JSON.parse(readFileSync(new URL('../locations.json', import.meta.url), 'utf8'));
  const places = new Set(spaces.flatMap(l => [rm.countryToSlug(l.loc.country), rm.cityToSlug(l.loc.city)]));
  assert.deepEqual([...FILTER_LINKS.keys()].filter(n => places.has(n)), []);
});

test('Link auf einen Space: in der offenen Seite wird er zur Suche, beim Laden nicht; fehlt er in der Liste, zeigt sie sein Land', () => {
  const u = ui();
  const shown = () => [rm._activeCountryFilter, (u.bar.value || undefined), u.styles.size, u.hash()];
  Object.assign(rm, { openLocationPopup: noop, zoomToLocations: noop });
  try {
    u.open('#/2');                                                             // beim Laden
    assert.deepEqual(shown(), ['Germany', undefined, 0, '#/germany/berlin/2/hackerspace-berlin']);
    rm.clearLocationURL(2); assert.equal(u.hash(), '#/germany');               // Popup zu
    u.open('#/germany/berlin?laser');
    rm.styleFilterManager.lastFilteredIds = new Set([2]);
    u.open('#/2');                                                             // steht in der Liste: Ort und Filter bleiben
    assert.deepEqual([shown().slice(0, 3), u.runs.length], [[null, 'Hackerspace Berlin', 1], 0]);   // steht in der Liste: nur die Suche kommt dazu
    rm.clearLocationURL(2);
    rm.styleFilterManager.lastFilteredIds = new Set([5]);
    rm.searchManager.searchBar.value = 'xyz';
    u.open('#/2');
    assert.deepEqual(shown().slice(0, 3), ['Germany', 'Hackerspace Berlin', 0]);
  } finally { delete rm.openLocationPopup; delete rm.zoomToLocations; }
});

test('Popup: Adresse des Space, danach wieder die Ansicht; ein anderer Link bleibt stehen', () => {
  const u = ui({ favorites: [2] });
  u.open('#/germany?fav');
  rm.navigateToLocations([2]);
  assert.equal(u.hash(), '#/germany/berlin/2/hackerspace-berlin');
  rm.onFiltersApplied(); assert.match(u.hash(), /\/2\//);
  rm._isOnLocationRoute = false;   // Suchtext getippt, Popup noch offen
  appContext.markerById = new Map([[2, { isPopupOpen: () => true }]]);
  rm.onFiltersApplied(); assert.match(u.hash(), /\/2\//);
  rm.clearLocationURL(5); assert.match(u.hash(), /\/2\//);
  rm.clearLocationURL(2); assert.equal(u.hash(), '#/germany?fav');
  rm.navigateToLocations([2]); rm._isOnLocationRoute = false; appContext.markerById = new Map();   // Listen-Klick ohne Popup, dann Suche geleert
  rm.onFiltersApplied(); assert.equal(u.hash(), '#/germany?fav');
});

test('resetRouteState: alle Länder', () => {
  const u = ui();
  u.open('#/germany'); rm.resetRouteState();
  assert.deepEqual([rm._activeCountryFilter, rm._isOnLocationRoute, u.hash()], [null, false, '#/']);
});

test('Vor dem Lesen der Start-Adresse schreibt niemand hinein', () => {
  const u = ui(); u.open('#/austria'); rm._addressLocked = true; rm._activeCountryFilter = null;
  rm.onFiltersApplied();
  assert.equal(u.hash(), '#/austria');
  assert.match(readFileSync(new URL('../js/shared/routing.js', import.meta.url), 'utf8'), /this\._addressLocked = true;\n[^\n]*\n    this\._ownHash = null;\n    this\._isOnLocationRoute/);
});
