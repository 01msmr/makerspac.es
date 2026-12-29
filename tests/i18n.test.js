// tests/i18n.test.js
// Testet I18n Übersetzungslogik
// Läuft mit: node --test tests/i18n.test.js

// ─── Browser-Stubs ────────────────────────────────────────────────────────
const noop = () => {};
global.window = {
  matchMedia: () => ({ matches: false }),
  languageSwitcher: null,
  consent: null,
  translations: null,
};
global.document = {
  documentElement: {},
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: noop,
};
global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
Object.defineProperty(global, 'navigator', {
  value: { language: 'de-DE', languages: ['de-DE'] },
  writable: true,
});

// ─── Mock-Übersetzungen ───────────────────────────────────────────────────
const MOCK_TRANSLATIONS = {
  searchPlaceholder: { de: 'Suchen...', en: 'Search...' },
  filter: {
    style:    { de: 'Stil',   en: 'Style' },
    country:  { de: 'Land',   en: 'Country' },
  },
  addMakerspace: {
    title:        { de: 'Hinzufügen', en: 'Add' },
    byGoogleForms:{ de: 'Formular',   en: 'Form' },
    byGithub:     { de: 'GitHub',     en: 'GitHub' },
    embed:        { de: 'Einbetten',  en: 'Embed' },
  },
};

global.fetch = async () => ({
  ok: true,
  json: async () => MOCK_TRANSLATIONS,
});

// ─── Imports ──────────────────────────────────────────────────────────────
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let I18n;
before(async () => {
  const m = await import('../js/shared/i18n.js');
  I18n = m.I18n;
});

// ─── Tests ────────────────────────────────────────────────────────────────

test('getSupportedLanguages: alle Sprachen der Seite', () => {
  const i18n = new I18n();
  const langs = i18n.getSupportedLanguages();
  assert.equal(langs.length, 8);   // bewusst fest: eine neue Sprache fällt hier auf
  assert.ok(langs.includes('de'));
  assert.ok(langs.includes('en'));
  assert.ok(langs.includes('uk'));
});

test('getLanguage: Default ist "en" vor load()', () => {
  const i18n = new I18n();
  assert.equal(i18n.getLanguage(), 'en');
});

test('setLanguage / getLanguage: setzt unterstützte Sprache', () => {
  const i18n = new I18n();
  i18n.setLanguage('fr');
  assert.equal(i18n.getLanguage(), 'fr');
});

test('setLanguage: ignoriert unbekannte Sprachen', () => {
  const i18n = new I18n();
  i18n.setLanguage('xx');
  assert.equal(i18n.getLanguage(), 'en'); // bleibt beim Default
});

test('t(): gibt Schlüssel als Fallback zurück wenn keine Übersetzungen geladen', () => {
  const i18n = new I18n();
  // Keine load() → translations ist {}
  assert.equal(i18n.t('filter.style'), 'filter.style');
});

test('t(): gibt korrekte Übersetzung zurück nach load()', async () => {
  const i18n = new I18n();
  await i18n.load();
  await i18n.setLanguage('de');
  assert.equal(i18n.t('filter.style'), 'Stil');
});

test('t(): Sprachfallback Englisch', async () => {
  const i18n = new I18n();
  await i18n.load();
  await i18n.setLanguage('en');
  assert.equal(i18n.t('filter.country'), 'Country');
});

test('t(): nested path (searchPlaceholder)', async () => {
  const i18n = new I18n();
  await i18n.load();
  await i18n.setLanguage('de');
  assert.equal(i18n.t('searchPlaceholder'), 'Suchen...');
});

test('load(): erkennt Browser-Sprache "de"', async () => {
  Object.defineProperty(global, 'navigator', {
    value: { language: 'de-DE', languages: ['de-DE'] },
    writable: true,
  });
  const i18n = new I18n();
  await i18n.load();
  assert.equal(i18n.getLanguage(), 'de');
});

test('load(): Fallback auf "en" bei unbekannter Browser-Sprache', async () => {
  Object.defineProperty(global, 'navigator', {
    value: { language: 'zh-CN', languages: ['zh-CN'] },
    writable: true,
  });
  const i18n = new I18n();
  await i18n.load();
  assert.equal(i18n.getLanguage(), 'en');
  // Browser-Sprache zurücksetzen
  Object.defineProperty(global, 'navigator', {
    value: { language: 'de-DE', languages: ['de-DE'] },
    writable: true,
  });
});

test('load(): gespeicherte Sprache aus localStorage hat Priorität', async () => {
  global.localStorage = { getItem: (key) => key === 'preferred_language' ? 'fr' : null, setItem: noop };
  const i18n = new I18n();
  await i18n.load();
  assert.equal(i18n.getLanguage(), 'fr');
  // Zurücksetzen
  global.localStorage = { getItem: () => null, setItem: noop };
});

test('t(): gibt Pfad zurück wenn Sprach-Key nicht existiert', async () => {
  const i18n = new I18n();
  await i18n.load();
  i18n.setLanguage('de');
  assert.equal(i18n.t('nonexistent.key'), 'nonexistent.key');
});

// ─── resolveLanguage() ────────────────────────────────────────────────────

test('resolveLanguage: gespeicherte Sprache hat Vorrang vor dem Browser', async () => {
  const { resolveLanguage } = await import('../js/shared/i18n.js');
  assert.equal(resolveLanguage('fr', ['de-DE']), 'fr');
});

test('resolveLanguage: ungültige gespeicherte Sprache wird ignoriert', async () => {
  const { resolveLanguage } = await import('../js/shared/i18n.js');
  assert.equal(resolveLanguage('xx', ['nl-NL']), 'nl');
});

test('resolveLanguage: Zweitsprache der Browser-Liste wird berücksichtigt', async () => {
  const { resolveLanguage } = await import('../js/shared/i18n.js');
  assert.equal(resolveLanguage(null, ['pt-BR', 'de']), 'de');
});

test('resolveLanguage: nichts unterstützt → en', async () => {
  const { resolveLanguage } = await import('../js/shared/i18n.js');
  assert.equal(resolveLanguage(null, ['pt-BR', 'ja']), 'en');
  assert.equal(resolveLanguage(null, []), 'en');
});


// ─── Sprachdateien (data/lang.<L>.json): nur die gewählte Sprache laden, andere beim Wechsel nachladen ──────────
test('load(): lädt nur die Sprachdatei der gewählten Sprache; setLanguage lädt andere nach und mischt in dasselbe Objekt', async () => {
  const urls = [];
  const files = {
    './data/lang.de.json': { filter: { style: { de: 'Stil' } } },
    './data/lang.fr.json': { filter: { style: { fr: 'Style' } } },
  };
  const realFetch = global.fetch;
  global.fetch = async (u) => { urls.push(u); return { ok: true, json: async () => files[u] }; };
  Object.defineProperty(global, 'navigator', { value: { language: 'de-DE', languages: ['de-DE'] }, writable: true });
  global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
  const i18n = new I18n();
  await i18n.load();
  assert.deepEqual(urls, ['./data/lang.de.json'], 'beim Start nur die eigene Sprache');
  const ref = i18n.translations;
  assert.equal(i18n.t('filter.style'), 'Stil');
  await i18n.setLanguage('fr');
  assert.deepEqual(urls, ['./data/lang.de.json', './data/lang.fr.json']);
  assert.equal(i18n.t('filter.style'), 'Style');
  assert.equal(i18n.translations, ref, 'i18n.translations bleibt dieselbe Referenz');
  assert.equal(ref.filter.style.de, 'Stil', 'bereits geladene Sprache bleibt erhalten');
  await i18n.setLanguage('de');
  assert.equal(urls.length, 2, 'geladene Sprache wird nicht erneut geholt');
  global.fetch = realFetch;
});

test('load(): fehlt die Sprachdatei (404), Rückfall auf die vollständige lang.json', async () => {
  const urls = [];
  const realFetch = global.fetch;
  global.fetch = async (u) => { urls.push(u); return u === './lang.json' ? { ok: true, json: async () => MOCK_TRANSLATIONS } : { ok: false, status: 404 }; };
  global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
  Object.defineProperty(global, 'navigator', { value: { language: 'de-DE', languages: ['de-DE'] }, writable: true });
  const i18n = new I18n();
  await i18n.load();
  assert.deepEqual(urls, ['./data/lang.de.json', './lang.json']);
  assert.equal(i18n.t('filter.style'), 'Stil');
  await i18n.setLanguage('en');
  assert.equal(urls.length, 2, 'nach dem Rückfall sind alle Sprachen da');
  assert.equal(i18n.t('filter.style'), 'Style');
  global.fetch = realFetch;
});

test('load(fullUrl): vollständige Datei wie früher (Embed)', async () => {
  const urls = [];
  const realFetch = global.fetch;
  global.fetch = async (u) => { urls.push(u); return { ok: true, json: async () => MOCK_TRANSLATIONS }; };
  const i18n = new I18n();
  await i18n.load('./lang.json');
  assert.deepEqual(urls, ['./lang.json']);
  i18n.setLanguage('en');
  assert.equal(i18n.getLanguage(), 'en', 'Umschalten ohne Nachladen, synchron');
  global.fetch = realFetch;
});

// ─── get() und Bundles ────────────────────────────────────────────────────
test('get(): strukturierter Wert der Sprache (Objekt/Liste), undefined wenn nicht geladen; t() bleibt für Texte', async () => {
  const files = {
    './data/lang.de.json': { filter: { style: { de: 'Stil' } }, greeting: { de: { bell: { one: 'Heute 1 Meldung' } } } },
    './data/lang.fr.json': { filter: { style: { fr: 'Style' } } },
    './data/lang.de.overlay.json': { about: { de: { feat: ['a', 'b'] } } },
    './data/lang.fr.overlay.json': { about: { fr: { feat: ['c'] } } },
  };
  const realFetch = global.fetch;
  const urls = [];
  global.fetch = async (u) => { urls.push(u); return files[u] ? { ok: true, json: async () => files[u] } : { ok: false, status: 404 }; };
  Object.defineProperty(global, 'navigator', { value: { language: 'de-DE', languages: ['de-DE'] }, writable: true });
  global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
  const i18n = new I18n();
  await i18n.load();
  assert.deepEqual(i18n.get('greeting').bell, { one: 'Heute 1 Meldung' });
  assert.equal(i18n.get('about'), undefined, 'Bundle noch nicht geladen');
  assert.equal(i18n.get('filter.style.nope'), undefined);
  await i18n.loadBundle('overlay');
  assert.deepEqual(i18n.get('about').feat, ['a', 'b']);
  assert.equal(i18n.get('about', 'fr'), undefined, 'andere Sprache noch nicht geladen');
  assert.deepEqual(urls, ['./data/lang.de.json', './data/lang.de.overlay.json']);
  await i18n.setLanguage('fr');   // Kern UND das schon angeforderte Bundle der neuen Sprache
  assert.deepEqual(urls.slice(2), ['./data/lang.fr.json', './data/lang.fr.overlay.json']);
  assert.deepEqual(i18n.get('about').feat, ['c']);
  assert.equal(i18n.t('filter.style'), 'Style');
  await i18n.loadBundle('overlay');
  assert.equal(urls.length, 4, 'geladenes Bundle wird nicht erneut geholt');
  global.fetch = realFetch;
});

test('loadBundle(): fehlt die Bundle-Datei, Rückfall auf die vollständige lang.json', async () => {
  const realFetch = global.fetch;
  const urls = [];
  global.fetch = async (u) => {
    urls.push(u);
    if (u === './data/lang.de.json') return { ok: true, json: async () => ({ filter: { style: { de: 'Stil' } } }) };
    if (u === './lang.json') return { ok: true, json: async () => ({ filter: { style: { de: 'Stil', en: 'Style' } }, about: { de: { lead: 'x' }, en: { lead: 'y' } } }) };
    return { ok: false, status: 404 };
  };
  Object.defineProperty(global, 'navigator', { value: { language: 'de-DE', languages: ['de-DE'] }, writable: true });
  global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
  const i18n = new I18n();
  await i18n.load();
  await i18n.loadBundle('overlay');
  assert.equal(i18n.get('about').lead, 'x');
  assert.equal(i18n.get('about', 'en').lead, 'y', 'nach dem Rückfall sind alle Sprachen da');
  global.fetch = realFetch;
});

test('spacesWord: Einzahl bei genau einem, Ukrainisch mit drei Formen', () => {
  const i18n = new I18n();
  i18n.translations = JSON.parse(readFileSync(new URL('../lang.json', import.meta.url), 'utf8'));
  const words = (lang, counts) => { i18n.currentLang = lang; return counts.map(n => i18n.spacesWord(n)); };
  assert.deepEqual(words('de', [0, 1, 2]), ['Makerspaces', 'Makerspace', 'Makerspaces']);
  assert.deepEqual(words('en', [1, 236]), ['makerspace', 'makerspaces']);
  assert.deepEqual(words('uk', [1, 3, 5, 21]), ['мейкерспейс', 'мейкерспейси', 'мейкерспейсів', 'мейкерспейс']);
});
