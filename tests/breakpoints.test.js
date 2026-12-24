// tests/breakpoints.test.js — Layout-Weichen: Touch-Geräte ab 600 px sind „Tablet“ (iPad Hochformat mit offener Safari-Seitenleiste: ~756 px, iPad mini 744 px — unter 768 px!),
// Phone nur bis 599 px; ohne Touch (schmales Desktop-Fenster) bleibt Phone bis 767 px. CSS und layout-mode.js müssen dieselben Schwellen nutzen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PHONE_QUERY, TABLET_QUERY, MOBILE_UI_QUERY } from '../js/shared/layout-mode.js';

const css = readdirSync(new URL('../css/', import.meta.url)).map(f => `css/${f}`).filter(f => f.endsWith('.css'));
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('layout-mode.js: Schwellen 600 / 599 / 767 (ohne Touch)', () => {
  assert.equal(TABLET_QUERY, '(min-width: 600px) and (pointer: coarse)');
  assert.equal(PHONE_QUERY, '(max-width: 599px), (max-width: 767px) and (pointer: fine)');
  assert.equal(MOBILE_UI_QUERY, '(max-width: 1024px), (min-width: 600px) and (pointer: coarse)');
});

test('CSS: keine alten Schwellen mehr (nackte 767/768 px für Phone, 768 px + Touch für Tablet)', () => {
  for (const f of css) {
    const text = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(text, /@media\s*\(max-width:\s*767px\)\s*\{/, `${f}: nacktes (max-width: 767px)`);
    assert.doesNotMatch(text, /@media\s*\(max-width:\s*768px\)\s*\{/, `${f}: nacktes (max-width: 768px)`);
    assert.doesNotMatch(text, /\(min-width:\s*768px\)\s*and\s*\(pointer:\s*coarse\)/, `${f}: Tablet ab 768 px`);
  }
});

test('CSS und JS nutzen dieselbe Phone-/Tablet-Weiche', () => {
  const all = css.map(read).join('\n');
  assert.ok(all.includes('@media (max-width: 599px), (max-width: 767px) and (pointer: fine)'), 'Phone-Block fehlt');
  assert.ok(all.includes('(min-width: 600px) and (pointer: coarse)'), 'Tablet-Block fehlt');
});
