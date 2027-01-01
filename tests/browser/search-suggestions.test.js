// tests/browser/search-suggestions.test.js — Vorschläge über der Tastatur: nur Handy/Tablet, Orte und Namen
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, openPage, ready, serve, spaces, DESKTOP, PHONE, TABLET } from './_site.js';

let browser, site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser?.close(); site?.close(); });

async function suggestions(device) {
  const page = await openPage(browser, site.url, device, { hash: '#/' });
  await ready(page);
  const bar = page.locator('#search-bar');
  if (device.hasTouch) await bar.tap(); else await bar.click();
  const id = await bar.getAttribute('list');
  const values = id ? await page.locator(`#${id} option`).evaluateAll(l => l.map(o => o.value)) : [];
  await page.context().close();
  return values;
}

test('Handy und Tablet: Orte und Space-Namen; Desktop: keine Liste', async () => {
  const sample = spaces().find(s => s.loc?.city && s.name !== s.loc.city);
  for (const device of [PHONE, TABLET]) {
    const values = await suggestions(device);
    assert.ok(values.includes(sample.loc.city) && values.includes(sample.name), `${values.length} Vorschläge`);
    assert.equal(values.length, new Set(values).size, 'jeder nur einmal');
  }
  assert.deepEqual(await suggestions(DESKTOP), []);
});
