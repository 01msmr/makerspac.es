import { appContext } from '../js/shared/app-context.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('Popup: langer Name wird mit Ellipse gekürzt, Stift/Lesezeichen bleiben sichtbar', () => {
  const css = componentsCss();
  assert.match(css, /a#titleurl h3 \{[^}]*overflow: hidden;[^}]*text-overflow: ellipsis;/s);
  assert.match(css, /\.popup-title-row > a#titleurl \{[^}]*min-width: 0;[^}]*max-width: min\(360px, 100vw - 123px\)/s);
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
  const css = componentsCss();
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
  assert.match(pb, /class="popup-workshops" style="--ws-min:\$\{Math\.ceil\(kw\.length \/ 2\)\};\$\{wsVars\}" aria-label="\$\{AppConfig\.getWorkshopsTooltip\(kw\)\}"/);   // aufgerundet n/2
  assert.match(pb, /role="tooltip"[^>]*><span class="popup-workshops-row">/);                         // Tooltip außen, Icons innen
});

test('Popup: was nicht in die Symbol-Zeile passt, steht als „+x“ dahinter', () => {
  const rights = [16, 40, 64, 88, 112];
  assert.equal(fittingIcons(rights, 112, 34), 5);   // alle passen → kein „+x“
  assert.equal(fittingIcons(rights, 111, 34), 3);   // 64 + 34 ≤ 111 → 3 Symbole und „+2“
  assert.equal(fittingIcons(rights, 98, 34), 3);
  assert.equal(fittingIcons(rights, 20, 34), 1);    // mindestens ein Symbol
  assert.equal(fittingIcons([], 100, 34), 0);
});

import { workshopTooltipShift, workshopTooltipOpensDown, workshopArrowShift, fittingIcons } from '../js/shared/layout-mode.js';
import { componentsCss } from './_css.js';

test('Workshop-Tooltip: seitliche Verschiebung nur so weit wie nötig, nie über den Rand; bei Platzmangel kleinste verdeckte Fläche', () => {
  const logo = { left: 15, top: 55, right: 190, bottom: 95 };
  const gear = { left: 320, top: 30, right: 360, bottom: 70 };
  // berührt nichts → 0
  assert.equal(workshopTooltipShift({ left: 200, right: 330, top: 120, bottom: 200 }, [logo], 400), 0);
  assert.equal(workshopTooltipShift({ left: 150, right: 280, top: 0, bottom: 40 }, [logo], 400), 0);      // über dem Logo (vertikal frei)
  // Logo links berührt → minimal nach rechts: rechter Logo-Rand + gap − linke Tooltip-Kante
  assert.equal(workshopTooltipShift({ left: 143, right: 270, top: 20, bottom: 120 }, [logo], 400), 190 + 8 - 143);
  // ragt links/rechts aus dem Bildschirm → bis auf 8 px herein
  assert.equal(workshopTooltipShift({ left: -20, right: 90, top: 200, bottom: 300 }, [logo], 400), 28);
  assert.equal(workshopTooltipShift({ left: 300, right: 410, top: 200, bottom: 300 }, [logo], 400), -18);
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

test('Workshop-Tooltip: klappt nur bei Platzmangel nach unten auf', () => {
  const area = { top: 59, bottom: 600 };
  const down = (top, covered, bottom) => workshopTooltipOpensDown({ top, covered }, { bottom }, area);
  assert.equal(down(80, false, 300), false);    // oben frei → oben
  assert.equal(down(40, false, 300), true);     // ragt in die Statusleiste
  assert.equal(down(80, true, 300), true);      // Logo/Zahnrad verdecken ihn auch verschoben
  assert.equal(down(80, true, 610), false);     // … unten passt er aber nicht ganz → oben
  assert.equal(down(40, false, 610), true);     // beides knapp: dort, wo weniger fehlt (19 px oben, 10 px unten)
  assert.equal(down(50, false, 640), false);
});

test('Workshop-Tooltip: marker-manager richtet ihn bei Hover/Tippen aus, CSS verschiebt per translate: var(--tip-dx)', () => {
  assert.match(read('js/map/marker-manager.js'), /addEventListener\('pointerover', placeWorkshopTooltip, true\)/);
  assert.match(read('js/map/marker-manager.js'), /addEventListener\('pointerdown', placeWorkshopTooltip, true\)/);
  assert.match(componentsCss(), /\.popup-workshops::after,\s*\.listing-workshops\[aria-label\]::after \{[^}]*translate: var\(--tip-dx, 0px\) 0;/s);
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

test('Workshop-Tooltip-Pfeil: rückt zur Seite, wenn er direkt an der nach oben zeigenden Popup-Spitze läge', () => {
  const at = (cx, tipX) => cx + workshopArrowShift({ cx, bubbleLeft: 150, bubbleRight: 260, popupLeft: 20, popupRight: 368, popupRadius: 20, tipX, tipGap: 28 });
  assert.equal(at(205, null), 205);   // Popup über dem Pin: keine Spitze oben
  assert.equal(at(205, 300), 205);    // weit genug weg
  assert.equal(at(205, 200), 228);    // Spitze knapp links → nach rechts
  assert.equal(at(205, 210), 182);    // Spitze knapp rechts → nach links
  assert.equal(at(205, 240), 205);    // Abstand 35 px reicht
  // beide Seiten möglich: die innerhalb der Symbole zählt, auch wenn sie weiter weg ist
  assert.equal(205 + workshopArrowShift({ cx: 205, bubbleLeft: 150, bubbleRight: 260, popupLeft: 20, popupRight: 368, popupRadius: 20, tipX: 200, tipGap: 28, iconsLeft: 160, iconsRight: 220 }), 172);
  assert.equal(at(170, 175), 203);    // links am Rand der Liste kein Platz → andere Seite
});

test('Workshop-Tooltip-Pfeil: CSS verschiebt ::before per translate: var(--tip-arrow-dx), marker-manager setzt den Wert', () => {
  assert.match(componentsCss(), /\.popup-workshops::before \{[^}]*translate: var\(--tip-arrow-dx, 0px\) 0;/s);
  assert.match(read('js/map/marker-manager.js'), /--tip-arrow-dx/);
});

test('Workshop-Tooltip: ab 8 Einträgen zweispaltig, überall gleich (Popup und Liste, alle Geräte); per Tabulator statt Multicol (WebKit)', async () => {
  const { workshopsTooltipVars, getWorkshopsTooltip } = await import('../js/data/workshop-types.js');
  const n = k => Array.from({ length: k }, (_, i) => `w${i}`);
  // 10 px je Zeichen: einspaltig zählt die Überschrift; zweispaltig jede Spalte für sich, rechts beginnt nach Spalte 1 + Lücke
  const measure = text => text.length * 10;
  assert.deepEqual(workshopsTooltipVars(['lang'], measure), { '--ws-width': `${'1 Werkstätten'.length * 10 + 6}px` });
  assert.deepEqual(workshopsTooltipVars(['laaaang', ...n(7)], measure), { '--ws-width': '126px', '--ws-tab': '10' });
  assert.deepEqual([7, 8].map(k => getWorkshopsTooltip(n(k)).includes('&#9;')), [false, true]);
  for (const f of ['js/map/popup-builder.js', 'js/search/listing-core.js']) assert.match(read(f), /workshopsTooltipVars\(/, f);
  const tip = componentsCss().match(/\.leaflet-container \.popup-workshops::after,\s*\.listing-workshops\[aria-label\]::after \{([^}]*)\}/s)[1];
  assert.match(tip, /white-space: pre !important;/);
  assert.match(tip, /tab-size: var\(--ws-tab, 40\);/);
  assert.doesNotMatch(tip, /column-count|column-fill|columns:/);      // kein Multicol: Safari setzte es auf dem ::after nicht um
  assert.match(tip, /width: var\(--ws-width, 230px\) !important;/);
});

test('getWorkshopsTooltip: Überschrift + Leerzeile (die Linie zeichnet das CSS); zweispaltig: Zeilen „links ⇥ rechts“, Werkstätten nur unterhalb der Linie', async () => {
  appContext.i18n = { t: (k) => (k === 'filter.workshops' ? 'Werkstätten' : k.replace('workshops.', '')) };
  const { getWorkshopsTooltip } = await import('../js/data/workshop-types.js');
  const ws = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  assert.equal(getWorkshopsTooltip(ws), ['7\u00A0Werkstätten', '', ...ws].join('&#10;'));
  // zweispaltig: links ⌈n/2⌉ = 4 Namen, rechts 3; jede Zeile „links ⇥ rechts“ (Tabulator als &#9;)
  assert.deepEqual(getWorkshopsTooltip(ws, 2).split('&#10;'), ['7\u00A0Werkstätten', '', 'a&#9;e', 'b&#9;f', 'c&#9;g', 'd']);
  const even = getWorkshopsTooltip(['a', 'b', 'c', 'd'], 2).split('&#10;');
  assert.deepEqual(even, ['4\u00A0Werkstätten', '', 'a&#9;c', 'b&#9;d']);
  assert.doesNotMatch(getWorkshopsTooltip(ws, 2), /–/);                          // keine Strich-Zeichen: die Linie kommt aus dem CSS
});

test('Workshop-Tooltip: Unterstreichung als EINE gestrichelte CSS-Linie — gleiche Technik für Popup (breit) und Listeneintrag (schmal)', () => {
  const css = componentsCss();
  const rule = css.match(/\.popup-workshops\[aria-label\]::after,\s*\.listing-workshops\[aria-label\]::after \{([^}]*)\}/s)[1];
  assert.match(rule, /background-image: repeating-linear-gradient\(to right, var\(--microtip-border-color\) 0 7px, transparent 7px 9px\);/);
  assert.match(rule, /background-size: calc\(100% - 16px\) 2px;/);
  assert.match(rule, /background-position: 8px 25px;/);
  // die Popup-Regel selbst enthält keine eigene Linie mehr
  const tip = css.match(/\.leaflet-container \.popup-workshops::after,\s*\.listing-workshops\[aria-label\]::after \{([^}]*)\}/s)[1];
  assert.doesNotMatch(tip, /background-image/);
  // Listen-Tooltip nutzt dieselbe Textfunktion (Überschrift, Leerzeile, Namen)
  assert.match(read('js/search/listing-core.js'), /aria-label="\$\{AppConfig\.getWorkshopsTooltip\(known\)\}"/);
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
  appContext.i18n = {
    t: (k) => k === 'filter.workshops' ? 'Werkstätten' : k.split('.').reduce((o, p) => o?.[p], lang)?.de,
  };
  const { getWorkshopsTooltipParts } = await import('../js/data/workshop-types.js');
  const parts = getWorkshopsTooltipParts(['bike', 'wood', 'laser']);
  assert.deepEqual(parts.names, ['Fahrrad', 'Holz', 'Laser']);
  assert.equal(parts.heading, '3\u00A0Werkstätten');
});
