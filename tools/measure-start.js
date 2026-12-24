// tools/measure-start.js — misst den Start auf einem langsamen Handy (4× gedrosselte CPU): npm run perf [-- <Ordner> …], ohne Angabe die Arbeitskopie.
// Ausgabe je Stand: Median aus RUNS Läufen. „blockiert“ = Summe der Aufgaben über 50 ms (wie Lighthouse TBT), „Liste“ = Zeit bis zum ersten Eintrag.
// Mehrere Stände werden abwechselnd gemessen, damit Schwankungen der Maschine alle gleich treffen. Nur Verhältnisse vergleichen, keine absoluten Werte.
import path from 'node:path';
import { DESKTOP, PHONE, REPO, launch, openPage, ready, serve } from '../tests/browser/_site.js';

const RUNS = Number(process.env.RUNS || 5);
const dirs = process.argv.slice(2).length ? process.argv.slice(2) : [REPO];
const device = process.env.DEVICE === 'desktop' ? DESKTOP : PHONE;
const median = l => l.sort((a, b) => a - b)[Math.floor(l.length / 2)];
const browser = await launch();
const sites = await Promise.all(dirs.map(d => serve(path.resolve(d))));
const results = dirs.map(() => []);

async function measure(site) {
  const page = await openPage(browser, site.url, device, { hash: 'gibt-es-nicht.png' });   // Profil + Seite anlegen, ohne die App zu laden
  await page.context().addInitScript(() => {
    window.__long = []; window.__first = 0;
    new PerformanceObserver(l => l.getEntries().forEach(e => window.__long.push(e.duration))).observe({ type: 'longtask', buffered: true });
    new MutationObserver((_, o) => { if (document.querySelector('#suggestions-dropdown .listing-item')) { window.__first = performance.now(); o.disconnect(); } }).observe(document, { childList: true, subtree: true });
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let files = 0; page.on('request', r => { if (r.url().startsWith(site.url)) files++; });
  await page.goto(`${site.url}/`);
  await ready(page);
  await page.waitForTimeout(3000);
  const r = await page.evaluate(() => ({ blocked: window.__long.reduce((n, d) => n + Math.max(0, d - 50), 0), longest: Math.max(0, ...window.__long), first: window.__first }));
  await page.context().close();
  return { ...r, files };
}

for (let i = 0; i < RUNS; i++) for (const [k, site] of sites.entries()) results[k].push(await measure(site));
dirs.forEach((d, k) => {
  const m = key => Math.round(median(results[k].map(r => r[key])));
  console.log(`${d}: blockiert ${m('blocked')} ms · längste Aufgabe ${m('longest')} ms · Liste nach ${m('first')} ms · ${m('files')} Dateien`);
});
await browser.close(); sites.forEach(s => s.close());
