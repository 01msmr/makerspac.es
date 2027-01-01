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
