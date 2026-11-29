import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('Popup: langer Name wird mit Ellipse gekürzt, Stift/Lesezeichen bleiben sichtbar', () => {
  const css = (read('main-components.css') + read('settings.css') + read('overlay.css'));
  assert.match(css, /a#titleurl h3 \{[^}]*overflow: hidden;[^}]*text-overflow: ellipsis;/s);
  assert.match(css, /\.popup-title-row > a#titleurl \{[^}]*min-width: 0;[^}]*max-width: 360px/s);
  assert.match(read('popup-builder.js'), /id="titleurl"[^>]*title="\$\{AppConfig\.escapeHtml/);
});

test('Dropdown → Pin: Popup bleibt 1,5 s offen (eigene Karenz für Listeneinträge)', () => {
  assert.match(read('config.js'), /popupGraceFromListMs:\s*1500/);
  assert.match(read('listing-core.js'), /graceMs:\s*AppConfig\.settings\.popupGraceFromListMs/);
});

test('Mobile Filter-Chip zeigt das Länderkürzel', () => {
  assert.match(read('mobile-filter.js'), /countryCode \? countryCode\.toUpperCase\(\)/);
});

test('Popup: Workshop-Icon-Zeile ganz oben trägt nicht zur Breite bei, endet mit „…“ (fett) und kürzt nie mehr als die Hälfte (--ws-min); der Tooltip wird NICHT abgeschnitten', () => {
  const css = read('main-components.css');
  const outer = css.match(/\.popup-workshops \{([^}]*)\}/s)[1];
  const row = css.match(/\.popup-workshops-row \{([^}]*)\}/s)[1];
  // Äußeres Element trägt den Tooltip (microtip ::after ragt heraus): KEIN overflow — sonst öffnete die Workshop-Liste (iOS Tap) nicht mehr
  assert.doesNotMatch(outer.replace(/\/\*[\s\S]*?\*\//g, ''), /overflow/);   // (Kommentare ausgenommen)
  assert.match(outer, /width: 0;/);                                         // trägt nicht zur Popup-Breite bei
  assert.match(outer, /min-width: max\(100%, calc\(var\(--ws-min, 0\) \* /);   // aber mindestens die Hälfte der Icons
  // Innere Zeile kürzt
  assert.match(row, /overflow: hidden;/);
  assert.match(row, /text-overflow: ellipsis;/);
  assert.match(row, /white-space: nowrap;/);
  assert.match(row, /font-weight: bold;/);                                  // das „…“ fett
  const pb = read('popup-builder.js');
  assert.match(pb, /class="popup-workshops" style="--ws-min:\$\{Math\.ceil\(kw\.length \/ 2\)\}"/);   // aufgerundet n/2
  assert.match(pb, /role="tooltip"[^>]*><span class="popup-workshops-row">/);                         // Tooltip außen, Icons innen
});
