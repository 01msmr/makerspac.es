// tests/push-client.test.js — Web-Push im Client (push-notify.js, sw.js, Einstellungen, Übersetzungen, Icon-Subset, Versand-Workflow)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overlayHtml, tabs } from './_overlay.js';
import { readFileSync } from 'node:fs';
import { pushState, urlBase64ToUint8Array, PUSH_PUBLIC_KEY, PUSH_ENDPOINT } from '../js/settings/push-notify.js';
import { componentsCss } from './_css.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('VAPID-Schlüssel: öffentlicher Schlüssel = 65-Byte-Punkt (0x04 …), base64url ohne Auffüllung', () => {
  const k = urlBase64ToUint8Array(PUSH_PUBLIC_KEY);
  assert.equal(k.length, 65);
  assert.equal(k[0], 4);
  assert.match(PUSH_PUBLIC_KEY, /^[A-Za-z0-9_-]+$/);
  assert.equal(PUSH_ENDPOINT, '/push/subscribe.php');
});

test('push-notify.js: keine Abhängigkeit zu App-Modulen (Leaf), im SW-Precache, Settings lädt es lazy per import()', () => {
  assert.ok(!/^\s*import\s/m.test(read('js/settings/push-notify.js')), 'push-notify.js darf nichts importieren (wird auch vom Versand-Skript geladen)');
  assert.match(read('sw.js'), /'\/js\/settings\/push-notify\.js'/);
  assert.match(read('js/settings/data-store.js'), /import\('\.\/push-notify\.js'\)/);
  assert.match(read('js/settings/settings-menu.js'), /import\('\.\/push-notify\.js'\)/);
  assert.ok(!/^\s*import\s[^\n]*push-notify/m.test(read('js/settings/data-store.js')) && !/^\s*import\s[^\n]*push-notify/m.test(read('js/map.js')), 'nicht statisch importieren (nicht im Ladepfad der Karte)');
});

test('pushState: ohne Schnittstelle am Handy „erst installieren“, in der installierten App oder am Desktop „geht nicht“; mit Schnittstelle „aus“', async () => {
  const keep = ['window', 'navigator', 'Notification', 'localStorage', 'matchMedia'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  const state = ({ push, touch, installed }) => {
    set('navigator', { serviceWorker: { getRegistration: async () => undefined } });
    set('Notification', { permission: 'default' });
    set('localStorage', { getItem: () => null });
    set('matchMedia', () => ({ matches: !!installed }));
    set('window', { ...(push && { PushManager: class {}, Notification: class {} }) });
    return pushState(touch);
  };
  try {
    assert.equal(await state({ touch: true }), 'needs-install');
    assert.equal(await state({ touch: true, installed: true }), 'unsupported');
    assert.equal(await state({}), 'unsupported');
    assert.equal(await state({ push: true, touch: true }), 'off');
    assert.equal(await state({ push: true, touch: true, installed: true }), 'off');
  } finally { for (const [k, d] of keep) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; } }
});

test('sw.js: push zeigt die Meldung (tag je Space), notificationclick öffnet nur eigene Adressen und fokussiert vorhandene Tabs', () => {
  const sw = read('sw.js');
  assert.match(sw, /addEventListener\('push'/);
  assert.match(sw, /showNotification\(/);
  assert.match(sw, /tag: d\.tag/);
  assert.match(sw, /addEventListener\('notificationclick'/);
  assert.match(sw, /target\.origin === self\.location\.origin/);
  assert.match(sw, /openWindow\(url\)/);
});

test('Übersetzungen: alle Schlüssel in allen 7 Sprachen', () => {
  const s = JSON.parse(read('lang.json')).settings;
  for (const k of ['notifications', 'notificationsOn', 'notificationsOff', 'notificationsInstall', 'notificationsDenied', 'notificationsError']) {
    for (const l of ['de', 'en', 'fr', 'it', 'nl', 'da', 'uk']) assert.ok(s[k]?.[l], `settings.${k}.${l}`);
  }
});

test('Einstellungen: Zeile „Meldungen“ liegt vor „Gespeicherte Einstellungen“ und ist versteckt, bis der Browser Push kann', async () => {
  const { menuHtml } = await import('../js/settings/settings-view.js');
  const html = menuHtml(k => k);
  assert.deepEqual([...html.matchAll(/data-label="(\w+)"/g)].map(m => m[1]).slice(0, 12),
    ['title', 'legend', 'legendOpen', 'legendClosed', 'legendUnknown', 'legendNone', 'language', 'colorScheme', 'clustering', 'mapService', 'notifications', 'savedSettings']);
  assert.match(html, /settings-header-notify is-hidden/);
});

test('privater VAPID-Schlüssel steht nirgends im Repo (nur der öffentliche in push-notify.js)', () => {
  const files = ['js/settings/push-notify.js', 'sw.js', 'js/settings/data-store.js', 'js/settings/settings-menu.js', 'tools/push-keygen.js', 'push/subscribe.php', 'push/send.php'];
  for (const f of files) assert.ok(!/\bd["']?\s*[:=]\s*["'][A-Za-z0-9_-]{43}["']/.test(read(f)), f);
});

test('sw.js: nur GET wird abgefangen — ein POST (push/subscribe.php) wird nie in den Cache geschrieben (Regression: Schalter blieb auf „aus“)', async () => {
  const { default: vm } = await import('node:vm');
  const listeners = {}, puts = [];
  const ctx = {
    self: { addEventListener: (t, f) => { listeners[t] = f; }, location: { origin: 'https://x' } },
    caches: { open: async () => ({ put: (...a) => puts.push(a), match: async () => undefined }), match: async () => undefined },
    fetch: async () => ({ ok: true, clone() { return this; } }), URL, Promise, Request: class {},
  };
  vm.createContext(ctx);
  vm.runInContext(read('sw.js'), ctx);
  const run = (method, url, accept = '*/*') => {
    let handled = false;
    listeners.fetch({ request: { method, url, headers: { get: () => accept } }, respondWith: () => { handled = true; } });
    return handled;
  };
  assert.equal(run('POST', 'https://x/push/subscribe.php'), false, 'POST wird nicht abgefangen');
  assert.equal(run('PUT', 'https://x/anything'), false);
  assert.equal(run('GET', 'https://x/css/main-layout.css'), true, 'GET (statische Assets) bleibt im Cache-Pfad');
  assert.equal(puts.length, 0);
});

test('Overlay: fünf feste Reiter in fester Reihenfolge, add/edit teilen ein Panel (Reiter bestimmt den Modus), kein Umschalter mehr', () => {
  const o = read('js/overlay/embed-overlay.js');
  assert.deepEqual(tabs().map(t => t.id), ['addspace', 'editspace', 'embed', 'about', 'changes']);
  assert.match(o, /const PANEL_OF = \{ editspace: 'addspace' \}/);
  assert.match(o, /setEditMode\(tab === 'editspace'/);
  assert.ok(!/addspace_mode|modeRadios|addspace-mode-toggle/.test(overlayHtml() + componentsCss()), 'Umschalter ist entfernt');
  assert.match(read('js/overlay/overlay-loader.js'), /openOverlayTab\('editspace', \{ editId: id \}\)/);
  for (const t of tabs()) assert.equal(t.aria, t.name, 'jeder Reiter hat ein aria-label (Icon-only auf dem Handy)');
});

test('Overlay-Reiter: bis 899 px nur Icons (aktiver zeigt sein Wort); Icon „new“ = Zeitung, im Subset; Intro-Text für edit in 7 Sprachen', () => {
  const css = componentsCss();
  assert.match(css, /@media \(max-width: 899px\) \{\s*\.tab-label-full \{ display: none; \}[\s\S]*?\.embed-tab\.active \.tab-label-short \{ display: inline; \}/);
  assert.equal(tabs().find(t => t.id === 'changes').icon, 'fa-newspaper');
  assert.match(read('libs/fontawesome/css/subset.min.css'), /\.fa-newspaper\{--fa:"\\f1ea"\}/);
  const intro = JSON.parse(read('lang.json')).addMakerspace.editIntro;
  for (const l of ['de', 'en', 'fr', 'it', 'nl', 'da', 'uk']) assert.ok(intro[l], l);
});
