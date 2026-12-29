// tests/popup-edit.test.js — Stift „Eintrag bearbeiten“ im Popup + Hover-Karenz (Quell-Wächter)
// Läuft mit: node --test tests/popup-edit.test.js
import { appContext } from '../js/shared/app-context.js';
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { componentsCss } from './_css.js';
import { SUPPORTED_LANGS } from '../js/shared/i18n.js';

const noop = () => {};
global.location = { hash: '', hostname: 'localhost', search: '' };
appContext.i18n = { t: k => `[${k}]` };
global.window = {
  innerWidth: 1024, location: global.location,
  matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
  addEventListener: noop, removeEventListener: noop,
};
global.document = {
  documentElement: { style: { setProperty: noop }, classList: { contains: () => false } },
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  addEventListener: noop, removeEventListener: noop, dispatchEvent: noop,
  body: { appendChild: noop, classList: { contains: () => false } },
};
global.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
Object.defineProperty(global, 'navigator', { value: { languages: ['de-DE'], language: 'de-DE' }, writable: true });

let buildPopupHTML;
before(async () => { ({ buildPopupHTML } = await import('../js/map/popup-builder.js')); });

const base = { ID: 7, name: 'X', link: { url: 'https://x.y', text: 'x.y' }, loc: { street: {}, country: 'Germany' }, style: 'for all' };
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('1: ohne editable (Embed) kein Stift', () => {
  assert.ok(!buildPopupHTML(base).includes('popup-edit'));
});

test('2: editable: Stift in der Titelzeile, direkt hinter dem Namen-Link und vor dem Lesezeichen', () => {
  const bm = { createBookmarkIcon: () => '<i class="popup-bookmark"></i>' };
  const html = buildPopupHTML(base, { editable: true, bookmarkManager: bm });
  assert.match(html, /<\/a>\s*<button[^>]*class="popup-edit"[^>]*data-id="7"/);
  assert.ok(html.indexOf('id="titleurl"') < html.indexOf('popup-edit'));
  assert.ok(html.indexOf('popup-edit') < html.indexOf('popup-bookmark'));
  assert.ok(html.indexOf('popup-edit') < html.indexOf('popup-street-line'));
});

test('3: editable mit Weekly: Stift steht in der Titelzeile (vor der Weekly-Zelle), keine eigene Meta-Zeile mehr', () => {
  const html = buildPopupHTML({ ...base, weekly: { weekday: 2, time: 1700 } }, { editable: true });
  assert.ok(html.indexOf('popup-edit') < html.indexOf('popup-weekly'));
  assert.ok(!html.includes('popup-meta-row'));
});

test('3d: Navigations-Symbol vor der Adresse: data-service ab Aufbau (OSM-Standard, gewählte Karten-App), Standard-Glyph ist das Karten-Symbol', () => {
  const html = (svc) => { appContext.consent = svc === undefined ? undefined : { get: () => svc }; return buildPopupHTML(base, {}); };
  assert.match(html(undefined), /class="popup-visit-row popup-street-line navigation-icon" data-service="osm"/);
  assert.match(html('google'), /navigation-icon" data-service="google"/);
  assert.match(html('apple'), /navigation-icon" data-service="apple"/);
  assert.match(html('evil"><x'), /navigation-icon" data-service="osm"/);   // nur bekannte Werte
  appContext.consent = null;
  const css = componentsCss();
  assert.match(css, /\.navigation-icon i::before \{\s*content: "\\f279";/);   // Standard = Karte (OSM), im Font-Subset vorhanden
  assert.ok(!/content:\s*"\\f5eb"/.test(css), '\\f5eb fehlt im Font-Subset (zeigte ein leeres Kästchen mit X) — nicht als content verwenden');
  assert.match(read('libs/fontawesome/css/subset.min.css'), /\.fa-map\{--fa:"\\f279"\}/);
});

test('4: Tooltip-Text in allen Sprachen vorhanden', () => {
  const t = JSON.parse(read('lang.json')).tooltips.editSpace;
  for (const l of SUPPORTED_LANGS) assert.match(t[l] ?? '', /\{id\}/, `fehlt oder ohne Nummer: ${l}`);
});

test('Popup: Name, darunter alle Werkstätten mit Symbol und Name; Termin und Adresse sind zwei eigene Links; keine zweite Ebene', () => {
  const html = buildPopupHTML(/** @type {any} */ ({ ID: 1, name: 'X', loc: { country: 'germany', city: 'Halle', street: { name: 'Weg', number: '1' } },
    workshops: ['laser', 'wood', '3d'], weekly: { weekday: 2, time: 1700 }, events: 'https://example.org/kalender' }));
  const at = part => { const i = html.indexOf(part); assert.ok(i >= 0, part); return i; };
  assert.ok(at('id="titleurl"') < at('class="popup-workshops"') && at('class="popup-workshops"') < at('popup-weekly') && at('popup-weekly') < at('popup-street-line'));
  assert.equal(html.match(/<li><i class="fas [^"]+"><\/i>[^<]+<\/li>/g).length, 3);
  assert.doesNotMatch(html.match(/<ul class="popup-workshops"[^>]*>/)[0], /tooltip|aria-label/);
  assert.match(html, /<a href="https:\/\/example\.org\/kalender"[^>]*class="popup-visit-row popup-weekly"[\s\S]*?<\/a>\s*<a href="#" class="popup-visit-row popup-street-line navigation-icon"/);
  assert.doesNotMatch(buildPopupHTML(/** @type {any} */ ({ ID: 2, name: 'Y', loc: { country: 'germany' } })), /popup-workshops|popup-weekly/);
});

test('Hinweis eines Spaces: nur am Veranstaltungskalender, nur bei unbekanntem Status, immer als reiner Text', () => {
  const space = { ...base, events: 'https://example.org/e', spaceapi: { endpoint: 'https://x' }, statusMessage: 'a"><u id="probe">' };
  const html = buildPopupHTML(/** @type {any} */ ({ ...space, isOpen: null }));
  assert.match(html, /aria-label="a&quot;&gt;&lt;u id=&quot;probe&quot;&gt;" role="tooltip"/);
  assert.ok(!html.includes('<u id='));
  assert.ok(!buildPopupHTML(/** @type {any} */ ({ ...space, isOpen: false })).includes('probe'));
  assert.ok(!buildPopupHTML(/** @type {any} */ ({ ...space, isOpen: null, events: undefined })).includes('probe'));
});
