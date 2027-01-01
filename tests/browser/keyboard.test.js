// tests/browser/keyboard.test.js — Bedienung nur mit Tastatur und Vorlese-Programm: jeder Knopf erreichbar, benannt und auslösbar
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, openPage, ready, serve, DESKTOP, PHONE } from './_site.js';

let browser, site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser?.close(); site?.close(); });

async function until(check, ms = 8000) {
  for (const end = Date.now() + ms; ;) {
    try { return await check(); } catch (e) { if (Date.now() > end) throw e; await new Promise(r => setTimeout(r, 100)); }
  }
}
/** Sichtbares, das man anklicken, aber nicht per Tabulator erreichen kann, und Bedienelemente ohne Namen (Listeneinträge: ↓ und Enter im Suchfeld) */
const findings = page => page.evaluate(() => {
  const isVisible = e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }), describe = e => `${e.tagName}.${e.className}`;
  const nameOf = e => (e.getAttribute('aria-label') || e.title || e.innerText || e.textContent || e.placeholder || e.labels?.[0]?.innerText || '').trim();
  return {
    unreachable: [...document.querySelectorAll('body *')].filter(e => isVisible(e) && getComputedStyle(e).cursor === 'pointer' && getComputedStyle(e.parentElement).cursor !== 'pointer'
      && !e.closest('a[href], button, input, select, label, [tabindex="0"], .listing-item, .country-nav-carets')).map(describe),
    unnamed: [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex="0"]')].filter(e => isVisible(e) && !e.closest('[aria-hidden]') && !nameOf(e)).map(describe),
  };
});

test('Tastatur und Vorlese-Programme', { concurrency: 4 }, async t => {
  const flow = (name, device, run) => t.test(name, { timeout: 60000 }, async () => {
    const page = await openPage(browser, site.url, device);
    try { await ready(page); await page.waitForTimeout(800); await run(page); assert.deepEqual(page.problems, []); } finally { await page.context().close(); }
  });
  const steps = {
    Start: [[DESKTOP, PHONE], async () => {}],
    Einstellungen: [[DESKTOP, PHONE], page => page.click('.settings-gear-button-solo:has(.fa-gear)')],
    'Filter-Auswahl': [[DESKTOP], page => page.click('.filter-pill[data-category="workshops"]')],
    'Filter-Pane': [[PHONE], page => page.click('#filter-toggle-btn')],
    '„+“-Fenster': [[DESKTOP], page => page.click('.tool-add')],
  };
  await Promise.all([
    ...Object.entries(steps).flatMap(([name, [devices, open]]) => devices.map(device => flow(`${name} (${device === PHONE ? 'Phone' : 'Desktop'}): alles erreichbar und benannt`, device, async page => {
      await open(page);
      await page.waitForTimeout(600);
      assert.deepEqual(await findings(page), { unreachable: [], unnamed: [] });
    }))),

    flow('Filter nur mit Tastatur: Enter öffnet, Pfeil wandert, Enter wählt; Escape schließt und kehrt zur Pille zurück', DESKTOP, async page => {
      const pill = page.locator('.filter-knob[data-category="workshops"]'), popover = page.locator('.filter-popover');
      await pill.press('Enter');
      await popover.waitFor();
      await page.keyboard.press('Escape');
      await until(async () => assert.equal(await popover.count(), 0));
      assert.equal(await pill.evaluate(e => e === document.activeElement), true);
      await page.keyboard.press(' ');
      await popover.waitFor();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await until(async () => assert.equal(await page.locator('.filter-pill[data-value][data-category="workshops"]').count(), 1));
    }),

    flow('Cursor: Eine Kartenfahrt nimmt ihn niemandem weg; nach jedem Klick blinkt er wieder im Suchfeld; Tippen geht immer', DESKTOP, async page => {
      const active = () => page.evaluate(() => document.activeElement.id || document.activeElement.className || document.activeElement.tagName);
      const inSearch = () => until(async () => assert.equal(await active(), 'search-bar'));
      const ride = async () => { await page.evaluate(() => window.app.searchHeader.reZoom()); await page.waitForTimeout(2500); };   // Fahrt samt Rahmen
      const openNearby = async () => {   // Rechtsklick (gilt überall auf der Karte), sobald sie steht
        const view = () => page.evaluate(() => `${window.app.map.getCenter()} ${window.app.map.getZoom()}`);
        for (let before = '', now = await view(); before !== now;) { before = now; await page.waitForTimeout(900); now = await view(); }
        await page.evaluate(() => { if (window.app.map.getZoom() < 9) window.app.map.setZoom(9, { animate: false }); });   // in der Übersicht mit Länder-Marken ist der Rechtsklick gesperrt; erst zoomen, wenn die Karte steht
        await page.waitForFunction(() => !window.app.regions?.holds());
        await page.mouse.click(400, 400, { button: 'right' });
        await nearby.waitFor();
      };
      const nearby = page.locator('.filter-pill-radius.filter-pill-active'), search = page.locator('#search-bar');

      await page.locator('.filter-knob[data-category="workshops"]').press('Enter');
      await until(async () => assert.match(await active(), /filter-popover-item/));
      await ride();
      assert.match(await active(), /filter-popover-item/);
      await page.keyboard.press('Escape');
      await page.keyboard.press('b');   // Tastatur: der erste Buchstabe landet schon im Suchfeld
      await inSearch();
      assert.equal(await search.inputValue(), 'b');
      const shorter = await page.locator('#suggestions-dropdown .listing-item').count();

      await openNearby();   // löscht die Suche und bleibt, Cursor im Suchfeld
      await inSearch();
      await ride();
      assert.equal(await nearby.count(), 1);
      await page.keyboard.press('Escape');
      await nearby.waitFor({ state: 'detached' });
      await until(async () => assert.ok(await page.locator('#suggestions-dropdown .listing-item').count() > shorter));

      await openNearby();
      await inSearch();
      await page.keyboard.type('kiel');   // Tippen filtert im Umkreis
      assert.equal(await search.inputValue(), 'kiel');
      await page.locator('.filter-pill-radius .pill-clear-x').dispatchEvent('click');   // × der Orts-Pille: beendet, der Suchtext bleibt
      await nearby.waitFor({ state: 'detached' });
      await inSearch();
      await ride();

      await page.mouse.move(400, 600);   // Karte ziehen: Cursor zurück, der Knopf „zurück zum Ausschnitt“ bleibt trotzdem stehen
      await page.mouse.down();
      await page.mouse.move(520, 640, { steps: 5 });
      await page.mouse.up();
      await inSearch();
      await page.locator('#desktop-rezoom-btn.visible').waitFor();

      await page.click('.settings-gear-button-solo:has(.fa-gear)');
      await page.locator('.settings-popover:not(.is-hidden)').waitFor();
      await page.click('.settings-close-btn');
      await inSearch();
    }),

    flow('Einstellungen nur mit Tastatur: öffnen, Sprache wählen, Escape führt zum Zahnrad zurück', DESKTOP, async page => {
      const gear = page.locator('.settings-gear-button-solo:has(.fa-gear)');
      await page.keyboard.press('Tab');
      await gear.press('Enter');
      await until(async () => assert.match(await page.evaluate(() => document.activeElement.className), /settings-close-btn/));
      await page.locator('[data-lang="en"]').press('Enter');
      await until(async () => assert.equal(await page.locator('[data-lang="en"]').getAttribute('aria-pressed'), 'true'));
      await page.keyboard.press('Escape');
      await until(async () => assert.equal(await gear.evaluate(e => e === document.activeElement), true));
    }),

    flow('Phone: Filter-Pane nimmt auch Klicks ohne Koordinaten an (Vorlese-Programm)', PHONE, async page => {
      await page.click('#filter-toggle-btn');
      const laser = page.locator('.mf-opt-item', { hasText: 'Laser' });
      await laser.waitFor();
      await page.waitForTimeout(600);
      await laser.evaluate(e => e.click());
      await until(async () => assert.equal(await laser.getAttribute('aria-pressed'), 'true'));
      assert.match(page.url(), /laser/);
    }),

    flow('↓ im Suchfeld sagt den gewählten Eintrag an', DESKTOP, async page => {
      await page.focus('#search-bar');
      await page.keyboard.press('ArrowDown');
      const name = await page.locator('.listing-item.active .listing-name, .listing-item.active').first().innerText();
      await until(async () => assert.ok(name.trim().startsWith((await page.locator('#announcer').innerText()).trim().split(',')[0])));
    }),
  ]);
});
