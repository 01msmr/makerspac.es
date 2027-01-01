// tests/browser/country-jump.test.js — Doppeltipp auf die Blätter-Pfeile (Handy): jedes Land bekommt seine Ansage
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, openPage, ready, serve, PHONE } from './_site.js';

let browser, site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser?.close(); site?.close(); });

test('Ländersprung: auch die Länder auf dem letzten Bildschirm, hin und zurück', async () => {
  const page = await openPage(browser, site.url, PHONE, { hash: '#/' });
  await ready(page);
  const names = await page.locator('#suggestions-dropdown .country-filter-name').allTextContents();
  // an den Rand (3 Tipps), dann drei Länder davor, von dort per Doppeltipp bis ans Ende und wieder zurück
  const double = async direction => {
    await page.evaluate(d => { document.querySelector('.grid-flash')?.remove(); const b = document.getElementById(`dropdown-nav-${d}`); b.click(); b.click(); }, direction);
    const flash = await page.locator('.grid-flash').textContent();
    await page.waitForTimeout(700);   // Sprung läuft bis 600 ms, dann beginnt eine neue Tipp-Folge
    return flash;
  };
  await page.evaluate(() => { const list = document.getElementById('suggestions-dropdown'); list.scrollTop = list.scrollHeight; });
  await page.waitForTimeout(300);
  for (let i = 0; i < 3; i++) await double('up');
  const down = [];
  for (let i = 0; i < 7; i++) down.push(await double('down'));
  const last = down.indexOf(names.at(-1));
  assert.ok(last > 0, `letztes Land „${names.at(-1)}“ angesagt: ${down}`);
  assert.deepEqual(down.slice(0, last + 1), names.slice(names.length - last - 1), 'kein Land übersprungen');
  assert.equal(await double('up'), names.at(-2), 'zurück vom letzten Land');
  await page.context().close();
});
