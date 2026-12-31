// tests/browser/map.test.js — die Karte selbst im echten Browser: Kacheln, Cluster, Gesten, Knöpfe, Klick ins Leere, Einbettung als Hintergrund
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, NOON, openPage, ready, serve, spaces, DESKTOP, PHONE, TABLET, settledZoom } from './_site.js';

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
// Auf Zustände warten statt auf feste Zeiten: ein ausgelasteter Rechner braucht für dasselbe länger
/** popup-scale.js (Leerlaufzeit) ist geladen: nur dieses Modul hört auf „popupdismiss“ */
const popupScaleReady = page => page.waitForFunction(() => window.app.map.listens('popupdismiss'));
/** Kein Popup wächst oder schrumpft mehr (erst nach zwei Bildern geprüft: die Bewegung beginnt ein Bild nach dem Auslöser) */
const popupStill = page => page.evaluate(async () => {
  const moving = p => p.matches('.popup-growing, .popup-shrinking') || p.getAnimations({ subtree: true }).some(a => a.playState === 'running' && a.effect.getTiming().iterations !== Infinity);
  const frame = () => new Promise(requestAnimationFrame);
  do { await frame(); await frame(); } while ([...document.querySelectorAll('.leaflet-popup')].some(moving));
});
/** Animationen langsamer: auf einem langsamen Rechner passen 120 ms sonst zwischen zwei Bilder, und der Test sieht nichts davon */
const slowAnimations = async (page, rate) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: rate });
};
/** Tippen mit einem oder zwei Fingern in der Kartenmitte (zweimal direkt nacheinander = Doppeltippen, ab 0,35 s Abstand nicht mehr) */
const tap = (page, fingers, { move = false } = {}) => page.evaluate(({ fingers, move }) => {
  const el = window.app.map.getContainer(), pane = el.querySelector('.leaflet-map-pane'), r = el.getBoundingClientRect();
  const touches = [...Array(fingers)].map((_, i) => new Touch({ identifier: i, target: pane, clientX: r.left + r.width / 2 + i * 60, clientY: r.top + 40 }));
  const fire = (type, list) => pane.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: list, targetTouches: list, changedTouches: touches }));
  fire('touchstart', touches);
  if (move) fire('touchmove', touches);
  fire('touchend', []);
}, { fingers, move });

/** Läuft in der Seite: größter Abstand der Linie von ihren drei Bezugspunkten (Pin-Spitze, Ansatz 4 px hinter der Listenkante = TUCK, Mitte des sichtbaren Eintrags) in px; keine Linie = Infinity */
function gapInPage() {
  const el = document.querySelector('.connection-line'), item = document.querySelector('.listing-item.active');
  if (!el || !item) return Infinity;
  const at = el.getBoundingClientRect();
  const [tail, stroke] = [...el.querySelectorAll('path')].map(path => path.getAttribute('d').match(/-?\d+(\.\d+)?/g).map(Number));
  const start = tail.slice(2, 4), end = stroke.slice(-2);   // Ecke an der Listenkante, Ende am Pin
  const icon = window.app.markerById.get(Number(item.dataset.locationId))._icon, box = icon.getBoundingClientRect(), css = getComputedStyle(icon);
  const pin = [box.left - parseFloat(css.marginLeft), box.top - parseFloat(css.marginTop)];
  const row = item.getBoundingClientRect(), list = item.parentElement.getBoundingClientRect(), frame = item.closest('.dropdown-main, .nearby-popover').getBoundingClientRect();
  return Math.max(Math.hypot(at.left + end[0] - pin[0], at.top + end[1] - pin[1]), Math.abs(at.left + start[0] - frame.left - 4), Math.abs(at.top + start[1] - Math.max(row.top, list.top)));
}
const lineGap = page => page.evaluate(gapInPage);

const SAFE_TOP = 59;   // Dynamic Island

const innerWidthOf = page => page.viewportSize().width;

test('Karte', { concurrency: 4 }, async t => {
  const flow = (name, device, run, opts = {}) => t.test(name, { timeout: 60000 }, async () => {
    const page = await openPage(browser, site.url, device, opts);
    try { await ready(page); await page.waitForTimeout(500); await run(page); assert.deepEqual(page.problems, []); } finally { await page.context().close(); }
  });

  await Promise.all([
    flow('Popup zu einem Pin außerhalb des Bildes: die Karte rückt ihn her, oben und unten wie seitlich', DESKTOP, async page => {
      await page.evaluate(() => window.app.map.setView([51, 10], 9, { animate: false }));
      for (const [x, y] of [[400, -300], [400, 1100], [-300, 400]]) {
        await page.evaluate(([x, y]) => {
          const { map, markerById } = window.app, marker = [...markerById.values()][0];
          map.closePopup();
          const size = map.getSize(), at = map.project(marker.getLatLng(), 9);
          map.setView(map.unproject(at.add([size.x / 2 - x, size.y / 2 - y]), 9), 9, { animate: false });
          if (!map.hasLayer(marker)) marker.addTo(map);
          window.app.searchHeader.listingCore.lastInputMethod = 'keyboard';   // Durchschalten; bloßes Überfahren bewegt die Karte nie
          marker._openedByHover = true;
          marker.openPopup();
        }, [x, y]);
        await until(async () => assert.ok(await page.evaluate(() => {
          const { map, markerById } = window.app, p = map.latLngToContainerPoint([...markerById.values()][0].getLatLng()), size = map.getSize();
          return p.x > 0 && p.x < size.x && p.y > 41 && p.y <= size.y;
        }), `Pin von ${x}/${y} im Bild`));
      }
    }),

    flow('Vektor-Kacheln: Hell/Dunkel wechselt nur den Filter, die Karte bleibt; die Einstellung geht vor', DESKTOP, async page => {
      await page.waitForSelector('#map .maplibregl-canvas', { state: 'attached' });
      // Über das Menü, wie ein Mensch: im gebauten Stand (deploy.yml) lassen sich keine Quelldateien laden
      const choose = async mode => {
        await page.locator('.settings-gear-button-solo:has(.fa-gear)').click();
        await page.locator(`[data-mode="${mode}"]`).click();
        await page.keyboard.press('Escape');
      };
      const filter = () => page.evaluate(() => { const canvas = document.querySelector('#map .maplibregl-canvas'); window.firstCanvas ??= canvas; return window.firstCanvas === canvas ? getComputedStyle(canvas).filter : 'neu gebaut'; });
      assert.equal(await filter(), 'none');
      await page.emulateMedia({ colorScheme: 'dark' });
      assert.match(await filter(), /^invert\(1\)/);
      await choose('light');
      assert.equal(await filter(), 'none');
      await page.emulateMedia({ colorScheme: 'light' });
      await choose('dark');
      assert.match(await filter(), /^invert\(1\)/);
    }, { hash: '?tiles=vector' }),

    // Beim Öffnen steht der Pin noch am Bildrand, dann fährt die Karte hin: das Popup behielt seine Verschiebung und ragte links bzw. rechts hinaus
    ...['#/84', '#/227', '#/69'].map(hash => flow(`Handy, ${hash}: Popup liegt nach der Fahrt zum Pin ganz im Bild`, PHONE, page => until(async () => {
      const [left, right, tip] = await page.evaluate(() => ['.leaflet-popup-content-wrapper', '.leaflet-popup-tip'].flatMap(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.right]; }));
      assert.ok(Math.abs(tip - innerWidthOf(page) / 2) < 60, 'Fahrt zu Ende');
      assert.ok(left >= 0 && right <= innerWidthOf(page), `${left} … ${right}`);
      assert.equal(await page.locator('.popup-flipped').count(), 0, 'genug Platz über dem Pin');
    }), { hash })),

    // In der installierten App liegt die Statusleiste über der Karte, im Browser-Tab nicht: dort bliebe sonst oben ein leerer Streifen
    ...[['installierte App', SAFE_TOP, 60], ['Browser-Tab', 0, 16]].map(([name, safeTop, y]) => flow(`Handy, ${name}: Logo und Zahnrad nutzen den Platz oben`, PHONE, async page => {
      const [logo, gear] = await page.evaluate(() => ['.title-bar a', '.settings-gear-button-solo'].map(s => {
        const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, right: innerWidth - r.right, middle: (r.top + r.bottom) / 2, bar: Math.round(document.querySelector(s).closest('.title-bar, .settings-switcher').getBoundingClientRect().top) };
      }));
      assert.deepEqual([logo.bar, gear.bar], [y, y]);
      assert.ok(Math.abs(logo.middle - gear.middle) <= 1, `Mitten gleich: ${logo.middle} / ${gear.middle}`);
      assert.ok(Math.abs(logo.left - gear.right) <= 1, `gleicher Rand: ${logo.left} / ${gear.right}`);
    }, { safeTop })),

    // Alle Werkstätten stehen mit Namen im Popup; das größte (14) passt auch in das kleine Fenster eines Handy-Browsers, ohne Logo oder Zahnrad zu verdecken
    ...[['Handy', PHONE], ['Handy, kleines Fenster', { ...PHONE, viewport: { width: 390, height: 660 } }], ['Tablet', TABLET], ['Desktop', DESKTOP]].map(([name, device]) => flow(`${name}: Popup zeigt alle Werkstätten, liegt frei und ganz in der Karte`, device, page => until(async () => {
      const seen = await page.evaluate(() => {
        const box = s => document.querySelector(s).getBoundingClientRect(), popup = box('.leaflet-popup-content-wrapper'), map = box('#map');
        const hit = s => { const r = box(s); return r.right > popup.left && r.left < popup.right && r.bottom > popup.top && r.top < popup.bottom; };
        const names = [...document.querySelectorAll('.popup-workshops li')].map(e => ({ text: e.textContent.trim(), r: e.getBoundingClientRect(), wide: e.scrollWidth > e.clientWidth + 1 }));
        return { count: names.length, bad: names.filter(n => !n.text || n.wide || n.r.left < popup.left || n.r.right > popup.right), inside: popup.top >= map.top && popup.bottom <= map.bottom && popup.left >= 0 && popup.right <= innerWidth,
          covered: ['.title-bar', '.settings-switcher'].filter(hit) };
      });
      assert.deepEqual(seen, { count: 14, bad: [], inside: true, covered: [] });
    }), { hash: '#/12' })),

    flow('Popup: Termin und Adresse sind getrennte Flächen, jede hebt sich beim Überfahren allein hervor', DESKTOP, async page => {
      const id = await page.evaluate(() => { const l = window.app.locations.find(x => x.weekly?.time && x.weekly.weekday <= 6 && x.events && (x.workshops || []).length); location.hash = `#/${l.ID}`; return l.ID; });
      await page.waitForFunction(id => new RegExp(`/${id}\\b`).test(location.hash) && document.querySelectorAll('.popup-visit a.popup-visit-row').length === 2, id);
      await page.waitForTimeout(1500);
      const filled = () => page.locator('.popup-visit-row').evaluateAll(rows => rows.map(r => / 100%$/.test(getComputedStyle(r).backgroundPosition)));
      for (const [n, want] of [[0, [true, false]], [1, [false, true]]]) {
        await page.locator('.popup-visit-row').nth(n).hover();
        await until(async () => assert.deepEqual(await filled(), want));
      }
    }),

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
          await Promise.all([...document.querySelectorAll('.leaflet-popup')].flatMap(el => el.getAnimations()).map(animation => animation.finished.catch(() => {})));   // gemessen wird das ausgewachsene Popup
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
      assert.ok(result.side >= (device === PHONE ? 35 : 43), `Randabstand ${result.side}`);   // am Handy darf das Popup bis 2 px an den Rand
      assert.ok(result.pinTop >= SAFE_TOP, `Pin in der Statusleiste: ${result.pinTop}`);
      assert.ok(Math.min(...result.popupTops) >= SAFE_TOP, `Popup in der Statusleiste: ${Math.min(...result.popupTops)}`);
    }, { hash: '#/?open', safeTop: SAFE_TOP })),

    flow('Raster-Kacheln: OpenStreetMap statt MapLibre', DESKTOP, async page => {
      assert.equal(await page.locator('#map .maplibregl-map').count(), 0);
      assert.match(await page.locator('.leaflet-control-attribution').innerText(), /OpenStreetMap/);
      assert.equal(await page.evaluate(() => Object.values(window.app.map._layers).filter(l => /tile\.openstreetmap\.org/.test(l._url ?? '')).length), 1);
    }, { hash: '?tiles=raster' }),

    // GarageLab und Maschinendorf haben dieselbe Adresse: ihre Pins bleiben auf jeder Stufe ein Kreis
    ...[[DESKTOP, 'Desktop'], [PHONE, 'Phone']].map(([device, how]) =>
      flow(`${how}: Ein Link auf einen Space öffnet sein Popup, auch wenn der Pin im Kreis steckt`, device, async page => {
        const title = page.locator('.leaflet-popup .popup-title-row h3');
        await title.waitFor({ timeout: 15000 });
        assert.match(await title.textContent(), /GarageLab/);
      }, { hash: '#/' + spaces().find(s => s.name.includes('GarageLab')).ID })),

    flow('Cluster aus und wieder an: alle Pins einzeln, danach wieder gebündelt; der Ausschnitt bleibt', DESKTOP, async page => {
      const start = await settledZoom(page), pins = (await layers(page)).pins;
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

    flow('Desktop: Der graue Rahmen zeigt genau das Zielbild, auch bei nur einem Treffer', DESKTOP, async page => {
      await settledZoom(page);   // der Startflug liefe sonst dazwischen
      for (const places of [[[51.03, 4.48]], [[52.52, 13.4], [52.48, 13.45], [52.5, 13.3]]]) {
        await page.evaluate(places => {
          const { zoomManager: z, map } = window.app;
          z.executeNormalZoom(places.map(at => L.marker(at)));
          // Ziel = die Fläche, die der Rahmen ausspart
          window.hole = z.viewportAt(z.destination(places.map(at => L.marker(at))));
        }, places);
        // Mitten im Flug ist das Ziel schon hell: keine der vier Schleierflächen liegt auf seiner Mitte
        const veiled = await page.evaluate(() => new Promise(done => setTimeout(() => {
          const { map } = window.app, box = map.getContainer().getBoundingClientRect(), at = map.latLngToContainerPoint(window.hole.getCenter());
          const [x, y] = [box.x + at.x, box.y + at.y];
          done([...document.querySelectorAll('.zoom-frame')].at(-1).querySelectorAll('i:nth-child(-n+4)').values().some(part => {
            const r = part.getBoundingClientRect();
            return x > r.left + 1 && x < r.right - 1 && y > r.top + 1 && y < r.bottom - 1;
          }));
        }, 300)));
        assert.equal(veiled, false, 'Zielfläche im Flug nicht verschleiert');
        await until(async () => {
          const off = await page.evaluate(() => {
            const { zoomManager: z, map } = window.app, size = map.getSize();
            const a = map.latLngToContainerPoint(window.hole.getNorthWest()), b = map.latLngToContainerPoint(window.hole.getSouthEast());
            return { busy: z._isAutoZooming, px: Math.round(Math.max(Math.abs(a.x), Math.abs(a.y), Math.abs(b.x - size.x), Math.abs(b.y - size.y))) };
          });
          assert.equal(off.busy, false);
          assert.ok(off.px <= 2, `${places.length} Treffer: Rahmen weicht am Ziel ${off.px} px vom Bildrand ab`);
        });
      }
      await until(async () => assert.equal(await page.locator('.zoom-frame').count(), 0, 'danach ist er weg'));
    }),

    flow('Während des Startflugs suchen: Die Karte landet beim neuen Ziel, kein Knopf „zurück“, das Mausrad bleibt stufenlos', DESKTOP, async page => {
      await page.clock.setSystemTime(NOON);
      await page.evaluate(() => {
        const { zoomManager: z, map } = window.app, to = (lat, lng) => [{ getLatLng: () => L.latLng(lat, lng) }];
        z.executeThreeFrameZoom(to(48.1, 11.5));                       // München …
        setTimeout(() => z.executeThreeFrameZoom(to(53.55, 10)), 300);   // … doch lieber Hamburg
      });
      await page.waitForTimeout(3000);   // beide Flüge; ein ausgelasteter Rechner braucht länger → danach auf das Ergebnis warten
      await until(async () => {
        const { lat, zoom: end, snap, auto, moved } = await page.evaluate(() => ({ lat: window.app.map.getCenter().lat, zoom: window.app.map.getZoom(), snap: window.app.map.options.zoomSnap, auto: window.app.zoomManager._isAutoZooming, moved: window.app.zoomManager._userMoved }));
        assert.ok(Math.abs(lat - 53.55) < .05 && end === 13, `${lat} / Zoom ${end}`);
        assert.deepEqual({ snap, auto, moved }, { snap: 0, auto: false, moved: false });
      });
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

    ...[['Phone', PHONE], ['Desktop', DESKTOP]].map(([name, device]) => flow(`${name}: Von einem Pin zum nächsten: erst verschwindet das alte Popup, dann erscheint das neue; ohne altes erscheint es sofort`, device, async page => {
      await settledZoom(page);
      await popupScaleReady(page);
      await slowAnimations(page, 0.25);
      const frames = await page.evaluate(async () => {
        const { map, markerById } = window.app, view = map.getContainer().getBoundingClientRect();
        const pins = [...markerById.values()].filter(pin => { const box = map.hasLayer(pin) && pin._icon?.getBoundingClientRect(); return box && box.left > view.left && box.right < view.right && box.top > view.top && box.bottom < view.bottom; });
        const tap = async pin => {
          const old = document.querySelector('.leaflet-popup'), seen = [], start = performance.now();
          pin.fire('click', { latlng: pin.getLatLng(), originalEvent: new MouseEvent('click') });
          const shown = popup => popup?.isConnected ? Number(getComputedStyle(popup).opacity) : 0;
          const scales = popup => popup.getAnimations().some(animation => animation.id === 'popup-scale');
          await null;   // das Schrumpfen startet sofort; zwei Bilder später kann es auf einem langsamen Rechner schon vorbei sein
          const leaves = old ? [scales(old), getComputedStyle(old).pointerEvents, getComputedStyle(old.querySelector('.leaflet-popup-content-wrapper')).pointerEvents] : null;
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);   // das Wachsen beginnt ein Bild nach dem Öffnen
          const grows = scales(pin.getPopup()._container);
          do { await new Promise(requestAnimationFrame); seen.push([shown(old), shown(pin.getPopup()._container)]); }
          while (performance.now() - start < 500 || (shown(pin.getPopup()._container) < 1 && performance.now() - start < 5000));
          const element = pin.getPopup()._container;
          await Promise.all(element.getAnimations().map(animation => animation.finished));   // auf einem langsamen Rechner dauert es länger als die 500 ms oben
          return { seen, grows, leaves, delay: getComputedStyle(element).transitionDelay, rest: getComputedStyle(element).scale };
        };
        return [await tap(pins[0]), await tap(pins[1])];
      });
      assert.equal(frames[0].delay, '0s');
      assert.deepEqual(frames.map(f => [f.grows, f.rest]), [[true, 'none'], [true, 'none']], 'wächst aus der Spitze und steht dann in voller Größe');
      assert.deepEqual(frames[1].leaves, [true, 'none', 'none'], 'das alte schrumpft und fängt nichts ab');
      for (const { seen } of frames) {
        assert.equal(seen.at(-1)[1], 1, 'das neue steht ganz da');
        assert.deepEqual(seen.filter(([before, after]) => before > 0.05 && after > 0.05), [], 'nie beide zugleich');
      }
    }, { hash: '#/germany?laser' })),

    flow('Phone: Bei den längsten Namen bleibt das Lesezeichen-Symbol im Popup (Name wird gekürzt)', PHONE, async page => {
      const gaps = await page.evaluate(async () => {
        const { locations, searchHeader } = window.app, result = [];
        for (const space of locations.toSorted((a, b) => b.name.length - a.name.length).slice(0, 5)) {
          searchHeader.handleItemClick(space);
          // Messen, sobald DIESES Popup offen ist und steht (kein Wachsen mehr, voll sichtbar)
          const marker = window.app.markerById.get(space.ID), frame = () => new Promise(requestAnimationFrame);
          const ready = () => {
            const element = marker.isPopupOpen() && marker.getPopup()._container;
            return element && getComputedStyle(element).opacity === '1' && element.querySelector('.popup-bookmark')
              && !element.matches('.popup-growing, .popup-shrinking, .is-waiting') && !element.getAnimations({ subtree: true }).some(a => a.playState === 'running' && a.effect.getTiming().iterations !== Infinity);
          };
          for (const end = Date.now() + 8000, still = []; still.length < 3;) {
            if (Date.now() > end) throw new Error(`Popup steht nicht: ${space.name}`);
            await frame();
            if (ready()) still.push(1); else still.length = 0;
          }
          const popup = marker.getPopup()._container.querySelector('.leaflet-popup-content-wrapper');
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
      await tap(page, 1);
      await until(async () => assert.ok(Math.abs(await zoom(page) - start - 2 / 3) < 0.01, 'hinein'));
      await page.waitForTimeout(400);   // Zoom-Animation zu Ende: bis dahin nimmt Leaflet keinen neuen Zoom an
      await tap(page, 2);
      await tap(page, 2);
      await until(async () => assert.ok(Math.abs(await zoom(page) - start) < 0.01, 'heraus'));
    }),

    flow('Phone: Doppeltippen und ziehen zoomt stufenlos um den Punkt, ohne zu verschieben; Halten dabei öffnet nichts', PHONE, async page => {
      await settledZoom(page);
      await page.locator('#suggestions-dropdown .listing-item[data-location-id]').nth(2).tap();   // ein offenes Popup bleibt beim Doppeltippen
      await page.locator('.leaflet-popup').waitFor();
      await page.waitForTimeout(1200);   // Popup fertig gewachsen, Karte ruhig
      // Der Testfinger geht durchs Popup: Wo es liegt (auch nach spätem Umklappen), soll den Test nicht entscheiden
      await page.addStyleTag({ content: '.leaflet-popup, .leaflet-popup * { pointer-events: none !important }' });
      const start = await settledZoom(page);
      const cdp = await page.context().newCDPSession(page);
      // Freie Stelle: weit weg von Pins und Kreisen (ein Tipp darauf würde selbst hineinfliegen), Platz zum Ziehen darunter
      const [x, y] = await page.evaluate(() => {
        const map = window.app.map.getContainer().getBoundingClientRect();
        const pins = [...document.querySelectorAll('.leaflet-marker-icon')].map(el => el.getBoundingClientRect()).map(r => [r.left + r.width / 2, r.top + r.height / 2]);
        let best = [0, 0], far = 0;
        for (let px = 40; px < map.width - 40; px += 10) for (let py = map.top + 150; py < map.bottom - 180; py += 10) {
          const near = Math.min(...pins.map(([a, b]) => Math.hypot(a - px, b - py)));
          const hit = document.elementFromPoint(px, py);
          if (near > far && hit?.closest('#map') && !hit.closest('.leaflet-popup, .search-container') && !document.elementFromPoint(px, py + 128)?.closest('.search-container')) { far = near; best = [px, py]; }
        }
        return best;
      });
      const touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x, y: at }] });
      await page.evaluate(() => { window.__seen = []; for (const t of ['touchstart', 'touchmove', 'touchend']) window.app.map.getContainer().addEventListener(t, e => window.__seen.push([t.slice(5), Math.round(e.timeStamp), Math.round(e.touches[0]?.clientY ?? -1), `${e.target.tagName}.${String(e.target.className).slice(0, 30)}`]), true); });
      const under = () => page.evaluate(([x, y]) => window.app.map.containerPointToLatLng([x, y - window.app.map.getContainer().getBoundingClientRect().top]), [x, y]);
      const before = await under();
      await page.evaluate(() => { window.__handled = []; document.addEventListener('touchstart', e => window.__handled.push(e.defaultPrevented)); });
      // ohne Warten dazwischen: Auf langsamen Rechnern läge der zweite Tipp sonst außerhalb der 0,3 s
      const tapAndHold = () => Promise.all([touch('touchStart', y), touch('touchEnd'), touch('touchStart', y)]);
      await tapAndHold();
      assert.deepEqual(await page.evaluate(() => window.__handled), [false, true], 'nur der zweite Tipp ist übernommen (sonst: Textlupe auf iOS)');
      await page.waitForTimeout(900);   // länger als „langes Tippen“
      for (let dy = 16; dy <= 128; dy += 16) await touch('touchMove', y + dy);
      await until(async () => assert.ok(Math.abs(await zoom(page) - start - 1) < 0.01, `eine Stufe hinein: ${await zoom(page) - start} bei ${x},${y}; ${await page.evaluate(() => JSON.stringify(window.__seen.slice(0, 9)))}`));
      for (let dy = 112; dy >= 64; dy -= 16) await touch('touchMove', y + dy);
      await until(async () => assert.ok(Math.abs(await zoom(page) - start - 0.5) < 0.01, 'zurück gezogen: halbe Stufe'));
      await touch('touchEnd');
      const after = await under();
      assert.ok(Math.abs(after.lat - before.lat) < 0.05 && Math.abs(after.lng - before.lng) < 0.05, 'Punkt unter dem Finger bleibt');
      assert.ok(Math.abs(await zoom(page) - start - 0.5) < 0.01, 'kein zusätzlicher Sprung beim Loslassen');
      assert.deepEqual(await page.evaluate(() => [window.app.map.dragging.enabled(), window.app.zoomManager._userMoved, document.querySelectorAll('.nearby-mobile-panel, path.nearby-circle-draggable').length]), [true, true, 0]);
      await page.waitForTimeout(600);
      assert.equal(await page.locator('.leaflet-popup').count(), 1, 'Popup bleibt beim Doppeltippen');
      // Ein Tipp ins Leere lässt das Popup sofort schrumpfen, noch offen; folgt ein Finger, ist es wieder ganz da
      const onDismiss = follow => page.evaluate(follow => {
        window.__dismiss = [];
        const box = window.app.map.getContainer();
        window.app.map.once('popupdismiss', () => setTimeout(() => {   // Zeiten in der Seite: ein langsamer Rechner verschiebt sie nicht gegen die 0,3 s
          window.__dismiss.push(document.querySelector('.leaflet-popup').getAnimations().filter(a => a.id === 'popup-scale').length);
          if (!follow) return;
          const finger = new Touch({ identifier: 9, target: box, clientX: 10, clientY: 300 });
          box.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [finger], changedTouches: [finger] }));
          box.dispatchEvent(new TouchEvent('touchcancel', { bubbles: true, changedTouches: [finger] }));
        }, 100));
      }, follow);
      const tap = () => Promise.all([touch('touchStart', y), touch('touchEnd')]);
      await onDismiss(true);
      await tap();
      await page.waitForTimeout(900);
      assert.deepEqual(await page.evaluate(() => [window.__dismiss, document.querySelector('.leaflet-popup')?.getAnimations().filter(a => a.id === 'popup-scale').length]), [[1], 0], 'begonnen und zurückgenommen');
      await onDismiss(false);
      await tap();   // einzelner Tipp ins Leere
      await until(async () => assert.deepEqual(await page.evaluate(() => window.__dismiss), [1], 'schrumpft schon vor dem Schließen'));
      await until(async () => assert.equal(await page.locator('.leaflet-popup').count(), 0, 'einzelner Tipp schließt'));
    }),

    flow('Phone: Tippen auf einen Kreis fährt hinein, bis seine Pins einzeln an ihrem echten Ort stehen', PHONE, async page => {
      const start = await settledZoom(page);
      const ids = await page.evaluate(() => {
        const found = [];
        window.app.clusterGroup._featureGroup.eachLayer(l => { if (l.getChildCount?.() > 1) found.push(l); });
        found.sort((a, b) => a.getChildCount() - b.getChildCount());
        const ids = found[0].getAllChildMarkers().map(m => m.locationId);
        found[0].fire('click', {}, true);
        return ids;
      });
      await until(async () => assert.ok(await page.evaluate(ids => {
        const { map, markerById } = window.app, view = map.getContainer().getBoundingClientRect();
        return ids.every(id => { const box = markerById.get(id)._icon?.getBoundingClientRect(); return box && box.left > view.left && box.right < view.right && box.top > view.top && box.bottom < view.bottom; });
      }, ids)));
      assert.ok(await zoom(page) > start);
    }),

    flow('Phone: „‹“ führt nach dem Tippen auf einen Kreis zurück, nach dem Verschieben erst zum Kreis; eine neue Suche leert den Verlauf', PHONE, async page => {
      const button = page.locator('#map-zoom-out-btn'), shown = async () => /visible/.test(await button.getAttribute('class'));
      const view = () => page.evaluate(() => { const { map } = window.app, c = map.getCenter(); return { zoom: map.getZoom(), lat: c.lat, lng: c.lng }; });
      const listed = () => page.evaluate(() => window.app.searchHeader.searchFilter.lastFilteredLocations.length);
      const intoCircle = () => page.evaluate(() => {
        const found = [];
        window.app.clusterGroup._featureGroup.eachLayer(l => { if (l.getChildCount?.() > 1) found.push(l); });
        found.sort((a, b) => b.getChildCount() - a.getChildCount());
        found[0].fire('click', {}, true);
      });
      const at = async want => until(async () => { const now = await view(); assert.ok(Math.abs(now.zoom - want.zoom) < .01 && Math.abs(now.lat - want.lat) < .01 && Math.abs(now.lng - want.lng) < .01, JSON.stringify([now, want])); });

      await settledZoom(page);
      const start = await view(), all = await listed();
      assert.equal(await shown(), false);
      await intoCircle();
      await until(async () => assert.ok(await listed() < all));
      await settledZoom(page);
      const inside = await view(), some = await listed();

      await page.evaluate(() => { const { map } = window.app; map.fire('dragstart'); map.panBy([80, 0], { animate: false }); });   // von Hand verschoben
      await button.click();   // erst zurück zum Kreis
      await settledZoom(page);
      assert.equal(await listed(), some);
      await button.click();   // dann davor
      await at(start);
      assert.equal(await listed(), all);
      await until(async () => assert.equal(await shown(), false));

      await intoCircle();
      await until(async () => assert.ok(await shown()));
      await settledZoom(page);
      await page.evaluate(() => { window.app.searchHeader.searchBar.value = 'ham'; window.app.searchHeader.handleSearchInput(); });
      await until(async () => assert.equal(await shown(), false));
      assert.ok(inside.zoom > start.zoom);
    }),

    flow('Desktop: Maus auf einem Pin zeigt das flache Popup; Klick auf den Pin öffnet das ganze (ein Klick auf das flache tut nichts); ein weiterer Klick auf den Pin schrumpft es zurück', DESKTOP, async page => {
      await settledZoom(page);
      const pin = await page.evaluate(() => {
        for (const [id, { _icon: icon }] of window.app.markerById) {
          const box = icon?.getBoundingClientRect(), x = box?.left + box?.width / 2, y = box?.top + 15;
          if (icon && document.elementFromPoint(x, y)?.closest('.leaflet-marker-icon') === icon) return { name: window.app.locationById.get(id).name, x, y };
        }
      });
      const popups = () => page.evaluate(() => [document.querySelectorAll('.popup-peek').length, document.querySelectorAll('.leaflet-popup:not(.popup-peek)').length]);
      // kleinste Deckkraft des ganzen Popups über alle gezeigten Bilder: unter 1 hieße, es blendet nach dem flachen noch einmal ein
      await page.evaluate(() => {
        const watch = () => { for (const popup of document.querySelectorAll('.leaflet-popup:not(.popup-peek)')) window.faintest = Math.min(window.faintest, Number(getComputedStyle(popup).opacity)); requestAnimationFrame(watch); };
        watch();
      });
      const open = {
        'sofort geklickt': () => page.mouse.click(pin.x, pin.y),
        'lange auf dem Pin, dann geklickt': async () => { await page.waitForTimeout(1700); assert.deepEqual(await popups(), [1, 0]); await page.mouse.click(pin.x, pin.y); },
      };
      for (const [name, act] of Object.entries(open)) {
        await page.mouse.move(pin.x, pin.y, { steps: 3 });
        await until(async () => assert.deepEqual(await popups(), [1, 0], name));
        assert.equal(await page.locator('.popup-peek').innerText(), pin.name);
        await page.evaluate(() => { window.faintest = 1; });
        const tip = async () => {   // gemessen wird nach dem Wachsen (popup-scale.js)
          await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.id === 'popup-scale').map(a => a.finished.catch(() => {}))));
          return page.locator('.leaflet-popup-tip-container').first().boundingBox();
        };
        assert.ok(await page.locator('.pin-big').count(), 'schon unter der Maus groß');
        await page.waitForTimeout(200);
        const flat = await tip();
        await act();
        await until(async () => assert.deepEqual(await popups(), [0, 1], name));
        await page.waitForTimeout(450);
        const full = await tip();
        assert.ok(Math.abs(full.x - flat.x) <= 1 && Math.abs(full.y - flat.y) <= 1, `${name}: die Spitze bleibt beim Aufklappen am Pin (${flat.x}/${flat.y} → ${full.x}/${full.y})`);
        assert.equal(await page.evaluate(() => window.faintest), 1, `${name}: flackert nicht (kein zweites Einblenden)`);
        await page.mouse.click(pin.x, pin.y);
        await until(async () => assert.deepEqual(await popups(), [1, 0], `${name}: weiterer Klick schließt es, das flache steht wieder da`));
        const back = await tip();
        assert.ok(Math.abs(back.x - flat.x) <= 1 && Math.abs(back.y - flat.y) <= 1, `${name}: auch beim Schrumpfen bleibt die Spitze am Pin`);
        await page.keyboard.press('Escape');
        await page.mouse.move(1, 300);
        await until(async () => assert.deepEqual(await popups(), [0, 0]));
      }
      await page.mouse.move(pin.x, pin.y, { steps: 3 });
      await until(async () => assert.deepEqual(await popups(), [1, 0]));
      const zoom = () => page.evaluate(() => window.app.map.getZoom()), before = await zoom();
      await popupScaleReady(page);
      await popupStill(page);
      await page.locator('.popup-peek').click();
      await page.waitForTimeout(700);
      assert.deepEqual(await popups(), [1, 0], 'Klick auf das Schild: es bleibt stehen, nichts öffnet');
      assert.equal(await zoom(), before);
      await page.mouse.move(1, 300);
      await until(async () => assert.deepEqual(await popups(), [0, 0], 'Maus weg: flaches Popup weg'));
    }),

    flow('Desktop: Von Pin zu Pin verschwindet das alte Namensschild, das nächste kommt nach einer kurzen Lücke', DESKTOP, async page => {
      await settledZoom(page);
      await page.evaluate(() => window.app.map.setView([52.52, 13.40], 12, { animate: false }));   // Berlin: mehrere einzelne Pins
      const find = () => page.evaluate(() => {
        const pins = [];
        for (const { _icon: icon } of window.app.markerById.values()) {
          const box = icon?.getBoundingClientRect(), x = box?.left + box?.width / 2, y = box?.top + 15;
          if (icon && document.elementFromPoint(x, y)?.closest('.leaflet-marker-icon') === icon && pins.every(p => Math.hypot(p.x - x, p.y - y) > 80)) pins.push({ x, y });
        }
        return pins.slice(0, 2);
      });
      await until(async () => assert.equal((await find()).length, 2));
      await page.waitForTimeout(500);
      const [one, other] = await find();
      await page.mouse.move(one.x, one.y, { steps: 3 });
      await page.locator('.popup-peek').waitFor();
      await page.evaluate(() => {
        window.labelLog = [];
        for (const [event, what] of [['popupclose', 'weg'], ['popupopen', 'da']])
          window.app.map.on(event, e => { if (e.popup.options.className === 'popup-peek') window.labelLog.push([what, performance.now()]); });
      });
      await page.mouse.move(other.x, other.y);
      await until(async () => assert.equal(await page.evaluate(() => window.labelLog.length), 2));
      const [[first, gone], [second, shown]] = await page.evaluate(() => window.labelLog);
      assert.deepEqual([first, second], ['weg', 'da']);
      assert.ok(shown - gone >= 60, `kurze Lücke zwischen zwei Schildern (${Math.round(shown - gone)} ms)`);
    }),

    flow('Desktop: Das Popup wächst ohne Sprung aus dem flachen und schrumpft genauso zurück; ein Doppelklick lässt es offen', DESKTOP, async page => {
      await settledZoom(page);
      const pin = await page.evaluate(() => {
        for (const { _icon: icon } of window.app.markerById.values()) {
          const box = icon?.getBoundingClientRect(), x = box?.left + box?.width / 2, y = box?.top + 15;
          if (icon && document.elementFromPoint(x, y)?.closest('.leaflet-marker-icon') === icon) return { x, y };
        }
      });
      /**
       * Größe, Lage der Spitze und Deckkraft dessen, was zu sehen ist: nach dem Klick die Bewegung anhalten und selbst auf jeden Zeitpunkt stellen.
       * So hängt nichts am Tempo des Rechners (alle Bewegungen starten noch im Klick, element.animate in popup-morph.js).
       */
      const record = act => page.evaluate(([x, y, act]) => {
        const icon = document.elementFromPoint(x, y).closest('.leaflet-marker-icon'), frames = [];
        const look = () => {
          const seen = [...document.querySelectorAll('.leaflet-popup')].filter(p => getComputedStyle(p).visibility === 'visible' && getComputedStyle(p).opacity > 0);
          const box = seen[0]?.querySelector('.leaflet-popup-content-wrapper').getBoundingClientRect(), tip = seen[0]?.querySelector('.leaflet-popup-tip-container').getBoundingClientRect();
          frames.push({ seen: seen.length, opacity: seen[0] && Number(getComputedStyle(seen[0]).opacity), height: box?.height, tipX: tip?.x, tipY: tip?.y });
        };
        look();
        for (let k = 0; k < act; k++) icon.click();
        const moves = document.getAnimations().filter(a => a.effect.target?.closest('.leaflet-popup'));
        moves.forEach(a => a.pause());
        const end = Math.max(0, ...moves.map(a => Number(a.effect.getComputedTiming().endTime)));
        for (const share of [0, 0.25, 0.5, 0.75, 0.999]) { moves.forEach(a => { a.currentTime = share * end; }); look(); }
        moves.forEach(a => a.finish());
        return frames;
      }, [pin.x, pin.y, act]);
      const isSmooth = (frames, name) => {
        assert.ok(frames.every(f => f.seen === 1 && f.opacity === 1), `${name}: in jedem Bild genau ein Popup, voll deckend: ${JSON.stringify(frames.find(f => f.seen !== 1 || f.opacity !== 1))}`);
        assert.ok(frames.every(f => Math.abs(f.tipX - frames[0].tipX) <= 1 && Math.abs(f.tipY - frames[0].tipY) <= 1), `${name}: die Spitze steht still: ${JSON.stringify(frames)}`);
        const heights = frames.map(f => f.height), [low, high] = [Math.min(...heights), Math.max(...heights)];
        assert.ok(heights.some(h => h > low + 5 && h < high - 5), `${name}: Zwischengrößen: ${heights.map(Math.round)}`);
      };
      await page.mouse.move(pin.x, pin.y, { steps: 3 });
      await page.locator('.popup-peek').waitFor();
      await page.waitForLoadState('networkidle');   // popup-morph.js lädt mit dem ersten flachen Popup
      await popupStill(page);
      isSmooth(await record(1), 'wachsen');
      await popupStill(page);
      isSmooth(await record(1), 'schrumpfen');
      assert.equal(await page.locator('.popup-peek').count(), 1);
      await popupStill(page);
      isSmooth(await record(2), 'Doppelklick');
      assert.equal(await page.locator('.leaflet-popup:not(.popup-peek)').count(), 1);
    }),

    flow('Werkstatt-Hinweis in der Liste: Pfeil mittig auf dem Werkzeug-Symbol, Kasten bleibt in der Liste', DESKTOP, async page => {
      await settledZoom(page);
      const list = await page.locator('#suggestions-dropdown').boundingBox();
      const sides = new Set();
      for (const badge of await page.locator('#suggestions-dropdown .listing-workshops').all()) {
        const box = await badge.boundingBox();
        if (!box || box.y < list.y + 60 || box.y > list.y + list.height - 30) continue;
        await page.mouse.move(box.x + 8, box.y + 8, { steps: 3 });
        await until(async () => {
          const { arrow, icon, right, side } = await badge.evaluate(el => {
            const at = pseudo => { const s = getComputedStyle(el, pseudo), from = s.position === 'fixed' ? 0 : el.getBoundingClientRect().left;   // fixed: ab dem Fensterrand
              return { left: from + parseFloat(s.left) + new DOMMatrix(s.transform).e, s }; };
            const tip = at('::before'), hint = at('::after'), wrench = el.querySelector('i').getBoundingClientRect();
            const width = ['width', 'paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((sum, key) => sum + parseFloat(hint.s[key]), 0);
            return { arrow: tip.left + parseFloat(tip.s.width) / 2, icon: wrench.left + wrench.width / 2, right: hint.left + width, side: el.dataset.microtipPosition };
          });
          assert.ok(Math.abs(arrow - icon) <= 0.5, `${side}: Pfeil ${arrow}, Symbol ${icon}`);
          assert.ok(right <= list.x + list.width, `Kasten endet bei ${right}, Liste bei ${list.x + list.width}`);
          sides.add(side);
        });
      }
      assert.deepEqual([...sides].sort(), ['bottom-left', 'top-left']);
    }, { hash: '#/germany?laser' }),

    flow('Popup: Symbole von Termin und Adresse linksbündig, Texte beginnen gleich, bei jeder Karten-App; Schein des Pins unter der Linie, Linie unter den Pins', DESKTOP, async page => {
      const id = await page.evaluate(() => {
        const { locations, searchHeader, map } = window.app, space = locations.find(l => l.weekly?.time && l.weekly.weekday <= 6 && l.loc.street?.name && l.loc.country === 'Germany');
        searchHeader.handleItemClick(space);
        map.once('moveend', () => setTimeout(() => map.setZoom(15), 300));
        return space.ID;
      });
      await page.locator('.leaflet-popup .popup-weekly').waitFor();
      for (const service of ['osm', 'apple', 'google']) {
        const rows = await page.evaluate(service => {
          document.querySelector('.leaflet-popup .navigation-icon').dataset.service = service;
          return [...document.querySelectorAll('.leaflet-popup .popup-visit-row')].map(row => {
            const icon = row.querySelector('i'), box = icon.getBoundingClientRect(), text = document.createRange();
            text.selectNodeContents(row.querySelector('.popup-address-lines') ?? icon.nextSibling);
            return { icon: box.left, align: getComputedStyle(icon).textAlign, text: Math.round(text.getBoundingClientRect().left) };
          });
        }, service);
        assert.equal(rows.length, 2);
        assert.deepEqual(rows[0], rows[1], service);
        assert.equal(rows[0].align, 'left');
      }
      await until(async () => assert.equal(await page.evaluate(id => getComputedStyle(window.app.markerById.get(id)._shadow.querySelector('.pin-halo')).opacity, id), '1', 'Schein bei hohem Zoom'));
      const layers = await page.evaluate(id => {
        const pin = window.app.markerById.get(id), level = el => Number(getComputedStyle(el.closest('.leaflet-pane:not(svg)')).zIndex), centre = el => { const box = el.getBoundingClientRect(); return [box.left + box.width / 2, box.top]; };
        const head = pin._icon.querySelector('svg').getBoundingClientRect(), halo = pin._shadow.getBoundingClientRect();
        return { halo: level(pin._shadow), line: level(document.querySelector('.connection-line')), pin: level(pin._icon), off: [centre(pin._shadow)[0] - centre(pin._icon)[0], halo.top + halo.height / 2 - head.top - 12.5] };
      }, id);
      assert.ok(layers.halo < layers.line && layers.line < layers.pin, JSON.stringify(layers));
      assert.ok(layers.off.every(d => Math.abs(d) <= 0.5), `Schein mittig hinter dem Pin-Kopf: ${layers.off}`);
    }),

    flow('Desktop: Von Eintrag zu Eintrag gleiten Schweif und Linie zum nächsten Pin', DESKTOP, async page => {
      await settledZoom(page);
      const items = page.locator('#suggestions-dropdown .listing-item[data-location-id]');
      await popupScaleReady(page);
      await items.nth(2).hover();   // die erste Mausbewegung zählt nicht (hasMouseMoved)
      await items.nth(1).hover();
      await page.waitForTimeout(600);
      // Ab hier läuft die Uhr der Seite nur in Schritten: wie viele Zwischenbilder es gibt, hinge sonst am Tempo des Rechners
      await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 1000);
      await page.clock.runFor(500);
      await page.evaluate(() => {   // das Wachsen des neuen Popups beim Start anhalten, damit es sich ansehen lässt
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (frames, options) {
          const animation = animate.call(this, frames, options);
          if (options?.id === 'popup-scale' && options.direction === 'normal') { window.__grow = this; this.getAnimations().forEach(a => a.pause()); }
          return animation;
        };
      });
      const look = () => page.evaluate(() => ({
        line: [...document.querySelectorAll('.connection-line path')].map(path => path.getAttribute('d')).join('|'),
        pin: !!document.querySelector('.pin-big'),
        popup: [...document.querySelectorAll('.leaflet-popup:not(.popup-leaving) .leaflet-popup-content')].map(e => e.textContent).join(),
      }));
      const before = await look(), row = await items.nth(3).boundingBox();
      await page.mouse.move(row.x + 60, row.y + 10);
      const steps = [await look()];   // noch im Bild, in dem die Maus den Eintrag erreicht
      for (let t = 16; t <= 192; t += 16) { await page.clock.runFor(16); steps.push(await look()); }
      const last = steps.at(-1), early = steps.slice(0, 7);   // die ersten 96 ms

      // Der Anfang des Schweifs (M x y) ist die Lage am Listeneintrag: ab dem ersten Bild die des neuen
      const atItem = step => step.line.split('L')[0];
      assert.notEqual(atItem(before), atItem(last));
      assert.deepEqual(steps.map(atItem), steps.map(() => atItem(last)), 'der Schweif läuft dem Eintrag nie nach');
      assert.ok(new Set(steps.map(step => step.line)).size >= 4, 'das Pin-Ende gleitet in Zwischenschritten');
      assert.deepEqual(early.map(step => step.pin), early.map(() => false), 'der Pin wird erst groß, wenn die Linie da ist');
      assert.deepEqual(early.filter(step => step.popup && step.popup !== before.popup), [], 'das neue Popup wartet auf die Linie');
      assert.ok(last.pin && last.popup && last.popup !== before.popup, 'danach sind Pin und Popup da');

      await page.clock.runFor(32);
      const [scale, opacity] = await page.evaluate(() => {
        const animations = window.__grow.getAnimations(), at = animations.find(a => a.id === 'popup-scale').effect.getTiming().delay + 60;
        animations.forEach(a => { a.currentTime = at; });
        const style = getComputedStyle(window.__grow);
        return [Number(style.scale), Number(style.opacity)];
      });
      assert.ok(scale > 0 && scale < 1 && opacity > 0.1, `das Wachsen ist zu sehen, nicht erst danach das Einblenden (${scale}, ${opacity})`);
    }),

    flow('Desktop: Kurz über einen Eintrag gewischt bleibt der Pin ruhig; beim Verweilen wird er aktiv', DESKTOP, async page => {
      const item = page.locator('#suggestions-dropdown .listing-item').first(), active = page.locator('#suggestions-dropdown .listing-item.active');
      await item.waitFor();
      const box = await item.boundingBox(), y = box.y + box.height / 2;
      await page.mouse.move(box.x + 40, 5);   // von oben, über die Suchzeile
      await page.mouse.move(box.x + 40, y);
      await page.mouse.move(box.x - 200, y);
      await page.waitForTimeout(400);
      assert.equal(await active.count(), 0, 'nur darübergewischt');
      await page.mouse.move(box.x + 40, y);
      await until(async () => assert.equal(await active.count(), 1));
    }),

    flow('Desktop: Schweif und Linie zum Pin haben genau die Farbe des markierten Eintrags, hell und dunkel', DESKTOP, async page => {
      await settledZoom(page);
      const items = page.locator('#suggestions-dropdown .listing-item');
      const head = await page.locator('.country-group-header').first().boundingBox();
      await page.mouse.move(head.x + 150, head.y + 10);   // die Liste reagiert erst auf eine bewegte Maus
      for (const colorScheme of ['dark', 'light']) {
        await page.emulateMedia({ colorScheme });
        for (const index of [0, 1, 2]) {   // geschlossen, unbekannt, ohne Türstatus
          const row = await items.nth(index).boundingBox();
          await page.mouse.move(row.x + 60, row.y + 15);
          await page.mouse.move(row.x + 90, row.y + 25, { steps: 3 });
          await until(async () => {
            const colours = await page.evaluate(() => [
              getComputedStyle(document.querySelector('#suggestions-dropdown .listing-item.active')).backgroundColor,
              getComputedStyle(document.querySelector('.connection-line path')).fill,
              getComputedStyle(document.querySelector('.connection-line path + path')).stroke,
              getComputedStyle(document.querySelector('.dropdown-main'), '::after').backgroundImage.match(/rgb\([^)]*\)/)[0],
            ]);
            assert.deepEqual(colours, Array(4).fill(colours[0]), `${colorScheme}, Eintrag ${index + 1}`);
          });
        }
      }
    }),

    flow('Desktop: Klick auf einen Pin verbindet ihn mit seinem Eintrag; Popup zu = keine Linie; ↓ geht von dort weiter', DESKTOP, async page => {
      await settledZoom(page);
      const id = await page.evaluate(() => {   // ein Space allein im Ausschnitt
        const app = window.app, marker = app.markerById.get([...app.locationById.values()].find(l => /SonnenLab/i.test(l.name)).ID);
        app.map.setView(marker.getLatLng(), 14, { animate: false });
        return marker.locationId;
      });
      const state = () => page.evaluate(() => {
        const items = [...document.querySelectorAll('#suggestions-dropdown .listing-item')];
        return { line: !!document.querySelector('.connection-line path[d^="M"]'), at: items.findIndex(i => i.classList.contains('active')), id: Number(items.find(i => i.classList.contains('active'))?.dataset.locationId) };
      });
      await page.waitForFunction(id => window.app.markerById.get(id)._icon, id);
      const pin = await page.evaluate(id => window.app.markerById.get(id)._icon.getBoundingClientRect().toJSON(), id);
      const click = () => page.mouse.click(pin.x + pin.width / 2, pin.y + pin.height / 3);
      let clicked;
      const connected = () => until(async () => { clicked = await state(); assert.deepEqual([clicked.line, clicked.id], [true, id]); });
      await click();
      await connected();
      await page.evaluate(() => window.app.map.closePopup());
      await until(async () => assert.equal((await state()).line, false, 'Popup zu: keine Linie'));
      await page.waitForTimeout(600);   // sonst zählt der zweite Klick als Doppelklick
      await click();
      await connected();
      await page.keyboard.press('ArrowDown');
      await until(async () => assert.equal((await state()).at, clicked.at + 1, '↓ nimmt den Eintrag darunter'));
      await page.keyboard.press('ArrowUp');
      await until(async () => assert.equal((await state()).at, clicked.at));
      await page.keyboard.press('Escape');
      await until(async () => assert.deepEqual([(await state()).line, await page.locator('.leaflet-popup:not(.popup-leaving)').count()], [false, 0], 'Escape schließt auch das per ↑/↓ geöffnete Popup'));
      await page.keyboard.press('ArrowDown');
      await until(async () => assert.equal((await state()).at, clicked.at + 1, 'danach geht es an derselben Stelle weiter'));
    }, { hash: '#/germany' }),

    flow('Desktop: Linie und Schweif bleiben an Eintrag und Pin: Karte ziehen, zoomen, Liste rollen; Eintrag hinausgerollt = keine Linie', DESKTOP, async page => {
      await settledZoom(page);
      const items = page.locator('#suggestions-dropdown .listing-item'), row = await items.nth(1).boundingBox();
      await page.mouse.move(row.x + 60, row.y - 60);
      await page.mouse.move(row.x + 90, row.y + 25, { steps: 3 });
      await until(async () => assert.ok(await lineGap(page) < 1.5));
      const worst = move => page.evaluate(async ({ move, gap }) => {   // größter Abstand in allen Bildern der Bewegung
        const map = window.app.map, lineGap = new Function(`return (${gap})()`), gaps = [];
        const after = () => new Promise(done => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = done; c.port2.postMessage(0); }));   // nach allen Zeichen-Aufträgen des Bildes
        if (move === 'ziehen') for (let i = 0; i < 20; i++) { map.panBy([-7, 5], { animate: false }); gaps.push(lineGap()); await after(); gaps.push(lineGap()); }
        else {
          let isDone = false;
          map.once('moveend', () => { isDone = true; });
          if (move === 'zoomen') map.setZoom(Math.round(map.getZoom()) + 1); else map.panBy([150, -90], { duration: 0.4 });
          while (!isDone) { await after(); gaps.push(lineGap()); }
        }
        return Math.max(...gaps);
      }, { move, gap: gapInPage.toString() });
      for (const move of ['ziehen', 'gleiten', 'zoomen']) assert.ok(await worst(move) < 1.5, move);
      const list = page.locator('#suggestions-dropdown');
      await list.evaluate(el => { el.scrollTop += 20; });
      await until(async () => assert.ok(await lineGap(page) < 1.5, 'Liste gerollt'));
      const isGone = await list.evaluate(el => {   // sofort prüfen: danach liegt die ruhende Maus auf einem anderen Eintrag, der seine eigene Linie bekommt
        el.scrollTop += 900;
        el.dispatchEvent(new Event('scroll'));
        return !document.querySelector('.connection-line');
      });
      assert.ok(isGone, 'hinausgerollt');
    }),

    flow('Handy: nach dem Tippen auf einen Kreis verblassen die übrigen Spaces, bis man die Karte verschiebt', PHONE, async page => {
      await settledZoom(page);
      const faded = () => page.locator('.leaflet-marker-icon.is-faded').count();
      await page.locator('.marker-cluster', { hasText: /^9 / }).first().click();
      await page.waitForTimeout(1500);
      await page.evaluate(() => window.app.map.zoomOut(3, { animate: false }));   // am Ziel stehen sonst keine Nachbarn im Bild
      await until(async () => assert.ok(await faded() > 0, 'die übrigen verblassen'));
      assert.ok(await page.locator('.leaflet-marker-icon:not(.is-faded)').count() > 0, 'die angetippten nicht');
      await page.evaluate(() => window.app.map.getContainer().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));   // Finger aufgesetzt
      await page.evaluate(() => window.app.map.panBy([40, 0], { animate: false }));
      assert.ok(await faded() > 0, 'ein kleiner Schubs ändert nichts');
      await page.evaluate(() => window.app.map.panBy([150, 0], { animate: false }));
      await until(async () => assert.equal(await faded(), 0));
    }, { hash: '#/germany' }),

    flow('Gleiche Pins, gleiche Kreise: nach Filter ab und an und nach einer Reparatur wie beim Start', PHONE, async page => {
      await settledZoom(page);
      const circles = () => page.evaluate(() => window.app.clusterGroup.getLayers().map(m => window.app.clusterGroup.getVisibleParent(m)?.getChildCount?.() ?? 1).sort((a, b) => a - b).join());
      const view = await page.evaluate(() => [window.app.map.getCenter(), window.app.map.getZoom()]);
      const start = await circles();
      const home = async () => { await settledZoom(page); await page.evaluate(([c, z]) => window.app.map.setView(c, z, { animate: false }), view); };
      const sameAsStart = why => until(async () => assert.equal(await circles(), start, why));
      await page.evaluate(() => document.querySelector('.pill-clear-x').click());   // alle Länder
      await home();
      await page.evaluate(() => window.app.routingManager.applyCountryFilter('Germany'));
      await home();
      await sameAsStart('nach Filter ab und an');
      await page.evaluate(() => {
        const group = window.app.clusterGroup, parent = group._featureGroup.getLayers().find(l => l._childClusters?.length);
        group._featureGroup.addLayer(parent._childClusters[0]);
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await until(async () => assert.equal(await page.evaluate(() => {   // die Reparatur ist gelaufen: kein Pin mehr doppelt
        const drawn = window.app.clusterGroup._featureGroup.getLayers().flatMap(l => (l.getAllChildMarkers ? l.getAllChildMarkers() : [l]));
        return drawn.length - new Set(drawn).size;
      }), 0));
      await sameAsStart('nach der Reparatur');
    }, { hash: '#/germany' }),

    flow('Demo endet, sobald die App in den Hintergrund geht', PHONE, async page => {
      await settledZoom(page);
      await until(async () => {
        await page.evaluate(() => { const bar = document.getElementById('search-bar'); bar.value = '/demo'; bar.dispatchEvent(new Event('input', { bubbles: true })); });
        assert.equal(await page.locator('#demo-indicator').isVisible(), true);
      });
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await until(async () => assert.equal(await page.locator('#demo-indicator').isVisible(), false));
    }),

    flow('Hängende Kreise (Pin doppelt gezeichnet) werden beim Zurückkehren neu aufgebaut', PHONE, async page => {
      await settledZoom(page);
      const twice = () => page.evaluate(() => {
        const drawn = window.app.clusterGroup._featureGroup.getLayers().flatMap(l => (l.getAllChildMarkers ? l.getAllChildMarkers() : [l]));
        return drawn.length - new Set(drawn).size;
      });
      await page.evaluate(() => {   // wie nach einer eingefrorenen Animation: ein Unterkreis bleibt unter seinem Kreis liegen
        const group = window.app.clusterGroup, parent = group._featureGroup.getLayers().find(l => l._childClusters?.length);
        group._featureGroup.addLayer(parent._childClusters[0]);
      });
      assert.ok(await twice() > 0);
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await until(async () => assert.equal(await twice(), 0));
    }, { hash: '#/germany' }),

    flow('Klick auf einen Kreis: Liste zeigt nur seine Spaces (Chip mit Ort), die übrigen Pins bleiben; Chip und Escape stellen Liste und Ausschnitt wieder her', DESKTOP, async page => {
      const start = await settledZoom(page);
      const listed = () => page.locator('#suggestions-dropdown .listing-item').count();
      const all = await listed();
      const pins = () => page.evaluate(() => window.app.searchHeader.searchFilter._visibleMarkerIds.size);
      const allPins = await pins();
      for (const goBack of [() => page.locator('.filter-pill-circle').click(), () => page.keyboard.press('Escape')]) {
        const circle = page.locator('.marker-cluster', { hasText: /^9 / }).first();
        await circle.click();
        await until(async () => assert.equal(await listed(), 9));
        assert.match(await page.locator('.filter-pill-circle').innerText(), /^9 (in|um) \p{L}+/u);
        assert.equal(await pins(), allPins);
        assert.ok(await settledZoom(page) > start + 1);
        await goBack();
        await until(async () => assert.equal(await listed(), all));
        assert.equal(await page.locator('.filter-pill-circle').count(), 0);
        await until(async () => assert.ok(Math.abs(await zoom(page) - start) < 0.05, 'alter Ausschnitt'));
        await settledZoom(page);
      }
    }),

    flow('Handy: Dicht stehende Pins springen beim Zoomen nicht (neue gleich in ihrer Größe, alte wechseln höchstens einmal)', PHONE, async page => {
      await settledZoom(page);
      for (const [from, to] of [[8, 9], [9, 10], [10, 9], [9, 11], [8, 10]]) {
        const changes = await page.evaluate(async ([from, to]) => {
          const { map } = window.app, center = [47.66, 9.45];   // Bodensee
          let group; map.eachLayer(layer => { if (layer._featureGroup && layer.options.maxClusterRadius) group = layer; });
          const near = group.getLayers().filter(m => { const at = m.getLatLng(); return at.lat > 47.4 && at.lat < 48 && at.lng > 9 && at.lng < 10; });
          map.setView(center, from, { animate: false });
          await new Promise(done => setTimeout(done, 800));
          const sizeOf = m => (m._icon?.isConnected ? (m._icon.classList.contains('is-small') ? 'klein' : 'groß') : null);
          const sizes = near.map(m => (sizeOf(m) ? [sizeOf(m)] : [])), wasThere = near.map(m => !!sizeOf(m)), start = performance.now();
          map.setView(center, to);
          await new Promise(done => {
            const tick = () => {
              near.forEach((m, i) => { const size = sizeOf(m); if (size && size !== sizes[i].at(-1)) sizes[i].push(size); });
              performance.now() - start < 1200 ? requestAnimationFrame(tick) : done();
            };
            tick();
          });
          return { count: near.length, flips: sizes.filter((list, i) => list.length > (wasThere[i] ? 2 : 1)).map(list => list.join('→')), inCircle: near.filter(m => !sizeOf(m)).length };
        }, [from, to]);
        assert.ok(changes.count > 1, 'Pins am Bodensee gefunden');
        assert.deepEqual(changes.flips, [], `Zoom ${from} → ${to}`);
        if (to === 9) assert.ok(changes.inCircle > 0, 'auf Zoom 9 stecken dicht stehende Pins dort im Kreis (bis 20 px)');
      }
    }),

    flow('Desktop: Kleine Kreise nennen ihre Spaces; der Weg über den Kegel hält die Liste offen, ein Klick auf einen Namen öffnet ihn', DESKTOP, async page => {
      await settledZoom(page);
      const names = page.locator('.cluster-name');
      const center = async circle => { const box = await circle.boundingBox(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; };

      // Mehr als zwölf: zwölf Zeilen mit Knöpfen, wo es weitergeht. Bis 22 springen Knopf und Rad zwischen Anfang und Ende, darüber wird geblättert
      const LIST = '.cluster-names:not(.is-leaving)';
      const circles = page.locator('.marker-cluster-medium, .marker-cluster-large');
      const counts = (await circles.allInnerTexts()).map(text => parseInt(text, 10));
      const openList = async at => {
        await page.mouse.move(5, 790);
        await until(async () => assert.equal(await names.count(), 0));
        await page.mouse.move(at.x + 7, at.y);   // zur Liste hin versetzt: dort blieb beim Wachsen eine Zeile markiert
        await until(async () => assert.equal(await page.locator(`${LIST} .cluster-names-view`).count(), 1));
        await page.locator(LIST).evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
        assert.match(await page.locator(`${LIST} .cluster-names-title`).innerText(), /^\d+ /, 'Titel „23 um …“');
        await page.waitForTimeout(250);
        assert.equal(await page.locator(`${LIST} .cluster-name:hover`).count(), 0, 'keine Zeile markiert, auf der die Maus nicht steht');
      };
      const shown = () => page.evaluate(() => {
        const list = document.querySelector('.cluster-names:not(.is-leaving)'), view = list.querySelector('.cluster-names-view');
        const lines = [...view.children].filter(line => {
          const box = line.getBoundingClientRect(), y = box.top + box.height / 2;
          return line.contains(document.elementFromPoint(box.left + box.width / 2, y));
        });
        return { height: Math.round(list.getBoundingClientRect().height), lines: lines.length, top: Math.round(view.scrollTop), end: view.scrollHeight - view.clientHeight,
          buttons: [...list.querySelectorAll('.cluster-more:not([hidden])')].map(button => (button.classList.contains('is-up') ? '↑' : '↓')).join(''), zoom: window.app.map.getZoom() };
      });
      // Kegel am Kreis: rechts wie links vom Kreis sitzt die gekürzte Liste richtig
      const offCircle = circle => page.locator(LIST).evaluate((list, y) => Math.round(Math.abs(list.getBoundingClientRect().top + parseFloat(getComputedStyle(list).transformOrigin.split(' ')[1]) - y)), circle.y);
      for (const [i, total] of counts.entries()) {
        const at = await center(circles.nth(i));
        await openList(at);
        assert.ok(await offCircle(at) <= 2, `${total} Spaces: Liste neben dem Kreis, ${await offCircle(at)} px daneben`);
      }

      const short = counts.findIndex(n => n <= 22), long = counts.findIndex(n => n > 22);
      assert.ok(short >= 0 && long >= 0, `je ein Kreis bis 22 und darüber: ${counts}`);
      await openList(await center(circles.nth(short)));
      const before = await shown();
      assert.deepEqual([before.lines, before.top, before.buttons], [11, 0, '↓'], 'elf Namen über dem Knopf');
      const isAt = (top, buttons) => until(async () => {
        const now = await shown();
        assert.deepEqual([now.top, now.buttons, now.height, now.zoom], [top, buttons, before.height, before.zoom], `${counts[short]} Spaces: Höhe und Karte bleiben`);
      });
      const over = await center(page.locator(`${LIST} .cluster-names-view`));
      // Während des Gleitens ist zu jedem Zeitpunkt genau ein Knopf da
      const counted = () => page.evaluate(() => new Promise(done => {
        const seen = new Set(), t0 = performance.now();
        const tick = () => { seen.add(document.querySelectorAll('.cluster-names:not(.is-leaving) .cluster-more:not([hidden])').length); performance.now() - t0 < 700 ? requestAnimationFrame(tick) : done([...seen]); };
        tick();
      }));
      const during = counted();
      await page.locator(`${LIST} .cluster-more.is-down`).click();
      assert.deepEqual(await during, [1]);
      await isAt(before.end, '↑');
      await page.locator(`${LIST} .cluster-more.is-up`).click();
      await isAt(0, '↓');
      await page.mouse.move(over.x, over.y);
      await page.mouse.wheel(0, 40);    // ein kleiner Schub reicht: kein Stehenbleiben dazwischen
      await isAt(before.end, '↑');
      await page.mouse.wheel(0, -40);
      await isAt(0, '↓');

      // Gekürzter Name erscheint nach kurzem Verweilen ganz
      const cutLine = page.locator(`${LIST} .cluster-names-view .cluster-name`).filter({ has: page.locator('span') });
      const index = await cutLine.evaluateAll(lines => lines.slice(0, 11).findIndex(line => { const name = line.querySelector('span'); return name.scrollWidth > name.offsetWidth; }));
      assert.ok(index >= 0, 'in der kurzen Liste ist ein Name gekürzt');
      {
        await cutLine.nth(index).hover();
        const full = page.locator('.cluster-name-full');
        await until(async () => assert.equal(await full.count(), 1));
        assert.ok(await full.locator('span').evaluate(name => name.scrollWidth <= name.offsetWidth + 1), 'der ganze Name');
        assert.equal(await full.evaluate(el => getComputedStyle(el).color), 'rgb(255, 255, 255)', 'gleich wie die Zeile unter der Maus, nicht erst hell');
      }

      // Lange Liste: blättern ohne eine Zeile zu überspringen, in der Mitte Knöpfe oben und unten
      await openList(await center(circles.nth(long)));
      assert.equal((await shown()).buttons, '↓');
      await page.locator(`${LIST} .cluster-more.is-down`).click();
      await until(async () => assert.deepEqual([(await shown()).buttons, (await shown()).lines], ['↑↓', 10]));
      await page.locator(`${LIST} .cluster-more.is-up`).click();
      await until(async () => assert.deepEqual([(await shown()).top, (await shown()).buttons], [0, '↓']));
      // Ganz am Ende wieder nur ein Knopf
      await page.locator(`${LIST} .cluster-names-view`).evaluate(view => { view.scrollTop = view.scrollHeight; });
      await until(async () => assert.equal((await shown()).buttons, '↑'));
      await page.mouse.move(5, 790);
      await until(async () => assert.equal(await page.locator('.cluster-names').count(), 0));

      const circle = page.locator('.marker-cluster-small', { hasText: /^7 / }).first(), from = await center(circle);
      await page.mouse.move(from.x, from.y);
      await until(async () => assert.equal(await names.count(), 7));
      const cut = await names.evaluateAll(lines => lines.map(line => line.querySelector('span')).filter(name => name.offsetWidth < name.scrollWidth && name.offsetWidth < 240).length);
      assert.equal(cut, 0, 'nur sehr lange Namen (über 240 px) werden gekürzt');
      // erst messen und drehen, wenn die Liste ausgewachsen ist: solange sie wächst, liegt unter der Zeile noch die Karte
      await page.locator('.cluster-names').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
      const zoomBefore = await page.evaluate(() => window.app.map.getZoom()), line = await names.first().boundingBox();
      await page.mouse.move(line.x + 20, line.y + line.height / 2);
      await page.mouse.wheel(0, -200);
      await page.waitForTimeout(600);
      assert.equal(await page.evaluate(() => window.app.map.getZoom()), zoomBefore, 'auch eine kurze Liste zoomt die Karte nicht');
      const list = await page.locator('.cluster-names').boundingBox();
      const onTop = await page.evaluate(({ x, y, width, height }) => {
        const map = window.app.map, middle = [x + width / 2, y + height / 2];
        const other = window.L.popup({ autoPan: false }).setLatLng(map.containerPointToLatLng(middle)).setContent('anderes Popup');
        map._container.querySelector('.leaflet-popup-pane').prepend(other.addTo(map).getElement());   // war schon vor der Liste offen
        const top = document.elementFromPoint(middle[0], middle[1] - 10), path = [];
        for (let el = top; el && el !== map._container; el = el.parentElement) path.push(el.className);
        other.remove();
        return path.join(' < ');
      }, list);
      assert.match(onTop, /cluster-names/, 'die Liste liegt vor einem offenen Popup');
      const edge = list.x > from.x ? list.x : list.x + list.width;
      for (let step = 1; step <= 5; step++) {   // langsamer als der Nachlauf (300 ms)
        await page.mouse.move(from.x + (edge - from.x) * step / 5, from.y);
        await page.waitForTimeout(100);
      }
      assert.equal(await names.count(), 7, 'auf dem Kegel bleibt die Liste');
      const name = (await names.nth(2).innerText()).trim();
      await names.nth(2).click();
      // Schweif am Listeneintrag: gleich da, auch wenn die Maus nie in der Liste war, und nach der Fahrt noch an seinem Eintrag
      await until(async () => assert.ok(await lineGap(page) < 1.5));
      await page.waitForTimeout(1500);
      assert.ok(await lineGap(page) < 1.5, 'nach der Fahrt');
      await until(async () => assert.equal((await page.locator('.leaflet-popup h3').innerText()).trim(), name));
      assert.equal(await names.count(), 0);
      assert.equal(await page.locator('.marker-cluster.is-hovered').count(), 0);
    }),

    flow('Desktop: Rutscht ein Kreis unter den ruhenden Zeiger, öffnet erst die eigene Mausbewegung seine Namen', DESKTOP, async page => {
      await settledZoom(page);
      await page.waitForTimeout(500);
      const at = await page.locator('.marker-cluster').evaluateAll(list => list.map(c => { const b = c.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })
        .find(c => c.x > 300 && c.x < innerWidth - 300 && c.y > 250 && c.y < 550));
      await page.mouse.move(at.x + 150, at.y);
      await page.evaluate(() => window.app.map.panBy([-150, 0], { animate: false }));   // der Kreis kommt zur Maus, sie bleibt stehen
      await page.waitForTimeout(800);
      assert.equal(await page.locator('.cluster-names').count(), 0, 'keine Liste ohne Mausbewegung');
      await page.mouse.move(at.x + 152, at.y);
      await until(async () => assert.equal(await page.locator('.cluster-names').count(), 1));
    }),

    flow('Desktop: Von einem Kreis schnell zum nächsten: auch der zweite zeigt seine Namen', DESKTOP, async page => {
      await settledZoom(page);
      const circles = page.locator('.marker-cluster-small'), names = page.locator('.cluster-name');
      const middles = await circles.evaluateAll(list => list.map(icon => { const r = icon.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, count: parseInt(icon.textContent) }; })
        .filter(({ x, y }) => document.elementFromPoint(x, y)?.closest('.marker-cluster-small')));
      const first = middles[0], second = middles.find(other => other.count !== first.count);
      for (const pause of [0, 100, 200, 280]) {   // die Liste des ersten verschwindet nach 300 ms, die des zweiten kommt nach 150 ms
        await page.mouse.move(first.x, first.y);
        await until(async () => assert.equal(await names.count(), first.count));
        await page.mouse.move(5, 795);
        await page.waitForTimeout(pause);
        await page.mouse.move(second.x, second.y);
        await page.waitForTimeout(500);
        assert.equal(await names.count(), second.count, `nach ${pause} ms Pause`);
        await page.mouse.move(5, 795);
        await until(async () => assert.equal(await names.count(), 0));
      }
    }),

    flow('Desktop: Verlässt die Maus Kreis und Liste, verschwinden die Namen', DESKTOP, async page => {
      await settledZoom(page);
      const box = await page.locator('.marker-cluster-small', { hasText: /^7 / }).first().boundingBox();
      await page.mouse.move(box.x + 14, box.y + 14);
      await until(async () => assert.equal(await page.locator('.cluster-name').count(), 7));
      await page.mouse.move(5, 795);
      await until(async () => assert.equal(await page.locator('.cluster-name, .marker-cluster.is-hovered').count(), 0));
    }),

    flow('Phone: Auch knapp neben einem kleinen Kreis zählt das Tippen (halbe Fingerbreite); weiter weg nicht', PHONE, async page => {
      await settledZoom(page);
      // kleiner Kreis mit Platz: je ein Punkt 19 px (noch getroffen) und 30 px (nicht mehr) neben der Mitte, der keinem anderen Kreis oder Pin gehört
      const spot = await page.evaluate(() => {
        const { map, clusterGroup } = window.app, box = map.getContainer().getBoundingClientRect(), all = [];
        clusterGroup._featureGroup.eachLayer(l => all.push({ l, p: map.latLngToContainerPoint(l.getLatLng()) }));
        const free = (own, distance) => [...Array(16)].map((_, i) => own.p.add([distance * Math.cos(i * Math.PI / 8), distance * Math.sin(i * Math.PI / 8)]))
          .find(at => all.every(o => o === own || o.p.distanceTo(at) > 40) && !document.elementFromPoint(at.x + box.left, at.y + box.top)?.closest('.leaflet-marker-icon, .search-container, .title-bar, .map-status, button') && at.y > 0 && at.y < box.height);
        for (const own of all.filter(o => o.l.getChildCount?.() < 10)) {
          const [near, far] = [free(own, 19), free(own, 30)];
          if (near && far) return { near: [near.x + box.left, near.y + box.top], far: [far.x + box.left, far.y + box.top] };
        }
      });
      assert.ok(spot, 'kein freistehender Kreis gefunden');
      // mouse statt touchscreen: Chromium zieht Fingertipps knapp daneben selbst auf den Kreis, geprüft wird hier die eigene Regel (für Browser ohne das)
      const start = await zoom(page);
      await page.mouse.click(...spot.far);
      await page.waitForTimeout(800);   // auch: sonst Doppeltippen
      assert.equal(await zoom(page), start);
      await page.mouse.click(...spot.near);
      await until(async () => assert.ok(await zoom(page) > start + 0.5));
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
