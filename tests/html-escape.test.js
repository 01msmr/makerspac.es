// Eingesendete Texte dürfen in keiner HTML-Vorlage zu Markup werden: eine Stelle (place.js forHtml), alle drei Vorlagen bauen aus ihr.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { forHtml } from '../js/shared/place.js';

test('forHtml escaped alle eingesendeten Texte und lässt das Original unberührt', () => {
  const evil = '"><img src=x onerror=alert(1)>';
  const space = { ID: 1, name: evil, style: evil, events: `https://a.example/${evil}`, link: { url: `https://a.example/${evil}`, text: evil },
    loc: { lat: 1, long: 2, plz: evil, city: evil, country: evil, street: { name: evil, number: evil, ext: evil } } };
  const safe = forHtml(space);
  assert.doesNotMatch(JSON.stringify(safe), /<img|">/);
  assert.deepEqual([safe.loc.lat, safe.ID, space.name], [1, 1, evil]);
  assert.deepEqual(forHtml({ ID: 2, name: 'A & B' }), { ID: 2, name: 'A &amp; B', style: undefined, events: undefined, link: undefined, loc: undefined });
});

test('Popup, Liste und Embed bauen ihr HTML aus forHtml', () => {
  for (const file of ['js/map/popup-builder.js', 'js/search/listing-core.js', 'js/embed.js']) {
    assert.match(fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), /= forHtml\(/, file);
  }
});
