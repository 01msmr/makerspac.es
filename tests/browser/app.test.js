// tests/browser/app.test.js — die wichtigsten Abläufe im echten Browser, so wie Besucher sie bedienen (npm run test:browser).
// Läuft vor jedem Deploy (deploy.yml). Bewusst nur sichtbares Verhalten prüfen, keine internen Funktionen: Umbauten dürfen diese Tests nicht berühren.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { DESKTOP, PHONE, TABLET, launch, openPage, ready, serve, settledZoom, spaces, wholeList } from './_site.js';

// Beispiele aus den Daten: Spaces in Deutschland, die Städte mit den meisten Einträgen
const german = spaces().filter(s => s.loc.country === 'Germany');
const byCity = Object.entries(Object.groupBy(german, s => s.loc.city)).filter(([c]) => /^[A-Z][a-z]+$/.test(c)).sort((a, b) => b[1].length - a[1].length);
const [[BIG], [CITY]] = byCity;
const one = german.find(s => s.link?.url && /^[A-Za-z]{6,}$/.test(s.name));
const [f1, f2, f3, f4] = german.map(s => s.ID);

let browser, site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser?.close(); site?.close(); });

const ITEMS = '#suggestions-dropdown .listing-item[data-location-id]';
const gear = '.settings-gear-button-solo:has(.fa-gear)';
const count = async page => { await wholeList(page); return page.locator(ITEMS).count(); };
const hash = page => page.evaluate(() => location.hash);
/** Wiederholt eine Prüfung, bis sie stimmt (Filter, Animationen und Nachladen brauchen unterschiedlich lange) */
async function eventually(check, ms = 8000) {
  for (const end = Date.now() + ms; ;) {
    try { return await check(); } catch (e) { if (Date.now() > end) throw e; await new Promise(r => setTimeout(r, 100)); }
  }
}
const noSideways = async page => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'Seite breiter als das Gerät');

test('Abläufe', { concurrency: 4 }, async t => {
  /** Ein Ablauf: eigene Seite, am Ende keine Skriptfehler und keine fehlenden Dateien */
  const flow = (name, device, opts, run) => t.test(name, { timeout: 60000 }, async () => {
    const page = await openPage(browser, site.url, device, opts);
    try {
      if (opts.wait !== false) await ready(page);
      await run(page);
      assert.deepEqual(page.problems, []);
    } finally { await page.context().close(); }
  });

  await Promise.all([
    flow('Start: Land aus der Browsersprache, Liste, Zähler, Pins', DESKTOP, {}, async page => {
      await eventually(async () => assert.equal(await hash(page), '#/germany'));
      const n = await count(page);
      assert.ok(n > 200, `${n} Einträge`);
      assert.equal(await page.locator('#search-counter').innerText(), String(n));
      assert.ok(await page.locator('.leaflet-marker-icon').count() > 5);
      await noSideways(page);
    }),

    flow('Suche: nach Stadt, leeren zeigt wieder alle', DESKTOP, {}, async page => {
      const all = await count(page);
      await page.fill('#search-bar', CITY);
      await eventually(async () => {
        const texts = await page.locator(ITEMS).allInnerTexts();   // Stadt, Name oder Straße
        assert.ok(texts.length > 1 && texts.length < 30, `${texts.length} Treffer`);
        assert.deepEqual(texts.filter(x => !x.toLowerCase().includes(CITY.toLowerCase())), []);
      });
      await page.fill('#search-bar', '');
      await eventually(async () => assert.equal(await count(page), all));
    }),

    flow('Filter anklicken: Adresse zieht mit, Zurück und Neuladen behalten die Ansicht', DESKTOP, {}, async page => {
      const all = await count(page);
      await page.click('.filter-pill[data-category="workshops"]');
      await page.locator('.filter-popover-item', { hasText: 'Laser' }).first().click();
      await eventually(async () => assert.equal(await hash(page), '#/germany?laser'));
      const laser = await count(page);
      assert.ok(laser > 10 && laser < all);
      await page.reload(); await ready(page);
      await eventually(async () => assert.equal(await count(page), laser));
      await page.keyboard.press('Escape');
      await page.goBack();
      await eventually(async () => { assert.equal(await hash(page), '#/germany'); assert.equal(await count(page), all); });
    }),

    flow('Link mit Filtern: Ansicht, Hinweis unter dem Logo', DESKTOP, { hash: '#/open/for-all', wait: false }, async page => {
      // zuerst: der Hinweis steht nur 3 s, unter Last wäre er nach den anderen Prüfungen schon weg
      assert.match(await page.locator('.settings-hash-toast').innerText({ timeout: 30000 }), /aktive Filter\s+offen\s+für alle/);
      await ready(page);
      await eventually(async () => assert.equal(await hash(page), '#/?open&for-all'));
      await eventually(async () => { const n = await count(page); assert.ok(n > 2 && n < 60, `${n} offene`); });
    }),

    flow('Link auf einen Space: Popup offen, er ist die Suche; Löschen zeigt wieder alle', DESKTOP, { hash: `#/${one.ID}` }, async page => {
      await page.locator('.leaflet-popup').waitFor();
      assert.ok((await page.locator('.leaflet-popup').innerText()).includes(one.name));
      assert.equal(await page.locator(`${ITEMS}[data-location-id="${one.ID}"]`).count(), 1);
      await eventually(async () => assert.deepEqual([await count(page), await page.inputValue('#search-bar')], [1, one.name]));
      await page.fill('#search-bar', '');
      await eventually(async () => assert.ok(await count(page) >= german.length));
    }),

    flow('Eintrag in der Liste anklicken: Popup mit Name und Link zur Website', DESKTOP, { hash: `#/germany/${BIG.toLowerCase()}` }, async page => {
      const item = page.locator(ITEMS).first();
      const name = (await item.locator('.listing-item-name > span').first().innerText()).trim();
      await item.click();
      await eventually(async () => assert.ok((await page.locator('.leaflet-popup').innerText()).includes(name)));
      assert.match(await page.locator('.leaflet-popup #titleurl, .leaflet-popup a[target="_blank"]').first().getAttribute('href'), /^https?:/);
    }),

    flow('Handy: Popup auf der Karte geschlossen, der Listeneintrag ist nicht mehr markiert', PHONE, {}, async page => {
      await page.locator(ITEMS).first().tap();
      await page.locator('.leaflet-popup').waitFor();
      assert.equal(await page.locator(`${ITEMS}.active`).count(), 1);
      await page.evaluate(() => window.app.map.closePopup());
      await eventually(async () => assert.equal(await page.locator(`${ITEMS}.active`).count(), 0));
    }),

    flow('Favorit merken: bleibt nach dem Neuladen, eigener Filter zeigt nur ihn', DESKTOP, {}, async page => {
      const item = page.locator(ITEMS).nth(2);
      const id = await item.getAttribute('data-location-id');
      await item.locator('.listing-bookmark').click();
      await page.waitForTimeout(500);   // Speichern ist verzögert (debounce)
      await page.reload(); await ready(page);
      await page.click('.filter-pill[data-category="bookmarks"]');
      await eventually(async () => {
        assert.deepEqual(await page.locator(ITEMS).evaluateAll(l => l.map(e => e.dataset.locationId)), [id]);
        assert.match(await hash(page), /\?fav$/);
      });
    }),

    // Mittwoch 16:00 Uhr: 53 beginnt um 17:00, 41 um 16:00, 37 um 19:00
    ...[['Handy', PHONE, {}], ['installierte App', PHONE, { safeTop: 59 }], ['Tablet', TABLET, {}], ['Desktop', DESKTOP, {}]].map(([where, device, opts]) =>
      flow(`Meldung (${where}): bleibt stehen, „+2“ klappt auf, × macht den Kreis daraus, der Kreis holt sie zurück`, device, { ...opts, storage: { makerspace_bookmarks: '[53,41,37]' } }, async page => {
        const cards = page.locator('.greeting-card'), dot = page.locator('.greeting-dot');
        const box = selector => page.locator(selector).first().boundingBox();
        await cards.first().waitFor();
        assert.deepEqual([await cards.count(), await page.locator('.greeting-edge').count(), await page.locator('.greeting-more').innerText()], [1, 2, '+2']);
        await page.waitForFunction(() => document.querySelector('.greeting-stack').getAnimations().length === 0);   // Einblendung zu Ende: vorher sitzt sie 10 px höher
        const [stack, logo, gear] = [await box('.greeting-stack'), await box('.title'), await box('.settings-button')];
        for (const other of [logo, gear]) {
          assert.ok(stack.x >= other.x + other.width || stack.x + stack.width <= other.x || stack.y >= other.y + other.height, `Meldung überlappt: ${JSON.stringify([stack, other])}`);
        }
        assert.ok(stack.x >= 0);
        const parts = await page.locator('.greeting-card > *').evaluateAll(l => l.map(e => e.getBoundingClientRect()).map(r => [r.left, r.right, r.height]));
        assert.ok(parts.every(p => p[2] === parts[0][2]) && parts.slice(1).every((p, i) => p[0] - parts[i][1] < 0.1), `volle Höhe, ohne Lücke: ${JSON.stringify(parts)}`);
        const ring = await box('.greeting-close svg');
        for (const toggle of ['.greeting-more', '.greeting-edges']) {      // „+2“ und die Kanten öffnen den Stapel, „−“ schließt ihn; der Space öffnet sich dabei nicht
          await page.click(toggle);
          assert.deepEqual([await cards.count(), await page.locator('.greeting-edge').count(), await page.locator('.greeting-more[aria-expanded="true"]').count()], [3, 0, where === 'Desktop' ? 1 : 0]);
          if (where === 'Desktop') await page.click('.greeting-more');
          else {                                                            // ohne „−“: ein Tipp daneben klappt zu
            assert.equal(await page.locator('.greeting-more').count(), 0);
            await page.locator('body').dispatchEvent('pointerdown');
          }
          assert.equal(await cards.count(), 1);
        }
        assert.ok(!/\/41(\/|$)/.test(await hash(page)));
        await page.click('.greeting-close');
        assert.deepEqual([await cards.count(), await dot.innerText(), await dot.getAttribute('aria-label')], [0, '3', 'Heute 3 Meldungen']);
        const circle = await box('.greeting-dot span');
        assert.ok(circle.y >= gear.y + gear.height && Math.abs(circle.x + circle.width / 2 - gear.x - gear.width / 2) < 1, 'mittig unter dem Zahnrad');
        for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(circle[key] - ring[key]) < 0.5, `Kreis und × an derselben Stelle, gleich groß: ${JSON.stringify([circle, ring])}`);
        await page.reload(); await ready(page);
        await dot.waitFor();
        assert.equal(await cards.count(), 0, 'bleibt nach dem Neuladen geschlossen');
        await dot.click();
        await cards.first().locator('a').click();                         // Space öffnen: Meldung ist erledigt
        await eventually(async () => assert.match(await hash(page), /\/41(\/|$)/));
        await eventually(async () => assert.equal(await page.locator(ITEMS).count(), 1, 'der Tipp macht den Space zur Suche'));
        await dot.waitFor({ state: 'attached' });
        await noSideways(page);
        // Nach dem Neuladen ist er weiter die Suche (sichtbar im Feld); Löschen zeigt wieder alles (24.12.: man kam nicht mehr heraus)
        await page.reload(); await ready(page);
        await eventually(async () => assert.deepEqual([await page.locator('.leaflet-popup').count(), await page.locator(ITEMS).count()], [1, 1]));
        await page.fill('#search-bar', '');
        await eventually(async () => assert.ok(await page.locator(ITEMS).count() > 100));
        // Schiebt man das Popup unter die Meldung, macht sie Platz; danach ist sie wieder da
        await page.evaluate(() => {   // Pin fest auf die Karte: beim Verschieben darf ihn keine Bündelung schließen, und kein Flug läuft mehr
          const { map, markerById, clusterGroup } = window.app, marker = markerById.get(41);
          map.stop(); map.removeLayer(clusterGroup); marker.addTo(map); map.setView(marker.getLatLng(), 12, { animate: false }); marker.openPopup();
        });
        await page.locator('.leaflet-popup-content-wrapper').waitFor();
        const movePopup = down => page.evaluate(down => {
          const popup = document.querySelector('.leaflet-popup-content-wrapper').getBoundingClientRect(), bar = document.querySelector('.settings-switcher').getBoundingClientRect();
          window.app.map.panBy([popup.right - bar.right, popup.top - bar.top - down], { animate: false });
        }, down);
        const shown = () => page.evaluate(() => getComputedStyle(document.querySelector('.greeting')).visibility);
        await eventually(async () => { await movePopup(0); assert.equal(await shown(), 'hidden'); });
        await eventually(async () => { await movePopup(250); assert.equal(await shown(), 'visible'); });
      })),

    flow('Einstellungen: Sprache und Farbschema wechseln', DESKTOP, {}, async page => {
      await page.locator(gear).first().click();
      await page.click('.settings-flag-btn[data-lang="en"]');
      await eventually(async () => assert.match(await page.locator('#search-bar').getAttribute('placeholder'), /city/i));
      const background = () => page.evaluate(() => getComputedStyle(document.querySelector('#suggestions-dropdown')).backgroundColor);
      const light = await background();
      if (!await page.locator('[data-mode="dark"]').isVisible()) await page.locator(gear).first().click();
      await page.click('[data-mode="dark"]');
      await eventually(async () => assert.notEqual(await background(), light));
    }),

    flow('„+“-Fenster: alle Reiter öffnen, Vorlage kopieren, schließen', DESKTOP, { permissions: ['clipboard-read', 'clipboard-write'] }, async page => {
      await page.click('.tool-add');
      await page.locator('.embed-overlay').waitFor();
      await page.locator('.embed-tab.active[data-tab="changes"]').waitFor();   // „news“ ist beim Öffnen aktiv
      for (const tab of ['editspace', 'embed', 'about', 'changes', 'addspace']) {
        await page.click(`.embed-tab[data-tab="${tab}"]`);
        await eventually(async () => assert.ok((await page.locator('.embed-overlay').innerText()).length > 100, tab));
      }
      await page.click('.embed-tab[data-tab="embed"]');
      await page.locator('.embed-copy-btn').first().click();
      assert.match(await page.evaluate(() => navigator.clipboard.readText()), /<iframe[\s\S]*embed\.html\?id=/);
      await page.keyboard.press('Escape');
      await eventually(async () => assert.equal(await page.locator('.embed-overlay').count(), 0));
    }),

    flow('Eintrag bearbeiten: Suche nach dem Space füllt das Formular', DESKTOP, {}, async page => {
      await page.click('.tool-add');
      await page.click('.embed-tab[data-tab="editspace"]');
      await page.fill('.addspace-lookup-input', one.name);
      await page.locator('.addspace-lookup-item').first().click();
      await eventually(async () => assert.ok((await page.locator('.embed-overlay input').evaluateAll(l => l.map(e => e.value))).some(v => v === one.name)));
    }),

    flow('Regionen: ein Kreis in der Region steht als Stufe darunter, × führt zur Region zurück', PHONE, {}, async page => {
      const row = () => page.locator('.region-crumbs:visible > *').evaluateAll(all => all.map(e => e.getAttribute('aria-label') ?? e.textContent.trim()));
      await page.locator('.regio-pin', { has: page.locator('.regio-code', { hasText: /TH$/ }) }).click();
      await page.waitForFunction(() => window.app.searchHeader.searchFilter.circle?.mark?.code === 'DE-TH');
      await settledZoom(page);
      const at = await page.evaluate(() => {   // ein Kreis, dessen Spaces alle in der Region liegen, als Punkt auf der Seite
        const { app } = window, inside = app.searchHeader.searchFilter.circle, base = app.map.getContainer().getBoundingClientRect();
        const cluster = app.clusterGroup._featureGroup.getLayers().find(l => l.getAllChildMarkers?.().every(m => (m.locationIds ?? [m.locationId]).every(id => inside.has(id))));
        const p = app.map.latLngToContainerPoint(cluster.getLatLng());
        return { x: base.x + p.x, y: base.y + p.y };
      });
      await page.touchscreen.tap(at.x, at.y);
      await eventually(async () => assert.equal(await page.evaluate(() => window.app.searchHeader.searchFilter.circle?.within?.code), 'DE-TH'));
      await eventually(async () => assert.equal((await row()).length, 4, 'Europa › Land › Region › Kreis'));
      await page.locator('.region-crumb-x:visible').click();
      await eventually(async () => assert.equal(await page.evaluate(() => window.app.searchHeader.searchFilter.circle?.mark?.code), 'DE-TH'));
    }),

    flow('Rechtsklick auf die Karte: Umkreis sortiert die Liste, Radius ändern', DESKTOP, { hash: `#/germany/${BIG.toLowerCase()}` }, async page => {
      await page.locator('.leaflet-popup:visible, .regio-pin:visible, .leaflet-marker-icon:visible').first().waitFor();
      await settledZoom(page);   // während der Fahrt träfe der Klick jedes Mal einen anderen Ort
      await page.evaluate(() => window.app.map.setZoom(6, { animate: false }));   // Übersicht: dort stehen die Marken
      await page.waitForFunction(() => window.app.regions?.holds());
      await page.mouse.click(500, 420, { button: 'right' });
      await page.waitForTimeout(500);
      assert.equal(await page.locator('.filter-pill-radius.filter-pill-active').count(), 0, 'solange Länder-/Regionen-Marken stehen, setzt der Rechtsklick keinen Umkreis');
      await page.evaluate(() => window.app.map.setZoom(9, { animate: false }));   // ab hier stehen keine Marken mehr
      await page.waitForFunction(() => !window.app.regions.holds());
      await page.mouse.click(500, 420, { button: 'right' });
      const pill = page.locator('.filter-pill-radius'), km = async () => Number(/(\d+) km/.exec(await pill.innerText())?.[1]);
      await eventually(async () => assert.ok(await km() > 0));
      await page.click('.filter-knob[data-category="radius"]');
      const choice = page.locator('.filter-popover-item:not(.active)', { hasText: / km/ }).first(), other = parseInt(await choice.innerText(), 10);
      await choice.click();
      await eventually(async () => assert.equal(await km(), other));
    }),

    flow('Umzugslink: Favoriten und Sprache kommen auf dem neuen Gerät an', DESKTOP, { hash: `#s=0en-${f1}.${f2}` }, async page => {
      await eventually(async () => assert.deepEqual((await page.evaluate(() => JSON.parse(localStorage.getItem('makerspace_bookmarks')))).map(Number).sort(), [f1, f2].sort()));
      await eventually(async () => assert.match(await page.locator('#search-bar').getAttribute('placeholder'), /city/i));
      assert.doesNotMatch(await hash(page), /s=/);
    }),

    flow('Phone: Liste, Filter-Pane öffnen und wählen, Seite nie breiter als das Gerät', PHONE, {}, async page => {
      const all = await count(page);
      assert.ok(all > 200);
      await page.waitForTimeout(1000);
      assert.equal(await page.evaluate(() => document.querySelector('#suggestions-dropdown').scrollTop), 0, 'Liste beginnt beim ersten Eintrag');
      await noSideways(page);
      await page.tap('#filter-toggle-btn');
      await page.locator('.mf-overlay').waitFor();
      await page.locator('.mf-opt-item', { hasText: 'Laser' }).first().tap();
      await eventually(async () => { const n = await count(page); assert.ok(n > 10 && n < all); });
      assert.ok(await page.locator('#suggestions-dropdown').isVisible(), 'Liste bleibt auf Touch-Geräten immer offen');
      await noSideways(page);
    }),

    flow('Phone: Eintrag antippen öffnet das Popup — sofort nach dem Start und auch, wenn die Karte woanders steht', PHONE, { hash: `#/germany/${CITY.toLowerCase()}` }, async page => {
      await page.locator(ITEMS).first().tap();
      await page.locator('.leaflet-popup').waitFor();
      await page.evaluate(() => window.app.map.setView([41.4, 2.2], 12, { animate: false }));   // Barcelona
      const item = page.locator(ITEMS).nth(1);
      const name = (await item.locator('.listing-item-name > span').first().textContent()).trim();
      await item.tap();
      await eventually(async () => assert.ok((await page.locator('.leaflet-popup').innerText()).includes(name)));
      assert.ok(await page.locator('#suggestions-dropdown').isVisible(), 'Liste bleibt auf Touch-Geräten immer offen');
      await noSideways(page);
    }),

    flow('Tablet: Liste offen, Seite passt', TABLET, {}, async page => {
      assert.ok(await count(page) > 200);
      await noSideways(page);
    }),

    flow('Einbettung auf fremden Seiten: Pins und Status', { viewport: { width: 800, height: 500 } }, { hash: `embed.html?id=${f1}&friends=${f2},${f3},${f4}&minimap`, wait: false }, async page => {
      await eventually(async () => assert.ok(await page.locator('.leaflet-marker-icon').count() >= 4));
    }),

    flow('Einbettung ist übersetzt: Sprache aus &lang=, sonst Landessprache', { viewport: { width: 1000, height: 700 } }, { hash: `embed.html?id=${f1}&friends=${f2},${f3}&lang=fr`, wait: false }, async page => {
      const sidebar = () => page.locator('#embed-sidebar').innerText();
      await eventually(async () => assert.match(await sidebar(), /Notre espace[\s\S]*les amis de notre makerspace/i));
      await page.goto(page.url().replace('&lang=fr', ''));
      await eventually(async () => assert.match(await sidebar(), /Unser Space[\s\S]*Befreundete Makerspaces/i));
      assert.doesNotMatch(await sidebar(), /Germany/);
      await page.goto(page.url().replace(/id=\d+/, 'id=999999') + '&lang=nl');
      await eventually(async () => assert.match(await page.locator('.error').innerText(), /Er is geen space met de ID 999999/));
    }),

    flow('Einbettung folgt Hell/Dunkel des Geräts, auch im laufenden Betrieb', { viewport: { width: 1000, height: 700 } }, { hash: `embed.html?id=${f1}&friends=${f2},${f3}&minimap`, wait: false }, async page => {
      await page.locator('.leaflet-popup-content-wrapper').waitFor();
      const look = () => page.evaluate(() => {
        const background = selector => getComputedStyle(document.querySelector(selector)).backgroundColor;
        return { list: background('.friends-dropdown .space-item'), popup: background('.leaflet-popup-content-wrapper'), page: background('body') };
      });
      const light = await look();
      await page.emulateMedia({ colorScheme: 'dark' });
      const dark = await look();
      for (const part of Object.keys(light)) assert.notEqual(dark[part], light[part], part);
      await page.emulateMedia({ colorScheme: 'light' });
      assert.deepEqual(await look(), light);
    }),

    flow('Admin startet (Anmeldung sichtbar)', DESKTOP, { hash: 'admin/', wait: false }, async page => {
      await eventually(async () => assert.match(await page.locator('body').innerText(), /PAT|Token/));
      assert.doesNotMatch(await page.locator('body').innerText(), /konnte nicht starten/);
    }),

    t.test('kurze Adressen (/open, /germany?laser) führen zur Karte; fehlende Dateien nicht', { timeout: 60000 }, async () => {
      const page = await openPage(browser, site.url, DESKTOP, { hash: 'germany/open?laser' });
      await ready(page);
      await eventually(async () => assert.equal(await hash(page), '#/germany?open&laser'));
      await page.goto(`${site.url}/gibt-es-nicht.png`);
      assert.match(await page.locator('h1').innerText(), /nicht gefunden/);
      await page.context().close();
    }),

    t.test('Offline: nach dem ersten Besuch startet die Seite ohne Netz', { timeout: 60000 }, async () => {
      const page = await openPage(browser, site.url, DESKTOP, { serviceWorkers: 'allow' });
      await ready(page);
      await page.evaluate(() => navigator.serviceWorker.ready);
      await page.reload(); await ready(page);
      await page.context().setOffline(true);
      await page.reload();
      await eventually(async () => assert.ok(await count(page) > 200), 15000);
      assert.deepEqual(page.problems, []);
      await page.context().close();
    }),
  ]);
});
