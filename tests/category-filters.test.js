// tests/category-filters.test.js
// Filter-Kategorien: Stil/Status/Wochentag sind Einzelauswahl, Werkstätten erlauben Mehrfachauswahl (ODER).
// Läuft mit: node --test tests/category-filters.test.js

// ─── Browser-Stubs (vor allen Imports setzen) ─────────────────────────────
const noop = () => {};
global.location = { hash: '', hostname: 'localhost', search: '' };
global.window = {
  innerWidth: 1024,
  location: global.location,
  matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
  addEventListener: noop,
  removeEventListener: noop,
};
global.document = {
  documentElement: { style: { setProperty: noop }, classList: { contains: () => false } },
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: noop,
  removeEventListener: noop,
  dispatchEvent: noop,
  body: { appendChild: noop, classList: { contains: () => false } },
};
global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
Object.defineProperty(global, 'navigator', { value: { languages: ['de-DE'], language: 'de-DE' }, writable: true });

// ─── Modul-Imports ────────────────────────────────────────────────────────
import { appContext } from '../js/shared/app-context.js';
import { test, before } from 'node:test';
import assert from 'node:assert/strict';

let CategoryFilters, CONFIG;
before(async () => {
  CategoryFilters = (await import('../js/search/category-filters.js')).CategoryFilters;
  CONFIG = (await import('../js/shared/config.js')).default;
});

/** Filter mit einem echten Set als Zustand */
function createFilters() {
  const selected = new Set();
  const filters = new CategoryFilters(() => ({
    setStyleFilter: (s, on) => (on ? selected.add(s) : selected.delete(s)),
    getSelectedStyles: () => [...selected],
    applyFilters: noop,
  }), noop);
  return { filters, selected };
}

test('1: Werkstätten erlauben Mehrfachauswahl — eine zweite Auswahl entfernt die erste nicht', () => {
  const { filters, selected } = createFilters();
  const [a, b] = CONFIG.filterCategories.workshops.options;
  filters.select('workshops', a);
  filters.select('workshops', b);
  assert.deepEqual([...selected].sort(), [a, b].sort());
});

test('2: Stil (und Status) bleiben Einzelauswahl', () => {
  const { filters, selected } = createFilters();
  const [a, b] = CONFIG.filterCategories.style.options;
  filters.select('style', a);
  filters.select('style', b);
  assert.deepEqual([...selected], [b]);
});

test('3: deselect nimmt nur die eine Werkstatt weg', () => {
  const { filters, selected } = createFilters();
  const [a, b] = CONFIG.filterCategories.workshops.options;
  filters.select('workshops', a);
  filters.select('workshops', b);
  filters.deselect('workshops', a);
  assert.deepEqual([...selected], [b]);
});

test('4: active liefert alle aktiven Werkstätten (in Optionsreihenfolge), bei Stil höchstens einen Wert', () => {
  const { filters } = createFilters();
  const [w1, w2, w3] = CONFIG.filterCategories.workshops.options;
  filters.select('workshops', w3);
  filters.select('workshops', w1);
  assert.deepEqual(filters.active('workshops'), [w1, w3]);
  assert.deepEqual(filters.active('style'), []);
  const [s1] = CONFIG.filterCategories.style.options;
  filters.select('style', s1);
  assert.deepEqual(filters.active('style'), [s1]);
});

test('5: toggle: Mehrfachkategorie schaltet einzelne Werte um, Einzelkategorie wählt neu', () => {
  const { filters, selected } = createFilters();
  const [a] = CONFIG.filterCategories.workshops.options;
  filters.toggle('workshops', a);
  assert.ok(selected.has(a));
  filters.toggle('workshops', a);
  assert.ok(!selected.has(a));
});

test('6: „irgendein Tag“ und „mit Status“ gehören zu ihrer Kategorie; clear() leert nur diese', () => {
  const { filters, selected } = createFilters();
  filters.select('weekly', '3');
  filters.select('weekly', 'weekly-any');
  filters.select('doorState', 'status-any');
  assert.deepEqual([filters.active('weekly'), filters.active('doorState')], [['weekly-any'], ['status-any']]);
  filters.clear('weekly');
  assert.deepEqual([...selected], ['status-any']);
});

test('7: Favoriten: Auswählen schaltet um', () => {
  const { filters, selected } = createFilters();
  filters.select('bookmarks', 'bookmarked');
  assert.ok(selected.has('bookmarked'));
  filters.select('bookmarks', 'bookmarked');
  assert.equal(selected.size, 0);
});

test('8: Namen aller Filterwerte stehen in lang.json (alle Kategorien, Deutsch)', async () => {
  const { readFileSync } = await import('node:fs');
  const lang = JSON.parse(readFileSync(new URL('../lang.json', import.meta.url), 'utf8'));
  const { filters } = createFilters();
  const missing = [];
  appContext.i18n = { t: path => { const v = path.split('.').reduce((o, k) => o?.[k], lang)?.de; if (!v) missing.push(path); return v; } };
  try { for (const key of ['bookmarks', 'style', 'doorState', 'weekly', 'workshops']) filters.options(key).forEach(o => filters.label(key, o)); } finally { appContext.i18n = null; }
  assert.deepEqual(missing, []);
});
