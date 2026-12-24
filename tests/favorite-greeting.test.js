import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embedPanel, snippets } from './_overlay.js';
import { readFileSync } from 'node:fs';
import { formatIn, formatClock, doorStatus, statusColorVar, readTimeMs, splitCards } from '../js/extras/favorite-greeting.js';
import { dueSpaces } from '../js/data/push-due.js';
import { installI18n } from './_i18n.js';
import { componentsCss, searchCss } from './_css.js';

installI18n();   // Texte kommen aus lang.json → greeting (appContext.i18n.get)

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('formatIn: Dauer bis zum Termin je Sprache', () => {
  assert.equal(formatIn(135, 'de'), 'in 2 h 15 min');
  assert.equal(formatIn(120, 'de'), 'in 2 h');
  assert.equal(formatIn(45, 'en'), 'in 45 min');
  assert.equal(formatIn(0, 'de'), 'jetzt');
  assert.equal(formatIn(30, 'fr'), 'dans 30 min');
  assert.equal(formatIn(30, 'xx'), 'in 30 min', 'Fallback en');
});

test('formatClock / readTimeMs / splitCards', () => {
  assert.equal(formatClock(19 * 60), '19:00');
  assert.equal(formatClock(7 * 60 + 5), '07:05');
  assert.equal(readTimeMs(0), 8000, 'mindestens 8 s');
  assert.equal(readTimeMs(10000), 20000, 'höchstens 20 s');
  assert.equal(readTimeMs(100), 12000);
  assert.deepEqual(splitCards([1, 2, 3, 4, 5], 3), { shown: [1, 2, 3], more: 2 });
  assert.deepEqual(splitCards([1, 2], 3), { shown: [1, 2], more: 0 });
});

test('doorStatus: nur der ECHTE Türstatus, nie aus dem Termin', () => {
  assert.equal(doorStatus({ isOpen: true }), 'open');
  assert.equal(doorStatus({ isOpen: false }), 'closed');
  assert.equal(doorStatus({ weekly: { weekday: 3, time: 1900 } }), 'unknown');
  assert.equal(doorStatus({ isOpen: null }), 'unknown');
  assert.equal(doorStatus(undefined), 'unknown');
});

test('dueSpaces: ignoreQuiet zeigt auch nachts, Standard (Push) bleibt stumm', () => {
  // Mittwoch 06:30 Berlin (= 05:30 UTC im Winter); Termin 08:00
  const spaces = new Map([[1, { ID: 1, name: 'A', loc: { country: 'Germany' }, weekly: { weekday: 3, time: 800 } }]]);
  const now = new Date('2026-12-02T05:30:00Z');
  assert.equal(dueSpaces([1], spaces, {}, now).length, 0);
  assert.equal(dueSpaces([1], spaces, {}, now, { ignoreQuiet: true }).length, 1);
});

test('Wiring: lazy aus map.js, im SW-Precache, NICHT in modulepreload; Server importiert dieselbe Regel', () => {
  assert.match(read('js/map.js'), /import\('\.\/extras\/favorite-greeting\.js'\)/);
  const sw = read('sw.js');
  assert.match(sw, /'\/js\/extras\/favorite-greeting\.js'/);
  assert.match(sw, /'\/js\/data\/push-due\.js'/);
  assert.ok(!/favorite-greeting\.js/.test(read('index.html')), 'lazy: nicht in modulepreload');
  assert.match(read('tools/lib/push-due.js'), /export \* from '\.\.\/\.\.\/js\/data\/push-due\.js'/);
  assert.match(read('js/settings/settings-menu.js'), /dispatchEvent\(new Event\('settingsPopoverOpened'\)\)/);
});

test('Glocke/Karten: Stil-Regeln (Farben, Anzahl, Logo-Abdimmen, Zoom-Reset aus dem Layout)', () => {
  const css = componentsCss();
  // Glocke: Farben wie das Zahnrad daneben, Anzahl steht darin; kein Hinweis-Popup
  assert.match(css, /\.settings-bell i \{[^}]*color: var\(--dropdown-bg\);/s);
  assert.match(css, /\.settings-bell span \{[^}]*color: var\(--text-color\);/s);
  const bell = read('js/extras/favorite-greeting.js').match(/function syncBell\(\) \{.*?\n\}/s)?.[0] || '';
  assert.match(bell, /textContent = String\(S\.due\.length\)/);
  assert.ok(!/microtip/.test(bell));
  // Karten: Hintergrund = Statusfarbe (--status-color, vom Skript je Space gesetzt), Text/Symbole weiß; Rückfall gelb
  assert.match(css, /\.greeting-card \{[^}]*background: var\(--status-color, var\(--microtip-background-color\)\);[^}]*color: white;/s);
  assert.match(css, /\.greeting-pin \{[^}]*color: white;/s);
  assert.match(read('js/extras/favorite-greeting.js'), /card\.style\.setProperty\('--status-color', statusColorVar\(loc\)\)/);
  assert.match(read('css/main-layout.css'), /\.title\.greeting-dim/);
  assert.match(read('css/main-layout.css'), /\.desktop-rezoom-btn \{[^}]*position: absolute;[^}]*\}\s*\.desktop-rezoom-btn\.visible \{\s*position: static;/s);
});

test('Genie: nur transform/opacity (WAAPI), Reduced Motion nur Fade; Namen nie als HTML', () => {
  const js = read('js/extras/favorite-greeting.js');
  assert.match(js, /translate: `\$\{dx\}px \$\{dy\}px`/);
  assert.match(js, /scale: '0\.06 0\.03'/);
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.match(js, /name\.textContent = d\.name/);
  assert.ok(!/innerHTML\s*=\s*`[^`]*\$\{d\.name/.test(js));
});

test('Farbschema: Umschalten ohne wirksame Änderung (auto ↔ hell/dunkel) baut den Kartenstil nicht neu auf', () => {
  assert.match(read('js/settings/data-store.js'), /refreshTiles\(isDarkMode\);/);
  assert.match(read('js/map/map-tiles.js'), /if \(map && appliedDark !== dark\) updateMapTiles\(\);/);
});

test('Radien/Ränder: Pin-Popup, Einstellungen, Dropdown 20 px + 1 px Rand (--outline-color: schwarz, im Dark Mode #777); Overlay 30 px; Phone ohne Rand', () => {
  const comp = componentsCss(), search = searchCss(), resp = read('css/main-responsive.css');
  assert.match(comp, /--popover-radius: var\(--radius-panel\);/);
  assert.match(comp, /\.settings-popover \{[^}]*border: 1px solid var\(--outline-color\);/s);
  assert.match(comp, /\.leaflet-popup-content-wrapper \{[^}]*border-radius: var\(--radius-panel\);/s);
  assert.match(comp, /\.leaflet-popup-content-wrapper::after \{[^}]*border: 1px solid var\(--outline-color\);[^}]*border-radius: var\(--radius-panel\);/s);
  assert.match(comp, /\.leaflet-popup-tip \{\s*border: 1px solid var\(--outline-color\);/);
  assert.match(comp, /--modal-radius: var\(--radius-modal\);/);
  assert.match(search, /#suggestions-dropdown \{[^}]*border-radius: var\(--radius-panel\);[^}]*border: 1px solid var\(--outline-color\);/s);
  assert.match(search, /#suggestions-dropdown\.is-active \{\s*border: none;/, 'Mobile-UI: kein Rand');
  assert.doesNotMatch(resp, /\.leaflet-popup-content-wrapper \{[^}]*border: none;/s, 'Popup-Rand auch auf dem Handy');
  assert.ok(!/\.nearby[^{]*\{[^}]*1px solid var\(--outline-color\)/.test(read('css/nearby.css')), 'Nearby bleibt unverändert');
});

test('--outline-color: hell schwarz, dunkel gedämpft (#777) — auch bei manuellem Schema', () => {
  const resp = read('css/main-responsive.css');
  assert.match(read('css/main-layout.css'), /--outline-color: black;/);
  assert.equal((resp.match(/--outline-color: #777;/g) || []).length, 2, 'prefers-color-scheme + data-color-scheme=dark');
  assert.match(resp, /\[data-color-scheme="light"\] \{[^}]*--outline-color: black;/s);
});

test('Such-Pille: Dark Mode nutzt --outline-color, Hellmodus und Mobile-UI behalten ihre Ränder', () => {
  const search = searchCss(), resp = read('css/main-responsive.css');
  assert.match(search, /#search-bar \{[^}]*border: 1px solid var\(--search-outline\);/s);
  assert.match(search, /#search-bar\.has-suggestions \{[^}]*border: 1px solid var\(--search-outline-active\);/s);
  assert.equal((resp.match(/--search-outline: var\(--outline-color\);/g) || []).length, 2, 'prefers-color-scheme + data-color-scheme=dark');
  assert.match(resp, /\[data-color-scheme="light"\] \{[^}]*--search-outline: var\(--border-color\);/s);
  assert.match(search, /:root, \[data-color-scheme\] \{\s*--search-outline: var\(--border-color\);/, 'Mobile-UI: wie bisher');
});

test('Schweif: zwei Teile (rechts fixed über dem Dropdown, links in connectorPane z 690 unter den Popups), Naht ohne clip-path', () => {
  const cfg = read('js/shared/config.js'), css = componentsCss();
  assert.match(cfg, /const SEAM_PX = 10;/);
  assert.match(cfg, /const SEAM_X = -CONNECTOR_OFFSET_LEFT - SEAM_PX;/);
  assert.match(cfg, /const CONNECTOR_PANE_Z = 690;/);
  assert.match(cfg, /makeConnectorPart\('current-connector', connectorViewBox\(SEAM_X, CONNECTOR_WIDTH\)/);
  assert.match(cfg, /makeConnectorPart\('current-connector-left', connectorViewBox\(0, SEAM_X \+ OVERLAP_PX\)/);
  assert.match(cfg, /map\.on\('move', st\.onMove\)/);
  assert.match(cfg, /map\.off\('zoomend', st\.onZoomEnd\)/);
  assert.ok(!/clipPath|clip-path:/i.test(cfg.slice(cfg.indexOf('SCHWEIF SVG'), cfg.indexOf('CSS-VARIABLEN SOFORT'))), 'Schnitt per viewBox, nicht per clip-path');
  assert.match(css, /#current-connector \{[^}]*position: fixed;[^}]*width: 40px;[^}]*z-index: var\(--z-panel\);/s);
  assert.match(css, /#current-connector-left \{[^}]*position: absolute;[^}]*width: 41px;/s);
});

test('Nearby-Popover: nie z-weise unter/über der Suchspalte — links daneben oder komplett darunter (y); Ziehen: tests/browser/nearby.test.js', async () => {
  const search = { left: 900, right: 1200, bottom: 500, width: 300 };
  const old = { window: globalThis.window, document: globalThis.document };
  const at = (innerWidth, rect) => {
    globalThis.window = { ...old.window, innerWidth, innerHeight: 800 };
    globalThis.document = { ...old.document, querySelector: () => ({ getBoundingClientRect: () => rect }) };
  };
  globalThis.window ??= {}; globalThis.document ??= {};
  try {
    at(1280, search);
    const { placeClear } = await import('../js/nearby/nearby-popover.js');
    assert.deepEqual(placeClear(100, 100, 320, 300), { left: 100, top: 100 }, 'frei: bleibt, wo es soll');
    assert.deepEqual(placeClear(800, 100, 320, 250), { left: 572, top: 100 }, 'sonst links daneben');
    assert.deepEqual(placeClear(850, 520, 320, 250), { left: 850, top: 520 }, 'komplett darunter ist erlaubt');
    assert.deepEqual(placeClear(2000, 2000, 320, 250), { left: 952, top: 542 }, 'nie aus dem Fenster');
    at(500, { left: 150, right: 450, bottom: 300, width: 300 });
    assert.deepEqual(placeClear(100, 50, 320, 250), { left: 100, top: 308 }, 'kein Platz links: darunter');
  } finally { Object.assign(globalThis, old); }
});

test('Nearby: Header-Ecken oben rund wie das Popover; Pille konzentrisch in der Schiene (2 px rundum)', () => {
  const css = read('css/nearby.css'), js = read('js/nearby/nearby-radius.js');
  assert.match(css, /\.nearby-popover-header \{[^}]*border-radius: 16px 16px 0 0;/s);
  assert.match(js, /const PILL_EDGE = 21;/, 'halbe Pille 19 + 2 px Abstand');
  assert.match(css, /\.nearby-radius-labels \{[^}]*left: 6px;[^}]*right: 6px;/s, 'Beschriftungen mit demselben Abstand wie die Pille');
  assert.match(js, /track\.clientWidth - PILL_EDGE/, 'Bezug = Padding-Box der Schiene');
  assert.match(js, /e\.clientX - track\.getBoundingClientRect\(\)\.left - track\.clientLeft/);
});

test('Pin-Popup: Rand als Ring mit Ausschnitt an der Spitze (unten; gespiegelt oben), Spitze deckt die Randzeile ab, auf allen Geräten', () => {
  const css = componentsCss(), resp = read('css/main-responsive.css');
  assert.match(css, /\.leaflet-popup-content-wrapper \{[^}]*border: 1px solid transparent;[^}]*background-clip: padding-box;[^}]*position: relative;/s);
  assert.match(css, /\.leaflet-popup-content-wrapper::after \{[^}]*inset: -1px;[^}]*border: 1px solid var\(--outline-color\);/s);
  assert.match(css, /\.leaflet-popup-content-wrapper::after \{[^}]*--tc: calc\(50% \+ 0\.5px \+ var\(--tip-dx, 0px\)\);[^}]*clip-path: polygon\(/s, 'Ausschnitt folgt dem Pfeil bei seitlich verschobenem Popup');
  assert.ok(!/mask-composite/.test(css), 'kein mask-composite mehr (ließ eine Haarlinie an der Spitzenbasis stehen)');
  assert.match(read('js/map/marker-manager.js'), /setProperty\('--tip-dx', `\$\{-shift\}px`\)/);
  assert.match(read('js/map/marker-manager.js'), /const maxShift = Math\.max\(0, wrapperRect\.width \/ 2 - br - POPUP_TIP_HALF\);/);
  assert.match(css, /\.leaflet-popup\.popup-flipped \.leaflet-popup-content-wrapper::after \{\s*clip-path: polygon\(/);
  assert.match(css, /\.popup-flipped \.leaflet-popup-tip-container \{[^}]*height: 22.5px;/s);
  assert.doesNotMatch(resp, /\.leaflet-popup-content-wrapper::after|\.leaflet-popup-tip \{[^}]*border: none/, 'keine Ausnahme fürs Handy');
});

test('Pin-Popup: Schatten als ::before mit Dreiecks-Ausschnitt an der Spitze (folgt --tip-dx) — Wrapper und Spitze haben dieselbe Fläche', () => {
  const css = componentsCss();
  assert.match(css, /\.leaflet-popup-content-wrapper \{[^}]*box-shadow: none;\s*\}/);
  assert.match(css, /\.leaflet-popup-content-wrapper::before \{[^}]*z-index: -1;[^}]*box-shadow: 0 3px 14px rgba\(0, 0, 0, 0\.4\);[^}]*--tc: calc\(50% \+ 0\.5px \+ var\(--tip-dx, 0px\)\);[^}]*clip-path: polygon\(/s);
  assert.match(css, /\.leaflet-popup\.popup-flipped \.leaflet-popup-content-wrapper::before \{\s*clip-path: polygon\(/);
  assert.match(css, /\.leaflet-popup-tip \{[^}]*box-shadow: none;/s, 'kein eigener Spitzen-Schatten (eckig abgeschnitten)');
  assert.match(css, /\.leaflet-popup-content-wrapper,\s*\.leaflet-popup-tip \{\s*background-color: rgba\(188, 255, 222, \.83\);/, 'dieselbe Hintergrundfarbe und Deckkraft für beide');
});

test('Embed-Reiter: die Live-Vorschau „b) mit Minikarte“ zeigt die Minikarte (&minimap), die Vorschau „a) ohne“ nicht; embed.css bleibt unverändert', () => {
  const o = embedPanel();
  assert.match(o, /<iframe src="embed\.html\?id=1&friends=2,45,67&noscroll=1&minimap"/);
  assert.match(o, /<iframe src="embed\.html\?id=1&friends=73,187,45,67&noscroll=1" /);
  assert.match(read('css/embed.css'), /@media \(max-height: 600px\) \{\s*#minimap-container \{\s*display: none !important;/, 'echtes Embed: Verhalten wie bisher');
});

test('Embed-Snippet b) „mit Minikarte“ enthält &minimap; Pin-Deckkraft 0,8 auf allen Geräten', () => {
  assert.match(snippets[1], /^<iframe\s*src="https:\/\/makerspac\.es\/embed\.html\?id=YOUR_ID&friends=ID1,ID2&minimap"/);
  assert.match(read('js/shared/config.js'), /pinOpacity:\s+0\.8,/);
  assert.match(read('js/main.js'), /const PO = CONFIG\.settings\.pinOpacity;/);
  assert.ok(!/isTouch\(\) \? 1/.test(read('js/main.js')), 'keine Sonderregel für Touch mehr');
});

test('Karten: Statusfarbe wie in der Liste (offen / geschlossen / unbekannt mit SpaceAPI / sonst Standard)', () => {
  assert.equal(statusColorVar({ isOpen: true }), 'var(--space-open)');
  assert.equal(statusColorVar({ isOpen: false }), 'var(--space-closed)');
  assert.equal(statusColorVar({ isOpen: null, spaceapi: { endpoint: 'https://x' } }), 'var(--space-unknown)');
  assert.equal(statusColorVar({}), 'var(--space-hover)');
  assert.equal(statusColorVar(undefined), 'var(--space-hover)');
});

test('Karten: individuelle Breite je Karte (Inhalt), rechtsbündig, höchstens 16rem, lange Namen mit „…“', () => {
  const css = componentsCss();
  const stack = css.match(/\.greeting-stack \{([^}]*)\}/s)[1];
  assert.match(stack, /align-items: flex-end;/);
  assert.match(stack, /width: max-content;/);
  assert.match(stack, /max-width: min\(16rem, calc\(100vw - 24px\)\);/);
  const card = css.match(/\.greeting-card \{([^}]*)\}/s)[1];
  assert.match(card, /box-sizing: border-box;/);
  assert.match(card, /max-width: 100%;/);
  assert.match(css, /\.greeting-text strong \{[^}]*text-overflow: ellipsis;/s);
});
