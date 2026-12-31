// tests/browser/add-space.test.js — Formular im „+“-Fenster: Adresssuche (Ort, PLZ, Straße), Pin → Adresse, Änderung absenden.
// Die Adressdienste (OpenPLZ, Photon) sind nachgebaut: gleiche Antwort bei jedem Lauf, kein Netz.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { DESKTOP, launch, openPage, ready, serve, spaces } from './_site.js';

const place = (name, countrycode, extra = {}) => ({ properties: { osm_key: 'place', osm_value: 'city', name, countrycode, ...extra }, geometry: { coordinates: [4.9, 52.37] } });
const street = (name, postcode, city, countrycode) => ({ properties: { osm_key: 'highway', name, postcode, city, countrycode }, geometry: { coordinates: [9.9, 53.55] } });
const LOCALITIES = [['20457', 'Hamburg'], ['20095', 'Hamburg'], ['31785', 'Hameln']].map(([postalCode, name]) => ({ postalCode, name }));
const FEATURES = [
  place('Hamburg', 'DE'), place('Hameln', 'DE'), place('Hamont', 'BE'), place('Amsterdam', 'NL', { postcode: '1012' }),
  street('Harburger Straße', '20457', 'Hamburg', 'DE'), street('Hafenstraße', '20457', 'Hamburg', 'DE'), street('Hallerstraße', '20146', 'Hamburg', 'DE'),
];
const REVERSE = { features: [{ properties: { street: 'Am Kai', housenumber: '12 b', postcode: '20457', city: 'Hamburg', countrycode: 'DE' } }] };

/** Antwortet wie die echten Dienste; `calls` sammelt die Anfragen */
async function fakeServices(page) {
  const calls = [];
  const json = (route, body) => route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  await page.route('https://openplzapi.org/**', r => {
    const u = new URL(r.request().url()), name = u.searchParams.get('name')?.toLowerCase(), plz = u.searchParams.get('postalCode');
    calls.push(`openplz ${u.pathname} ${name ?? plz}`);
    return json(r, LOCALITIES.filter(l => (name ? l.name.toLowerCase().startsWith(name) : l.postalCode.startsWith(plz))));
  });
  await page.route('https://photon.komoot.io/**', r => {
    const u = new URL(r.request().url()), q = (u.searchParams.get('q') || '').toLowerCase();
    if (u.pathname.startsWith('/reverse')) { calls.push('reverse'); return json(r, REVERSE); }
    calls.push(`photon ${q}${u.searchParams.has('osm_tag') ? ' highway' : ''}`);
    return json(r, { features: FEATURES.filter(f => (!u.searchParams.has('osm_tag') || f.properties.osm_key === 'highway') && (f.properties.name.toLowerCase().startsWith(q) || q.includes(f.properties.name.toLowerCase()))) });
  });
  return calls;
}

let browser, site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser?.close(); site?.close(); });

test('„+“-Formular', { concurrency: 4 }, async t => {
  const flow = (name, run) => t.test(name, { timeout: 60000 }, async () => {
    const page = await openPage(browser, site.url, DESKTOP);
    try {
      const calls = await fakeServices(page);
      await ready(page);
      await page.click('.tool-add');
      await page.click('.embed-tab[data-tab="addspace"]');
      await page.locator('.addspace-form').waitFor();
      const field = n => page.locator(`.addspace-form [name="${n}"]`);
      const value = n => field(n).inputValue();
      const options = n => page.locator(`:has(> [name="${n}"]) > .addspace-street-dropdown:not([hidden]) > .addspace-street-item`);
      const has = async (n, v) => { for (let i = 0; i < 160 && await value(n) !== v; i++) await page.waitForTimeout(50); assert.equal(await value(n), v, n); };
      await run({ page, calls, field, value, options, has });
      assert.deepEqual(page.problems, []);
    } finally { await page.context().close(); }
  });

  await Promise.all([
    flow('Ort tippen → Vorschläge des Landes → PLZ zur Auswahl → Straße in dieser PLZ', async ({ page, calls, field, options, has }) => {
      await field('city').pressSequentially('Ham', { delay: 20 });
      await options('city').first().waitFor();
      assert.deepEqual(await options('city').allInnerTexts(), ['Hamburg', 'Hameln']);
      await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
      await has('city', 'Hamburg');
      await options('plz').first().waitFor();
      assert.deepEqual(await options('plz').allInnerTexts(), ['20095', '20457']);
      await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
      await has('plz', '20457');
      await field('street_name').pressSequentially('Ha', { delay: 20 });   // Fokus steht schon hier
      await options('street_name').first().waitFor();
      assert.deepEqual(await options('street_name').allInnerTexts(), ['Hafenstraße', 'Harburger Straße']);
      await options('street_name').nth(1).click();
      await has('street_name', 'Harburger Straße');
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute('name')), 'street_number');
      await page.keyboard.type('7');
      assert.ok(calls.includes('photon ha highway'));
      await has('plz', '20457');
      await field('city').press('End'); await page.keyboard.type('x');   // anderer Ort: abhängige Felder leeren sich
      for (const n of ['plz', 'street_name', 'street_number']) await has(n, '');
    }),

    flow('PLZ tippen → Vorschläge → Ort wird ergänzt', async ({ page, calls, field, options, has }) => {
      await field('plz').pressSequentially('204', { delay: 20 });
      await options('plz').first().waitFor();
      assert.deepEqual(await options('plz').allInnerTexts(), ['20457']);
      await options('plz').first().click();
      await has('plz', '20457');
      await has('city', 'Hamburg');
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute('name')), 'street_name');
      assert.ok(calls.includes('openplz /de/Localities 204'));
    }),

    flow('Eine Kartenfahrt im Hintergrund nimmt dem Formular nicht den Cursor', async ({ page, field }) => {
      await field('plz').focus();
      await page.evaluate(() => window.app.searchHeader.reZoom());
      await page.waitForTimeout(2500);
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute('name')), 'plz');
    }),

    flow('Land ohne OpenPLZ (Niederlande): alles über Photon, eindeutige PLZ wird eingesetzt', async ({ calls, field, options, has }) => {
      await field('country').selectOption('Netherlands');
      await field('city').pressSequentially('Amst', { delay: 20 });
      await options('city').first().waitFor();
      assert.deepEqual(await options('city').allInnerTexts(), ['Amsterdam']);
      await options('city').first().click();
      await has('plz', '1012');
      assert.ok(!calls.some(c => c.startsWith('openplz')));
    }),

    flow('Koordinaten → Adresse zum Pin → „Adresse übernehmen“ füllt die Felder', async ({ page, field, has }) => {
      await field('lat').fill('53.55'); await field('long').fill('9.99');
      await page.locator('.addspace-map-addr.is-visible').waitFor();
      assert.equal(await page.locator('.addspace-map-addr-text').innerText(), 'Am Kai 12 b, 20457 Hamburg');
      await page.click('.addspace-map-addr-btn');
      for (const [n, v] of Object.entries({ street_name: 'Am Kai', street_number: '12', street_ext: 'b', plz: '20457', city: 'Hamburg', country: 'Germany', lat: '53.55' })) await has(n, v);
    }),

    flow('Eintrag ändern und absenden: gesendet wird ohne Konto, nur die Änderung; kommt nichts an, bleiben die Eingaben', async ({ page, field, has }) => {
      const one = spaces().find(s => /^[A-Za-z]{6,}$/.test(s.name) && s.link?.url && s.workshops?.length);
      const sent = [];
      let online = false;
      await page.route('**/submit/issue.php', route => {
        if (route.request().method() === 'POST') sent.push(route.request().postDataJSON());
        return online ? route.fulfill({ status: 201, contentType: 'application/json', body: '{}' }) : route.abort();
      });
      await page.click('.embed-tab[data-tab="editspace"]');
      await page.fill('.addspace-lookup-input', `${one.ID}`);
      await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
      await has('name', one.name);
      await page.locator('.addspace-form [name="workshop"]:checked').first().waitFor();
      // Fokus bleibt im Suchfeld, Text markiert: neue Suche verwirft die Auswahl (nie an den alten Space absenden), erneuter Klick zeigt die Liste
      const lookup = page.locator('.addspace-lookup-input'), results = page.locator('.addspace-lookup-item');
      assert.deepEqual(await lookup.evaluate(i => [document.activeElement === i, i.selectionEnd - i.selectionStart === i.value.length]), [true, true]);
      await page.keyboard.type('zz');
      await page.locator('.addspace-form[inert]').waitFor();
      await lookup.fill(`${one.ID}`);
      await results.first().click();
      await page.locator('.addspace-form [name="workshop"]:checked').first().waitFor();
      await lookup.click();
      await results.nth(100).waitFor({ state: 'attached' });   // alle Spaces, nicht nur der gewählte
      await field('name').fill(`${one.name} Neu`);
      await page.click('.addspace-submit-btn');
      await page.waitForFunction(() => localStorage.getItem('submit-draft'));
      assert.deepEqual([sent[0].id, sent[0].fields.filter(f => f.value !== f.old).map(f => [f.label, f.old, f.value])], [one.ID, [['Name', one.name, `${one.name} Neu`]]]);
      await page.click('.embed-tab[data-tab="addspace"]');   // weg und wieder hin: das Formular ist leer, der Entwurf bleibt
      await page.click('.embed-tab[data-tab="editspace"]');
      await page.fill('.addspace-lookup-input', `${one.ID}`);
      await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
      await has('name', `${one.name} Neu`);   // Entwurf wieder eingesetzt
      online = true;
      await page.click('.addspace-submit-btn');
      await page.waitForFunction(() => !localStorage.getItem('submit-draft'));
      assert.equal(sent.length, 2);
      await page.click('.embed-tab[data-tab="addspace"]');   // zurück zu „add“: leeres Formular
      await has('name', '');
    }),
  ]);
});
