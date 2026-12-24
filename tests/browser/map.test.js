// tests/browser/map.test.js — die Karte selbst im echten Browser: Kacheln, Cluster, Gesten, Knöpfe, Klick ins Leere, Einbettung als Hintergrund
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, NOON, openPage, ready, serve, DESKTOP, PHONE, TABLET } from './_site.js';

let browser, site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser?.close(); site?.close(); });

const zoom = page => page.evaluate(() => window.app.map.getZoom());
const layers = page => page.evaluate(() => ({ cluster: document.querySelectorAll('.marker-cluster').length, pins: document.querySelectorAll('.leaflet-marker-icon:not(.marker-cluster)').length }));
async function until(check, ms = 8000) {
  for (const end = Date.now() + ms; ;) {
    try { return await check(); } catch (e) { if (Date.now() > end) throw e; await new Promise(r => setTimeout(r, 100)); }
  }
}
/** Zoomstufe, sobald der Start-Zoom fertig ist (dreimal gleich) */
async function settledZoom(page) {
  for (let last = NaN, same = 0; ;) {
    const now = await zoom(page);
    same = now === last ? same + 1 : 0;
    if (same === 3) return now;
    last = now;
    await page.waitForTimeout(250);
  }
}
/** Tippen mit einem oder zwei Fingern in der Kartenmitte (die Test-Uhr steht: zweimal Tippen ist immer ein Doppeltippen) */
const tap = (page, fingers, { move = false } = {}) => page.evaluate(({ fingers, move }) => {
  const el = window.app.map.getContainer(), pane = el.querySelector('.leaflet-map-pane'), r = el.getBoundingClientRect();
  const touches = [...Array(fingers)].map((_, i) => new Touch({ identifier: i, target: pane, clientX: r.left + r.width / 2 + i * 60, clientY: r.top + 40 }));
  const fire = (type, list) => pane.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: list, targetTouches: list, changedTouches: touches }));
  fire('touchstart', touches);
  if (move) fire('touchmove', touches);
  fire('touchend', []);
}, { fingers, move });

const SAFE_TOP = 59;   // Dynamic Island

const innerWidthOf = page => page.viewportSize().width;

test('Karte', { concurrency: 4 }, async t => {
  const flow = (name, device, run, opts = {}) => t.test(name, { timeout: 60000 }, async () => {
    const page = await openPage(browser, site.url, device, opts);
    try { await ready(page); await page.waitForTimeout(500); await run(page); assert.deepEqual(page.problems, []); } finally { await page.context().close(); }
  });

  await Promise.all([
    flow('Vektor-Kacheln: Ebene hängt an der Karte; Farbschema umschalten baut sie genau einmal neu', DESKTOP, async page => {
      await page.waitForSelector('#map .maplibregl-map', { state: 'attached' });
      assert.equal(await page.locator('#map.dark-mode-map').count(), 0);
      await page.emulateMedia({ colorScheme: 'dark' });
      await until(async () => assert.equal(await page.locator('#map.dark-mode-map').count(), 1));
      assert.equal(await page.locator('#map .maplibregl-map').count(), 1);
      await page.emulateMedia({ colorScheme: 'light' });
      await until(async () => assert.equal(await page.locator('#map.dark-mode-map').count(), 0));
      assert.equal(await page.locator('#map .maplibregl-map').count(), 1);
    }, { hash: '?tiles=vector' }),

    // Beim Öffnen steht der Pin noch am Bildrand, dann fährt die Karte hin: das Popup behielt seine Verschiebung und ragte links bzw. rechts hinaus
    ...['#/84', '#/227', '#/69'].map(hash => flow(`Handy, ${hash}: Popup liegt nach der Fahrt zum Pin ganz im Bild`, PHONE, page => until(async () => {
      const [left, right, tip] = await page.evaluate(() => ['.leaflet-popup-content-wrapper', '.leaflet-popup-tip'].flatMap(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.right]; }));
      assert.ok(Math.abs(tip - innerWidthOf(page) / 2) < 60, 'Fahrt zu Ende');
      assert.ok(left >= 0 && right <= innerWidthOf(page), `${left} … ${right}`);
      assert.equal(await page.locator('.popup-flipped').count(), 0, 'genug Platz über dem Pin');
    }), { hash })),

    // In der installierten App liegt die Statusleiste über der Karte, im Browser-Tab nicht: dort bliebe sonst oben ein leerer Streifen
    ...[['installierte App', SAFE_TOP, 60, 32], ['Browser-Tab', 0, 16, 14]].map(([name, safeTop, logo, gear]) => flow(`Handy, ${name}: Logo und Zahnrad nutzen den Platz oben`, PHONE, async page => {
      const top = sel => page.locator(sel).evaluate(el => Math.round(el.getBoundingClientRect().top));
      assert.deepEqual([await top('.title-bar'), await top('.settings-switcher')], [logo, gear]);
    }, { safeTop })),

    // Ab 8 Werkstätten zwei Spalten, auf allen Geräten gleich
    ...[['Handy', PHONE], ['Tablet', TABLET], ['Desktop', DESKTOP]].map(([name, device]) => flow(`${name}: Werkstätten im Popup zweispaltig und ganz in der Breite`, device, async page => {
      const row = page.locator('.popup-workshops');
      await row.dispatchEvent('pointerdown', { bubbles: true });
      const tip = await row.evaluate(el => { const s = getComputedStyle(el, '::after'), r = el.getBoundingClientRect(); return { text: el.getAttribute('aria-label'), half: (parseFloat(s.width) + 16) / 2, mid: r.left + r.width / 2 + (parseFloat(el.style.getPropertyValue('--tip-dx')) || 0) }; });
      assert.match(tip.text, /\t/);
      // Aufnahme vom 24.12.: die kürzende Zeile (overflow) schnitt die Symbole oben ab
      const cut = await page.locator('.popup-workshops-row').evaluate(el => { const box = el.getBoundingClientRect(), i = el.querySelector('i').getBoundingClientRect(); return i.top < box.top || i.bottom > box.bottom; });
      assert.equal(cut, false, 'Symbole abgeschnitten');
      // Symbole + „+x“ = alle Werkstätten, nichts ragt über die Zeile
      const all = await page.locator('.popup-workshops-row').evaluate(el => { const i = [...el.querySelectorAll('i')], more = el.querySelector('.popup-workshops-more'); return { total: i.length, shown: i.filter(x => !x.hidden).length, more: Number(more?.textContent ?? 0), over: el.scrollWidth - el.clientWidth }; });
      assert.equal(all.shown + all.more, all.total, JSON.stringify(all));
      assert.ok(all.over <= 0 && all.shown >= all.total / 2, JSON.stringify(all));
      const icons = await row.locator('i, .popup-workshops-more').filter({ visible: true }).evaluateAll(els => els.map(e => e.getBoundingClientRect()).map(r => [r.left, r.right]));
      assert.ok(tip.mid > icons[0][0] && tip.mid < icons.at(-1)[1], 'Liste steht über den Symbolen');
      assert.ok(tip.mid - tip.half >= 0 && tip.mid + tip.half <= innerWidthOf(page), JSON.stringify(tip));
      // Die Karte fährt so hin, dass Logo, Liste und Popup über dem Pin Platz haben (zoom-manager.js singlePinY): die Liste verdeckt das Popup nicht
      assert.equal(await row.getAttribute('data-microtip-position'), 'top');
      // … und ganz im sichtbaren Teil der Karte: ohne freien Platz über der Zeile klappt die Liste nach unten auf
      const y = await row.evaluate(el => { const s = getComputedStyle(el, '::after'), r = el.getBoundingClientRect(), h = parseFloat(s.height) + parseFloat(s.paddingTop) + parseFloat(s.paddingBottom), down = el.dataset.microtipPosition === 'bottom'; return { top: down ? r.bottom + 11 : r.top - 16 - h, bottom: down ? r.bottom + 11 + h : r.top - 16, map: document.getElementById('map').getBoundingClientRect().bottom }; });
      assert.ok(y.top >= (device === PHONE ? SAFE_TOP : 0) && y.bottom <= y.map, JSON.stringify(y));
    }, { hash: '#/12', safeTop: device === PHONE ? SAFE_TOP : 0 })),

    // Aufnahme vom 24.12.: Popup unter dem Pin → Popup-Spitze und Tooltip-Pfeil lagen unlesbar aneinander
    ...[['Handy', PHONE], ['Tablet', TABLET], ['Desktop', DESKTOP]].map(([name, device]) => flow(`${name}: liegt das Popup unter dem Pin, hält der Pfeil der Werkstatt-Liste Abstand zur Popup-Spitze`, device, async page => {
      await page.waitForTimeout(1500);
      await settledZoom(page);
      const seen = await page.evaluate(() => {
        const map = window.app.map, seen = [], pins = [];
        window.app.clusterGroup.eachLayer(pin => { if (pin._icon) pins.push(pin); });
        for (const x of [0.3, 0.5, 0.7]) for (const pin of pins) {
          const at = map.latLngToContainerPoint(pin.getLatLng());
          map.panBy([at.x - map.getSize().x * x, at.y - 170], { animate: false });
          pin.openPopup();
          const popup = pin.getPopup().getElement(), row = popup?.matches('.popup-flipped') && popup.querySelector('.popup-workshops');   // ältere Popups blenden noch aus
          if (!row) continue;
          row.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
          const r = row.getBoundingClientRect(), t = popup.querySelector('.leaflet-popup-tip').getBoundingClientRect();
          seen.push({ up: row.dataset.microtipPosition === 'top', dist: Math.round(Math.abs(r.left + r.width / 2 + parseFloat(row.style.getPropertyValue('--tip-arrow-dx')) - (t.left + t.width / 2))) });
        }
        return seen;
      });
      assert.ok(seen.length > 0, 'kein Popup unter dem Pin');
      assert.deepEqual(seen.filter(s => s.up && s.dist < 21), [], JSON.stringify(seen));   // halbe Pfeilbreite 9 + halbe Spitze 12 px: sie berühren sich nicht; die Liste bleibt stehen, nur ihr Pfeil weicht aus
      assert.ok(seen.some(s => s.up), 'Liste klappt nur bei Platzmangel nach unten auf')
    }, { hash: '#/?open' })),

    // Aufnahme vom 24.12.: Pins am Rand lagen so dicht an der Displaykante, dass die Karte beim Antippen jedes Mal nach innen rückte
    ...[['Handy', PHONE], ['Tablet', TABLET], ['Desktop', DESKTOP]].map(([name, device]) => flow(`Startzoom ${name}: kein Popup verschiebt die Karte; Statusleiste/Dynamic Island und Logo bleiben frei von Pins und Popups`, device, async page => {
      await page.clock.setSystemTime(NOON);   // laufende Uhr: sonst endet der Flug am Desktop nie
      await page.waitForTimeout(1500);
      await settledZoom(page);
      const result = await page.evaluate(async () => {
        const map = window.app.map, box = map.getContainer().getBoundingClientRect();
        const pans = [];
        map.panBy = offset => { pans.push(offset); return map; };
        const pins = [];
        window.app.clusterGroup.eachLayer(pin => { if (pin._icon) pins.push({ pin, at: map.latLngToContainerPoint(pin.getLatLng()) }); });
        pins.sort((a, b) => a.at.x - b.at.x);
        const popupTops = [], logo = document.querySelector('.title');
        const overlaps = (a, b, gap = 0) => a.right > b.left - gap && a.left < b.right + gap && a.bottom > b.top - gap && a.top < b.bottom + gap;
        const crowding = [...document.querySelectorAll('.leaflet-marker-icon')].filter(e => overlaps(e.getBoundingClientRect(), logo.getBoundingClientRect(), 7)).length;
        let logoHits = 0, wrongDim = 0, shifted = 0;
        const crooked = [];
        for (const { pin } of pins) {
          pin.openPopup();
          await new Promise(r => setTimeout(r, 400));
          const popup = document.querySelector('.leaflet-popup-content-wrapper').getBoundingClientRect();
          popupTops.push(popup.top);
          const middle = sel => { const b = document.querySelector(sel).getBoundingClientRect(); return b.left + b.width / 2; };
          const pinMiddle = pin._icon.getBoundingClientRect().left + 12.5;
          if (Math.abs(middle('.leaflet-popup-tip') - pinMiddle) > 0.05 || pinMiddle % 1 !== 0.5) crooked.push([middle('.leaflet-popup-tip'), pinMiddle]);
          const shift = popup.left - document.querySelector('.leaflet-popup').getBoundingClientRect().left;
          if (shift) shifted++;
          if (Math.abs((parseFloat(getComputedStyle(document.querySelector('.leaflet-popup'), '::before').translate) || 0) - shift) > 0.05) crooked.push(['Unschärfe', shift]);
          const covered = overlaps(popup, logo.getBoundingClientRect());
          if (covered !== logo.classList.contains('popup-active')) wrongDim++;
          if (covered || overlaps(pin._icon.getBoundingClientRect(), logo.getBoundingClientRect())) logoHits++;
          pin.closePopup();
        }
        return { crooked, shifted, pans, popupTops, logoHits, wrongDim, crowding, count: pins.length, pinTop: Math.min(...pins.map(p => p.at.y)) - 41, side: Math.min(pins[0].at.x, box.width - pins.at(-1).at.x) };
      });
      assert.ok(result.count >= 5, `zu wenige Pins für eine Aussage: ${result.count}`);
      assert.deepEqual(result.pans, []);
      assert.deepEqual(result.crooked, [], 'Popup-Spitze genau auf der Pin-Mitte (sonst 1 px Versatz), Unschärfe-Ebene genau unter der Fläche');
      if (device === PHONE) assert.ok(result.shifted > 0, 'mindestens ein Popup am Rand verschoben, sonst prüft der Test nichts');
      assert.deepEqual({ logoHits: result.logoHits, wrongDim: result.wrongDim, crowding: result.crowding }, { logoHits: 0, wrongDim: 0, crowding: 0 }, 'Logo bleibt frei und wird nur blass, wenn es verdeckt ist');
      assert.ok(result.side >= 43, `Randabstand ${result.side}`);
      assert.ok(result.pinTop >= SAFE_TOP, `Pin in der Statusleiste: ${result.pinTop}`);
      assert.ok(Math.min(...result.popupTops) >= SAFE_TOP, `Popup in der Statusleiste: ${Math.min(...result.popupTops)}`);
    }, { hash: '#/?open', safeTop: SAFE_TOP })),

    flow('Raster-Kacheln: OpenStreetMap statt MapLibre', DESKTOP, async page => {
      assert.equal(await page.locator('#map .maplibregl-map').count(), 0);
      assert.match(await page.locator('.leaflet-control-attribution').innerText(), /OpenStreetMap/);
      assert.equal(await page.evaluate(() => Object.values(window.app.map._layers).filter(l => /tile\.openstreetmap\.org/.test(l._url ?? '')).length), 1);
    }, { hash: '?tiles=raster' }),

    flow('Cluster aus und wieder an: alle Pins einzeln, danach wieder gebündelt; der Ausschnitt bleibt', DESKTOP, async page => {
      await until(async () => assert.ok((await layers(page)).cluster > 0));
      const start = await zoom(page), pins = (await layers(page)).pins;
      await page.evaluate(() => window.app.mapUtils.toggleClustering(false));
      await until(async () => { const l = await layers(page); assert.equal(l.cluster, 0); assert.ok(l.pins > pins); });
      assert.equal(await page.evaluate(() => window.app.mapUtils.isClusteringEnabled()), false);
      await page.evaluate(() => window.app.mapUtils.toggleClustering(true));
      await until(async () => assert.ok((await layers(page)).cluster > 0));
      assert.equal(await zoom(page), start);
    }),

    flow('Verschieben zeigt den Knopf „zurück zum Ausschnitt“, Klick darauf blendet ihn wieder aus', DESKTOP, async page => {
      const button = page.locator('#desktop-rezoom-btn');
      await page.clock.setSystemTime(new Date('2026-12-02T15:00:00Z'));   // Uhr läuft: sonst endet der Flug der Karte nie
      await page.fill('#search-bar', 'hamburg');   // erst nach einem Auto-Zoom gibt es einen Ausschnitt, zu dem es zurückgeht
      await page.waitForFunction(() => !!window.app.zoomManager.previousZoomBounds && window.app.map.getZoom() > 8);
      await settledZoom(page);   // Flug zu Ende
      assert.doesNotMatch(await button.getAttribute('class'), /visible/);
      await page.mouse.move(500, 500);
      await page.mouse.down();
      await page.mouse.move(300, 350, { steps: 6 });
      await page.mouse.up();
      await until(async () => assert.match(await button.getAttribute('class'), /visible/));
      await button.click();
      await until(async () => assert.doesNotMatch(await button.getAttribute('class'), /visible/));
    }),

    flow('Während des Startflugs suchen: Die Karte landet beim neuen Ziel, kein Knopf „zurück“, das Mausrad rastet wieder ein', DESKTOP, async page => {
      await page.clock.setSystemTime(NOON);
      await page.evaluate(() => {
        const { zoomManager: z, map } = window.app, to = (lat, lng) => [{ getLatLng: () => L.latLng(lat, lng) }];
        const around = (lat, lng) => L.latLngBounds([lat - .1, lng - .1], [lat + .1, lng + .1]);
        z.executeThreeFrameZoom(map.getBounds(), around(48.1, 11.5), to(48.1, 11.5));                       // München …
        setTimeout(() => z.executeThreeFrameZoom(map.getBounds(), around(53.55, 10), to(53.55, 10)), 300);   // … doch lieber Hamburg
      });
      await page.waitForTimeout(4500);
      const { lat, zoom: end, snap, auto, moved } = await page.evaluate(() => ({ lat: window.app.map.getCenter().lat, zoom: window.app.map.getZoom(), snap: window.app.map.options.zoomSnap, auto: window.app.zoomManager._isAutoZooming, moved: window.app.zoomManager._userMoved }));
      assert.ok(Math.abs(lat - 53.55) < .05 && end === 13, `${lat} / Zoom ${end}`);
      assert.deepEqual({ snap, auto, moved }, { snap: 1, auto: false, moved: false });
    }),

    flow('Klick auf die Karte und Rechtsklick schließen das Popup; Klick auf das Logo löscht Suche und Filter', DESKTOP, async page => {
      const items = page.locator('#suggestions-dropdown .listing-item[data-location-id]');
      const all = await items.count();
      const popup = page.locator('.leaflet-popup');
      for (const mouse of ['left', 'right']) {
        await items.first().click();
        await popup.first().waitFor();
        await page.mouse.click(60, 700, { button: mouse });
        await until(async () => assert.equal(await popup.count(), 0));
        await page.keyboard.press('Escape');
      }
      await page.fill('#search-bar', 'berlin');
      await until(async () => assert.ok(await items.count() < all));
      await page.click('.title-bar a');
      await until(async () => { assert.equal(await page.inputValue('#search-bar'), ''); assert.ok(await items.count() >= all); });
    }),

    flow('Logo wird nur blass, solange ein Popup es verdeckt — auch nach dem Verschieben der Karte', PHONE, async page => {
      const dimmed = () => page.evaluate(() => document.querySelector('.title').classList.contains('popup-active'));
      await page.evaluate(() => {
        const { map, markerById, clusterGroup, locations } = window.app, marker = markerById.get(locations[0].ID);
        map.removeLayer(clusterGroup); marker.addTo(map); map.setView(marker.getLatLng(), 12, { animate: false }); marker.openPopup();
      });
      await page.locator('.leaflet-popup').waitFor();
      const moveOver = side => page.evaluate(side => {   // Popup genau unter das Logo bzw. weit darunter schieben
        const popup = document.querySelector('.leaflet-popup-content-wrapper').getBoundingClientRect(), logo = document.querySelector('.title').getBoundingClientRect();
        window.app.map.panBy([popup.left - logo.left, popup.top - logo.top - side], { animate: false });
      }, side);
      // Verschieben gehört in die Wiederholung: Auf einem langsamen Rechner wird das Popup erst nach dem ersten Verschieben platziert und liegt dann woanders
      await until(async () => { await moveOver(0); assert.equal(await dimmed(), true); });
      await until(async () => { await moveOver(200); assert.equal(await dimmed(), false); });
    }),

    flow('Phone: Bei den längsten Namen bleibt das Lesezeichen-Symbol im Popup (Name wird gekürzt)', PHONE, async page => {
      const gaps = await page.evaluate(async () => {
        const { locations, searchHeader } = window.app, result = [];
        for (const space of locations.toSorted((a, b) => b.name.length - a.name.length).slice(0, 5)) {
          searchHeader.handleItemClick(space);
          await new Promise(r => setTimeout(r, 450));
          const popup = [...document.querySelectorAll('.leaflet-popup-content-wrapper')].at(-1);
          result.push(popup.getBoundingClientRect().right - popup.querySelector('.popup-bookmark').getBoundingClientRect().right);
        }
        return result;
      });
      assert.ok(gaps.every(gap => gap >= 10), gaps.map(Math.round).join(' / '));
    }),

    flow('Phone: Doppeltippen zoomt hinein, mit zwei Fingern heraus; einmal tippen und Wischen nicht', PHONE, async page => {
      const start = await settledZoom(page);
      await tap(page, 1, { move: true });
      await tap(page, 1);
      await page.waitForTimeout(400);
      assert.equal(await zoom(page), start);
      await tap(page, 1);
      await until(async () => assert.ok(Math.abs(await zoom(page) - start - 2 / 3) < 0.01, 'hinein'));
      await page.waitForTimeout(400);   // Zoom-Animation zu Ende: bis dahin nimmt Leaflet keinen neuen Zoom an
      await tap(page, 2);
      await tap(page, 2);
      await until(async () => assert.ok(Math.abs(await zoom(page) - start) < 0.01, 'heraus'));
    }),

    flow('Phone: Tippen auf einen Cluster fächert ihn auf, statt zu zoomen', PHONE, async page => {
      const start = await settledZoom(page);
      await page.evaluate(() => {
        const found = [];
        window.app.clusterGroup._featureGroup.eachLayer(l => { if (l.getChildCount?.() > 1) found.push(l); });
        found.sort((a, b) => a.getChildCount() - b.getChildCount())[0].fire('click', {}, true);
      });
      await until(async () => assert.ok(await page.evaluate(() => !!window.app.clusterGroup._spiderfied)));
      assert.equal(await zoom(page), start);
    }),

    flow('Phone: Auch knapp neben einem kleinen Kreis zählt das Tippen (halbe Fingerbreite); weiter weg nicht; daneben tippen faltet wieder zusammen', PHONE, async page => {
      await settledZoom(page);
      // kleiner Kreis mit Platz: je ein Punkt 19 px (noch getroffen) und 30 px (nicht mehr) neben der Mitte, der keinem anderen Kreis oder Pin gehört
      const spot = await page.evaluate(() => {
        const { map, clusterGroup } = window.app, box = map.getContainer().getBoundingClientRect(), all = [];
        clusterGroup._featureGroup.eachLayer(l => all.push({ l, p: map.latLngToContainerPoint(l.getLatLng()) }));
        const free = (own, distance) => [...Array(16)].map((_, i) => own.p.add([distance * Math.cos(i * Math.PI / 8), distance * Math.sin(i * Math.PI / 8)]))
          .find(at => all.every(o => o === own || o.p.distanceTo(at) > 40) && !document.elementFromPoint(at.x + box.left, at.y + box.top)?.closest('.leaflet-marker-icon, .search-container, .title-bar, .map-status, button') && at.y > 0 && at.y < box.height);
        for (const own of all.filter(o => o.l.getChildCount?.() < 10)) {
          const [near, far] = [free(own, 19), free(own, 30)];
          if (near && far) return { near: [near.x + box.left, near.y + box.top], far: [far.x + box.left, far.y + box.top], id: own.l._leaflet_id };
        }
      });
      assert.ok(spot, 'kein freistehender Kreis gefunden');
      // mouse statt touchscreen: Chromium zieht Fingertipps knapp daneben selbst auf den Kreis, geprüft wird hier die eigene Regel (für Browser ohne das)
      const spread = () => page.evaluate(() => window.app.clusterGroup._spiderfied?._leaflet_id ?? null);
      await page.mouse.click(...spot.far);
      assert.equal(await spread(), null);
      await page.waitForTimeout(500);   // sonst Doppeltippen
      await page.mouse.click(...spot.near);
      await until(async () => assert.equal(await spread(), spot.id));
      await page.waitForTimeout(700);
      await page.mouse.click(...spot.near);
      await until(async () => assert.equal(await spread(), null));
    }),

    t.test('Als Hintergrund eingebettet (iFrame): Karte fest, Klick auf einen Eintrag öffnet die Karte im ganzen Fenster', { timeout: 60000 }, async () => {
      const page = await openPage(browser, site.url, DESKTOP, { hash: '404.html' });
      try {
        await page.setContent(`<iframe id="bg" src="${site.url}/" style="width:1200px;height:760px;border:0"></iframe>`);
        const frame = await (await page.waitForSelector('#bg')).contentFrame();
        await frame.waitForSelector('#suggestions-dropdown .listing-item[data-location-id]', { timeout: 20000 });
        assert.deepEqual(await frame.evaluate(() => ['dragging', 'scrollWheelZoom', 'doubleClickZoom', 'boxZoom', 'keyboard'].filter(k => window.app.map[k].enabled())), []);
        await frame.locator('#suggestions-dropdown .listing-item[data-location-id]').first().click();
        await page.waitForFunction(() => !!document.querySelector('#map') && !document.querySelector('#bg'), null, { timeout: 10000 });
      } finally { await page.context().close(); }
    }),
  ]);
});
