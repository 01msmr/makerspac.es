// tests/browser/search-suggestions.test.js — Vorschläge über der Tastatur: nur Handy/Tablet, Orte und Namen
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, openPage, ready, serve, spaces, DESKTOP, PHONE, TABLET } from './_site.js';

let browser, site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser?.close(); site?.close(); });

async function suggestions(device, text) {
  const page = await openPage(browser, site.url, device, { hash: '#/' });
  await ready(page);
  const bar = page.locator('#search-bar');
  if (device.hasTouch) await bar.tap(); else await bar.click();
  await bar.pressSequentially(text);
  const id = await bar.getAttribute('list');
  const values = id ? await page.locator(`#${id} option`).evaluateAll(l => l.map(o => o.value)) : [];
  await page.context().close();
  return values;
}

test('Handy und Tablet: Orte und Space-Namen ab Wortanfang; Desktop: keine Liste', async () => {
  const sample = spaces().find(s => s.loc?.city && s.name !== s.loc.city && s.name.split(' ').length > 1);
  const word = sample.name.split(' ').at(-1).toLocaleLowerCase();
  for (const device of [PHONE, TABLET]) {
    const byWord = await suggestions(device, word);
    assert.ok(byWord.includes(sample.name), `„${word}“: ${byWord}`);
    assert.equal(byWord.length, new Set(byWord).size, 'jeder nur einmal');
    const byCity = await suggestions(device, sample.loc.city);
    assert.equal(byCity[0], sample.loc.city, 'der Ort steht vorn');
    const inside = await suggestions(device, sample.loc.city.slice(1, 5));
    assert.ok(!inside.includes(sample.loc.city), 'nicht mitten im Wort');
  }
  assert.deepEqual(await suggestions(DESKTOP, word), []);
});

test('Gewählter Vorschlag schließt die Tastatur, Tippen nicht', async () => {
  const name = spaces().find(s => s.name.length > 5).name;
  const page = await openPage(browser, site.url, PHONE, { hash: '#/' });
  await ready(page);
  const bar = page.locator('#search-bar'), focused = () => bar.evaluate(el => document.activeElement === el);
  await bar.tap();
  await bar.pressSequentially(name);
  assert.equal(await focused(), true, 'getippt: Tastatur bleibt');
  await bar.evaluate(el => el.dispatchEvent(new Event('input', { bubbles: true })));   // so meldet Chrome die Wahl aus der <datalist>
  assert.equal(await focused(), false);
  assert.equal(await bar.inputValue(), name);
  await page.context().close();
});
