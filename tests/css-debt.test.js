// tests/css-debt.test.js — Ratsche gegen wachsende CSS-Schulden: `!important` und Hex-Farben je Datei dürfen NICHT mehr werden.
// Sinkt ein Wert, den Eintrag hier senken (Ratsche nach unten). Neue Farben → CSS-Variable (main-layout.css :root / colours.js), neue Regeln → Spezifität
// statt !important. Stand 2026-12-23: übrig sind nur !important gegen Inline-Stile aus JS und Hilfsklassen (.is-hidden).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const BASELINE = {
  'css/embed.css': { important: 1, hex: 4 },
  'css/listing-core.css': { important: 0, hex: 2 },
  'css/main-components.css': { important: 3, hex: 6 },
  'css/main-layout.css': { important: 1, hex: 2 },
  'css/main-responsive.css': { important: 0, hex: 13 },
  'css/nearby.css': { important: 4, hex: 5 },
  'css/overlay.css': { important: 0, hex: 0 },
  'css/search.css': { important: 0, hex: 16 },
  'css/settings.css': { important: 0, hex: 7 },
  'css/styles-autocomplete.css': { important: 0, hex: 21 },
};
// Variablen-Definitionen (`--x: #hex`) sind die Single Source und zählen nicht als Schuld
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[\w-]+\s*:[^;{}]*;?/g, '');
const files = readdirSync(new URL('../css/', import.meta.url)).map(f => `css/${f}`).filter(f => f.endsWith('.css') && f !== 'css/tokens.css').sort();

test('1: jede App-CSS-Datei steht in der Ratsche (neue Datei → Eintrag ergänzen)', () => {
  assert.deepEqual(files, Object.keys(BASELINE).sort());
});

test('2: !important und Hex-Farben je Datei überschreiten den Stand nicht', () => {
  for (const f of files) {
    const css = strip(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
    const important = (css.match(/!important/g) || []).length, hex = (css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length;
    assert.ok(important <= BASELINE[f].important, `${f}: !important ${important} > ${BASELINE[f].important}`);
    assert.ok(hex <= BASELINE[f].hex, `${f}: Hex-Farben ${hex} > ${BASELINE[f].hex} — CSS-Variable verwenden`);
  }
});
