// node tools/css-debt/dump.js <out.json> [--cov <cov.json>]   (im Repo-Wurzelverzeichnis; Playwright global, s. lib.js)
// Schreibt die BERECHNETEN Stile (ausgewählte Eigenschaften) aller Elemente (außer Karten-Kacheln/Marker) in festen UI-Zuständen — Desktop/Phone × hell/dunkel × Suche, Pillen,
// Filter-Pane, Popup, Einstellungen, Overlay-Reiter, Nearby + embed.html. Mit --cov zusätzlich die von Chromium gemeldeten GENUTZTEN CSS-Bereiche je Datei (cov.json: {datei: [[von,bis],…]}).
// Zwei Läufe auf demselben Stand müssen identisch sein (Determinismus-Prüfung), erst dann taugt der Vergleich (diff.js).
import fs from 'node:fs';
import { chromium, ctxFor, boot } from './lib.js';
import { analyse, merge } from './cascade.js';

const PROPS = ['display','position','top','right','bottom','left','width','height','min-width','min-height','max-width','max-height','padding-top','padding-right','padding-bottom','padding-left','margin-top','margin-right','margin-bottom','margin-left','border-top-width','border-top-color','border-top-style','border-radius','color','background-color','background-image','background-size','background-position-x','font-size','font-weight','line-height','opacity','box-shadow','outline-style','outline-color','z-index','overflow-y','align-items','justify-content','flex-direction','flex-wrap','gap','transform','animation-name','text-decoration-line','visibility','cursor','scroll-padding-top','grid-template-columns','white-space','text-overflow','text-shadow','letter-spacing','text-transform','filter','backdrop-filter','border-bottom-width','border-left-width','border-right-width'];

async function dump(p) {
  return p.evaluate((PROPS) => {
    const out = {};
    const path = (el) => { const a = []; while (el && el !== document.body) { const i = el.parentNode === document.body ? el.className : [...el.parentNode.children].indexOf(el); a.push(el.tagName + (el.id ? '#' + el.id : '') + ':' + i); el = el.parentNode; } return a.reverse().join('>'); };
    const keepItems = new Set([...document.querySelectorAll('.listing-item')].slice(0, 8));
    for (const el of document.body.querySelectorAll('*')) {
      if (/^(SCRIPT|STYLE|LINK|PATH|SVG|CIRCLE|LINE|DEFS|G|USE)$/i.test(el.tagName)) continue;
      if (el.closest('.leaflet-tile-pane, .leaflet-marker-pane, .leaflet-shadow-pane, .leaflet-overlay-pane, .leaflet-marker-icon, .marker-cluster, .leaflet-control-container, .nearby-cursor-hint')) continue;   // Hinweis am Mauszeiger blendet per Zeitgeber aus/ein
      const li = el.closest('.listing-item'); if (li && !keepItems.has(li)) continue;
      const cs = getComputedStyle(el); const o = {};
      for (const k of PROPS) o[k] = cs.getPropertyValue(k);
      out[path(el)] = o;
    }
    return out;
  }, PROPS);
}

const covArg = process.argv.indexOf('--cov');
const COV = covArg > 0 ? process.argv[covArg + 1] : null;
const casArg = process.argv.indexOf('--cascade');
const CASCADE = casArg > 0 ? process.argv[casArg + 1] : null;   // Kaskaden-Analyse aller !important (cascade.js)
const res = {}, cov = {}, cas = {};
const sleep = (p, ms = 350) => p.waitForTimeout(ms);

async function collectCov(p) {
  if (!COV) return;
  for (const e of await p.coverage.stopCSSCoverage()) { const f = new URL(e.url).pathname.slice(1); (cov[f] ??= []).push(...e.ranges.map((r) => [r.start, r.end])); }
}

const TOUCH = { hasTouch: true, isMobile: true };
// d = Desktop · n = schmales Desktop-Fenster (Mobile-UI mit Maus) · p = Phone · t/l = Tablet hoch/quer
const DEVICES = { d: { viewport: { width: 1280, height: 800 } }, n: { viewport: { width: 900, height: 800 } }, p: { viewport: { width: 390, height: 800 }, ...TOUCH }, t: { viewport: { width: 820, height: 1180 }, ...TOUCH }, l: { viewport: { width: 1180, height: 820 }, ...TOUCH } };

async function indexSession(b, scheme, dev) {
  const opts = DEVICES[dev], touch = !!opts.hasTouch;
  const ctx = await ctxFor(b, { ...opts, colorScheme: scheme });
  const p = await ctx.newPage();
  if (COV) await p.coverage.startCSSCoverage();
  await boot(p);
  const nm = `${dev}-${scheme}`;
  // Begrüßungskarten laufen mit Zeitgebern (Ausblenden): nur im Zustand „start“ erfasst, danach entfernt — sonst nicht deterministisch
  const snap = async (s) => { await sleep(p); if (s !== 'start') await p.evaluate(() => document.querySelectorAll('.greeting-stack').forEach((e) => e.remove())); res[`${nm}-${s}`] = await dump(p); if (CASCADE) merge(cas, await p.evaluate(analyse), `${nm}-${s}`); };
  // Begrüßung abwarten, Hinweis-Toast entfernen: beide kommen per Zeitgeber, die Reihenfolge im Dokument wäre sonst zufällig
  await p.waitForSelector('.greeting-card'); await p.evaluate(() => document.querySelectorAll('.settings-hash-toast').forEach((e) => e.remove()));
  await snap('start');
  if (dev === 'p') { await p.click('#search-open-btn').catch(() => {}); await snap('open'); }
  await p.click('#search-bar', { force: true }).catch(() => {});
  await snap('focus');
  await p.keyboard.type('ber', { delay: 30 }); await sleep(p, 700); await snap('typed');
  await p.evaluate(() => { const c = document.getElementById('autocomplete-container'); if (!c) return; c.innerHTML = ['Berlin|12', 'Bergen|3'].map((t, i) => { const [n, k] = t.split('|'); return `<div class="autocomplete-pill${i === 1 ? ' focused' : ''}" role="option"><span>${n}</span><span class="count-badge">${k}</span></div>`; }).join(''); c.classList.add('is-active'); });
  await snap('pills');
  await p.evaluate(() => { const c = document.getElementById('autocomplete-container'); c.classList.remove('is-active'); c.innerHTML = ''; });
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await snap('arrow');
  await p.keyboard.press('Enter'); await sleep(p, 900); await snap('entered');
  await p.keyboard.type('fab', { delay: 30 }); await p.keyboard.press('Enter'); await sleep(p, 900); await snap('chips');
  await p.click('#filter-toggle-btn', { force: true }).catch(() => {}); await snap('filter');
  await p.click('#filter-toggle-btn', { force: true }).catch(() => {});
  // Länderfilter (Chips, Länderkopf aktiv), „In der Nähe“ (Desktop: Popover, Phone: Liste mit Entfernungen), Popup
  await p.evaluate(() => window.app.routingManager.applyCountryFilter([...window.app.locationById.values()][0].loc.country)); await sleep(p, 1200); await snap('country');
  await p.evaluate(() => window.app.routingManager.clearAllPillsAndFilters()); await sleep(p, 900);
  if (touch) {
    await p.evaluate(() => { window.app.map.setView([52.5, 13.4], 9, { animate: false }); window.app.map.fire('contextmenu', { latlng: window.app.map.getCenter(), originalEvent: { clientX: 200, clientY: 300 } }); });
    await sleep(p, 2600); await snap('nearby');
    await p.evaluate(() => document.querySelector('#suggestions-dropdown .listing-item')?.classList.add('active')); await snap('nearby-aktiv');
    await p.evaluate(() => window.app.nearbyHeader?.hide()); await sleep(p, 600);
    await p.evaluate(() => { const l = [...window.app.locationById.values()].find((x) => /Amplonius/.test(x.name)); window.__id = l.ID; window.app.map.setView([l.loc.lat, l.loc.long], 12, { animate: false }); }); await sleep(p, 900);
    await p.evaluate(() => window.app.markerById.get(window.__id).openPopup()); await sleep(p, 1200); await snap('popup');
    await p.evaluate(() => window.app.map.closePopup());
  }
  if (!touch) {
    // Popup (unten und gespiegelt oben), Einstellungen, Sync-Dialog, Overlay-Reiter, Nearby
    for (const [nmx, py] of [['popup', 520], ['popup-oben', 90]]) {
      await p.evaluate(() => { window.app.map.closePopup(); const l = [...window.app.locationById.values()].find((x) => /Amplonius/.test(x.name)); window.__id = l.ID; window.app.map.setView([l.loc.lat, l.loc.long], 12, { animate: false }); });
      await sleep(p, 500);
      await p.evaluate((py) => { const m = window.app.markerById.get(window.__id); const pt = window.app.map.latLngToContainerPoint(m.getLatLng()); window.app.map.panBy([pt.x - 400, pt.y - py], { animate: false }); }, py);
      await sleep(p, 400);
      await p.evaluate(() => window.app.markerById.get(window.__id).openPopup()); await sleep(p, 500); await snap(nmx);
    }
    await p.evaluate(() => window.app.map.closePopup());
    await p.click('.settings-gear-button-solo:not(.desktop-rezoom-btn)').catch(() => {}); await sleep(p, 900); await snap('settings');
    await p.dispatchEvent('.settings-popover [data-action="qr-settings"]', 'click'); await p.waitForSelector('.sync-dialog-overlay'); await sleep(p, 900); await snap('sync');
    await p.evaluate(() => document.querySelector('.sync-dialog-overlay')?.remove()); await p.keyboard.press('Escape');
    for (const tab of ['addspace', 'embed', 'about', 'changes']) {
      await p.evaluate(async (tab) => { const m = await import('/js/overlay/overlay-loader.js'); await m.openOverlayTab(tab); }, tab); await sleep(p, 900); await snap(`overlay-${tab}`);
      await p.keyboard.press('Escape'); await p.evaluate(() => document.querySelector('.embed-close-btn')?.click()); await sleep(p);
    }
    await p.mouse.click(300, 400, { button: 'right' }); await sleep(p, 1500); await snap('nearby');
  } else {
    await p.click('.settings-gear-button-solo').catch(() => {}); await sleep(p, 900); await snap('settings');
  }
  await collectCov(p);
  await ctx.close();
}

async function embedSession(b, scheme, [w, h]) {
  const ctx = await ctxFor(b, { viewport: { width: w, height: h }, colorScheme: scheme });
  const p = await ctx.newPage();
  if (COV) await p.coverage.startCSSCoverage();
  await p.goto('http://localhost/embed.html?id=12&friends=48,55&minimap&noscroll=1', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => document.querySelectorAll('.embed-dropdown .space-item').length > 1, null, { timeout: 40000 });
  await sleep(p, 2500);
  // in der ersten Ebene: bei !important gewinnt die FRÜHERE Ebene — sonst schlägt jedes !important der App diese Regel und täuscht Unterschiede vor
  await p.addStyleTag({ content: '@layer vendor{*{animation:none!important;transition:none!important}.leaflet-container{background:#f8f4f0!important}}' });
  res[`e-${w}-${scheme}`] = await dump(p); if (CASCADE) merge(cas, await p.evaluate(analyse), `e-${w}-${scheme}`);
  // Synthetische Statusvarianten (die Testdaten haben nur „unknown“): je Eintrag Klasse + inline --status-color wie listing-core.js (getStatusColor), Badge „heute“ und Pille „our-space“; danach Hover je Eintrag
  await p.evaluate(() => {
    const list = document.querySelector('.embed-dropdown'); const first = list.querySelector('.space-item');
    const variants = [['space-open', 'var(--space-open)'], ['space-closed', 'var(--space-closed)'], ['space-default', 'var(--space-hover)']];
    const items = [...list.querySelectorAll('.space-item')];
    variants.forEach(([cls, col], i) => {
      let it = items[i + 1]; if (!it) { it = first.cloneNode(true); first.parentNode.appendChild(it); }
      it.classList.remove('space-unknown', 'space-open', 'space-closed', 'space-default', 'active'); it.classList.add(cls); it.style.setProperty('--status-color', col);
    });
    for (const it of list.querySelectorAll('.space-item')) {
      const addr = it.querySelector('.listing-item-address') || it;
      if (!it.querySelector('.listing-meeting-today')) addr.insertAdjacentHTML('beforeend', '<span class="listing-meeting-today"><i class="fas fa-calendar"></i> 16:00</span>');
      if (!it.querySelector('.our-space-pill')) (it.querySelector('.listing-item-content') || it).insertAdjacentHTML('afterbegin', '<span class="our-space-pill">Wir</span>');
    }
  });
  await sleep(p, 300);
  res[`e-${w}-${scheme}-variants`] = await dump(p); if (CASCADE) merge(cas, await p.evaluate(analyse), `e-${w}-${scheme}-variants`);
  const n = await p.locator('.embed-dropdown .space-item').count();
  for (let i = 0; i < n; i++) { await p.locator('.embed-dropdown .space-item').nth(i).hover({ force: true }).catch(() => {}); await sleep(p, 250); res[`e-${w}-${scheme}-hover${i}`] = await dump(p); }
  await collectCov(p);
  await ctx.close();
}

const onlyArg = process.argv.indexOf('--only');
const ONLY = onlyArg > 0 ? process.argv[onlyArg + 1].split(',') : ['d', 'n', 'p', 't', 'l', 'e'];   // z. B. --only p,t (e = embed.html)
const b = await chromium.launch();
const jobs = ['light', 'dark'].flatMap((s) => [
  ...['d', 'n', 'p', 't', 'l'].filter((d) => ONLY.includes(d)).map((d) => () => indexSession(b, s, d)),
  ...(ONLY.includes('e') ? [[640, 640], [390, 700]] : []).map((v) => () => embedSession(b, s, v)),
]);
await Promise.all(Array.from({ length: 5 }, async () => { while (jobs.length) await jobs.shift()(); }));   // höchstens 5 Seiten gleichzeitig: sonst reichen die festen Wartezeiten nicht
await b.close();
fs.writeFileSync(process.argv[2], JSON.stringify(res));
if (COV) fs.writeFileSync(COV, JSON.stringify(cov));
if (CASCADE) fs.writeFileSync(CASCADE, JSON.stringify(cas));
