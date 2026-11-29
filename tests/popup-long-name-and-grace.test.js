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

import { workshopTooltipShift } from '../layout-mode.js';

test('Workshop-Tooltip: seitliche Verschiebung nur so weit wie nötig, nie über den Rand; bei Platzmangel kleinste verdeckte Fläche', () => {
  const logo = { left: 15, top: 55, right: 190, bottom: 95 };
  const gear = { left: 320, top: 30, right: 360, bottom: 70 };
  // berührt nichts → 0
  assert.equal(workshopTooltipShift({ left: 200, right: 330, top: 120, bottom: 200 }, [logo], 400), 0);
  assert.equal(workshopTooltipShift({ left: 150, right: 280, top: 0, bottom: 40 }, [logo], 400), 0);      // über dem Logo (vertikal frei)
  // Logo links berührt → minimal nach rechts: rechter Logo-Rand + gap − linke Tooltip-Kante
  assert.equal(workshopTooltipShift({ left: 143, right: 270, top: 20, bottom: 120 }, [logo], 400), 190 + 8 - 143);
  // rechtes Hindernis (Zahnrad) → nach links
  assert.equal(workshopTooltipShift({ left: 300, right: 380, top: 10, bottom: 110 }, [gear], 400), -(380 - 320 + 8));
  // Lücke zwischen Logo (rechts 190) und Zahnrad (links 320) = 130 px, Tooltip 127 px breit: passt nur mit gap < 8 → schrumpfender Abstand (hier 4 → 3 px Luft links)
  const dx = workshopTooltipShift({ left: 130, right: 257, top: 0, bottom: 124 }, [logo, gear], 390);
  assert.ok(dx > 0 && 130 + dx >= 190 && 257 + dx <= 320, `dx ${dx}`);
  // Passt gar nicht (Lücke 100 px < 127 px): die Variante mit der kleinsten verdeckten Fläche, nie ein Wert, der aus dem Viewport führt
  const tight = workshopTooltipShift({ left: 130, right: 257, top: 0, bottom: 124 }, [logo, { ...gear, left: 290 }], 390);
  assert.ok(130 + tight >= 0 && 257 + tight <= 390);
  // Verschiebung bringt kaum etwas (1 px weniger verdeckt) → mittig lassen
  assert.equal(workshopTooltipShift({ left: 147, right: 268, top: -129, bottom: 133 }, [{ left: 16, top: 60, right: 198, bottom: 96 }, { left: 269, top: 32, right: 359, bottom: 76 }], 390), 0);
  // Ergebnis passt immer in den Viewport
  const clamp = workshopTooltipShift({ left: 143, right: 270, top: 20, bottom: 120 }, [logo], 300);
  assert.ok(143 + clamp + 127 <= 300);
});

test('Workshop-Tooltip: marker-manager richtet ihn bei Hover/Tippen aus, CSS verschiebt per translate: var(--tip-dx)', () => {
  assert.match(read('marker-manager.js'), /addEventListener\('pointerover', placeWorkshopTooltip, true\)/);
  assert.match(read('marker-manager.js'), /addEventListener\('pointerdown', placeWorkshopTooltip, true\)/);
  assert.match(read('main-components.css'), /\.popup-workshops::after \{[^}]*translate: var\(--tip-dx, 0px\) 0;/s);
});
