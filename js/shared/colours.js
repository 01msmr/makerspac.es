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

  // Feature-spezifisch
  nearbyTitle:  'rgba(111, 233, 166, 0.66)',
  zoomFrameBorder: '#c0c0c0', // Zoom-Preview-Frame Rahmen im Dark Mode
};

/** Wirksames Farbschema: die Einstellung (Hell/Dunkel), sonst das System @returns {boolean} */
export function isDarkMode() {
  const chosen = document.documentElement.dataset?.colorScheme;
  if (chosen) return chosen === 'dark';
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches || false;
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
 * @param {Pick<MakerSpace, 'spaceapi'|'isOpen'>} location
 * @returns {string} Hex-Farbcode
 */
export function getDynamicSpaceColor(location) {
  if (location?.spaceapi?.endpoint) {
    if (location.isOpen === true)  return COLOURS.open;
    if (location.isOpen === false) return COLOURS.closed;
    return COLOURS.unknown;
  }
  return getHoverColor();
}

/**
 * Status → Icon-Schlüssel im icons-Namespace (main.js). Einzige Stelle dieser Auswahl (früher 4 Kopien):
 * offen grün · geschlossen rot · SpaceAPI ohne Antwort orange · sonst Standard (dunkelgrau).
 * @param {Pick<MakerSpace, 'spaceapi'|'isOpen'>|undefined} location
 * @returns {'greenIcon'|'redIcon'|'unknownStatusIcon'|'defaultIcon'}
 */
export function statusIconKey(location) {
  if (location?.isOpen === true)    return 'greenIcon';
  if (location?.isOpen === false)   return 'redIcon';
  if (location?.spaceapi?.endpoint) return 'unknownStatusIcon';
  return 'defaultIcon';
}

/** Statusfarbe als CSS-Variable: folgt dem Farbschema von selbst @param {Pick<MakerSpace, 'spaceapi'|'isOpen'>|undefined} location */
export const statusColorVar = location => location?.isOpen === true ? 'var(--space-open)' : location?.isOpen === false ? 'var(--space-closed)'
  : location?.spaceapi?.endpoint ? 'var(--space-unknown)' : 'var(--space-hover)';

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
  root.style.setProperty('--nearby-title',  COLOURS.nearbyTitle);
}
