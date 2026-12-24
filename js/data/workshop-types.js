// @ts-check
// workshop-types.js — Single Source of Truth für Workshop-Definitionen
// Übersetzungen: lang.json unter workshops.*

/** @typedef {import('../shared/types.js').WorkshopType} WorkshopType */
import { appContext } from '../shared/app-context.js';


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
  const header = appContext.i18n?.t('filter.workshops') || 'Werkstätten';
  const names  = workshops.map(w => appContext.i18n?.t('workshops.' + w) || w);
  return { heading: `${workshops.length} ${header}`.replace(/ /g, '\u00A0'), names };
}

export function getWorkshopsTooltip(workshops, cols = 1) {
  const { heading, names } = getWorkshopsTooltipParts(workshops);
  // Zeile 2 ist eine Leerzeile: die Unterstreichung zeichnet das CSS (main-components.css, .popup-workshops::after) als EINE durchgehende Linie über die ganze Tooltip-Breite.
  if (cols === 2) {
    // Zweispaltig OHNE Multicol (Safari/WebKit setzte `column-count` auf diesem Pseudo-Element nicht um): je Zeile „Name links ⇥ Name rechts“, die Tabulatorweite (tab-size,
    // --ws-tab) ist Spaltenbreite + Lücke → die rechte Spalte beginnt in jeder Zeile an derselben Stelle. Links ⌈n/2⌉ Namen, rechts der Rest.
    const k = Math.ceil(names.length / 2);
    const rows = Array.from({ length: k }, (_, i) => names[i] + (i + k < names.length ? '&#9;' + names[i + k] : ''));
    return [heading, '', ...rows].join('&#10;');
  }
  return [heading, '', ...names].join('&#10;');
}

/**
 * Tabulatorweite in Leerzeichen-Breiten (tab-size: <Zahl>, in allen Browsern gültig) für Spaltenbreite + Lücke, gemessen in der Tooltip-Schrift (13 px, fett).
 * Ohne Canvas (Tests): Rückfall.
 * @param {number} colW @param {number} [gap] @param {number} [fallback]
 */
export function tooltipTabSize(colW, gap = 20, fallback = 40) {
  const ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext?.('2d') : null;
  if (!ctx) return fallback;
  ctx.font = '600 13px Roboto, sans-serif';
  const space = ctx.measureText(' ').width || 3.2;
  return Math.ceil((colW + gap) / space);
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
