import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('Popup: langer Name wird mit Ellipse gekürzt, Stift/Lesezeichen bleiben sichtbar', () => {
  const css = (read('css/main-components.css') + read('css/settings.css') + read('css/overlay.css'));
  assert.match(css, /a#titleurl h3 \{[^}]*overflow: hidden;[^}]*text-overflow: ellipsis;/s);
  assert.match(css, /\.popup-title-row > a#titleurl \{[^}]*min-width: 0;[^}]*max-width: 360px/s);
  assert.match(read('js/map/popup-builder.js'), /id="titleurl"[^>]*title="\$\{AppConfig\.escapeHtml/);
});

test('Dropdown → Pin: Popup bleibt 1,5 s offen (eigene Karenz für Listeneinträge)', () => {
  assert.match(read('js/shared/config.js'), /popupGraceFromListMs:\s*1500/);
  assert.match(read('js/search/listing-core.js'), /graceMs:\s*AppConfig\.settings\.popupGraceFromListMs/);
});

test('Mobile Filter-Chip zeigt das Länderkürzel', () => {
  assert.match(read('js/search/mobile-filter.js'), /countryCode \? countryCode\.toUpperCase\(\)/);
});

test('Popup: Workshop-Icon-Zeile ganz oben trägt nicht zur Breite bei, endet mit „…“ (fett) und kürzt nie mehr als die Hälfte (--ws-min); der Tooltip wird NICHT abgeschnitten', () => {
  const css = read('css/main-components.css');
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
  const pb = read('js/map/popup-builder.js');
  assert.match(pb, /class="popup-workshops" style="--ws-min:\$\{Math\.ceil\(kw\.length \/ 2\)\};--ws-cols:\$\{wsCols\};--ws-colw:\$\{wsColW\}px;--ws-tab:\$\{wsTab\}" aria-label="\$\{AppConfig\.getWorkshopsTooltip\(kw, wsCols\)\}"/);   // aufgerundet n/2; Spalten
  assert.match(pb, /const WORKSHOP_TIP_TWO_COLS_FROM = 8;/);
  assert.match(pb, /role="tooltip"[^>]*><span class="popup-workshops-row">/);                         // Tooltip außen, Icons innen
});

import { workshopTooltipShift, workshopArrowShift } from '../js/shared/layout-mode.js';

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
  assert.match(read('js/map/marker-manager.js'), /addEventListener\('pointerover', placeWorkshopTooltip, true\)/);
  assert.match(read('js/map/marker-manager.js'), /addEventListener\('pointerdown', placeWorkshopTooltip, true\)/);
  assert.match(read('css/main-components.css'), /\.popup-workshops::after \{[^}]*translate: var\(--tip-dx, 0px\) 0;/s);
});

test('Workshop-Tooltip-Pfeil: bleibt am Tooltip angebunden und zeigt auf die gerade Popup-Oberkante (zwischen den Rundungen)', () => {
  const base = { popupLeft: 20, popupRight: 368, popupRadius: 20, bubbleRadius: 6, arrowW: 18 };
  // nicht verschoben: Pfeil bleibt mittig über der Zeile
  assert.equal(workshopArrowShift({ ...base, cx: 207, bubbleLeft: 147, bubbleRight: 268 }), 0);
  // Tooltip nach rechts verschoben (Mitte 207 liegt links vom Tooltip): Pfeil wandert an dessen linkes Ende (links + Rundung + halbe Pfeilbreite)
  assert.equal(workshopArrowShift({ ...base, cx: 207, bubbleLeft: 198, bubbleRight: 319 }), 198 + 6 + 9 - 207);
  // Tooltip nach links verschoben: Pfeil an dessen rechtes Ende
  assert.equal(workshopArrowShift({ ...base, cx: 207, bubbleLeft: 60, bubbleRight: 181 }), 181 - 6 - 9 - 207);
  // Pfeil nie in der Rundung des Popups: Zeilenmitte nahe der linken Popup-Kante → mindestens Popup-links + Radius + halbe Pfeilbreite
  const x = 30 + workshopArrowShift({ ...base, cx: 30, bubbleLeft: 10, bubbleRight: 131 });
  assert.ok(x >= 20 + 20 + 9, `Pfeilmitte ${x}`);
  // … und nie rechts davon
  const y = 360 + workshopArrowShift({ ...base, cx: 360, bubbleLeft: 250, bubbleRight: 371 });
  assert.ok(y <= 368 - 20 - 9, `Pfeilmitte ${y}`);
  // Kein gemeinsamer Bereich (Tooltip weit außerhalb des geraden Popup-Rands): Anbindung an den Tooltip hat Vorrang
  const z = 100 + workshopArrowShift({ ...base, cx: 100, bubbleLeft: 300, bubbleRight: 421 });
  assert.ok(z >= 300 + 6 + 9 && z <= 421 - 6 - 9, `Pfeilmitte ${z}`);
});

test('Workshop-Tooltip-Pfeil: CSS verschiebt ::before per translate: var(--tip-arrow-dx), marker-manager setzt den Wert', () => {
  assert.match(read('css/main-components.css'), /\.popup-workshops::before \{[^}]*translate: var\(--tip-arrow-dx, 0px\) 0;/s);
  assert.match(read('js/map/marker-manager.js'), /--tip-arrow-dx/);
});

test('Workshop-Tooltip: ab 8 Einträgen zweispaltig auf Desktop und iPad (auch Hochformat mit Safari-Seitenleiste), Phone einspaltig; per Tabulator statt Multicol (WebKit)', () => {
  const pb = read('js/map/popup-builder.js');
  assert.match(pb, /const wsCols = kw\.length >= WORKSHOP_TIP_TWO_COLS_FROM && isRoomyDevice\(\) \? 2 : 1;/);
  assert.match(pb, /const wsTab = wsCols === 2 \? tooltipTabSize\(wsColW\) : 8;/);
  const tip = read('css/main-components.css').match(/\.leaflet-container \.popup-workshops::after \{([^}]*)\}/s)[1];
  assert.match(tip, /white-space: pre !important;/);
  assert.match(tip, /tab-size: var\(--ws-tab, 8\);/);
  assert.doesNotMatch(tip, /column-count|column-fill|columns:/);      // kein Multicol: Safari setzte es auf dem ::after nicht um
  assert.match(tip, /width: calc\(var\(--ws-cols, 1\) \* var\(--ws-colw, 105px\) \+ \(var\(--ws-cols, 1\) - 1\) \* 24px\) !important;/);
});

test('getWorkshopsTooltip: Überschrift + Leerzeile (die Linie zeichnet das CSS); zweispaltig: Zeilen „links ⇥ rechts“, Werkstätten nur unterhalb der Linie', async () => {
  globalThis.window = Object.assign(globalThis.window || {}, { i18n: { t: (k) => (k === 'filter.workshops' ? 'Werkstätten' : k.replace('workshops.', '')) } });
  const { getWorkshopsTooltip, tooltipTabSize } = await import('../js/data/workshop-types.js');
  const ws = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  assert.equal(getWorkshopsTooltip(ws), ['7\u00A0Werkstätten', '', ...ws].join('&#10;'));
  // zweispaltig: links ⌈n/2⌉ = 4 Namen, rechts 3; jede Zeile „links ⇥ rechts“ (Tabulator als &#9;)
  assert.deepEqual(getWorkshopsTooltip(ws, 2).split('&#10;'), ['7\u00A0Werkstätten', '', 'a&#9;e', 'b&#9;f', 'c&#9;g', 'd']);
  const even = getWorkshopsTooltip(['a', 'b', 'c', 'd'], 2).split('&#10;');
  assert.deepEqual(even, ['4\u00A0Werkstätten', '', 'a&#9;c', 'b&#9;d']);
  assert.doesNotMatch(getWorkshopsTooltip(ws, 2), /–/);                          // keine Strich-Zeichen: die Linie kommt aus dem CSS
  assert.equal(tooltipTabSize(80), 40);                                          // ohne Canvas (Node): Rückfall
});

test('Workshop-Tooltip: Unterstreichung als EINE gestrichelte CSS-Linie — gleiche Technik für Popup (breit) und Listeneintrag (schmal)', () => {
  const css = read('css/main-components.css');
  const rule = css.match(/\.popup-workshops\[aria-label\]::after,\s*\.listing-workshops\[aria-label\]::after \{([^}]*)\}/s)[1];
  assert.match(rule, /background-image: repeating-linear-gradient\(to right, var\(--microtip-border-color\) 0 7px, transparent 7px 9px\);/);
  assert.match(rule, /background-size: calc\(100% - 16px\) 2px;/);
  assert.match(rule, /background-position: 8px 25px;/);
  // die Popup-Regel selbst enthält keine eigene Linie mehr
  const tip = css.match(/\.leaflet-container \.popup-workshops::after \{([^}]*)\}/s)[1];
  assert.doesNotMatch(tip, /background-image/);
  // Listen-Tooltip nutzt dieselbe Textfunktion (Überschrift, Leerzeile, Namen)
  assert.match(read('js/search/listing-core.js'), /aria-label="\$\{AppConfig\.getWorkshopsTooltip\(known\)\}"/);
});

test('isRoomyDevice: kürzeste Bildschirmkante ≥ 768 px oder Viewport ≥ 768 px (iPad Hochformat mit Safari-Seitenleiste: Viewport 756, Gerät 820 → ja; iPhone → nein)', async () => {
  const { isRoomyDevice } = await import('../js/shared/layout-mode.js');
  const set = (screen, innerWidth) => { globalThis.window = { screen, innerWidth }; };
  set({ width: 820, height: 1180 }, 756); assert.equal(isRoomyDevice(), true);     // iPad Air 11″ Hochformat, Seitenleiste offen
  set({ width: 1180, height: 820 }, 1116); assert.equal(isRoomyDevice(), true);    // iPad quer
  set({ width: 390, height: 844 }, 390); assert.equal(isRoomyDevice(), false);     // iPhone
  set({ width: 430, height: 932 }, 430); assert.equal(isRoomyDevice(), false);     // iPhone Max
  set({ width: 1920, height: 1080 }, 600); assert.equal(isRoomyDevice(), true);    // Desktop, schmales Fenster
  set(undefined, 500); assert.equal(isRoomyDevice(), true);                         // ohne screen-Angabe: nicht blockieren
});

test('Werkstatt-Namen kurz in allen 7 Sprachen („Fahrrad“, „Holz“ …) — überall (Tooltip, Filter, Formular); Spaltenbreite nach der längsten Beschriftung', async () => {
  const lang = JSON.parse(read('lang.json'));
  assert.equal(lang.workshopsShort, undefined, 'keine getrennten Kurzfassungen mehr');
  const want = { bike: ['Fahrrad', 'bike', 'vélo', 'bici', 'fiets', 'cykel', 'велосипед'], wood: ['Holz', 'wood', 'bois', 'legno', 'hout', 'træ', 'дерево'] };
  const L7 = ['de', 'en', 'fr', 'it', 'nl', 'da', 'uk'];
  for (const [key, vals] of Object.entries(want)) L7.forEach((l, i) => assert.equal(lang.workshops[key][l], vals[i], `${key}/${l}`));
  // bike/wood gehören nirgends mehr zu den längsten Beschriftungen einer Sprache (sie bestimmten vorher die Spaltenbreite)
  for (const l of L7) {
    const longest = Math.max(...Object.entries(lang.workshops).filter(([k]) => k !== 'bike' && k !== 'wood').map(([, v]) => v[l].length));
    assert.ok(lang.workshops.bike[l].length <= longest && lang.workshops.wood[l].length <= longest, l);
  }
  globalThis.window = Object.assign(globalThis.window || {}, { i18n: {
    t: (k) => k === 'filter.workshops' ? 'Werkstätten' : k.split('.').reduce((o, p) => o?.[p], lang)?.de,
  } });
  const { getWorkshopsTooltipParts, tooltipColumnWidth } = await import('../js/data/workshop-types.js');
  const parts = getWorkshopsTooltipParts(['bike', 'wood', 'laser']);
  assert.deepEqual(parts.names, ['Fahrrad', 'Holz', 'Laser']);
  assert.equal(parts.heading, '3\u00A0Werkstätten');
  // ohne Canvas (Node): Rückfall 105 px
  assert.equal(tooltipColumnWidth(['Fahrrad'], parts.heading, true), 105);
  assert.match(read('js/map/popup-builder.js'), /tooltipColumnWidth\(names, heading, wsCols === 2\)/);
});
