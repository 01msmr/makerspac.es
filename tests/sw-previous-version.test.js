// tests/sw-previous-version.test.js — nach einem Update läuft beim ersten Aufruf noch die alte Seite: ihre Dateien kommen aus dem App-Cache der Vorversion (sw.js, ADR-016)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

/** sw.js mit nachgebautem Cache-Speicher laden; `stores`: Cache-Name → { Adresse: Inhalt } */
function load(stores, fetchImpl) {
  const on = {}, all = new Map(Object.entries(stores).map(([k, v]) => [k, new Map(Object.entries(v))]));
  const open = name => all.get(name) ?? all.set(name, new Map()).get(name);
  const ctx = {
    self: { addEventListener: (t, f) => { on[t] = f; }, location: { origin: 'https://x' } },
    caches: {
      keys: async () => [...all.keys()],
      delete: async k => all.delete(k),
      open: async name => ({ match: async r => open(name).get(r), put: (r, v) => open(name).set(r, v) }),
      match: async r => [...all.values()].map(c => c.get(r)).find(Boolean),
    },
    Response: { error: () => 'Netzfehler' }, fetch: fetchImpl, URL, Promise,
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8') + '\nthis.api = { cacheFirst, CACHE_STATIC, CACHE_DATA, CACHE_TILES };', ctx);
  return { ...ctx.api, all, activate: async () => { let p; on.activate({ waitUntil: x => { p = x; } }); await p; } };
}
const { CACHE_STATIC, CACHE_DATA, CACHE_TILES } = load({});

test('activate: genau eine Vorversion der App bleibt (Zahlen-, nicht Textvergleich), alte Daten nicht', async () => {
  const sw = load({ 'ms-static-v9': {}, 'ms-static-v99': {}, 'ms-static-v100': {}, 'ms-data-v100': {}, [CACHE_STATIC]: {}, [CACHE_DATA]: {}, [CACHE_TILES]: {} });
  await sw.activate();
  assert.deepEqual([...sw.all.keys()].sort(), [CACHE_DATA, CACHE_STATIC, CACHE_TILES, 'ms-static-v100'].sort());
});

test('cacheFirst: aktuelle Version → Netz → Vorversion', async () => {
  const net = { ok: true, clone: () => 'kopie' }, gone = { ok: false, status: 404 };
  const stores = { 'ms-static-v1': { a: 'alt', b: 'alt' }, [CACHE_STATIC]: { a: 'neu' } };
  assert.equal(await load(stores, async () => net).cacheFirst('a', CACHE_STATIC), 'neu');
  assert.equal(await load(stores, async () => net).cacheFirst('b', CACHE_STATIC), net, 'der Server hat die Datei noch: nie eine veraltete Kopie');
  assert.equal(await load(stores, async () => gone).cacheFirst('b', CACHE_STATIC), 'alt');
  assert.equal(await load(stores, async () => { throw new Error('offline'); }).cacheFirst('b', CACHE_STATIC), 'alt');
  assert.equal(await load(stores, async () => gone).cacheFirst('c', CACHE_STATIC), gone);
  assert.equal(await load(stores, async () => { throw new Error('offline'); }).cacheFirst('c', CACHE_STATIC), 'Netzfehler');
});
