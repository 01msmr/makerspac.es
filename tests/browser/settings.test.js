// tests/browser/settings.test.js — Einstellungs-Menü (Zahnrad) im echten Browser: jede Zeile einmal bedienen
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, openPage, ready, serve, DESKTOP, PHONE } from './_site.js';

let browser, site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser?.close(); site?.close(); });

const GEAR = '.settings-gear-button-solo:has(.fa-gear)';
const MENU = '.settings-switcher .settings-popover';
const stored = (page, key) => page.evaluate(k => localStorage.getItem(k), key);
const active = (page, name) => page.locator(`${MENU} [data-${name}].active`).evaluateAll((l, n) => l.map(e => e.dataset[n]), name);

test('Einstellungs-Menü', { concurrency: 4 }, async t => {
  const flow = (name, device, run) => t.test(name, { timeout: 60000 }, async () => {
    const page = await openPage(browser, site.url, device, { permissions: ['clipboard-read', 'clipboard-write'] });
    try {
      await ready(page);
      await page.locator(GEAR).click();
      await page.locator(MENU).waitFor();
      await run(page);
      assert.deepEqual(page.problems, []);
    } finally { await page.context().close(); }
  });

  await Promise.all([
    flow('öffnen, dann schließen per ×, Escape und Klick daneben', DESKTOP, async page => {
      const closers = [
        () => page.click(`${MENU} .settings-close-btn`),
        () => page.keyboard.press('Escape'),
        async () => { await page.waitForTimeout(150); await page.mouse.click(300, 700); },
      ];
      for (const [i, close] of closers.entries()) {
        if (i) await page.locator(GEAR).click();
        await page.locator(MENU).waitFor();
        if (!i) {   // Öffnen: erst in die Breite, dann in die Höhe
          await page.click(`${MENU} .settings-close-btn`);
          await page.locator(MENU).waitFor({ state: 'hidden' });
          await page.evaluate(() => {   // die Bewegung beim Start anhalten: auf einem belasteten Rechner wäre sie sonst schon vorbei
            const animate = Element.prototype.animate;
            Element.prototype.animate = function (...args) {
              const anim = animate.apply(this, args);
              if (this.classList.contains('settings-popover')) { anim.pause(); window.__grow = anim; Element.prototype.animate = animate; }
              return anim;
            };
          });
          await page.locator(GEAR).click();
          await page.waitForFunction(() => window.__grow);
          const [wide, high] = await page.locator(MENU).evaluate(el => {
            const anim = window.__grow; anim.currentTime = 80;
            const at = el.getBoundingClientRect(); anim.finish();
            return [at.width / el.scrollWidth, at.height / el.scrollHeight];
          });
          assert.ok(wide > .95 && high < .4, `nach 80 ms breit ${wide}, hoch ${high}`);
        }
        await close();
        await page.locator(MENU).waitFor({ state: 'hidden' });
        await page.locator(GEAR).waitFor();   // Zahnrad wieder da (blendet mit kurzem Übergang ein)
      }
    }),

    flow('Das Menü passt ins Bild', PHONE, async page => {
      const box = await page.locator(MENU).boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= 844, `Menü ragt aus dem Bild: ${JSON.stringify(box)}`);
      await page.screenshot({ path: process.env.SHOT || undefined });
    }),

    flow('Sprache, Clustern und Navigation: Auswahl wird markiert und wirkt', DESKTOP, async page => {
      assert.deepEqual([await active(page, 'lang'), await active(page, 'mode'), await active(page, 'cluster'), await active(page, 'nav')], [['de'], ['auto'], ['on'], ['osm']]);
      await page.click(`${MENU} [data-lang="en"]`);
      await page.locator(`${MENU} [data-label="title"]`, { hasText: /settings/i }).waitFor();
      assert.deepEqual(await active(page, 'lang'), ['en']);

      await page.click(`${MENU} [data-nav="google"]`);
      assert.deepEqual(await active(page, 'nav'), ['google']);
      assert.match(await stored(page, 'mapService'), /google/);

      const clusters = () => page.locator('.marker-cluster').count();
      assert.ok(await clusters() > 0);
      await page.click(`${MENU} [data-cluster="off"]`);
      await page.waitForFunction(() => !document.querySelector('.marker-cluster'));
      assert.deepEqual(await active(page, 'cluster'), ['off']);
    }),

    t.test('Englischer Browser: Texte geladen, Zahnrad und Menü auf Englisch', { timeout: 60000 }, async () => {
      const page = await openPage(browser, site.url, DESKTOP, { locale: 'en-GB' });
      try {
        await ready(page);
        await page.waitForFunction(() => /settings/i.test(document.querySelector('.settings-gear-button-solo:not(.desktop-rezoom-btn)').getAttribute('aria-label')));
        assert.ok(await page.evaluate(() => Object.keys(window.app.i18n.translations).length > 5), 'Übersetzungen nicht verworfen');
        await page.locator(GEAR).click();
        await page.locator(MENU).waitFor();
        assert.deepEqual(await active(page, 'lang'), ['en']);
      } finally { await page.context().close(); }
    }),

    flow('Umzugslink: QR-Dialog, kopieren; Escape schließt erst den Dialog, dann das Menü', DESKTOP, async page => {
      await page.click(`${MENU} [data-action="qr-settings"]`);
      await page.locator('#qr-settings-code').locator('canvas, img').first().waitFor({ state: 'attached' });
      await page.click('#qr-settings-copy');
      await page.waitForFunction(async () => /#s=0de/.test(await navigator.clipboard.readText()));
      await page.keyboard.press('Escape');
      await page.locator('.sync-dialog-overlay').waitFor({ state: 'detached' });
      assert.ok(await page.locator(MENU).isVisible());
      await page.keyboard.press('Escape');
      await page.locator(MENU).waitFor({ state: 'hidden' });
    }),

    flow('Alle löschen: Rückfrage; Klick daneben bricht ab, Ja setzt zurück', DESKTOP, async page => {
      const bookmarks = () => page.evaluate(() => window.app.bookmarks.getBookmarkedIds().length);
      await page.locator('#suggestions-dropdown .listing-item .bookmark-icon').first().click();
      await page.waitForFunction(() => window.app.bookmarks.getBookmarkedIds().length === 1);
      if (!await page.locator(MENU).isVisible()) await page.locator(GEAR).click();
      await page.click(`${MENU} [data-mode="dark"]`);
      await page.click(`${MENU} [data-action="delete-all"]`);
      await page.locator('.settings-confirm-yes').waitFor();
      await page.waitForTimeout(50);
      await page.click(`${MENU} [data-label="title"]`);
      await page.locator('.settings-confirm-tooltip').waitFor({ state: 'detached' });
      assert.equal(await bookmarks(), 1);

      await page.click(`${MENU} [data-action="delete-all"]`);
      await page.click('.settings-confirm-yes');
      await page.waitForFunction(() => window.app.bookmarks.getBookmarkedIds().length === 0);
      await page.waitForFunction(() => !document.documentElement.hasAttribute('data-color-scheme'));
    }),

    flow('Handy: „Mehr zu makerspac.es“ ist eingeklappt; Eintrag öffnet den Reiter', PHONE, async page => {
      const link = page.locator(`${MENU} .settings-more-link[data-tab="about"]`);
      assert.ok(!await link.isVisible());
      await page.click(`${MENU} .settings-more-heading`);
      await link.click();
      await page.locator('.embed-tab.active[data-tab="about"]').waitFor();
      await page.locator(MENU).waitFor({ state: 'hidden', timeout: 2000 });   // schrumpft noch kurz ins Zahnrad
    }),
  ]);
});
