// tests/browser/search.test.js — Such-Kopf im echten Browser: Filter-Leiste, Trefferliste, Zähler, Tastatur, Klick auf einen Eintrag
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { launch, openPage, ready, serve, spaces, DESKTOP, PHONE } from './_site.js';

let browser, site;
before(async () => { [browser, site] = await Promise.all([launch(), serve()]); });
after(async () => { await browser?.close(); site?.close(); });

const ITEM = '#suggestions-dropdown .listing-item[data-location-id]';
const knob = key => `.filter-knob[data-category="${key}"]`, chip = key => `.filter-pill[data-value][data-category="${key}"]`;   // oben der Knopf, unten die Wahl
const option = (page, n) => page.locator('.filter-popover .filter-popover-item').nth(n);
const count = page => page.locator(ITEM).count();
/** Land abwählen: bei nur diesem einen Filter gibt es kein „alles löschen“, sein Kreis hebt es auf */
const dropCountry = page => page.click(chip('country'));
async function until(check, ms = 8000) {
  for (const end = Date.now() + ms; ;) {
    try { return await check(); } catch (e) { if (Date.now() > end) throw e; await new Promise(r => setTimeout(r, 100)); }
  }
}

test('Such-Kopf', { concurrency: 4 }, async t => {
  const flow = (name, device, run, opts = {}) => t.test(name, { timeout: 60000 }, async () => {
    const page = await openPage(browser, site.url, device, opts);
    try { await ready(page); await page.waitForTimeout(500); await run(page); assert.deepEqual(page.problems, []); } finally { await page.context().close(); }
  });

  await Promise.all([
    ...[DESKTOP, PHONE].map(device => flow(`Ortspfeil (${device === PHONE ? 'Phone' : 'Desktop'}): PLZ + Enter startet den Umkreis, die Pille zeigt die PLZ, das Feld ist leer`, device, async page => {
      if (device === PHONE) await page.click('#filter-toggle-btn');
      await page.click('#search-bar');
      await page.keyboard.type('89');   // Region: nur die Liste, noch kein Pfeil
      await page.waitForTimeout(600);
      assert.equal(await page.locator('.place-mirror .place-arrow:visible').count(), 0);
      await page.keyboard.type('233');
      await page.locator('.place-mirror .place-arrow').waitFor();
      await page.keyboard.press('Enter');
      const pill = page.locator(device === PHONE ? '.mf-chip-place' : '.filter-pill-radius.filter-pill-active');
      await until(async () => assert.match(await pill.innerText(), /89233/));
      assert.equal(await page.inputValue('#search-bar'), '');
    })),

    flow('Stadt-Link: der Name steht im Suchfeld, mit Ortspfeil', DESKTOP, async page => {
      await page.evaluate(() => { location.hash = '#/germany/berlin'; });
      await page.locator('.place-mirror .place-arrow').waitFor();
      assert.equal(await page.inputValue('#search-bar'), 'Berlin');
    }),

    flow('Werkstatt-Tooltip reicht über die Liste hinaus (kurz: nach unten, lang: nach oben); Zähler konzentrisch in der Suchzeile', DESKTOP, async page => {
      const list = page.locator('#suggestions-dropdown'), badges = list.locator('.listing-workshops');
      // Trifft ein Punkt `dy` px neben dem Badge noch den Tooltip (also das Badge)? Beschnittenes trifft nichts
      await page.addStyleTag({ content: '.listing-workshops[aria-label][role~="tooltip"]::after { pointer-events: auto; }' });   // sonst für Treffer-Tests durchlässig
      const hits = (badge, dy) => badge.evaluate((el, d) => { const r = el.getBoundingClientRect(); return document.elementFromPoint(r.right - 30, d < 0 ? r.top + d : r.bottom + d) === el; }, dy);
      const [right, top, bottom] = await page.evaluate(() => {
        const bar = document.querySelector('#search-bar').getBoundingClientRect(), n = document.querySelector('#search-counter').getBoundingClientRect();
        return [bar.right - n.right, n.top - bar.top, bar.bottom - n.bottom];
      });
      assert.ok(Math.abs(right - top) < 0.5 && Math.abs(right - bottom) < 0.5, `rechts ${right}, oben ${top}, unten ${bottom}`);

      const low = await list.evaluate(el => {   // ein Eintrag mit vielen Werkstätten, an den unteren Listenrand gerollt
        const all = [...el.querySelectorAll('.listing-workshops')], i = all.findIndex((b, n) => n > 8 && parseInt(b.textContent, 10) > 4);
        all[i].scrollIntoView({ block: 'end' });
        return i;
      });
      await page.waitForTimeout(400);
      await badges.nth(low).hover();
      await until(async () => assert.ok(await hits(badges.nth(low), -100)));
      assert.equal(await badges.nth(low).getAttribute('data-microtip-position'), 'top-left');

      await page.mouse.move(5, 795);
      const name = await badges.nth(low).evaluate(el => window.app.locationById.get(Number(el.closest('.listing-item').dataset.locationId)).name);
      await page.fill('#search-bar', name);   // kurze Liste
      await until(async () => assert.ok(await list.locator('.listing-item').count() <= 2));
      await badges.first().hover();
      await until(async () => assert.ok(await hits(badges.first(), 110), 'unter der kurzen Liste noch zu sehen'));
      assert.equal(await badges.first().getAttribute('data-microtip-position'), 'bottom-left');
    }),

    flow('Filter-Leiste: Auswahl, Mehrfachauswahl, einzeln und ganz löschen', DESKTOP, async page => {
      assert.equal(await page.locator('.filter-pill-clear-all').count(), 0, 'ein Filter (Land): sein × genügt');
      const all = await count(page);
      assert.deepEqual(await page.locator('.active-filters-section [data-category]').evaluateAll(l => l.map(e => e.dataset.category)),
        ['radius', 'country', 'doorState', 'style', 'weekly', 'workshops', 'bookmarks', 'country']);   // alle Knöpfe, dahinter das gewählte Land

      await page.click(knob('workshops'));
      await option(page, 0).click();
      await until(async () => assert.ok(await count(page) < all));
      const one = await count(page);
      const spot = async q => page.locator(q).boundingBox();
      await page.waitForTimeout(400);   // die Kreise wachsen noch
      const [idle, clear, chosen] = [await spot(knob('workshops')), await spot('.filter-pill-clear-all'), await spot(chip('workshops'))];
      assert.ok(chosen.y > idle.y + 20 && Math.abs(clear.y - chosen.y) < 1 && clear.x < chosen.x, 'was filtert, steht in der zweiten Zeile hinter „alles löschen“');
      assert.deepEqual([Math.round(chosen.width), Math.round(chosen.height), Math.round(idle.width)], [26, 26, 26], 'echte Kreise');
      const look = () => page.locator(chip('workshops')).evaluate(el => {
        const mid = q => { const r = el.querySelector(q).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
        const [a, b] = [mid('.pill-clear-x'), mid(':scope > i:first-child')];
        return { shown: getComputedStyle(el.querySelector('.pill-clear-x')).opacity, off: Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) };
      });
      await page.mouse.move(300, 700);
      assert.equal((await look()).shown, '0', 'ohne Maus: das Symbol des Werts');
      await page.hover(chip('workshops'));
      const hovered = await look();
      assert.equal(hovered.shown, '1');
      assert.ok(hovered.off < 1.5, `das × liegt über dem Symbol: ${hovered.off}`);
      await page.click(knob('workshops'));
      assert.equal(await page.locator('.filter-popover .active').count(), 1);
      await option(page, 1).click();
      await until(async () => assert.equal(await page.locator(chip('workshops')).count(), 2, 'ein Kreis je Werkstatt'));
      assert.ok(await count(page) <= one, 'zwei Werkstätten = beide vorhanden');
      await page.click(`${chip('workshops')} >> nth=1`);   // der Kreis nimmt nur diese eine
      await until(async () => assert.equal(await page.locator(chip('workshops')).count(), 1));

      await page.click(knob('style'));   // Einzelauswahl: der zweite Wert ersetzt den ersten
      await option(page, 0).click();
      await until(async () => assert.equal(await page.locator(chip('style')).count(), 1));
      const first = await page.locator(chip('style')).getAttribute('data-value');
      await page.click(knob('style'));
      await option(page, 1).click();
      await until(async () => assert.notEqual(await page.locator(chip('style')).getAttribute('data-value'), first));
      assert.equal(await page.locator(chip('style')).count(), 1);

      await page.click(knob('weekly'));
      await option(page, 0).click();
      await until(async () => assert.equal(await page.locator(`${chip('weekly')} .pill-day`).innerText(), 'MO'));
      await page.click(knob('weekly'));
      await option(page, 7).click();   // „mit Treffen“: der Kalender
      await until(async () => assert.equal(await page.locator(`${chip('weekly')} .fa-calendar-day`).count(), 1));
      await page.click(chip('weekly'));

      await page.click(chip('style'));
      await until(async () => assert.deepEqual([await page.locator(chip('style')).count(), await page.locator(chip('workshops')).count()], [0, 1]));
      await page.click('.filter-pill-clear-all');
      await until(async () => assert.deepEqual([await page.locator('.filter-pill-active[data-value]').count(), await count(page) > all], [0, true]));
    }),

    flow('Filter-Popover: zweiter Klick und Klick daneben schließen; das × der Pille hebt auf; Wochentag markiert heute', DESKTOP, async page => {
      const pop = page.locator('.filter-popover');
      await page.click(knob('weekly'));
      assert.equal(await pop.locator('.filter-popover-item').count(), 8, 'sieben Tage · irgendein Tag');
      assert.equal(await pop.locator('.fa-calendar-day[aria-label="heute"]').count(), 1, 'heute');
      await page.click(knob('weekly'));
      await pop.waitFor({ state: 'detached' });
      await page.click(knob('doorState'));
      await page.waitForTimeout(150);
      await page.mouse.click(300, 700);
      await pop.waitFor({ state: 'detached' });
      await page.click(knob('doorState'));
      await page.click(knob('bookmarks'));   // eine andere Pille, die den Klick für sich behält: das Menü ist sofort zu
      assert.equal(await pop.count(), 0);
      await page.click(knob('bookmarks'));
      await page.click(knob('doorState'));
      await page.locator('#suggestions-dropdown').hover();
      await page.mouse.wheel(0, 200);        // Blättern in der Liste schließt ebenso
      await pop.waitFor({ state: 'detached' });

      if (await page.locator('.nearby-popover').count()) await page.keyboard.press('Escape');
      await page.click(knob('doorState'));
      await option(page, 0).click();
      await until(async () => assert.equal(await page.locator(`${chip('doorState')}.filter-pill-open`).count(), 1));
      await page.click(knob('doorState'));
      assert.equal(await pop.locator('.filter-popover-item.active').count(), 1);
      await page.click(knob('doorState'));   // das Menü liegt über der zweiten Zeile: erst zu
      await page.click(chip('doorState'));   // aufheben: der Kreis
      await until(async () => assert.equal(await page.locator(chip('doorState')).count(), 0));
    }),

    flow('Trefferliste ohne Land: nach Größe sortiert, Pfeile springen zum nächsten Land, Klick auf das Land filtert', DESKTOP, async page => {
      await dropCountry(page);
      const heads = page.locator('#suggestions-dropdown .country-group-header');
      await until(async () => assert.ok(await heads.count() > 3));
      const totals = Object.values(Object.groupBy(spaces(), s => s.loc.country)).map(l => l.length).sort((a, b) => b - a);
      const sizes = await heads.evaluateAll(l => l.map(h => Number(h.querySelector('.country-count').textContent.match(/\d+/)[0])));
      assert.deepEqual(sizes, totals);
      const second = await heads.nth(1).getAttribute('data-country-name');
      await page.locator('.country-nav-caret[data-direction="next"]').first().click();
      await until(async () => assert.ok(await page.evaluate(() => document.querySelector('#suggestions-dropdown').scrollTop) > 1000));
      await page.locator(`.country-filter-button[data-country="${second}"]`).click();
      await until(async () => assert.equal(await count(page), sizes[1]));
      assert.equal(await page.locator(chip('country')).count(), 1);
    }),

    flow('Trefferliste: die Länder-Zeile bleibt oben, bis die nächste sie ablöst; Pfeile führen hin und zurück', DESKTOP, async page => {
      await dropCountry(page);
      await until(async () => assert.ok(await page.locator('#suggestions-dropdown .country-group-header').count() > 3));
      const list = page.locator('#suggestions-dropdown');
      assert.equal(await list.evaluate(el => getComputedStyle(el).overscrollBehaviorY), 'none');
      const pinned = () => list.evaluate(el => {   // welches Land steht ganz oben?
        const box = el.getBoundingClientRect();
        return document.elementFromPoint(box.left + 20, box.top + 8)?.closest('.country-group-header')?.dataset.countryName ?? null;
      });
      const first = await pinned();
      assert.ok(first);
      await list.evaluate(el => { el.scrollTop = 600; });
      await until(async () => assert.equal(await pinned(), first));
      const caret = direction => page.evaluate(([name, direction]) => document.querySelector(`.country-group-header[data-country-name="${name}"] [data-direction="${direction}"]`).click(), [direction === 'next' ? first : second, direction]);
      await list.evaluate(el => { el.scrollTop = 0; });
      let second;
      await caret('next');
      await until(async () => { second = await pinned(); assert.ok(second && second !== first); });
      await list.evaluate(el => { el.scrollTop += 200; });
      await until(async () => assert.equal(await pinned(), second));
      await caret('prev');
      await until(async () => assert.deepEqual([await pinned(), await list.evaluate(el => el.scrollTop)], [first, 0]));

      // Eintrag halb unter der Zeile: der Schweif setzt darunter an (die Maus bleibt dabei auf demselben Eintrag)
      const row = await page.locator(ITEM).first().boundingBox();
      await page.mouse.move(row.x + 60, row.y - 20);
      await page.mouse.move(row.x + 90, row.y + row.height * 0.25, { steps: 3 });
      await list.evaluate((el, by) => { el.scrollTop = by; }, Math.round(row.height / 2));
      await until(async () => {
        const [top, head] = await page.evaluate(() => {
          const svg = document.querySelector('.connection-line'), header = document.querySelector('#suggestions-dropdown .country-group-header');
          const start = svg.querySelector('path').getAttribute('d').match(/-?\d+(\.\d+)?/g).map(Number)[3];
          return [svg.getBoundingClientRect().top + start, header.getBoundingClientRect().bottom];
        });
        assert.ok(Math.abs(top - head) < 1.5, `Schweif beginnt bei ${top}, Zeile endet bei ${head}`);
      });
    }),

    flow('Tastatur: ↓ + Enter wählt den Eintrag, Zähler leert die Suche, Escape auch', DESKTOP, async page => {
      const all = await count(page);
      await page.fill('#search-bar', 'fablab');
      await until(async () => assert.ok(await count(page) < all / 2));
      const n = await count(page);
      assert.equal(await page.locator('#search-counter').innerText(), String(n));
      await page.keyboard.press('Escape');
      await until(async () => assert.ok(await count(page) >= all));   // Escape löscht auch die Filter
      await page.fill('#search-bar', 'fablab');
      await until(async () => assert.ok(await count(page) < all / 2));
      await page.click('#search-counter');
      await until(async () => assert.ok(await count(page) >= all));

      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      const name = await page.locator(`${ITEM}.active .space-name, ${ITEM}.active [class*="space-name"]`).first().innerText();
      await page.keyboard.press('Enter');
      await until(async () => assert.equal(await page.locator('#search-bar').inputValue(), name.trim()));
      await until(async () => assert.equal(await count(page), 1));
      await page.waitForFunction(() => document.querySelectorAll('.leaflet-popup').length === 1);   // das vorige Popup blendet noch 200 ms aus
      assert.match(await page.evaluate(() => location.hash), /^#\/germany\/.+\/\d+\//);
    }),

    ...[['Desktop', DESKTOP], ['Phone', PHONE]].flatMap(([name, device]) => [
      flow(`${name}: Reihenfolge im Land: immer von Nord nach Süd, unabhängig vom Türstatus`, device, async page => {
        const lats = await page.evaluate(() => {
          const country = document.querySelector('#suggestions-dropdown .country-group-header').dataset.countryName;
          return [...document.querySelectorAll('#suggestions-dropdown .listing-item[data-location-id]')].map(el => window.app.locationById.get(Number(el.dataset.locationId)).loc)
            .filter(loc => loc.country === country).map(loc => loc.lat);
        });
        assert.ok(lats.length > 100);
        assert.deepEqual(lats, lats.toSorted((a, b) => b - a));
      }),
      flow(`${name}: Kein Treffer: Grund und Auswege; „Suchfilter löschen“ behält die Suche, „Suchbegriff löschen“ zeigt wieder alles`, device, async page => {
        const message = page.locator('.no-results'), type = text => page.evaluate(text => {
          const { searchHeader } = window.app; searchHeader.searchBar.value = text; searchHeader.handleSearchInput();
        }, text);
        await page.evaluate(() => { location.hash = '#/germany?laser'; });
        await until(async () => assert.match(page.url(), /laser/));
        await type('gibtsnicht');
        await until(async () => assert.match(await message.innerText(), /^Keine Treffer: gibtsnicht/));
        assert.equal(await message.locator('.no-results-btn').count(), 2);
        await message.locator('button', { hasText: 'Suchfilter löschen' }).click();
        await until(async () => assert.equal(await message.locator('.no-results-btn').count(), 1));
        assert.doesNotMatch(page.url(), /laser|germany/);
        await message.locator('button', { hasText: 'Suchbegriff löschen' }).click();
        await until(async () => assert.equal(await count(page), spaces().length));
        assert.equal(await message.count(), 0);
        await type('gibtsnicht');
        await message.locator('.no-results-add').click();   // dritter Weg: fehlenden Space eintragen
        await page.locator('.addspace-form').waitFor();
      }),
    ]),

    flow('/zoom: Chip in der Suchleiste, Suche bleibt unberührt, Chip-× schaltet aus', DESKTOP, async page => {
      const all = await count(page);
      await page.click('#search-bar');
      await page.keyboard.type('/zoom');
      await until(async () => assert.ok(await page.evaluate(() => window.app.zoomManager.zoomIndicatorActive)));
      assert.equal(await page.locator('#search-bar').inputValue(), '');
      assert.equal(await count(page), all);
      await page.evaluate(() => window.app.zoomManager.deactivateZoomIndicator());
      await until(async () => assert.equal(await page.locator('.search-pill, .tool-pill').filter({ hasText: 'zoom' }).count(), 0));
    }),

    flow('Mausrad zoomt stufenlos um den Punkt unter der Maus; die Kreise gruppieren schon unterwegs neu', DESKTOP, async page => {
      const state = () => page.evaluate(() => ({ zoom: window.app.map.getZoom(), wheel: window.app.map.scrollWheelZoom.enabled(), at: window.app.map.containerPointToLatLng([300, 500]) }));
      await page.waitForTimeout(1500);   // Start-Zoom abwarten
      await until(async () => assert.equal((await state()).wheel, false));   // Leaflets Stufen sind abgelöst
      const before = await state();
      await page.mouse.move(300, 500);
      await page.mouse.wheel(0, -60);
      await until(async () => assert.ok(Math.abs((await state()).zoom - before.zoom - 0.5) < 0.001));
      const after = await state();
      assert.ok(Math.abs(after.at.lat - before.at.lat) < 0.02 && Math.abs(after.at.lng - before.at.lng) < 0.02, 'Punkt unter der Maus bleibt');
      assert.ok(await page.evaluate(() => window.app.zoomManager._userMoved), 'zählt als eigene Bewegung');
      // Kreise gruppieren schon unterwegs neu, nicht erst am Ende der Bewegung
      await page.evaluate(() => {
        window.__seen = [];
        window.app.map.on('zoom', () => window.__seen.push([window.app.map.getZoom(), window.app.clusterGroup._zoom]));
        window.app.map.once('zoomend', () => { window.__ended = window.__seen.length; });
      });
      await page.mouse.wheel(0, -240);
      await until(async () => assert.ok(await page.evaluate(() => window.__ended)));
      const early = await page.evaluate(start => window.__seen.slice(0, window.__ended).filter(([, level]) => level > Math.round(start)).length, after.zoom);
      assert.ok(early > 1, `neu gruppiert vor dem Ende: ${early} Bilder`);
    }),

    flow('Phone: Tippen auf einen Eintrag öffnet sein Popup, Liste, Suchfeld und Adresse bleiben', PHONE, async page => {
      const n = await count(page), hash = await page.evaluate(() => location.hash);
      const item = page.locator(ITEM).nth(2);
      await item.tap();
      await page.waitForFunction(() => document.querySelectorAll('.leaflet-popup').length === 1);   // das vorige Popup blendet noch 200 ms aus
      assert.deepEqual([await count(page), await page.locator('#search-bar').inputValue(), await page.evaluate(() => location.hash)], [n, '', hash]);
      assert.equal(await page.locator(`${ITEM}.active`).count(), 1);
    }),

    flow('Phone: Werkstätten im Filter-Pane, Chip erscheint und löscht einzeln', PHONE, async page => {
      const all = await count(page);
      await page.tap('#filter-toggle-btn');
      const opts = page.locator('.mf-overlay .mf-section[data-key="workshops"] .mf-opt-item');
      await opts.first().waitFor({ state: 'attached' });
      await opts.nth(0).evaluate(e => e.scrollIntoView({ inline: 'center', block: 'nearest' }));
      await page.waitForTimeout(400);
      await opts.nth(0).click();
      await opts.nth(1).click();
      const chips = page.locator('#mobile-active-filters .mf-chip[data-key="workshops"]');
      await until(async () => assert.equal(await chips.count(), 2));
      await until(async () => assert.ok(await count(page) < all));
      await chips.first().locator('.mf-chip-remove').evaluate(e => e.click());
      await until(async () => assert.equal(await chips.count(), 1));
    }),

    flow('Phone: Filter-Pane schließt 4 s nach der Auswahl von selbst, mit Cursor im Suchfeld bleibt es offen', PHONE, async page => {
      const pane = page.locator('.mf-overlay'), tip = page.locator('.mf-closing-tip');
      await page.tap('#filter-toggle-btn');
      await page.tap('#search-bar');
      await page.waitForTimeout(8500);
      assert.deepEqual([await pane.count(), await tip.count()], [1, 0]);
      await page.locator('#search-bar').blur();
      await page.locator('.mf-overlay .mf-section[data-key="workshops"] .mf-opt-item').first().click();
      const start = Date.now();
      await tip.waitFor();
      assert.ok(Date.now() - start > 3500, 'nicht zu früh');
      await until(async () => assert.equal(await pane.count(), 0));
    }),
  ]);
});

test('Trefferliste: beim Rad rollt das Skript selbst, Schweif und Eintrag bleiben zusammen', async () => {
  const page = await openPage(browser, site.url, DESKTOP);
  await ready(page);
  const list = page.locator('#suggestions-dropdown');
  await list.hover();
  await list.evaluate(el => el.addEventListener('wheel', e => { window.wheelHeld = e.defaultPrevented; }, { passive: true }));
  const before = await list.evaluate(el => el.scrollTop);
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(from => document.querySelector('#suggestions-dropdown').scrollTop === from + 300, before);
  assert.equal(await page.evaluate(() => window.wheelHeld), true, 'der Browser darf nicht selbst rollen');
  assert.deepEqual(page.problems, []);
  await page.context().close();
});

test('Trefferliste: Pfeil hoch am Anfang fährt gerafft ans Ende, unter einem Symbolbild', async () => {
  const page = await openPage(browser, site.url, DESKTOP);
  await ready(page);
  const loaded = page.waitForResponse(/list-rewind/);   // erst bei der ersten Pfeiltaste geladen
  await page.keyboard.press('ArrowDown');
  await loaded;
  await page.waitForTimeout(100);   // Datei da → noch auswerten lassen
  await page.keyboard.press('ArrowUp');
  await page.locator('.rush-veil').waitFor({ state: 'attached' });
  await page.locator('.rush-veil').waitFor({ state: 'detached' });
  const end = await page.evaluate(() => {
    const list = document.querySelector('#suggestions-dropdown'), items = [...list.querySelectorAll('.listing-item[data-location-id]')], last = items.at(-1);
    const a = last.getBoundingClientRect(), r = list.getBoundingClientRect();
    return { active: last.classList.contains('active'), visible: a.top >= r.top && a.bottom <= r.bottom + 1 };
  });
  assert.deepEqual(end, { active: true, visible: true });
  assert.deepEqual(page.problems, []);
  await page.context().close();
});
