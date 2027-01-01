// tests/sw-tiles.test.js — Kartenserver im Service Worker: Kacheln begrenzt aus dem Cache, Stil/Kachelverzeichnis/Schriften werden erneuert
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function load() {
  const store = new Map(), listeners = {}, fetched = [];
  const cache = {
    match: async r => store.get(r.url), put: async (r, res) => { store.set(r.url, res); },
    keys: async () => [...store.keys()].map(url => ({ url })), delete: async r => store.delete(r.url),
  };
  const ctx = {
    self: { addEventListener: (type, fn) => { listeners[type] = fn; }, location: { origin: 'https://makerspac.es' } },
    caches: { open: async () => cache, match: async () => undefined },
    fetch: async r => { fetched.push(r.url); return { ok: true, clone() { return this; } }; },
    URL, console, Response: { error: () => 'Netzfehler' },
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8') + '\nthis.api = { TILES_MAX };', ctx);
  const get = async url => {
    let answer;
    listeners.fetch({ request: { method: 'GET', url, headers: { get: () => '' } }, respondWith: p => { answer = p; } });
    const response = await answer;
    await new Promise(done => setImmediate(done));
    return response;
  };
  return { get, store, fetched, max: ctx.api.TILES_MAX };
}

const HOST = 'https://tiles.openfreemap.org';

test('Kachelverzeichnis und Schriften werden im Hintergrund erneuert, Kacheln nicht', async () => {
  const sw = load();
  for (const url of [`${HOST}/planet`, `${HOST}/fonts/Noto%20Sans/0-255.pbf`, `${HOST}/planet/1/5/3/2.pbf`]) { await sw.get(url); await sw.get(url); }
  assert.deepEqual(sw.fetched.map(u => u.slice(HOST.length)), ['/planet', '/planet', '/fonts/Noto%20Sans/0-255.pbf', '/fonts/Noto%20Sans/0-255.pbf', '/planet/1/5/3/2.pbf']);
});

test('Kacheln: Obergrenze, die ältesten gehen zuerst, der Rest bleibt', async () => {
  const sw = load();
  await sw.get(`${HOST}/planet`);
  for (let i = 0; i <= sw.max + 100; i++) await sw.get(`${HOST}/planet/1/12/${i}/7.pbf`);
  const tiles = [...sw.store.keys()].filter(u => u.endsWith('.pbf'));
  assert.ok(tiles.length <= sw.max + 50, `${tiles.length} Kacheln`);
  assert.ok(!sw.store.has(`${HOST}/planet/1/12/0/7.pbf`) && sw.store.has(`${HOST}/planet/1/12/${sw.max + 100}/7.pbf`));
  assert.ok(sw.store.has(`${HOST}/planet`), 'das Verzeichnis ist keine Kachel');
});
