// tests/list-filter-behaviour.test.js — hält das Verhalten von applyFilters und setupItemListeners fest (Filter-Kombinationen; Tippen ≠ Scrollen, ein Aufruf je Tipp)
import { test } from 'node:test';
import assert from 'node:assert/strict';

const noop = () => {};
global.location = { hash: '', hostname: 'localhost', search: '' };
global.window = { innerWidth: 1024, location: global.location, ontouchstart: null, matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }), addEventListener: noop, removeEventListener: noop };
global.document = { documentElement: { style: { setProperty: noop }, classList: { contains: () => false } }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, body: { appendChild: noop, classList: { contains: () => false } } };
global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
Object.defineProperty(global, 'navigator', { value: { languages: ['de-DE'], language: 'de-DE' }, writable: true });

const { appContext } = await import('../js/shared/app-context.js');
const { SearchFilter } = await import('../js/search/search-filter.js');
const { ListingCore } = await import('../js/search/listing-core.js');
const { bookmarkManager } = await import('../js/data/bookmark-manager.js');
const AppConfig = (await import('../js/shared/config.js')).default;
const { STATUS_ANY, WEEKLY_ANY } = await import('../js/search/filter-config.js');

const [W1, W2] = AppConfig.filterCategories.workshops.options;
const [S1, S2] = AppConfig.filterCategories.style.options;
const SPACES = [
  { ID: 1, style: S1, isOpen: true,  loc: { country: 'Germany' }, weekly: { weekday: 2, time: '19:00' }, workshops: [W1, W2] },
  { ID: 2, style: S2, isOpen: false, loc: { country: 'Austria' }, weekly: { weekday: 7 }, workshops: [W1] },
  { ID: 3, style: S1,                loc: { country: 'Germany' } },
];

function listed(styles, { circle = null, idMatch = null } = {}) {
  const f = new SearchFilter(SPACES, [], /** @type {any} */ ({}));
  f.initializeStyleStats?.();
  f.selectedStyles = new Set(styles);
  f.circle = circle;
  f._currentIdMatch = idMatch;
  let shown, onMap;
  f.updateMarkers = l => { onMap = l.map(s => s.ID); };
  f._notifyResultsChange = l => { shown = l.map(s => s.ID); };
  f.applyFilters();
  return { shown, onMap, circle: f.circle };
}

test('applyFilters: ohne Filter alle; je Kategorie; zwischen Kategorien UND', () => {
  assert.deepEqual(listed([]).shown, [1, 2, 3]);
  assert.deepEqual(listed([S1]).shown, [1, 3]);
  assert.deepEqual(listed(['open']).shown, [1]);
  assert.deepEqual(listed(['closed']).shown, [2]);
  assert.deepEqual(listed([STATUS_ANY]).shown, [1, 2]);
  assert.deepEqual(listed(['Germany']).shown, [1, 3]);
  assert.deepEqual(listed(['2']).shown, [1]);
  assert.deepEqual(listed([WEEKLY_ANY]).shown, [1]);
  assert.deepEqual(listed([W1]).shown, [1, 2]);
  assert.deepEqual(listed([W1, W2]).shown, [1]);
  assert.deepEqual(listed(['Germany', 'open', S1]).shown, [1]);
});

test('applyFilters: Favoriten, Land aus der Adresse, ID-Treffer, Kreis', () => {
  const ids = bookmarkManager.getBookmarkedIds;
  bookmarkManager.getBookmarkedIds = () => [2];
  assert.deepEqual(listed(['bookmarked']).shown, [2]);
  bookmarkManager.getBookmarkedIds = ids;
  appContext.routingManager = /** @type {any} */ ({ _activeCountryFilter: 'Austria', onFiltersApplied: noop });
  assert.deepEqual(listed([W1]).shown, [2]);
  appContext.routingManager = null;
  const hit = listed([S2], { idMatch: SPACES[0] });
  assert.deepEqual([hit.onMap, hit.shown], [[1, 2], [2]]);
  assert.deepEqual(listed([], { circle: new Set([3]) }).shown, [3]);
  const gone = listed([S2], { circle: new Set([3]) });   // im Kreis passt nichts mehr → Kreis gilt nicht
  assert.deepEqual([gone.shown, gone.circle], [[2], null]);
});

/** Element-Attrappe mit Listenern */
function fakeEl(extra = {}) {
  const on = new Map(), classes = new Set();
  return { ...extra, on, classes,
    classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c) },
    addEventListener: (t, fn) => on.set(t, [...(on.get(t) ?? []), fn]),
    removeEventListener: (t, fn) => on.set(t, (on.get(t) ?? []).filter(f => f !== fn)),
    fire(t, e = {}) { for (const fn of on.get(t) ?? []) fn({ target: this, stopPropagation: noop, ...e }); },
  };
}

test('setupItemListeners (Touch): Tipp löst einmal aus, Wischen nicht, erneutes Einrichten verdoppelt nichts', () => {
  appContext.locationById = new Map([[1, SPACES[0]]]);
  const init = bookmarkManager.initializeBookmarkListeners;
  bookmarkManager.initializeBookmarkListeners = noop;
  const item = fakeEl({ dataset: { locationId: '1' } });
  item.closest = () => item;
  const box = fakeEl({ querySelectorAll: () => [item] });
  const core = new ListingCore();
  core.initTooltipDirection = noop;
  const hits = [];
  core.setupItemListeners(box, { onItemClick: l => hits.push(l.ID) });
  core.setupItemListeners(box, { onItemClick: l => hits.push(l.ID) });
  assert.equal(box.on.get('touchstart').length, 1);
  const finger = y => ({ target: item, touches: [{ clientX: 0, clientY: y }] });
  box.fire('touchstart', finger(0)); box.fire('touchmove', finger(40)); box.fire('touchend');
  assert.deepEqual(hits, []);
  const fresh = fakeEl({ dataset: { locationId: '1' } });
  fresh.closest = () => fresh;
  box.querySelectorAll = () => [fresh];
  core.setupItemListeners(box, { onItemClick: l => hits.push(l.ID) });
  box.fire('touchstart', { ...finger(0), target: fresh }); box.fire('touchend');
  fresh.fire('click');   // künstlicher Klick nach touchend
  assert.deepEqual(hits, [1]);
  bookmarkManager.initializeBookmarkListeners = init;
});
