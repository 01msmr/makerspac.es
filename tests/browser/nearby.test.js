// tests/browser/nearby.test.js — „Spaces in der Nähe“ im echten Browser: Trefferliste (Maus) und Panel (Handy, Tablet), Umkreis, Kreis, Tastatur
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, openPage, ready, serve, DESKTOP, PHONE, TABLET, TOUCH_LAPTOP, spaces } from './_site.js';

let browser, site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser?.close(); site?.close(); });

const START = { x: 480, y: 400 };   // freie Kartenstelle links der Suchspalte
/** Suchkreis auf der Karte (Bildschirm-Koordinaten) */
const circle = page => page.locator('path.nearby-circle-draggable').boundingBox();
const waitRadius = (page, r) => page.waitForFunction(x => document.querySelector('.nearby-radius-label.active')?.textContent === String(x) && document.querySelector('.nearby-radius-pill-value').textContent === String(x), r);

/** Nächste Stelle ohne Pin oder Kreis: lang auf einen Pin gedrückt öffnet nichts */
const freeSpot = (page, x, y) => page.evaluate(([x, y]) => {
  const isFree = (a, b) => [[0, 0], [-14, 0], [14, 0], [0, -14], [0, 14], [-24, 0], [24, 0], [0, -24], [0, 24], [-18, -18], [18, 18], [-18, 18], [18, -18]].every(([dx, dy]) => !document.elementFromPoint(a + dx, b + dy)?.closest('.leaflet-marker-icon'));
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
  await Promise.all([
    flow('Desktop: Umkreis sortiert die Liste ohne zu filtern, Abschnitte „… km“ wie Länder stellen nur den Kreis; × und Esc beenden alles', DESKTOP, async page => {
      const STEPS = [5, 10, 15, 25, 40, 65, 100];
      const rows = () => page.locator('#suggestions-dropdown .listing-item'), place = page.locator('.filter-pill-radius.filter-pill-active'), heads = page.locator('.radius-header');
      const ids = () => rows().evaluateAll(list => list.map(row => row.dataset.locationId));
      const distances = async () => (await page.locator('#suggestions-dropdown .listing-km').allTextContents()).map(text => parseFloat(text.replace(',', '.')));
      /** Umkreis des gezeichneten Kreises in km */
      const circleKm = () => page.evaluate(() => Math.round(window.app.nearbyHeader.circle.layer.getRadius() / 1000));
      const view = () => page.evaluate(() => { const { map } = window.app, c = map.getCenter(); return { zoom: map.getZoom(), lat: c.lat, lng: c.lng }; });
      /** dieselbe Zoomstufe, Mitte höchstens ein paar Pixel daneben (Rundung der Karte) */
      const unmoved = async (before, message) => { const now = await view(); assert.ok(Math.abs(now.zoom - before.zoom) < 0.01 && Math.abs(now.lat - before.lat) < 0.01 && Math.abs(now.lng - before.lng) < 0.01, `${message}: ${JSON.stringify([before, now])}`); };
      await page.route('https://photon.komoot.io/**', route => {   // Ortsdienst nachgestellt: Rückwärts- und Vorwärtssuche
        const isSearch = route.request().url().includes('/api/');
        return route.fulfill({ json: { features: [{ geometry: { coordinates: isSearch ? [13.4, 52.52] : [7.2, 51.3] },
          properties: isSearch ? { postcode: '10115', city: 'Berlin' } : { postcode: '42275', city: 'Wuppertal' } }] } });
      });
      await page.evaluate(() => { location.hash = '#/germany?laser'; });
      await page.waitForTimeout(1500);
      await holdRuhr(page);   // der Filter hat die Karte verstellt
      const all = await rows().count();
      await page.mouse.click(START.x, START.y, { button: 'right' });
      await heads.first().waitFor();
      await until(async () => assert.match(await place.innerText(), /^42275 · \d+ km/));
      // Beim ersten Mal wählt sie selbst die kleinste Grenze mit mindestens fünf Spaces: ein Filter wie jeder andere
      const pill = page.locator('.filter-pill-radius');
      await until(async () => assert.match(await pill.innerText(), /\d+ km/));
      const auto = parseInt((await pill.innerText()).split(' · ').pop() ?? '', 10);
      assert.ok(STEPS.includes(auto), `${auto} km`);
      const everywhere = spaces().filter(space => space.workshops?.includes('laser')).length;   // das Land fällt beim Start weg
      await until(async () => assert.equal(await rows().count(), everywhere, 'der Kreis filtert nichts'));
      await until(async () => assert.ok((await distances()).filter(d => d <= auto + 0.5).length >= 5, 'mindestens fünf im Kreis'));
      assert.equal(await page.locator('.nearest-dot').count(), 1, 'Mittelpunkt');
      await page.keyboard.press('ArrowDown');
      await until(async () => assert.equal(await rows().evaluateAll(list => list.findIndex(row => row.classList.contains('active'))), 0, '↓ wählt den ersten Eintrag'));
      await page.keyboard.press('ArrowUp');   // vom ersten nach oben: der letzte, ↓ wieder der erste
      await page.keyboard.press('ArrowDown');
      await until(async () => assert.equal(await pill.getAttribute('aria-label'), `${auto} km um 42275`));
      assert.equal(await page.locator('.filter-pill-clear-all').count(), 1, 'Umkreis und Laser: „alles löschen“');
      const [dx, dy, left] = await pill.evaluate(el => {
        const mid = node => { const r = node.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
        const icon = mid(el.querySelector('i:first-child')), x = mid(el.querySelector('.pill-clear-x'));
        return [x[0] - icon[0], x[1] - icon[1], x[0] - el.getBoundingClientRect().x];
      });
      assert.ok(Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(left - 13) < 1, `das × sitzt wie bei den anderen links über dem Symbol: ${dx} ${dy} ${left}`);
      const menu = page.locator('.filter-popover[data-pill-category="radius"]');
      const pick = async km => { await page.click('.filter-knob[data-category="radius"]'); await menu.locator('.filter-popover-item', { hasText: new RegExp(`^${km} km`) }).click(); };
      /** abgewählt heißt ganz aus: kein Ort, kein Kreis, keine Entfernungen, wieder nach Ländern */
      const gone = async () => {
        await until(async () => assert.equal(await page.locator('.radius-header, .listing-km, .filter-pill-radius.filter-pill-active, .nearby-circle-draggable, .nearest-on').count(), 0));
        await until(async () => assert.match(await pill.getAttribute('class'), /filter-pill-passive/, 'ohne Ort gestrichelt'));
        await until(async () => assert.ok(await rows().count() >= all));
        // und zurück: auf das Land von vorher, alle seine Treffer im Bild
        await until(async () => assert.ok(await page.evaluate(() => { const { map, searchFilter, routingManager } = window.app; return !!routingManager._activeCountryFilter && map.getZoom() < 8 && searchFilter.lastFilteredLocations.every(s => map.getBounds().contains([s.loc.lat, s.loc.long])); }), 'Karte zurück'));
        await page.waitForTimeout(500);
      };
      const again = async () => {
        await holdRuhr(page);
        await page.mouse.click(START.x, START.y, { button: 'right' });
        await heads.first().waitFor();
        await until(async () => assert.match(await place.innerText(), /^42275 · \d+ km/));
        await page.waitForTimeout(1200);
      };
      await pill.locator('.pill-clear-x').dispatchEvent('click');
      await gone();

      await again();
      // In jedem Bild: die Zeichenfläche deckt, was vom Kreis zu sehen ist (sonst abgeschnitten), und keine CSS-Zoomanimation (dabei zeichnet Leaflet nicht nach)
      const faults = () => page.evaluate(() => window.faults);
      await page.evaluate(() => {
        window.faults = [];
        const watch = () => {
          const { map, nearbyHeader } = window.app, path = nearbyHeader.circle.layer?.getElement();
          if (path) {
            const c = map.getContainer().getBoundingClientRect(), p = path.getBoundingClientRect(), s = path.ownerSVGElement.getBoundingClientRect();
            const [l, t, r, b] = [Math.max(c.left, p.left), Math.max(c.top, p.top), Math.min(c.right, p.right), Math.min(c.bottom, p.bottom)];
            if (map._animatingZoom) window.faults.push('CSS-Zoom');
            else if (r > l && b > t && Math.max(s.left - l, s.top - t, r - s.right, b - s.bottom) > 8) window.faults.push(`abgeschnitten bei Stufe ${map.getZoom().toFixed(2)}`);
          }
          requestAnimationFrame(watch);
        };
        watch();
      });
      await page.click('.filter-knob[data-category="radius"]');
      await menu.locator('.filter-popover-item', { hasText: /^\d+ km/ }).first().click();   // die kleinste angebotene Größe: nah heran
      await page.waitForTimeout(1200);
      await pick(65);
      await page.waitForTimeout(1200);
      const home = await view();
      await page.mouse.move(600, 420);
      for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 100); await page.waitForTimeout(60); }
      await page.waitForTimeout(1200);
      assert.deepEqual(await faults(), [], 'der Kreis ist beim Zoomen nie abgeschnitten');
      await page.evaluate(({ lat, lng, zoom }) => window.app.map.setView([lat, lng], zoom, { animate: false }), home);
      await until(async () => assert.equal(await circleKm(), 65));
      const near = await distances(), total = await rows().count();
      assert.equal(total, everywhere, 'auch nach der Größenwahl alle Einträge');
      assert.deepEqual(near, [...near].sort((a, b) => a - b), 'nächster zuerst');
      assert.equal(near.length, total, 'jeder Eintrag trägt seine Entfernung');
      assert.ok(near.some(d => d > 65.5), 'auch weiter entfernte stehen in der Liste');
      assert.equal(await page.evaluate(() => window.app.searchFilter.lastFilteredIds.size), total, 'alle Pins bleiben');
      assert.equal(await page.locator('#suggestions-dropdown .country-group-header:not(.radius-header)').count(), 0, 'keine Länder-Überschriften');
      const lasers = new Set(spaces().filter(space => space.workshops?.includes('laser')).map(space => String(space.ID)));
      assert.ok((await ids()).every(id => lasers.has(id)), 'der Laser-Filter gilt weiter');
      assert.match(await pill.getAttribute('class'), /filter-pill-active/, 'mit Ort gefüllt wie ein Filter');
      assert.ok((await page.locator('#suggestions-dropdown .listing-km').first().boundingBox()).width < 60, 'die Entfernung nimmt dem Namen keinen Platz');
      // Grenzen: Stufen aufsteigend, „X km“ zählt alles bis X; grauer Balken wie bei den Ländern
      const marks = await heads.evaluateAll(list => list.map(h => ({ ring: Number(h.dataset.ring), title: h.querySelector('.radius-title').textContent, count: Number(/\d+/.exec(h.querySelector('.country-count').textContent)[0]) })));
      const [ground, row] = await heads.first().evaluate(h => [h, h.nextElementSibling].map(el => getComputedStyle(el).backgroundColor));
      assert.notEqual(ground, row, 'die Grenze hebt sich vom Eintrag ab');
      assert.ok((await heads.evaluateAll(list => list.map(h => h.offsetHeight))).every(height => height < 40), 'jede Überschrift in einer Zeile');
      assert.deepEqual(marks.map(m => m.ring), [...marks.map(m => m.ring)].sort((a, b) => a - b));
      const beyond = marks.pop();
      assert.equal(beyond.title, '> 100 km', 'dahinter eine Grenze ohne Knopf');
      assert.equal(await heads.last().locator('.country-filter-button').evaluate(el => getComputedStyle(el).pointerEvents), 'none', 'ohne Knopf auch kein Überfahr-Zustand');
      assert.equal(beyond.count, total - marks.at(-1).count);
      assert.equal(await heads.last().locator('[role="button"]').count(), 0);
      for (const { ring, title, count } of marks) {
        assert.ok(STEPS.includes(ring));
        assert.equal(title, `${ring} km`);
        assert.ok(Math.abs(count - near.filter(d => d <= ring).length) <= 1, `${title}: ${count}`);   // angezeigte km sind gerundet
      }
      // ein Zoom beim Start: Ursprung und Spaces im Kreis sind zu sehen
      await until(async () => assert.ok(await page.evaluate(() => { const { map, searchFilter } = window.app, c = window.app.nearbyHeader.circle.layer; return searchFilter.lastOnMap.filter(x => c.getLatLng().distanceTo([x.loc.lat, x.loc.long]) <= c.getRadius()).every(x => map.getBounds().contains([x.loc.lat, x.loc.long])) && map.getBounds().contains(c.getLatLng()) && map.getZoom() > 8; })));
      const framed = await view();
      await heads.first().locator('[data-step="1"]').click();
      await page.waitForTimeout(600);
      assert.equal(await circleKm(), 65, 'Blättern ändert den Umkreis nicht');
      await unmoved(framed, 'kein neuer Zoom');

      // Titel stellt nur den Kreis: Liste, Pins und Stelle in der Liste bleiben; die Karte zoomt nur, wenn der Kreis nicht gut zu sehen wäre
      const limit = marks[1].ring, pins = () => page.evaluate(() => window.app.searchFilter.lastFilteredIds.size);
      const inView = () => page.evaluate(() => { const { map } = window.app, c = window.app.nearbyHeader.circle.layer; return map.getBounds().contains(c.getBounds()) && c.getBounds().toBBoxString() && (map.latLngToContainerPoint(c.getBounds().getSouthWest()).y - map.latLngToContainerPoint(c.getBounds().getNorthEast()).y) >= map.getSize().y * 0.19; });
      await heads.nth(1).locator('.country-filter-button').hover();
      assert.equal(await page.locator('.leaflet-nearby-pane path[stroke-dasharray="3 5"]').count(), 1, 'Vorschau beim Überfahren');
      await heads.nth(1).locator('.country-filter-button').click();
      await until(async () => assert.equal(await circleKm(), limit));
      assert.equal(await page.locator('.leaflet-nearby-pane path[stroke-dasharray="3 5"]').count(), 0);
      assert.equal(await rows().count(), total, 'die Liste bleibt vollständig');
      assert.equal(await pins(), total, 'die Pins auch');
      assert.match(await pill.innerText(), new RegExp(`${limit} km`));
      assert.equal(await page.locator('.radius-header.is-current').getAttribute('data-ring'), String(limit));
      await until(async () => assert.ok(await inView(), 'gewählter Kreis gut zu sehen'));
      await page.waitForTimeout(600);
      const chosen = await view();
      await heads.nth(1).locator('.country-filter-button').click();   // der gewählte Titel tut nichts
      await page.fill('#search-bar', 'a');
      await until(async () => assert.ok(await rows().count() < total, 'Text filtert weiter'));
      await page.fill('#search-bar', '');
      await until(async () => assert.equal(await rows().count(), total));
      assert.equal(await circleKm(), limit);
      await unmoved(chosen, 'Filtern zoomt nicht');

      // Menü der Fadenkreuz-Pille: Standort, Größen; die gewählte Zeile lässt alles, wie es ist
      await page.click('.filter-knob[data-category="radius"]');
      assert.equal(await menu.locator('input').count(), 0, 'Orte gibt man in die große Suche ein');
      assert.match(await menu.innerText(), /In meiner Nähe/);
      await menu.locator('.filter-popover-item.active', { hasText: ' km' }).click();
      assert.equal(await circleKm(), limit);
      assert.equal(await place.count(), 1);
      await pill.locator('.pill-clear-x').dispatchEvent('click');
      await gone();
      await again();
      await pick(65);
      await until(async () => assert.equal(await rows().count(), total));

      const [someId] = await ids(), name = spaces().find(space => String(space.ID) === someId).name;
      await page.fill('#search-bar', name);
      await until(async () => assert.ok(await rows().count() < total));
      assert.ok(await heads.count() >= 1 && await place.count() === 1, 'Text filtert, der Ort bleibt');
      await page.fill('#search-bar', '');
      await until(async () => assert.equal(await rows().count(), total));
      await page.evaluate(list => window.app.searchHeader.showCircle(list.map(Number)), (await ids()).slice(0, 3));
      await until(async () => assert.equal(await rows().count(), 3));
      assert.equal(await place.count(), 1, 'ein angeklickter Pin-Kreis engt nur ein');
      await page.evaluate(() => window.app.searchHeader.leaveCircle());
      await until(async () => assert.equal(await rows().count(), total));
      await holdRuhr(page);
      await page.mouse.click(60, 700);
      await page.waitForTimeout(700);
      assert.match(await place.innerText(), /^42275 · \d+ km/, 'ein Klick daneben verschiebt nicht');

      // Pin außerhalb eines angeklickten Kreises: die Einschränkung fällt weg, sein Eintrag ist markiert und zu sehen
      const listed = await ids(), last = Number(listed.at(-1));
      await page.evaluate(list => window.app.searchHeader.showCircle(list.map(Number)), listed.slice(0, 3));
      await until(async () => assert.equal(await rows().count(), 3));
      await page.mouse.move(2, 2);   // ruht die Maus, wo der Pin erscheint, öffnet schon das Darüberfahren sein Popup, und openPopup tut nichts mehr
      await page.evaluate(id => window.app.markerById.get(id).addTo(window.app.map).openPopup(), last);
      await until(async () => assert.equal(await rows().count(), total));
      const marked = page.locator(`#suggestions-dropdown .listing-item[data-location-id="${last}"]`);
      await until(async () => assert.match(await marked.getAttribute('class'), /active/));
      await until(async () => assert.equal(await marked.evaluate(el => { const r = el.getBoundingClientRect(), l = el.closest('#suggestions-dropdown').getBoundingClientRect(); return r.top >= l.top && r.bottom <= l.bottom + 1; }), true));
      await page.evaluate(() => window.app.map.closePopup());

      // Neuer Ort über die große Suche: PLZ + Enter verschiebt den Umkreis
      await page.fill('#search-bar', '10115');
      await page.locator('.place-mirror .place-arrow:visible').waitFor();
      await page.locator('#search-bar').press('Enter');   // 10115 gibt es auch in Polen: die Auswahl öffnet, DE oben
      await page.locator('.place-picker-row:focus').press('Enter');
      await until(async () => assert.match(await place.innerText(), /^10115 · \d+ km/));
      await until(async () => assert.equal(await page.evaluate(() => window.app.map.getCenter().lat > 52), true));
      assert.equal(await page.inputValue('#search-bar'), '');

      await page.locator('#search-bar').press('Escape');
      await until(async () => assert.equal(await page.locator('.radius-header, .listing-km, .filter-pill-radius.filter-pill-active, .nearby-circle-draggable, .nearest-on').count(), 0));
      await until(async () => assert.ok(await page.locator('#suggestions-dropdown .country-group-header').count() > 0, 'wieder nach Ländern'));

      await holdRuhr(page);
      await page.mouse.click(START.x, START.y, { button: 'right' });
      await heads.first().waitFor();
      await page.waitForTimeout(1500);
      await place.locator('.pill-clear-x').dispatchEvent('click');   // × der Pille
      await until(async () => assert.match(await page.locator('.filter-pill-radius').getAttribute('class'), /filter-pill-passive/, 'ohne Ort gestrichelt'));
      await until(async () => assert.equal(await page.locator('.radius-header, .nearby-circle-draggable').count(), 0));
    }),

    flow('Laptop mit Touchscreen: Rechtsklick setzt den Umkreis in die Trefferliste, wie mit Maus allein', TOUCH_LAPTOP, async page => {
      await page.mouse.click(START.x, START.y, { button: 'right' });
      await page.locator('.filter-pill-radius.filter-pill-active').waitFor();
      assert.equal(await page.locator('.nearby-mobile-panel').count(), 0);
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

      ...[['Phone', PHONE], ['Tablet', TABLET]].map(([name, device]) => flow(`${name}: Kategorie-Filter wie „Laser“ bleiben beim Öffnen von „In der Nähe“ und gelten im Umkreis`, /** @type {any} */ (device), async page => {
    const result = await page.evaluate(() => {
      const { searchFilter, searchHeader, nearbyHeader, locations } = window.app;
      const style = locations.find(l => l.style)?.style;
      searchFilter.setStyleFilter(style, true);
      searchHeader.refresh();
      nearbyHeader.showAtCursor(51.3, 7.2);
      return { kept: searchFilter.selectedStyles.has(style), total: nearbyHeader.byDistance.length, other: nearbyHeader.byDistance.filter(s => s.style !== style).length, all: locations.length };
    });
    assert.ok(result.kept, 'Filter bleibt');
    assert.ok(result.total > 0 && result.total < result.all && result.other === 0, JSON.stringify(result));
  })),

  ...[['Phone', PHONE], ['Tablet', TABLET]].map(([name, device]) => flow(`${name}: lang drücken öffnet Panel + Liste (alle nach Entfernung, außerhalb blasser), Kreis folgt; × stellt die normale Liste wieder her`, /** @type {any} */ (device), async page => {
      await holdRuhr(page);   // sonst rückt beim Start noch ein Pin unter den Finger
      const all = await page.locator('#suggestions-dropdown .listing-item').count();
      const client = await page.context().newCDPSession(page);
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await freeSpot(page, 120, 330)] });
      await page.locator('.nearby-mobile-panel').waitFor();
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      const inside = () => page.locator('#suggestions-dropdown .listing-item:not(.is-outside)').count();
      const n = await inside();
      assert.ok(n >= 2, `${n} im Umkreis`);
      assert.ok(await page.locator('#suggestions-dropdown .listing-item.is-outside').count() > 0, 'die Liste bleibt vollständig');
      assert.equal(parseInt(await page.locator('.mf-chip-count').innerText()), n);
      const km = await page.locator('#suggestions-dropdown .listing-dist-pill').evaluateAll(l => l.slice(0, 20).map(e => parseFloat(e.textContent.replace(',', '.'))));
      assert.deepEqual(km, [...km].sort((x, y) => x - y), 'nach Entfernung');
      await page.locator('.mf-chip-place', { hasText: '12345' }).waitFor();
      assert.ok(await page.evaluate(() => [...document.querySelectorAll('#suggestions-dropdown .listing-item')].slice(0, 4).every(item => { const pill = item.querySelector('.listing-dist-pill').getBoundingClientRect(), row = item.getBoundingClientRect(); return pill.top >= row.top && pill.bottom <= row.bottom && pill.right <= row.right; })), 'Entfernung sichtbar, nicht umbrochen oder abgeschnitten');
      assert.equal(await page.locator('.search-container').getByText('DE', { exact: true }).count(), 0, 'Länderfilter weicht dem Umkreis, auch in der Chip-Leiste');
      await page.locator('path.nearby-circle-draggable').waitFor({ state: 'attached' });
      await page.waitForTimeout(900);
      assert.ok(await page.evaluate(() => { const { map, nearbyHeader } = window.app; return nearbyHeader.spacesWithin(nearbyHeader.radius).every(s => map.getBounds().contains([s.loc.lat, s.loc.long])); }), 'alle Spaces im Kreis sichtbar; der Kreisrand darf hinausragen');
      assert.ok(await page.evaluate(() => { const { markerById, nearbyHeader: n } = window.app; return [...markerById.values()].every(m => !m._icon || m._icon.classList.contains('is-beyond') === m.getLatLng().distanceTo([n.center.lat, n.center.lon]) > n.radius * 1000); }), 'Pins außerhalb blasser');
      const radius = () => page.evaluate(() => window.app.nearbyHeader.radius), before = await radius();
      await page.locator(`.nearby-mobile-panel .nearby-radius-clickarea[data-index="${await page.evaluate(() => Number(document.querySelector('.nearby-radius-pill').dataset.currentIndex) + 1)}"]`).click();
      await until(async () => { assert.ok(await radius() > before); assert.ok(await inside() >= n); assert.equal(parseInt(await page.locator('.mf-chip-count').innerText()), await inside()); });
      // Blättern rastet genau ins Raster, auch unter der Chip-Leiste
      await page.locator('#dropdown-nav-down').tap();
      await page.waitForTimeout(900);   // das Blättern läuft 420 ms; erst danach steht die Liste
      await until(async () => assert.ok(await page.evaluate(() => { const list = document.getElementById('suggestions-dropdown'), top = list.getBoundingClientRect().top; return list.scrollTop > 0 && [...list.querySelectorAll('.listing-item')].some(i => Math.abs(i.getBoundingClientRect().top - top) < 1); }), 'eine Zeile beginnt an der Oberkante'));
      // erneutes Wählen der Größe holt Karte und Liste zum Umkreis zurück
      await page.evaluate(() => { const { map, nearbyHeader: n } = window.app; map.setView([53, 10], 6, { animate: false }); n.changeRadius(n.radius); });
      await until(async () => assert.ok(await page.evaluate(() => { const { map, nearbyHeader: n } = window.app; return map.getZoom() > 8 && map.getBounds().contains([n.center.lat, n.center.lon]) && document.getElementById('suggestions-dropdown').scrollTop < 1; })));
      await page.click('.mf-chip-place .mf-chip-remove');
      await until(async () => assert.equal(await page.evaluate(() => window.app.routingManager._activeCountryFilter), 'Germany', 'Länderfilter von vorher ist zurück'));
      await page.waitForFunction(k => document.querySelectorAll('#suggestions-dropdown .listing-item').length >= k, all);
      await until(async () => assert.equal(await page.locator('.nearby-mobile-panel, path.nearby-circle-draggable, .leaflet-marker-icon.is-beyond').count(), 0));   // die Zeile gleitet noch hinaus
    })),
  ]);
});
