// layout-mode.js — Single Source of Truth für die Layout-Modi (Leaf-Modul, keine Abhängigkeiten)
//
// Die Queries spiegeln die CSS-Breakpoints (css/) und müssen mit ihnen übereinstimmen.
// Touch-Erkennung per `'ontouchstart' in window` bleibt davon getrennt (siehe CLAUDE.md).

/** Phone + Tablet (+ schmale Desktop-Fenster): Mobile-UI mit Dropdown-Grid statt Desktop-Popover */
/** Zweiter Tipp innerhalb dieser Zeit = Doppeltipp (Karte, Umkreis) */
export const DOUBLE_TAP_MS = 300;

export const MOBILE_UI_QUERY = '(max-width: 1024px), (min-width: 600px) and (pointer: coarse)';
/** Tablet: Touch-Gerät ab 600px (Portrait + Landscape; iPad mit offener Safari-Seitenleiste hat im Hochformat nur ~756px, iPad mini 744px) */
export const TABLET_QUERY = '(min-width: 600px) and (pointer: coarse)';
/** Phone: Touch bis 599px; ohne Touch (schmales Desktop-Fenster) bis 767px */
export const PHONE_QUERY = '(max-width: 599px), (max-width: 767px) and (pointer: fine)';

const matches = query => window.matchMedia(query).matches;

/** Touch-Gerät (Phone + Tablet). Projektregel: immer so erkennen, nie über die Breite (CLAUDE.md). */
export const isTouch = () => 'ontouchstart' in window;

export const isMobileUI = () => matches(MOBILE_UI_QUERY);
export const isTablet = () => matches(TABLET_QUERY);
export const isPhone = () => matches(PHONE_QUERY);

/** Wunsch des Geräts nach wenig Bewegung: dann ohne Fahrten und Animationen */
export const reducedMotion = () => matches('(prefers-reduced-motion: reduce)');

/** Höhe von Statusleiste/Dynamic Island über der Karte (px; 0, wenn der Browser sie selbst freihält) — CSS `--safe-top` in tokens.css */
export const safeTop = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0;

// Zeilenhöhen der Dropdown-Items (result-list.css) — Phone 40px, Tablet 44px
const PHONE_ROW_H = 40;
const TABLET_ROW_H = 44;

/**
 * Grid-Maße einer Dropdown-Seite (= ein Snap-Schritt).
 * Phone 2×3, Tablet Portrait 3×4, Tablet Landscape 4×2 (Spalten × Zeilen).
 * @param {{tablet: boolean, landscape: boolean}} mode
 * @returns {{cols: number, rowsPerPage: number, rowH: number, pageHeight: number}}
 */
export function gridSpec({ tablet, landscape }) {
  const [cols, rowsPerPage, rowH] = !tablet ? [2, 3, PHONE_ROW_H]
    : landscape ? [4, 2, TABLET_ROW_H]
    : [3, 4, TABLET_ROW_H];
  return { cols, rowsPerPage, rowH, pageHeight: rowsPerPage * rowH };
}

/** gridSpec für den aktuellen Viewport */
export function currentGridSpec() {
  const tablet = isTablet();
  return gridSpec({ tablet, landscape: tablet && matches('(orientation: landscape)') });
}

/**
 * Platz eines Filter-Popovers (position: fixed) an seinem Pill: linksbündig; passt es rechts nicht, so weit nach links wie nötig;
 * darunter, außer der Platz reicht dort nicht und ist darüber größer. `maxHeight` begrenzt auf den freien Platz (Rest scrollt).
 * @param {{left:number, top:number, right:number, bottom:number}} anchor Pill im Viewport
 * @param {{width:number, height:number}} size natürliche Größe des Popovers
 * @param {{width:number, height:number}} viewport
 * @param {{gap?: number, margin?: number}} [opts]
 * @returns {{left:number, top:number, maxHeight:number}}
 */
export function placePopover(anchor, size, viewport, { gap = 8, margin = 8 } = {}) {
  const left = Math.max(margin, Math.min(anchor.left, viewport.width - margin - size.width));
  const below = viewport.height - margin - (anchor.bottom + gap), above = anchor.top - gap - margin;
  const flip = size.height > below && above > below;
  const maxHeight = Math.max(0, flip ? above : below);
  return { left, top: flip ? anchor.top - gap - Math.min(size.height, maxHeight) : anchor.bottom + gap, maxHeight };
}

/** Schweif der Verbindungslinie, von der Listenkante nach links (connection-line.js); Popups halten ihn frei (popup-place.js) */
export const TAIL_WIDTH = 82;

/** Erst weiter, wenn das eben Geänderte einmal gezeichnet ist: Das erste Bild kommt noch VOR dem Zeichnen, das zweite danach. Für Übergänge
 *  und Kartenfahrten, die sonst mitten in Layout und Zeichnen starten (sie laufen nach der Uhr, der Anfang fiele weg). @param {() => void} fn */
export const afterPaint = fn => { requestAnimationFrame(() => requestAnimationFrame(() => fn())); };
