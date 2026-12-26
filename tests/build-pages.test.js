// tests/build-pages.test.js — erzeugte Seiten (tools/build-pages.js, ADR-017): jede Adresse stimmt, nichts Unfertiges, alles für Suchmaschinen Nötige da
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SITE, buildPages } from '../tools/build-pages.js';
import { TEXTS } from '../tools/pages/texts.js';
import { applyEnrichment, isActive } from '../js/data/enrichment-merge.js';
import { FILTER_CATEGORIES, FILTER_LINKS } from '../js/search/filter-config.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const enrichment = JSON.parse(read('loc-enrichment.json'));
const spaces = JSON.parse(read('locations.json')).filter(isActive).map(s => applyEnrichment(s, enrichment[String(s.ID)]));
const files = buildPages(spaces, { now: new Date('2026-12-02T12:00:00Z') });
const pages = [...files].filter(([f]) => f.endsWith('.html'));
const one = (html, re) => { const all = [...html.matchAll(re)]; assert.equal(all.length, 1, `${re} genau einmal`); return all[0][1]; };

test('je Space eine Seite pro Sprache; Titel unterscheiden sich', () => {
  for (const s of spaces) assert.equal(pages.filter(([f]) => new RegExp(`/${s.ID}-[^/]*/index\\.html$`).test(f)).length, Object.keys(TEXTS).length, s.name);
  const titles = pages.map(([, html]) => `${one(html, /<html lang="(..)"/g)} ${one(html, /<title>(.*?)<\/title>/g)}`);
  const twice = titles.filter((t, i) => titles.indexOf(t) !== i);
  assert.ok(twice.length < 5, twice.join('\n'));   // gleichnamige Spaces in einer Stadt dürfen vorkommen, ohne das Veröffentlichen zu blockieren
});

test('jede Seite: eine Überschrift, Beschreibung, eigene Hauptadresse, beide Sprachen, gültige strukturierte Daten, nichts Unfertiges', () => {
  for (const [f, html] of pages) {
    const url = `${SITE}/${f.replace(/index\.html$/, '')}`;
    one(html, /<h1>([\s\S]*?)<\/h1>/g);
    assert.ok(one(html, /<meta name="description" content="([^"]*)"/g).length > 30, f);
    assert.equal(one(html, /<link rel="canonical" href="([^"]*)"/g), url);
    assert.deepEqual([...html.matchAll(/hreflang="([\w-]+)" href="https/g)].map(m => m[1]).sort(), [...Object.keys(TEXTS), 'x-default'].sort());
    assert.ok(JSON.parse(one(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g))['@graph'].length);
    assert.doesNotMatch(html.replace(/<script>[\s\S]*?<\/script>/g, ''), /undefined|\bnull\b|NaN|\[object/, f);
  }
});

test('jeder interne Verweis führt auf eine Seite, die es gibt; jeder Karten-Verweis auf eine gültige Kartenadresse', () => {
  const ids = new Set(spaces.map(s => String(s.ID)));
  for (const [f, html] of pages) {
    for (const [, href] of html.replace(/<pre[\s\S]*?<\/pre>/g, '').matchAll(/href="(\/[^"]*)"/g)) {
      if (/^\/(icons\/.*)?$/.test(href) || href === '/#/') continue;
      const map = href.match(/^\/#\/(.+)$/)?.[1];
      if (map) assert.ok(ids.has(map) || FILTER_LINKS.has(map) || files.has(`de/${map}/index.html`) || f.includes(map), `${f}: ${href}`);
      else assert.ok(files.has(`${href.slice(1)}index.html`), `${f}: ${href}`);
    }
  }
});

test('Sitemap: genau die Startseite und alle erzeugten Seiten, keine #-Adressen; robots.txt nennt sie', () => {
  const urls = [...files.get('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual([...urls].sort(), [`${SITE}/`, ...pages.map(([f]) => `${SITE}/${f.replace(/index\.html$/, '')}`)].sort());
  for (const l of Object.keys(TEXTS)) assert.equal(TEXTS[l].base, `/${l}/`);   // jede Sprache gleich; 404.html und sw.js kennen dieselben
  for (const f of ['404.html', 'sw.js']) assert.ok(read(f).includes(`(${Object.keys(TEXTS).join('|')})`), `${f}: Sprachen nachziehen`);
  assert.match(read('robots.txt'), new RegExp(`^Sitemap: ${SITE}/sitemap\\.xml$`, 'm'));
});

test('von der Übersicht aus sind alle Seiten über Verweise erreichbar', () => {
  for (const { base } of Object.values(TEXTS)) {
    const seen = new Set([base]);
    for (const page of seen) for (const [, href] of files.get(`${page.slice(1)}index.html`).matchAll(/href="(\/[^"#]*)"/g)) if (href.startsWith(base)) seen.add(href);
    assert.equal(seen.size, pages.length / Object.keys(TEXTS).length);
  }
  for (const { base } of Object.values(TEXTS)) assert.ok(read('index.html').includes(`href="${base}"`), 'Startseite verweist auf die Übersicht');
});

test('Namen aus den Daten können kein HTML oder Skript einschleusen', () => {
  const evil = { ...spaces[0], ID: 9999, name: '</script><img src=x onerror=alert(1)>"\'', events: 'https://example.org/"><b>' };
  for (const [, html] of buildPages([evil, spaces[1]])) assert.doesNotMatch(html, /<img|"><b>|<\/script><img/);
});

test('alle Sprachen haben dieselben Texte; jeder Stil ist benannt; ein neues Land blockiert nichts', () => {
  const [first, ...others] = Object.values(TEXTS);
  for (const t of others) assert.deepEqual(Object.keys(t), Object.keys(first));
  for (const t of Object.values(TEXTS)) for (const style of [...FILTER_CATEGORIES.style.options, 'for students & youth']) assert.ok(t.style[style], `Stil „${style}“ fehlt in tools/pages/texts.js`);
  const moved = spaces.slice(0, 2).map(s => ({ ...s, loc: { ...s.loc, country: 'Portugal' } }));
  assert.match(buildPages(moved).get('de/portugal/index.html'), /<h1>Makerspaces in Portugal<\/h1>/);
});

test('offenes Treffen als Termin: mit Beschreibung und Bild, aber ohne erfundenes Ende, Preis oder Mitwirkende', () => {
  const events = pages.flatMap(([, html]) => JSON.parse(one(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g))['@graph'].filter(x => x['@type'] === 'Event'));
  assert.ok(events.length > 50);
  for (const e of events) {
    assert.ok(e.startDate && e.location && e.description.length > 30 && e.image.startsWith(SITE), e.name);
    assert.deepEqual(['endDate', 'offers', 'performer'].filter(k => k in e), [], e.name);
  }
});
