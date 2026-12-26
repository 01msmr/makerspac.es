// tests/browser/nearby.test.js — „Spaces in der Nähe“ im echten Browser: Popover (Desktop) und Panel (Phone), Umkreis, Kreis, Tastatur
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, openPage, ready, serve, DESKTOP, PHONE, TABLET, spaces } from './_site.js';

let browser, site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser?.close(); site?.close(); });

const POP = '.nearby-popover';
const START = { x: 480, y: 400 };   // freie Kartenstelle links der Suchspalte
const value = async page => Number(await page.locator('.nearby-radius-pill-value').innerText());
const count = page => page.locator(`${POP} .listing-item`).count();
const headCount = async page => parseInt(await page.locator('.nearby-header-text').innerText());
/** Suchkreis auf der Karte (Bildschirm-Koordinaten) */
const circle = page => page.locator('path.nearby-circle-draggable').boundingBox();
const waitRadius = (page, r) => page.waitForFunction(x => document.querySelector('.nearby-radius-label.active')?.textContent === String(x) && document.querySelector('.nearby-radius-pill-value').textContent === String(x), r);

/** Nächste Stelle ohne Pin oder Kreis: lang auf einen Pin gedrückt öffnet nichts */
const freeSpot = (page, x, y) => page.evaluate(([x, y]) => {
  const isFree = (a, b) => [[0, 0], [-14, 0], [14, 0], [0, -14], [0, 14]].every(([dx, dy]) => !document.elementFromPoint(a + dx, b + dy)?.closest('.leaflet-marker-icon'));
  for (let r = 0; r <= 100; r += 10) {
    for (let i = 0; i < 8; i++) {
      const a = Math.round(x + r * Math.cos(i * Math.PI / 4)), b = Math.round(y + r * Math.sin(i * Math.PI / 4));
      if (isFree(a, b)) return { x: a, y: b };
    }
  }
  return { x, y };
}, [x, y]);

/** Karte aufs Ruhrgebiet (viele Spaces in jedem Umkreis). Ein Auto-Zoom (Start, geleertes Suchfeld) kann unter Last erst danach
 *  kommen — so lange stellen, bis die Karte dort stehen bleibt */
async function holdRuhr(page) {
  for (let calm = 0; calm < 4;) {
    calm = await page.evaluate(() => {
      const { map } = window.app, isThere = !map._animatingZoom && map.getZoom() === 9 && map.getCenter().distanceTo([51.3, 7.2]) < 1000;
      if (!isThere && !map._animatingZoom) map.setView([51.3, 7.2], 9, { animate: false });
      return isThere;
    }) ? calm + 1 : 0;
    await page.waitForTimeout(250);
  }
}

/** Karte auf Deutschland-Mitte, Adressdienst antwortet mit einem festen Ort */
async function start(device) {
  const page = await openPage(browser, site.url, device, { hash: '#/germany' });
  await page.route('https://photon.komoot.io/reverse**', r => r.fulfill({ json: { features: [{ properties: { street: 'Testweg', housenumber: '5', postcode: '12345', city: 'Musterstadt' } }] } }));
  await ready(page);
  await holdRuhr(page);
  return page;
}

async function until(check, ms = 8000) {
  for (const end = Date.now() + ms; ;) {
    try { return await check(); } catch (e) { if (Date.now() > end) throw e; await new Promise(r => setTimeout(r, 100)); }
  }
}

test('Spaces in der Nähe', { concurrency: 4 }, async t => {
  const flow = (name, device, run) => t.test(name, { timeout: 60000 }, async () => {
    const page = await start(device);
    try { await run(page); assert.deepEqual(page.problems, []); } finally { await page.context().close(); }
  });
  /** Desktop: Popover per Rechtsklick öffnen */
  const desktop = (name, run) => flow(name, DESKTOP, async page => {
    await page.mouse.click(START.x, START.y, { button: 'right' });
    await page.locator(POP).waitFor();
    await run(page);
  });

  await Promise.all([
    flow('Testentwurf „/lc“: Liste neben dem Umkreis (feste Stufen, Zoom auf den Kreis, IDs in Liste und Pins), Filter bleiben, (+) verlängert, Popup erst mit Enter, PLZ/Ort sucht; „/lc“ stellt zurück', DESKTOP, async page => {
      const LIST = '.nearest-list', rows = () => page.locator(`${LIST} .nearest-item`), title = () => page.locator(`${LIST} .nearest-title`).innerText();
      await page.route('https://photon.komoot.io/**', route => {   // Ortsdienst nachgestellt: Rückwärts- und Vorwärtssuche
        const isSearch = route.request().url().includes('/api/');
        return route.fulfill({ json: { features: [{ geometry: { coordinates: isSearch ? [13.4, 52.52] : [7.2, 51.3] },
          properties: isSearch ? { postcode: '10115', city: 'Berlin' } : { postcode: '42275', city: 'Wuppertal' } }] } });
      });
      await page.evaluate(() => { location.hash = '#/germany?laser'; });
      await page.waitForTimeout(1500);
      await page.fill('#search-bar', '/lc');
      await page.waitForFunction(() => sessionStorage.getItem('lc') === '1' && !document.querySelector('#search-bar').value);
      await holdRuhr(page);   // Filter und geleertes Suchfeld haben die Karte verstellt
      await page.mouse.click(START.x, START.y, { button: 'right' });
      await page.locator(LIST).waitFor();
      const STEPS = [5, 10, 15, 25, 40, 65, 100], radius = async () => Number((await title()).match(/bis (\d+) km/)[1]);
      const first = await rows().count(), km = await radius();
      assert.ok(first >= 2 && STEPS.includes(km), `feste Stufe mit mindestens zwei Treffern: ${first} bis ${km} km`);
      assert.equal(await title(), `${first} Makerspaces bis ${km} km`);
      const distances = async () => (await page.locator(`${LIST} .nearest-km`).allTextContents()).map(text => parseFloat(text.replace(',', '.')));
      const near = await distances();
      assert.ok(near.every(d => d <= km), `alles im Umkreis: ${near} / ${km}`);
      assert.deepEqual(near, [...near].sort((a, b) => a - b), 'nächster zuerst');
      const ids = await page.locator(`${LIST} .nearest-id`).allTextContents();
      assert.deepEqual([...await page.locator('.nearest-pin text').allTextContents()].sort(), [...ids].sort(), 'die Pins tragen die Space-IDs');
      assert.equal(await page.locator(POP).count(), 0, 'kein Fenster daneben');
      const lasers = new Set(spaces().filter(space => space.workshops?.includes('laser')).map(space => String(space.ID)));
      assert.ok(ids.every(id => lasers.has(id)), `der Laser-Filter gilt weiter: ${ids}`);
      await until(async () => assert.equal(await page.locator(`${LIST} .nearest-item.is-active .nearest-more`).isVisible(), true, 'der nächste ist gewählt und offen'));
      assert.equal(await page.locator(`${LIST} .nearest-more:visible`).count(), 1, 'nur der gewählte zeigt Adresse und Lesezeichen');
      // die Karte zoomt auf den Kreis (fast so hoch wie das Fenster, ganz zu sehen), die Liste steht rechts daneben
      const framed = async () => {
        const list = await page.locator(LIST).boundingBox(), ring = await page.locator('.nearby-circle-draggable').boundingBox();
        assert.ok(ring.height > 600 && ring.y >= 0 && ring.y + ring.height <= 800, JSON.stringify(ring));
        assert.ok(list.x >= ring.x + ring.width, JSON.stringify({ list, ring }));
      };
      await until(framed);
      await page.locator(`${LIST} .nearest-step`).last().click();
      await until(async () => assert.equal(await radius(), STEPS[STEPS.indexOf(km) + 1]));
      assert.ok(await rows().count() >= first);
      await until(framed);
      await page.keyboard.press('ArrowLeft');
      await until(async () => assert.deepEqual([await radius(), await rows().count()], [km, first]));
      await page.waitForTimeout(800);
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(900);
      assert.equal(await page.locator(`${LIST} .nearest-item`).nth(1).evaluate(row => row.classList.contains('is-active')), true);
      assert.equal(await page.locator('.leaflet-popup:not(.popup-peek)').count(), 0, 'Wählen öffnet kein Popup');
      assert.equal(await page.locator('.connection-line').count(), 1, 'eine Linie mit Schweif zum Pin');
      await page.keyboard.press('Enter');
      await page.locator('.leaflet-popup .leaflet-popup-content-wrapper').waitFor();
      await page.waitForTimeout(1200);
      const a = await page.locator('.leaflet-popup-content-wrapper').boundingBox(), b = await page.locator(LIST).boundingBox();
      assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, JSON.stringify([a, b]));
      const town = page.locator(`${LIST} .nearest-town`), plz = page.locator(`${LIST} .nearest-plz`);
      await until(async () => assert.deepEqual([await plz.inputValue(), await town.inputValue()], ['42275', 'Wuppertal']));
      const before = await distances();
      await town.fill('Berlin');
      await town.press('Enter');
      await until(async () => assert.notDeepEqual(await distances(), before, 'der Kreis liegt jetzt in Berlin'));
      await until(framed);
      await page.locator(`${LIST} .nearest-close`).click();   // scheitert, wenn etwas Unsichtbares darüber liegt
      await page.locator(LIST).waitFor({ state: 'detached' });
      await until(async () => assert.equal(await page.locator('.leaflet-popup, .nearest-pin, .connection-line, .nearest-on').count(), 0));
      await page.fill('#search-bar', '/lc');
      await page.waitForFunction(() => !sessionStorage.getItem('lc'));
      await ready(page);
      await page.waitForTimeout(1500);
      await page.mouse.click(START.x, START.y, { button: 'right' });
      await page.locator(POP).waitFor();
      assert.equal(await page.locator(LIST).count(), 0, 'wieder der Umkreis');
    }),

    desktop('Popover: Trefferzahl, Entfernungen aufsteigend, Adresse, Kreis; Escape räumt alles weg', async page => {
      assert.equal(await headCount(page), await count(page));
      assert.ok(await count(page) >= 2, 'kleinster Umkreis mit mindestens zwei Treffern');
      const km = await page.locator(`${POP} .listing-item`).evaluateAll(l => l.map(e => parseFloat((e.innerText.match(/([\d.,]+)\s*km/) || [])[1]?.replace(',', '.'))));
      assert.ok(km.every(Number.isFinite), String(km));
      assert.deepEqual(km, [...km].sort((a, b) => a - b));
      await page.locator('.nearby-click-address', { hasText: 'Testweg 5, 12345 Musterstadt' }).waitFor();
      // Die Pille sitzt mittig auf ihrem Wert
      const off = await page.locator('.nearby-radius-track').evaluate(track => {
        const middle = el => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; };
        return Math.round(Math.abs(middle(track.querySelector('.nearby-radius-pill')) - middle(track.querySelector('.nearby-radius-label.active'))));
      });
      assert.ok(off <= 1, `Pille ${off} px neben dem Wert`);
      // Blass sind genau die Umkreise, in denen kein Space liegt: alle unter dem nächsten Eintrag
      const nearest = parseFloat((await page.locator(`${POP} .listing-item`).first().innerText()).match(/([\d.,]+)\s*km/)[1].replace(',', '.'));
      for (const [value, isEmpty] of await page.locator('.nearby-radius-label').evaluateAll(l => l.map(e => [Number(e.textContent), e.classList.contains('is-empty')]))) {
        assert.equal(isEmpty, value < nearest, `${value} km, nächster Space ${nearest} km`);
      }
      // Das × sitzt in der Ecke oben rechts, ganz im Fenster
      const pop = await page.locator('.nearby-popover').boundingBox(), x = await page.locator('.nearby-popover-close').boundingBox();
      assert.ok(x.width > 20 && Math.abs(pop.x + pop.width - (x.x + x.width) - 3) < 1.5 && Math.abs(x.y - pop.y - 3) < 1.5, '× in der Ecke');
      // Markierter Eintrag: Linie und sein Pin liegen über dem Umkreis, danach ist der Pin zurück bei den anderen
      await page.keyboard.press('ArrowDown');
      const stack = () => page.evaluate(() => {
        const z = name => Number(window.app.map.getPane(name)?.style.zIndex);
        return { line: z('linePane'), pin: z('linePinPane'), circle: z('nearby'), lifted: window.app.map.getPane('linePinPane').children.length };
      });
      await until(async () => assert.equal((await stack()).lifted, 1));
      const z = await stack();
      assert.ok(z.circle < z.line && z.line < z.pin, JSON.stringify(z));
      // Umkreis ändern schließt ein offenes Popup
      await page.evaluate(() => [...window.app.markerById.values()].find(marker => marker._icon).openPopup());
      await page.locator('.leaflet-popup').waitFor();
      await page.keyboard.press('ArrowRight');
      await until(async () => assert.equal(await page.locator('.leaflet-popup').count(), 0, 'Popup zu'));
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(600);
      const ring = await circle(page);
      const look = () => page.locator('path.nearby-circle-draggable').evaluate(el => [getComputedStyle(el).fillOpacity, getComputedStyle(el).strokeOpacity, el.getAttribute('mask')].join(' '));
      await page.mouse.move(5, 795);
      await until(async () => assert.equal(await look(), '0.15 0.5 url(#nearby-cross)', 'in Ruhe: leichte Fläche mit Rand und Kreuz'));
      await page.mouse.move(ring.x + ring.width / 4, ring.y + ring.height / 2);
      await until(async () => assert.equal(await look(), '0.5 0 url(#nearby-cross)', 'unter der Maus: deckender, ohne Rand'));
      await page.keyboard.press('Escape');
      await page.locator(POP).waitFor({ state: 'detached' });
      assert.equal(await page.locator('path.nearby-circle-draggable, mask').count(), 0);
    }),

    desktop('Umkreis: Pfeile in der Pille, ← →, Klick auf den Wert und Ziehen; Liste und Kreis folgen', async page => {
      const first = await value(page), n = await count(page), w = (await circle(page)).width;
      const steps = [10, 15, 25, 40, 65, 100], up = steps[steps.indexOf(first) + 1];
      await page.click('.nearby-radius-step-next');
      await waitRadius(page, up);
      await page.waitForFunction(k => parseInt(document.querySelector('.nearby-header-text').innerText) > k, n);
      await page.waitForTimeout(300);
      assert.ok((await circle(page)).width > w * 1.2, 'Kreis wächst');
      await page.keyboard.press('ArrowLeft');
      await waitRadius(page, first);
      await page.waitForFunction(k => parseInt(document.querySelector('.nearby-header-text').innerText) === k, n);
      await page.locator('.nearby-radius-clickarea').last().dispatchEvent('pointerdown');
      await waitRadius(page, 100);
      await page.waitForTimeout(400);
      const pill = await page.locator('.nearby-radius-pill-value').boundingBox(), track = await page.locator('.nearby-radius-track').boundingBox();
      await page.mouse.move(pill.x + pill.width / 2, pill.y + pill.height / 2);
      await page.mouse.down();
      await page.mouse.move(track.x + 40, pill.y + 8, { steps: 5 });
      await page.mouse.move(track.x + 5, pill.y + 8, { steps: 5 });
      assert.equal(await value(page), 10, 'zeigt schon beim Ziehen den Wert');
      await page.mouse.up();
      await waitRadius(page, 10);
      assert.ok(await page.locator('.nearby-radius-pill.at-min').count());
    }),

    desktop('Klick ins Suchfeld: ↓ geht an die Trefferliste, „In der Nähe“ verschwindet', async page => {
      await page.click('#search-bar');
      assert.equal(await page.locator(POP).count(), 1, 'der Klick allein lässt das Fenster offen');
      await page.keyboard.press('ArrowDown');
      await page.locator(POP).waitFor({ state: 'detached' });
      await page.locator('#suggestions-dropdown .listing-item.active').waitFor();
      assert.equal(await page.locator('path.nearby-circle-draggable').count(), 0);
    }),

    desktop('Tastatur: ↓ markiert, Auswahl bleibt beim Vergrößern, Enter fliegt zum Space und öffnet sein Popup', async page => {
      await page.keyboard.press('ArrowDown');
      const activeId = () => page.locator(`${POP} .listing-item.active`).evaluateAll(l => l.map(e => e.dataset.locationId));
      await page.waitForFunction(() => document.querySelector('.nearby-popover .listing-item.active'));
      const id = await activeId();
      assert.equal(id.length, 1);
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(500);
      assert.deepEqual(await activeId(), id);
      await page.keyboard.press('Enter');
      await page.locator('.leaflet-popup').waitFor();
      await page.locator(POP).waitFor({ state: 'detached' });
    }),

    desktop('Kreis auf eine Gruppe ziehen: er bleibt, die Gruppe zeigt ihre Namen nicht', async page => {
      const { from, to } = await page.evaluate(() => {
        const box = document.querySelector('path.nearby-circle-draggable').getBoundingClientRect(), isOn = (x, y, selector) => document.elementFromPoint(x, y)?.closest(selector);
        const from = Array.from({ length: 40 }, (_, k) => ({ x: box.x + box.width * k / 40, y: box.y + box.height / 2 + 7 })).find(p => isOn(p.x, p.y, '.nearby-circle-draggable'));
        const middles = [...document.querySelectorAll('.marker-cluster-small')].map(icon => icon.getBoundingClientRect()).map(r => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 }));
        return { from, to: middles.find(p => isOn(p.x, p.y, '.marker-cluster') && Math.hypot(p.x - from.x, p.y - from.y) > 60) };
      });
      const before = await circle(page);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 8 });
      await page.waitForTimeout(300);
      assert.equal(await page.locator('.cluster-names, .popup-peek').count(), 0);
      await page.mouse.up();
      await page.waitForTimeout(400);
      assert.equal(await page.locator(POP).count(), 1);
      const now = await circle(page);
      assert.ok(Math.abs(now.x - before.x - (to.x - from.x)) < 3 && Math.abs(now.y - before.y - (to.y - from.y)) < 3, 'liegt, wo er losgelassen wurde');
    }),

    desktop('Kreis ziehen: neue Mitte, neue Treffer', async page => {
      const ids = () => page.locator(`${POP} .listing-item`).evaluateAll(l => l.map(e => e.dataset.locationId).join());
      const before = await ids(), c = await circle(page);
      const from = { x: c.x + 12 + c.width / 8, y: c.y + c.height / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x + 60, from.y - 90, { steps: 6 });
      await page.mouse.up();
      await page.waitForFunction(([sel, old]) => [...document.querySelectorAll(sel)].map(e => e.dataset.locationId).join() !== old, [`${POP} .listing-item`, before]);
      const now = await circle(page);
      assert.ok(Math.abs(now.x - c.x - 60) < 4 && Math.abs(now.y - c.y + 90) < 4, JSON.stringify([c, now]));
      assert.ok(await page.evaluate(() => window.app.map.dragging.enabled()));
    }),

    desktop('Popover verschieben (nie über der Suchspalte) und in der Höhe ändern', async page => {
      const box = sel => page.locator(sel).boundingBox();
      const drag = async (a, dx, dy) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x + dx, a.y + dy, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(50); };
      const head = async () => { const b = await box('.nearby-header-row-top'); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
      const p0 = await box(POP);
      await drag(await head(), -100, -120);
      const p1 = await box(POP);
      assert.ok(Math.abs(p1.x - p0.x + 100) < 3 && p1.y < p0.y - 40, JSON.stringify([p0, p1]));
      await drag(await head(), 900, -50);
      const p2 = await box(POP), search = await box('.search-container');
      assert.ok(p2.x + p2.width <= search.x || p2.y >= search.y + search.height, JSON.stringify([p2, search]));

      await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');   // genug Einträge zum Vergrößern
      await page.waitForTimeout(700);
      await drag(await head(), -200, -300);
      const list = `${POP} .nearby-popover-list`, h = (await box(list)).height, grip = await box('.nearby-resize-handle');
      await drag({ x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 }, 0, 150);
      assert.ok((await box(list)).height > h + 40, 'Liste größer');
    }),

    flow('Tablet: einmal tippen öffnet „In der Nähe“; Doppeltippen (auch mit Ziehen) zoomt nur', TABLET, async page => {
      const [x, y] = [300, 400];
      // Wie online: Über der Karte liegt die Zeichenfläche (hier ohne Kacheln nicht vorhanden)
      await page.evaluate(([x, y]) => document.elementFromPoint(x, y).classList.add('maplibregl-canvas'), [x, y]);
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x, y: at }] });
      const state = () => page.evaluate(() => [window.app.map.getZoom(), document.querySelectorAll('path.nearby-circle-draggable').length]);
      const tapOnce = () => Promise.all([touch('touchStart', y), touch('touchEnd')]);

      await Promise.all([tapOnce(), touch('touchStart', y)]);   // ohne Pause: sonst auf langsamen Rechnern kein Doppeltipp
      for (let dy = 32; dy <= 128; dy += 32) await touch('touchMove', y + dy);
      await touch('touchEnd');
      await page.waitForTimeout(800);
      assert.deepEqual(await state(), [10, 0], 'Ziehen: eine Stufe hinein, nichts geöffnet');

      await Promise.all([tapOnce(), tapOnce()]);
      await page.waitForTimeout(800);
      const [zoom, circles] = await state();
      assert.ok(Math.abs(zoom - 10 - 2 / 3) < 0.01 && circles === 0, `Doppeltippen: ${zoom}, ${circles} Kreise`);

      await page.evaluate(([x, y]) => document.elementFromPoint(x, y).classList.add('maplibregl-canvas'), [x, y]);
      await tapOnce();
      await page.locator('path.nearby-circle-draggable').waitFor();
    }),

    flow('Phone: lang drücken öffnet Panel + Liste, Kreis folgt; Umkreis ändern; × stellt die normale Liste wieder her', PHONE, async page => {
      const all = await page.locator('#suggestions-dropdown .listing-item').count();
      const client = await page.context().newCDPSession(page);
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await freeSpot(page, 120, 330)] });
      await page.locator('.nearby-mobile-panel').waitFor();
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      const items = () => page.locator('#suggestions-dropdown .listing-item').count();
      const n = await items();
      assert.ok(n >= 2 && n < all, `${n} Einträge`);
      assert.equal(parseInt(await page.locator('.nearby-mobile-title').innerText()), n);
      await page.locator('.nearby-mobile-place', { hasText: '12345 Musterstadt' }).waitFor();
      await page.locator('path.nearby-circle-draggable').waitFor({ state: 'attached' });
      await page.waitForTimeout(900);
      const c = await circle(page), map = await page.locator('#map').boundingBox();
      assert.ok(c.x >= 0 && c.x + c.width <= map.width && c.y >= map.y && c.y + c.height <= map.y + map.height, 'Kreis ganz sichtbar');
      await page.locator('.nearby-mobile-panel .nearby-radius-step-next').click();
      await page.waitForFunction(k => document.querySelectorAll('#suggestions-dropdown .listing-item').length > k, n);
      await page.click('.nearby-mobile-close');
      await page.waitForFunction(k => document.querySelectorAll('#suggestions-dropdown .listing-item').length >= k, all);   // alle Filter sind gelöscht, auch das Land
      assert.equal(await page.locator('.nearby-mobile-panel, path.nearby-circle-draggable').count(), 0);
    }),
  ]);
});
