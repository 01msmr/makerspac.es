// @ts-check
// colours.js — Farbdefinitionen und Dark-Mode-Helpers
// Importiert von config.js; kann auch direkt importiert werden.

/** @typedef {import('./types.js').MakerSpace} MakerSpace */

/**
 * Statusfarben, eine Zeile je Zustand; `hover` = ohne Türstatus und alles Anklickbare.
 *
 * Zwei Rollen, damit im Dark Mode beides lesbar ist:
 *   Schrift  (CSS `--space-…`, je Element `--status-color`)       Schrift, Symbole, Linien auf dem Grund der Seite      hell, mind. 4,5 : 1
 *   Fläche   (CSS `--space-…-fill`, je Element `--status-fill`)   Flächen mit weißer Schrift, oder Schrift auf Weiß     tiefer, mind. 3 : 1
 * Im hellen Modus reicht eine Farbe für beide. Pins haben in Hell und Dunkel dieselbe Farbe (`light`), sie liegen auf der Karte.
 */
export const STATUS_COLOURS = {
  open:    { light: '#0e9000', dark: '#1fcc1f', darkFill: '#00aa00' },
  closed:  { light: '#DD0000', dark: '#ff7070', darkFill: '#e84d4d' },
  unknown: { light: '#ea7209', dark: '#ff9433', darkFill: '#df740f' },
  hover:   { light: '#0000ff', dark: '#5cadff', darkFill: '#1f7cd9' },
};

export const COLOURS = {
  // Standard
  default:      '#2c2c2c',
  highlight:    '#2c2c2c',

  // Status (Pins)
  open:         STATUS_COLOURS.open.light,
  closed:       STATUS_COLOURS.closed.light,
  unknown:      STATUS_COLOURS.unknown.light,

  darkModeDefault: '#666666',

};

/** Wirksames Farbschema: die Einstellung (Hell/Dunkel), sonst das System @returns {boolean} */
export function isDarkMode() {
  const chosen = document.documentElement.dataset?.colorScheme;
  if (chosen) return chosen === 'dark';
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches || false;
}

/** Einstellung anwenden: Attribut für isDarkMode(), media für die dunklen Werte @param {string} mode 'auto' | 'light' | 'dark' */
export function applyColorScheme(mode) {
  const root = document.documentElement, link = /** @type {HTMLLinkElement | null} */ (document.getElementById('dark-colors'));
  if (mode === 'auto') root.removeAttribute('data-color-scheme'); else root.setAttribute('data-color-scheme', mode);
  if (link) link.media = mode === 'dark' ? 'all' : mode === 'light' ? 'not all' : '(prefers-color-scheme: dark)';
}

/** @returns {string} Hex-Farbcode */
export function getDefaultIconColor() {
  return isDarkMode() ? COLOURS.darkModeDefault : COLOURS.default;
}

/** Blau für Linien und Pins auf der Karte @returns {string} Hex-Farbcode */
export function getHoverColor() {
  return isDarkMode() ? STATUS_COLOURS.hover.darkFill : STATUS_COLOURS.hover.light;
}

/**
 * Türstatus eines Spaces — einzige Stelle dieser Regel; Farbe, Symbol, Klasse und Pin leiten sich daraus ab.
 * offen · geschlossen · SpaceAPI ohne Antwort · ohne SpaceAPI
 * @param {Pick<MakerSpace, 'spaceapi'|'isOpen'>|undefined} location
 * @returns {'open'|'closed'|'unknown'|'none'}
 */
export function spaceState(location) {
  if (location?.isOpen === true)  return 'open';
  if (location?.isOpen === false) return 'closed';
  return location?.spaceapi?.endpoint ? 'unknown' : 'none';
}

/** Symbol je Status (ohne SpaceAPI keines) */
export const STATUS_ICONS = { open: 'fas fa-door-open', closed: 'fas fa-lock', unknown: 'fas fa-question-circle' };

/** @param {Pick<MakerSpace, 'spaceapi'|'isOpen'>} location @returns {string} Hex-Farbcode (Karte) */
export function getDynamicSpaceColor(location) {
  const state = spaceState(location);
  return state === 'none' ? getHoverColor() : COLOURS[state];
}

/** @param {Pick<MakerSpace, 'spaceapi'|'isOpen'>|undefined} location Status → Icon-Schlüssel im icons-Namespace (main.js); ohne SpaceAPI dunkelgrau */
export function statusIconKey(location) {
  return /** @type {const} */ ({ open: 'greenIcon', closed: 'redIcon', unknown: 'unknownStatusIcon', none: 'defaultIcon' })[spaceState(location)];
}

/** Statusfarbe als CSS-Variable: folgt dem Farbschema von selbst @param {Pick<MakerSpace, 'spaceapi'|'isOpen'>|undefined} location */
export const statusColorVar = location => `var(--space-${spaceState(location).replace('none', 'hover')})`;

/** Dieselbe Farbe als Fläche (im Dark Mode tiefer als die Schrift): markierter Listeneintrag samt Schweif und Linie zum Pin @param {Pick<MakerSpace, 'spaceapi'|'isOpen'>|undefined} location */
export const statusFillVar = location => statusColorVar(location).replace(')', '-fill)');

/** Setzt die CSS-Variablen `--space-…` und `--space-…-fill` passend zum Farbschema */
export function applyCssColours() {
  const root = document.documentElement;
  const dark = isDarkMode();
  for (const [name, { light, dark: text, darkFill }] of Object.entries(STATUS_COLOURS)) {
    root.style.setProperty(`--space-${name}`, dark ? text : light);
    root.style.setProperty(`--space-${name}-fill`, dark ? darkFill : light);
  }
}
