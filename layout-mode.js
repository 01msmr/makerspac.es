// layout-mode.js — Single Source of Truth für die Layout-Modi (Leaf-Modul, keine Abhängigkeiten)
//
// Die Queries spiegeln die CSS-Breakpoints (search.css / main-layout.css) und müssen mit ihnen übereinstimmen.
// Touch-Erkennung per `'ontouchstart' in window` bleibt davon getrennt (siehe CLAUDE.md).

/** Phone + Tablet (+ schmale Desktop-Fenster): Mobile-UI mit Dropdown-Grid statt Desktop-Popover */
export const MOBILE_UI_QUERY = '(max-width: 1024px), (min-width: 768px) and (pointer: coarse)';
/** Tablet: Touch-Gerät ab 768px (Portrait + Landscape) */
export const TABLET_QUERY = '(min-width: 768px) and (pointer: coarse)';
/** Phone: `@media (max-width: 767px)` */
export const PHONE_QUERY = '(max-width: 767px)';

const matches = query => window.matchMedia(query).matches;

/** Touch-Gerät (Phone + Tablet). Projektregel: immer so erkennen, nie über die Breite (CLAUDE.md). */
export const isTouch = () => 'ontouchstart' in window;

export const isMobileUI = () => matches(MOBILE_UI_QUERY);
export const isTablet = () => matches(TABLET_QUERY);
export const isPhone = () => matches(PHONE_QUERY);

// Zeilenhöhen der Dropdown-Items (search.css) — Phone 40px, Tablet 58px
const PHONE_ROW_H = 40;
const TABLET_ROW_H = 58;

/**
 * Grid-Maße einer Dropdown-Seite (= ein Snap-Schritt).
 * Phone 2×3, Tablet Portrait 4×4, Tablet Landscape 5×3.
 * @param {{tablet: boolean, landscape: boolean}} mode
 * @returns {{cols: number, rowsPerPage: number, rowH: number, pageHeight: number}}
 */
export function gridSpec({ tablet, landscape }) {
  const [cols, rowsPerPage, rowH] = !tablet ? [2, 3, PHONE_ROW_H]
    : landscape ? [5, 3, TABLET_ROW_H]
    : [4, 4, TABLET_ROW_H];
  return { cols, rowsPerPage, rowH, pageHeight: rowsPerPage * rowH };
}

/** gridSpec für den aktuellen Viewport */
export function currentGridSpec() {
  const tablet = isTablet();
  return gridSpec({ tablet, landscape: tablet && matches('(orientation: landscape)') });
}

/**
 * Seitliche Verschiebung (px) des Workshop-Tooltips (microtip ::after, steckt in der Karten-Ebene und liegt daher UNTER Logo/Einstellungen/Suchspalte):
 * so klein wie möglich, damit der Tooltip nichts davon abdeckt. 0, wenn er nichts berührt. Passt er nirgends frei hin (zu wenig Platz zwischen den Hindernissen),
 * gilt die Verschiebung mit der kleinsten verdeckten Fläche (bei Gleichstand die kleinere Verschiebung).
 * Rechtecke im Viewport: { left, top, right, bottom }.
 * @param {{left:number, top:number, right:number, bottom:number}} bubble Tooltip in Ruhelage (mittig über der Zeile)
 * @param {Array<{left:number, top:number, right:number, bottom:number}>} obstacles Elemente, die über der Karte liegen
 * @param {number} viewportW
 * @param {number} [gap] gewünschter Abstand zu Hindernissen/Rand (schrumpft bis 0, wenn der Platz knapp ist)
 * @returns {number}
 */
export function workshopTooltipShift(bubble, obstacles, viewportW, gap = 8) {
  const overlap = (dx, o) => {
    const w = Math.min(bubble.right + dx, o.right) - Math.max(bubble.left + dx, o.left), h = Math.min(bubble.bottom, o.bottom) - Math.max(bubble.top, o.top);
    return w > 0 && h > 0 ? w * h : 0;
  };
  const area = (dx) => obstacles.reduce((a, o) => a + overlap(dx, o), 0);
  if (area(0) === 0) return 0;
  const inView = (dx, g) => bubble.left + dx >= g && bubble.right + dx <= viewportW - g;
  const cands = (g) => {
    const c = [];
    for (const o of obstacles) { c.push(o.right + g - bubble.left, -(bubble.right - o.left + g)); }
    return c;
  };
  const byDistance = (a, b) => Math.abs(a) - Math.abs(b);
  for (const g of [gap, Math.floor(gap / 2), 0]) {
    const ok = cands(g).filter((dx) => inView(dx, g) && obstacles.every((o) => overlap(dx, o) === 0 && !(bubble.top < o.bottom && bubble.bottom > o.top && bubble.left + dx < o.right + g && bubble.right + dx > o.left - g))).sort(byDistance);
    if (ok.length) return Math.round(ok[0]);
  }
  const best = [0, ...cands(0)].filter((dx) => inView(dx, 0)).sort((a, b) => area(a) - area(b) || byDistance(a, b))[0] ?? 0;
  return area(best) < area(0) * 0.9 ? Math.round(best) : 0;   // nur verschieben, wenn es spürbar weniger verdeckt (sonst bleibt er mittig über der Zeile)
}
