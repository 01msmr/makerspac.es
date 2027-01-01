// tests/list-build.test.js — Wächter: Einträge entstehen aus zerlegtem Markup (ListingCore._content), nie per innerHTML je Aufbau.
// Das halbiert die Bauzeit eines Filterwechsels (gemessen: 48 → 25 ms für 292 Einträge, CPU 4x).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('createItem kopiert zerlegtes Markup', () => {
  const source = readFileSync('js/search/listing-core.js', 'utf8');
  assert.match(source, /item\.append\(this\._content\(location\.ID, html\)\);/);
  assert.doesNotMatch(source, /item\.innerHTML/);
});

// Häppchen je Bild ruckelten sichtbar, während die Pins noch zu Gruppen liefen (5 Hänger statt 1): der Rest kommt in einem Stück, wenn alles steht.
test('der Rest der Liste wartet, bis Karte und Pins stehen', () => {
  const source = readFileSync('js/search/result-list.js', 'utf8');
  assert.match(source, /_isAutoZooming\) afterPaint\(wait\);\s+else setTimeout\([^\n]*this\.complete\(\)[^\n]*PINS_MOVE_MS\)/);
});
