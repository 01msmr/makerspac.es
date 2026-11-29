// @ts-check
// workshop-types.js — Single Source of Truth für Workshop-Definitionen
// Übersetzungen: lang.json unter workshops.*

/** @typedef {import('./types.js').WorkshopType} WorkshopType */

/** `label` = englischer Name in Add-/Update-Formular, GitHub-Issue-Vorlage und den PR-Workflows (Übersetzungen der Oberfläche: lang.json).
 *  Aus dieser Liste werden `.github/workshop-labels.json` und die Checkboxen in `.github/ISSUE_TEMPLATE/add-makerspace.yml`
 *  erzeugt: nach jeder Änderung `npm run sync:forms` (der Test tests/workshop-types-sync.test.js schlägt sonst an).
 * @type {Record<string, { label: string, icon: string }>} */
export const WORKSHOP_TYPES = {
  '3d':          { label: '3D printing', icon: 'fas fa-cube' },        // digital fab
  'laser':       { label: 'laser cutting', icon: 'fas fa-explosion' },   // digital fab
  'cnc':         { label: 'CNC', icon: 'fas fa-gear' },         // digital fab
  'electronics': { label: 'electronics', icon: 'fas fa-microchip' },   // tech
  'coding':      { label: 'coding', icon: 'fas fa-laptop-code' }, // tech
  'vr':          { label: 'VR', icon: 'fas fa-vr-cardboard' },// tech
  'music':       { label: 'music', icon: 'fas fa-music' },        // creative studio
  'photo':       { label: 'photography', icon: 'fas fa-camera' },       // creative studio
  'wood':        { label: 'woodworking', icon: 'fas fa-hammer' },       // physical workshop
  'metal':       { label: 'metalworking', icon: 'fas fa-gears' },        // physical workshop
  'bike':        { label: 'bike repair', icon: 'fas fa-bicycle' },      // physical workshop
  'repair':      { label: 'repair café', icon: 'fas fa-screwdriver-wrench' }, // physical workshop (Repair-Café, Reparatur-Treff)
  'textile':     { label: 'textile', icon: 'fas fa-scissors' },    // craft
  'screenprint': { label: 'screen printing', icon: 'fas fa-shirt' },       // craft
  'ceramics':    { label: 'ceramics', icon: 'fas fa-jar' },          // craft
};

/**
 * @param {string} key - Workshop-ID (z.B. '3d', 'laser')
 * @returns {string} FontAwesome-Klasse oder leerer String
 */
export function getWorkshopIcon(key) {
  return WORKSHOP_TYPES[key]?.icon || '';
}

/** Canonical key order + O(1) index lookup */
const WORKSHOP_ORDER = Object.keys(WORKSHOP_TYPES);
const WORKSHOP_ORDER_MAP = new Map(WORKSHOP_ORDER.map((w, i) => [w, i]));

/**
 * Filter to known workshops with icons, sorted by canonical WORKSHOP_TYPES order.
 * Single source of truth — use everywhere workshops are rendered.
 * @param {string[]} workshops
 * @returns {string[]}
 */
export function getSortedWorkshops(workshops) {
  return (workshops || [])
    .filter(w => WORKSHOP_TYPES[w])
    .sort((a, b) => WORKSHOP_ORDER_MAP.get(a) - WORKSHOP_ORDER_MAP.get(b));
}

/**
 * @param {WorkshopType[]} workshops - Array von Workshop-IDs
 * @returns {string} HTML-Tooltip-String
 */
/**
 * Beschriftungen des Workshop-Tooltips: Überschrift („14 Werkstätten“, als EIN unteilbares Wort — NBSP — damit sie nicht umbricht, sondern bei zwei Spalten in die
 * leere erste Zeile der zweiten Spalte hineinragen darf) und die Namen (`workshops.<typ>`; lange Namen sind in lang.json bewusst kurz gehalten: „Fahrrad“, „Holz“ …).
 * @param {string[]} workshops
 * @returns {{heading: string, names: string[]}}
 */
export function getWorkshopsTooltipParts(workshops) {
  const header = window.i18n?.t('filter.workshops') || 'Werkstätten';
  const names  = workshops.map(w => window.i18n?.t('workshops.' + w) || w);
  return { heading: `${workshops.length} ${header}`.replace(/ /g, '\u00A0'), names };
}

export function getWorkshopsTooltip(workshops, cols = 1) {
  const { heading, names } = getWorkshopsTooltipParts(workshops);
  // Zeile 2 ist eine Leerzeile: die Unterstreichung zeichnet das CSS (main-components.css, .popup-workshops::after) als EINE durchgehende Linie über die ganze Tooltip-Breite.
  if (cols === 2) {
    // Zweispaltig: der Text fließt von Spalte 1 nach Spalte 2 — Spalte 2 beginnt mit zwei Leerzeilen (Überschrift-Zeile + Linien-Zeile), so stehen die Werkstätten in BEIDEN Spalten
    // unterhalb der Linie. Zeilen je Spalte: 2 + ⌈n/2⌉ bzw. 2 + ⌊n/2⌋ → die Spalten brechen von selbst an der Stelle.
    const k = Math.ceil(names.length / 2);
    return [heading, '', ...names.slice(0, k), '', '', ...names.slice(k)].join('&#10;');
  }
  return [heading, '', ...names].join('&#10;');
}

/**
 * Spaltenbreite (px) des Tooltips: die längste Zeile in der echten Schrift (13 px, fett wie Microtip) + 6 px Luft; zweispaltig zählt die Überschrift nicht mit
 * (sie ragt in die leere erste Zeile der zweiten Spalte), einspaltig schon. Ohne Canvas (Tests): `fallback`.
 * @param {string[]} names @param {string} heading @param {boolean} twoCols @param {number} [fallback]
 */
export function tooltipColumnWidth(names, heading, twoCols, fallback = 105) {
  const ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext?.('2d') : null;
  if (!ctx) return fallback;
  ctx.font = '600 13px Roboto, sans-serif';
  const lines = twoCols ? names : [heading, ...names];
  return Math.ceil(Math.max(...lines.map(l => ctx.measureText(l).width))) + 6;
}
