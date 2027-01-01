// tests/browser/_site.js — Browser, kleiner Webserver (wie .htaccess) und feste Testdaten für die Browser-Tests und tools/visual-diff.js.
// SITE_DIR=<Ordner>: statt des Repos eine fertig gebaute Website prüfen (deploy.yml prüft genau das, was online geht).
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

export const REPO = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

export const DESKTOP = { viewport: { width: 1280, height: 800 } };
export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
export const TABLET = { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true };
/** Maus und zugleich Berührungsereignisse: bekommt das Fenster „In der Nähe“ (Playwrights `hasTouch` machte daraus ein Tablet) */
export const TOUCH_LAPTOP = { ...DESKTOP, touchEvents: true };
/** Mittwoch, 16:00 in Berlin: „heute“, Begrüßung und Wochentage sind damit fest */
export const NOON = new Date('2026-12-02T15:00:00Z');

/** Chrome der Maschine (GitHub-Runner) oder das mitgelieferte Chromium der Entwicklungsumgebung */
export function launch() {
  const local = '/opt/pw-browsers/chromium';
  return chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : existsSync(local) ? { executablePath: local } : { channel: 'chrome' });
}

/** Türstatus für die Tests: jeder 5. Endpunkt offen, jeder 5. unbekannt, der Rest geschlossen */
function fakeStatus(dir) {
  const spaces = {};
  Object.values(JSON.parse(readFileSync(path.join(dir, 'loc-enrichment.json'), 'utf8'))).map(e => e.spaceapi?.endpoint).filter(Boolean)
    .forEach((url, i) => { spaces[url] = { status: i % 5 === 0 ? true : i % 5 === 1 ? null : false }; });
  return JSON.stringify({ spaces });
}

/** Aktive Spaces aus den Kartendaten — die Tests suchen sich ihre Beispiele selbst, damit eine Datenänderung nie einen Test bricht */
export const spaces = (dir = process.env.SITE_DIR || REPO) => JSON.parse(readFileSync(path.join(dir, 'data/spaces-all.json'), 'utf8')).filter(s => !s.disabled);

/** @returns {Promise<{ url: string, close: () => void }>} */
export function serve(dir = process.env.SITE_DIR || REPO) {
  const status = fakeStatus(dir);
  const server = createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const send = (code, type, body) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-cache' }); res.end(body); };
    if (u === '/status.json') return send(200, TYPES['.json'], status);
    const file = f => { const p = path.join(dir, f); return p.startsWith(path.resolve(dir)) && existsSync(p) && statSync(p).isFile() ? p : null; };
    // wie .htaccess: Unbekanntes → 404.html
    const hit = file(u.endsWith('/') ? `${u}index.html` : u);
    if (hit) return send(200, TYPES[path.extname(hit)] || 'application/octet-stream', readFileSync(hit));
    send(404, TYPES['.html'], readFileSync(path.join(dir, '404.html')));
  });
  return new Promise(done => server.listen(0, '127.0.0.1', () => done({
    url: `http://localhost:${server.address().port}`,
    close: () => { server.closeAllConnections(); server.close(); },
  })));
}

/**
 * Neue Seite in eigenem Browser-Profil; fremde Adressen (Kacheln, Geocoding) sind gesperrt. `page.problems` sammelt Skriptfehler und fehlende Dateien.
 * @param {import('playwright-core').Browser} browser
 * @param {string} base
 */
export async function openPage(browser, base, device = DESKTOP, { hash = '', storage = {}, serviceWorkers = 'block', safeTop = 0, ...opts } = {}) {
  const { touchEvents, ...screen } = device;
  const ctx = await browser.newContext({ ...screen, locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers, ...opts });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, storage);
  if (touchEvents) await ctx.addInitScript(() => { window.ontouchstart = null; });
  await ctx.route(u => u.origin !== new URL(base).origin, r => r.abort());
  // Gesperrter Service Worker: register() liefert sonst `undefined`, das gibt es in echten Browsern nicht
  if (serviceWorkers === 'block') await ctx.addInitScript(() => { navigator.serviceWorker.register = () => new Promise(() => {}); });
  ctx.setDefaultTimeout(8000);
  const page = await ctx.newPage();
  const problems = page.problems = [];
  page.on('pageerror', e => problems.push(`Skriptfehler: ${e.message}`));
  page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(base)) problems.push(`${r.status()} ${r.url()}`); });
  if (serviceWorkers === 'block') await page.clock.setSystemTime(NOON);
  // Statusleiste/Dynamic Island: Chromium meldet env(safe-area-inset-top) = 0 → über das Entwicklerprotokoll vorgeben
  if (safeTop) await (await ctx.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: safeTop } });
  await page.goto(`${base}/${hash}`);
  return page;
}

/** Wartet, bis die Karte bedienbar ist: Liste da, Status verarbeitet, nachgeladene Module fertig */
export async function ready(page) {
  await page.waitForFunction(() => window.app?.nearbyHeader && window.app.locations?.some(l => l.isOpen === true) && document.querySelector('#suggestions-dropdown .listing-item, #search-counter.visible'), null, { timeout: 20000 });
  await wholeList(page);
  return page;
}

/** Lange Listen entstehen in Portionen: wer zählt oder liest, lässt sie vorher fertig bauen */
export const wholeList = page => page.evaluate(() => { document.getElementById('suggestions-dropdown')?.dispatchEvent(new Event('completelist')); });

/** Zoomstufe, sobald der Start-Zoom fertig ist (dreimal gleich) */
export async function settledZoom(page) {
  for (let last = NaN, same = 0; ;) {
    const now = await page.evaluate(() => window.app.map.getZoom());
    same = now === last ? same + 1 : 0;
    if (same === 3) return now;
    last = now;
    await page.waitForTimeout(250);
  }
}
