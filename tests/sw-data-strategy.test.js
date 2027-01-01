import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Daten-JSON: Cache sofort, dahinter erneuern und Änderungen melden (ADR-020) — sw.js ist kein Modul → vm-Kontext mit Stubs
const res = body => ({ ok: true, body, clone() { return res(body); }, text: async () => body });

function load({ fetchImpl, cached, otherQuery }) {
  const put = [], calls = [], sent = [], listeners = {}, waits = [];
  const client = { id: 'fenster', postMessage: m => sent.push(m.type) };
  const ctx = {
    self: { addEventListener: (type, fn) => { listeners[type] = fn; }, location: { origin: 'https://x' }, clients: { get: async () => client } },
    caches: { open: async () => ({ match: async (_, o) => (o?.ignoreSearch ? otherQuery : cached), put: async (_, r) => put.push(r.body) }) },
    fetch: (...a) => { calls.push(a); return fetchImpl(...a); }, URL, Promise, Response: { error: () => 'Netzfehler' },
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8') + '\nthis.get = cacheThenReport;', ctx);
  const get = () => ctx.get({ request: 'r', clientId: client.id, waitUntil: p => waits.push(p) }, 'c');
  const ask = source => listeners.message({ data: { type: 'data-changed?' }, source });
  return { get, put, calls, sent, ask, client, settled: () => Promise.all(waits) };
}
const net = body => async () => res(body);
const offline = async () => { throw new Error('offline'); };

test('Kopie vorhanden → sofort die Kopie, dahinter erneuert (am HTTP-Cache vorbei) und die Änderung gemeldet', async () => {
  const sw = load({ fetchImpl: net('neu'), cached: res('alt') });
  assert.equal((await sw.get()).body, 'alt');
  await sw.settled();
  assert.deepEqual(sw.put, ['neu']);
  assert.equal(sw.calls[0][1].cache, 'no-cache');
  assert.deepEqual(sw.sent, ['data-changed']);
});

test('Unveränderte Daten und offline → keine Meldung', async () => {
  for (const fetchImpl of [net('alt'), offline]) {
    const sw = load({ fetchImpl, cached: res('alt') });
    assert.equal((await sw.get()).body, 'alt');
    await sw.settled();
    assert.deepEqual(sw.sent, []);
  }
});

test('Nachfrage der Seite: nur das Fenster mit den überholten Daten bekommt die Meldung (nach dem Neuladen also nicht mehr)', async () => {
  const sw = load({ fetchImpl: net('neu'), cached: res('alt') });
  await sw.get(); await sw.settled();
  sw.sent.length = 0;
  sw.ask({ id: 'neu geladen', postMessage: () => assert.fail('falsches Fenster') });
  sw.ask(sw.client);
  assert.deepEqual(sw.sent, ['data-changed']);
});

test('Ohne Kopie (erster Besuch, neue Texte ?v=…): aufs Netz warten; offline hilft die vorige Fassung', async () => {
  assert.equal((await load({ fetchImpl: net('neu'), otherQuery: 'alt' }).get()).body, 'neu');
  assert.equal(await load({ fetchImpl: offline, otherQuery: 'alt' }).get(), 'alt');
  assert.equal(await load({ fetchImpl: offline }).get(), 'Netzfehler');
});

test('sw.js: Daten-URLs laufen über cacheThenReport; .htaccess: Daten-Splits no-cache + X-Accel-Expires (nginx-Stale-Eintrag ersetzen)', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /DATA_URLS\.some[\s\S]{0,200}cacheThenReport\(event, CACHE_DATA\)/);
  const ht = readFileSync(new URL('../.htaccess', import.meta.url), 'utf8');
  assert.match(ht, /spaces-all\|lang\(\\.\[a-z\]\+\)\+\|changes\)\\\.json\$"\>\s*\n\s*Header set Cache-Control "no-cache, must-revalidate"/);
  assert.match(ht, /Header set X-Accel-Expires "1"/);
});

// Navigation (Accept: text/html) auf eine Daten-URL = Aufruf im Browser-Tab → Daten-Weg (mit Meldung), nicht der HTML-Weg
test('Fetch-Handler: Daten-URL als Navigation (Accept text/html) → Daten-Weg, nicht HTML-SWR', async () => {
  let handler;
  const cacheStore = { match: async () => undefined, put() {} };
  const ctx = {
    self: { addEventListener: (type, fn) => { if (type === 'fetch') handler = fn; }, location: { origin: 'https://x' } },
    caches: { open: async name => (name.startsWith('ms-data') ? cacheStore : { match: async () => 'ALT', put() {} }), match: async () => 'ALT' },
    fetch: async () => ({ ok: true, body: 'NEU', clone() { return this; } }), URL, Promise, setTimeout,
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), ctx);
  const respond = async url => {
    let result;
    handler({ request: { method: 'GET', url, headers: { get: () => 'text/html,application/xhtml+xml,*/*' } }, respondWith: p => { result = p; } });
    return result;
  };
  for (const path of ['/data/spaces-all.json', '/data/changes.json', '/data/lang.de.json', '/locations.json', '/loc-enrichment.json']) {
    assert.equal((await respond('https://x' + path)).body, 'NEU', path);
  }
  assert.equal(await respond('https://x/'), 'ALT', 'echte HTML-Seiten bleiben SWR (Cache zuerst)');
});

test('Install: Precache holt die Assets am HTTP-Cache vorbei (cache: reload) — sonst landen nach einem Deploy die alten Dateien im neuen Cache', async () => {
  let onInstall;
  const stored = [], requests = [];
  const ctx = {
    self: { addEventListener: (type, fn) => { if (type === 'install') onInstall = fn; }, skipWaiting: async () => {}, location: { origin: 'https://x' } },
    caches: { open: async () => ({ put: async (url, res) => stored.push(url) }) },
    Request: class { constructor(url, init) { this.url = url; this.cache = init?.cache; } },
    fetch: async req => { requests.push(req); return { ok: !String(req.url).includes('fehlt') }; },
    console: { warn() {} }, URL, Promise, setTimeout,
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), ctx);
  let waited;
  onInstall({ waitUntil: p => { waited = p; } });
  await waited;
  assert.ok(requests.length > 40, 'alle STATIC_ASSETS angefragt');
  assert.ok(requests.every(r => r.cache === 'reload'), 'jede Anfrage mit cache: reload');
  assert.equal(stored.length, requests.length, 'alle erfolgreichen Antworten gespeichert');
  assert.ok(stored.includes('/data/spaces-all.json') && stored.includes('/js/overlay/changes-panel.js') && stored.includes('/css/main-components.css'));
});
