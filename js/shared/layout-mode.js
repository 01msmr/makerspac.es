// layout-mode.js — Single Source of Truth für die Layout-Modi (Leaf-Modul, keine Abhängigkeiten)
//
// Die Queries spiegeln die CSS-Breakpoints (css/) und müssen mit ihnen übereinstimmen.
// Touch-Erkennung per `'ontouchstart' in window` bleibt davon getrennt (siehe CLAUDE.md).

/** Phone + Tablet (+ schmale Desktop-Fenster): Mobile-UI mit Dropdown-Grid statt Desktop-Popover */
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

/** Höhe von Statusleiste/Dynamic Island über der Karte (px; 0, wenn der Browser sie selbst freihält) — CSS `--safe-top` in tokens.css */
export const safeTop = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0;

// Zeilenhöhen der Dropdown-Items (result-list.css) — Phone 40px, Tablet 44px
const PHONE_ROW_H = 40;
const TABLET_ROW_H = 44;

/**
 * Grid-Maße einer Dropdown-Seite (= ein Snap-Schritt).
 * Phone 2×3, Tablet Portrait 4×4, Tablet Landscape 6×2 (Spalten × Zeilen).
 * @param {{tablet: boolean, landscape: boolean}} mode
 * @returns {{cols: number, rowsPerPage: number, rowH: number, pageHeight: number}}
 */
export function gridSpec({ tablet, landscape }) {
  const [cols, rowsPerPage, rowH] = !tablet ? [2, 3, PHONE_ROW_H]
    : landscape ? [6, 2, TABLET_ROW_H]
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
  const inView = (dx, g) => bubble.left + dx >= g && bubble.right + dx <= viewportW - g;
  if (area(0) === 0 && inView(0, 0)) return 0;
  const cands = (g) => {
    const c = [g - bubble.left, viewportW - g - bubble.right];   // an den linken/rechten Bildschirmrand
    for (const o of obstacles) { c.push(o.right + g - bubble.left, -(bubble.right - o.left + g)); }
    return c;
  };
  const byDistance = (a, b) => Math.abs(a) - Math.abs(b);
  for (const g of [gap, Math.floor(gap / 2), 0]) {
    const ok = cands(g).filter((dx) => inView(dx, g) && obstacles.every((o) => overlap(dx, o) === 0 && !(bubble.top < o.bottom && bubble.bottom > o.top && bubble.left + dx < o.right + g && bubble.right + dx > o.left - g))).sort(byDistance);
    if (ok.length) return Math.round(ok[0]);
  }
  const best = [0, ...cands(0)].filter((dx) => inView(dx, 0)).sort((a, b) => area(a) - area(b) || byDistance(a, b))[0] ?? 0;
  return !inView(0, 0) || area(best) < area(0) * 0.9 ? Math.round(best) : 0;   // nur verschieben, wenn es spürbar weniger verdeckt (sonst bleibt er mittig über der Zeile)
}

/**
 * Klappt der Workshop-Tooltip nach unten auf? Nur wenn er oben nicht ganz frei steht (über den Rand hinaus oder von Logo/Einstellungen verdeckt)
 * und unten mehr von ihm zu sehen ist; sonst wie gewohnt nach oben.
 * @param {{top:number, covered:boolean}} above Oberkante des Tooltips über der Zeile; covered = auch seitlich verschoben noch verdeckt
 * @param {{bottom:number}} below Unterkante des Tooltips unter der Zeile
 * @param {{top:number, bottom:number}} area sichtbarer Bereich der Karte
 * @returns {boolean}
 */
export function workshopTooltipOpensDown(above, below, area) {
  const missingAbove = Math.max(0, area.top - above.top), missingBelow = Math.max(0, below.bottom - area.bottom);
  return missingBelow < missingAbove || (above.covered && missingBelow === 0);
}

/**
 * Seitlicher Versatz (px) des Tooltip-Pfeils gegenüber seiner Ruhelage (Mitte der Workshop-Zeile): zieht den Pfeil mit, wenn der Tooltip verschoben wurde.
 * Der Pfeil bleibt immer am Tooltip (zwischen dessen Rundungen) und zeigt auf die Oberkante des Popups im geraden Bereich (zwischen den oberen Rundungen);
 * innerhalb dessen so nah wie möglich an der Zeilenmitte. Gibt es keinen gemeinsamen Bereich, hat die Anbindung an den Tooltip Vorrang.
 * Liegt das Popup unter dem Pin, zeigt dessen Spitze (tipX) daneben nach oben: der Pfeil rückt dann so weit zur Seite, dass beide lesbar bleiben (der Tooltip selbst bleibt stehen),
 * möglichst innerhalb der Breite der Symbole (iconsLeft … iconsRight).
 * @param {{cx:number, bubbleLeft:number, bubbleRight:number, popupLeft:number, popupRight:number, popupRadius:number, bubbleRadius?:number, arrowW?:number, tipX?:number|null, tipGap?:number, iconsLeft?:number, iconsRight?:number}} g
 * @returns {number}
 */
export function workshopArrowShift({ cx, bubbleLeft, bubbleRight, popupLeft, popupRight, popupRadius, bubbleRadius = 6, arrowW = 18, tipX = null, tipGap = 28, iconsLeft = -Infinity, iconsRight = Infinity }) {
  const half = arrowW / 2;
  const bLo = bubbleLeft + bubbleRadius + half, bHi = bubbleRight - bubbleRadius - half;       // Pfeilmitte ganz am Tooltip
  const pLo = popupLeft + popupRadius + half, pHi = popupRight - popupRadius - half;            // … auf der geraden Oberkante des Popups
  const lo = Math.max(bLo, pLo), hi = Math.min(bHi, pHi);
  const [a, b] = lo <= hi ? [lo, hi] : [bLo, bHi];
  let x = a <= b ? Math.min(Math.max(cx, a), b) : (bLo + bHi) / 2;                             // Tooltip zu schmal für den Pfeil: Mitte
  if (tipX !== null && a <= b && Math.abs(x - tipX) < tipGap) {
    const outside = (/** @type {number} */ s) => Math.max(0, iconsLeft - s, s - iconsRight);
    const sides = [tipX - tipGap, tipX + tipGap].filter((s) => s >= a && s <= b).sort((s, t) => outside(s) - outside(t) || Math.abs(s - x) - Math.abs(t - x));
    x = sides[0] ?? (tipX - a > b - tipX ? a : b);                                             // kein Platz für den vollen Abstand: das fernere Ende
  }
  return Math.round(x - cx);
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

/**
 * Wie viele Werkstatt-Symbole passen in die Zeile? Passen nicht alle, muss dahinter noch die Zahl der weiteren („+x“) stehen.
 * @param {number[]} rights rechte Kante je Symbol (px ab Zeilenanfang)
 * @param {number} width Breite der Zeile
 * @param {number} moreWidth Platz für „+x“ samt Abstand
 * @returns {number}
 */
export function fittingIcons(rights, width, moreWidth) {
  if (!rights.length || rights[rights.length - 1] <= width) return rights.length;
  return Math.max(1, rights.filter(r => r + moreWidth <= width).length);
}
