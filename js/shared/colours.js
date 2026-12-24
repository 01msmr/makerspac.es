// @ts-check
// colours.js — Farbdefinitionen und Dark-Mode-Helpers
// Importiert von config.js; kann auch direkt importiert werden.

/** @typedef {import('./types.js').MakerSpace} MakerSpace */

export const COLOURS = {
  // Standard
  default:      '#2c2c2c',
  highlight:    '#2c2c2c',

  // SpaceAPI Status
  open:         '#0e9000',
  closed:       '#DD0000',
  unknown:      '#ea7209',   // Fläche, mit weißer Schrift wie bei allen Status

  // Hover/Interaktiv
  hoverLight:   '#0000ff',
  hoverDark:    '#2288ee',

  // Dark Mode
  darkModeDefault: '#666666',
  darkOpen:     '#00bb00',
  darkClosed:   '#ff5555',
  darkUnknown:  '#f58011',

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

/** @returns {string} Hex-Farbcode */
export function getHoverColor() {
  return isDarkMode() ? COLOURS.hoverDark : COLOURS.hoverLight;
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

/** Dieselbe Farbe als Fläche (im Dark Mode etwas tiefer): markierter Listeneintrag samt Schweif und Linie zum Pin @param {Pick<MakerSpace, 'spaceapi'|'isOpen'>|undefined} location */
export const statusFillVar = location => statusColorVar(location).replace(')', '-fill)');

/** Setzt CSS-Variablen aus COLOURS (Single Source of Truth). */
export function applyCssColours() {
  const root = document.documentElement;
  const dark = isDarkMode();
  root.style.setProperty('--space-hover',   dark ? COLOURS.hoverDark   : COLOURS.hoverLight);
  root.style.setProperty('--space-open',    dark ? COLOURS.darkOpen    : COLOURS.open);
  root.style.setProperty('--space-closed',  dark ? COLOURS.darkClosed  : COLOURS.closed);
  root.style.setProperty('--space-unknown', dark ? COLOURS.darkUnknown : COLOURS.unknown);
  root.style.setProperty('--fill-shade',    dark ? '9%' : '0%');   // Flächen mit weißer Schrift: dunkel so viel tiefer (--space-*-fill, main-layout.css)
  root.style.setProperty('--nearby-title',  COLOURS.nearbyTitle);
}
