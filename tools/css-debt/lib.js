// Gemeinsame Helfer der css-debt-Werkzeuge: statischer Server (Playwright route), Kontext mit festen Favoriten/Sprache, Boot bis zur ersten Liste.
// Playwright ist KEINE Projekt-Abhängigkeit — global installiert nutzen: NODE_PATH=$(npm root -g) node tools/css-debt/dump.js …
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export const { chromium } = require('playwright');

export const ROOT = process.cwd();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webp': 'image/webp', '.ico': 'image/x-icon' };
export const FREEZE = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important} .leaflet-container{background:#f8f4f0!important}';
export const FAVORITES = [37, 63, 91, 22, 32, 41];
export const NOON = new Date('2026-12-02T15:00:00Z');   // Mi 16:00 Berlin (Begrüßungskarten)

/** Türstatus: je ein Drittel offen, unbekannt, geschlossen — sonst käme in den Zuständen nur „unbekannt“ vor */
const STATUS = JSON.stringify({ spaces: Object.fromEntries(Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'loc-enrichment.json'), 'utf8')))
  .map((e) => e.spaceapi?.endpoint).filter(Boolean).map((url, i) => [url, { status: [true, null, false][i % 3] }])) });

export async function ctxFor(browser, opts) {
  const ctx = await browser.newContext({ ...opts, deviceScaleFactor: 1 });
  await ctx.addInitScript((f) => { try { localStorage.setItem('preferred_language', 'de'); localStorage.setItem('makerspace_bookmarks', JSON.stringify(f)); localStorage.setItem('greetShown', JSON.stringify({})); } catch (e) {} }, FAVORITES);
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.host !== 'localhost') return r.abort();
    if (u.pathname === '/status.json') return r.fulfill({ contentType: 'application/json', body: STATUS });
    let f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (u.pathname.endsWith('/')) f = path.join(f, 'index.html');
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f), headers: { 'cache-control': 'no-store' } });
  });
  return ctx;
}

export async function boot(p, url = 'index.html?nofocus', ready = () => window.app?.map && document.querySelectorAll('.listing-item').length > 0) {
  await p.clock.setFixedTime(NOON);
  await p.goto(`http://localhost/${url}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(ready, null, { timeout: 40000 });
  await p.waitForTimeout(2500);
  await p.addStyleTag({ content: FREEZE });
  await p.waitForTimeout(300);
}
