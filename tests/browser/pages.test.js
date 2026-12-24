// tests/browser/pages.test.js — erzeugte Seiten (ADR-017) im Browser: Status und „heute“ werden nachgetragen, alles passt auf das Handy, der Weg zur Karte stimmt
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildPages } from '../../tools/build-pages.js';
import { NOON, PHONE, REPO, launch, openPage, serve, spaces } from './_site.js';

describe('Erzeugte Seiten', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'pages-'));
  let browser, site;
  before(async () => {
    for (const f of ['404.html', 'loc-enrichment.json', 'icons', 'data/spaces-all.json']) cpSync(path.join(REPO, f), path.join(dir, f), { recursive: true });
    for (const [f, text] of buildPages(spaces(REPO), { now: NOON })) { mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); writeFileSync(path.join(dir, f), text); }
    [browser, site] = [await launch(), await serve(dir)];
  });
  after(async () => { await browser?.close(); site?.close(); rmSync(dir, { recursive: true, force: true }); });

  for (const lang of ['', 'en/']) {
    test(`Land-Seite /${lang}: „jetzt offen“ und „heute“ stehen oben, nichts ragt über den Rand, keine Fehler`, async () => {
      const page = await openPage(browser, site.url, PHONE, { hash: `${lang}makerspaces/germany/` });
      await page.locator('#open a').first().waitFor();
      const seen = await page.evaluate(() => ({
        open: document.querySelectorAll('#open a').length, marked: document.querySelectorAll('.space .status.open').length,
        today: document.querySelectorAll('#today a').length, days: document.querySelectorAll('.space [data-day="3"]').length,   // NOON = Mittwoch
        wide: document.documentElement.scrollWidth - innerWidth,
      }));
      assert.ok(seen.open > 0 && seen.open === seen.marked && seen.today > 0 && seen.today === seen.days, JSON.stringify(seen));
      assert.equal(seen.wide, 0);
      assert.deepEqual(page.problems, []);
      await page.locator('#open a').first().click();
      await page.locator('h1 .status.open').waitFor();
      assert.match(await page.locator('.actions a').first().getAttribute('href'), /^\/#\/\d+$/);
      await page.context().close();
    });
  }
});
