// node tools/css-debt/dump.js <out.json> [--cov <cov.json>]   (im Repo-Wurzelverzeichnis; Playwright global, s. lib.js)
// Schreibt die BERECHNETEN Stile (ausgewählte Eigenschaften) aller Elemente (außer Karten-Kacheln/Marker) in festen UI-Zuständen — Desktop/Phone × hell/dunkel × Suche, Pillen,
// Filter-Pane, Popup, Einstellungen, Overlay-Reiter, Nearby + embed.html. Mit --cov zusätzlich die von Chromium gemeldeten GENUTZTEN CSS-Bereiche je Datei (cov.json: {datei: [[von,bis],…]}).
// Zwei Läufe auf demselben Stand müssen identisch sein (Determinismus-Prüfung), erst dann taugt der Vergleich (diff.js).
import fs from 'node:fs';
import { chromium, ctxFor, boot } from './lib.js';

const PROPS = ['display','position','top','right','bottom','left','width','height','min-width','min-height','max-width','max-height','padding-top','padding-right','padding-bottom','padding-left','margin-top','margin-right','margin-bottom','margin-left','border-top-width','border-top-color','border-top-style','border-radius','color','background-color','background-image','background-size','background-position-x','font-size','font-weight','line-height','opacity','box-shadow','outline-style','outline-color','z-index','overflow-y','align-items','justify-content','flex-direction','flex-wrap','gap','transform','animation-name','text-decoration-line','visibility','cursor','scroll-padding-top','grid-template-columns','white-space','text-overflow','text-shadow','letter-spacing','text-transform','filter','backdrop-filter','border-bottom-width','border-left-width','border-right-width'];

async function dump(p) {
  return p.evaluate((PROPS) => {
    const out = {};
    const path = (el) => { const a = []; while (el && el !== document.body) { const i = [...el.parentNode.children].indexOf(el); a.push(el.tagName + (el.id ? '#' + el.id : '') + ':' + i); el = el.parentNode; } return a.reverse().join('>'); };
    const keepItems = new Set([...document.querySelectorAll('.listing-item')].slice(0, 8));
    for (const el of document.body.querySelectorAll('*')) {
      if (/^(SCRIPT|STYLE|LINK|PATH|SVG|CIRCLE|LINE|DEFS|G|USE)$/i.test(el.tagName)) continue;
      if (el.closest('.leaflet-tile-pane, .leaflet-marker-pane, .leaflet-shadow-pane, .leaflet-overlay-pane, .leaflet-marker-icon, .marker-cluster, .leaflet-control-container')) continue;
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
const res = {}, cov = {};
const sleep = (p, ms = 350) => p.waitForTimeout(ms);

async function collectCov(p) {
  if (!COV) return;
  for (const e of await p.coverage.stopCSSCoverage()) { const f = new URL(e.url).pathname.slice(1); (cov[f] ??= []).push(...e.ranges.map((r) => [r.start, r.end])); }
}

async function indexSession(b, scheme, dev) {
  const opts = dev === 'd' ? { viewport: { width: 1280, height: 800 } } : { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true };
  const ctx = await ctxFor(b, { ...opts, colorScheme: scheme });
  const p = await ctx.newPage();
  if (COV) await p.coverage.startCSSCoverage();
  await boot(p);
  const nm = `${dev}-${scheme}`;
  // Begrüßungskarten laufen mit Zeitgebern (Ausblenden): nur im Zustand „start“ erfasst, danach entfernt — sonst nicht deterministisch
  const snap = async (s) => { await sleep(p); if (s !== 'start') await p.evaluate(() => document.querySelectorAll('.greeting-stack').forEach((e) => e.remove())); res[`${nm}-${s}`] = await dump(p); };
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
  if (dev === 'd') {
    // Popup (unten und gespiegelt oben), Einstellungen, Sync-Dialog, Overlay-Reiter, Nearby
    for (const [nmx, py] of [['popup', 520], ['popup-oben', 90]]) {
      await p.evaluate(() => { window.map.closePopup(); const l = [...window.locationById.values()].find((x) => /Amplonius/.test(x.name)); window.__id = l.ID; window.map.setView([l.loc.lat, l.loc.long], 12, { animate: false }); });
      await sleep(p, 500);
      await p.evaluate((py) => { const m = window.markerById.get(window.__id); const pt = window.map.latLngToContainerPoint(m.getLatLng()); window.map.panBy([pt.x - 400, pt.y - py], { animate: false }); }, py);
      await sleep(p, 400);
      await p.evaluate(() => window.markerById.get(window.__id).openPopup()); await sleep(p, 500); await snap(nmx);
    }
    await p.evaluate(() => window.map.closePopup());
    await p.click('.settings-gear-button-solo:not(.desktop-rezoom-btn)').catch(() => {}); await sleep(p, 900); await snap('settings');
    await p.keyboard.press('Escape'); await sleep(p);
    await p.evaluate(() => window.bookmarkSync && window.bookmarkSync.showExportDialog()); await sleep(p, 1200); await snap('sync');
    await p.evaluate(() => document.querySelector('.sync-dialog-overlay')?.remove());
    for (const tab of ['addspace', 'embed', 'about', 'changes']) {
      await p.evaluate(async (tab) => { const m = await import('/overlay-loader.js'); await m.openOverlayTab(tab); }, tab); await sleep(p, 900); await snap(`overlay-${tab}`);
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
  await sleep(p, 4000);
  await p.addStyleTag({ content: '*{animation:none!important;transition:none!important}.leaflet-container{background:#f8f4f0!important}' });
  res[`e-${w}-${scheme}`] = await dump(p);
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
  res[`e-${w}-${scheme}-variants`] = await dump(p);
  const n = await p.locator('.embed-dropdown .space-item').count();
  for (let i = 0; i < n; i++) { await p.locator('.embed-dropdown .space-item').nth(i).hover({ force: true }).catch(() => {}); await sleep(p, 250); res[`e-${w}-${scheme}-hover${i}`] = await dump(p); }
  await collectCov(p);
  await ctx.close();
}

const b = await chromium.launch();
await Promise.all([
  ...['light', 'dark'].flatMap((s) => ['d', 'p'].map((d) => indexSession(b, s, d))),
  ...['light', 'dark'].flatMap((s) => [[640, 640], [390, 700]].map((v) => embedSession(b, s, v))),
]);
await b.close();
fs.writeFileSync(process.argv[2], JSON.stringify(res));
if (COV) fs.writeFileSync(COV, JSON.stringify(cov));
