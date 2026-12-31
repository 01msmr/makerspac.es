// @ts-check
// workshop-types.js — Single Source of Truth für Workshop-Definitionen
// Übersetzungen: lang.json unter workshops.*

/** @typedef {import('../shared/types.js').WorkshopType} WorkshopType */
import { appContext } from '../shared/app-context.js';


/** `label` = englischer Name in Add-/Update-Formular, GitHub-Issue-Vorlage und der Übernahme (tools/lib/submission.js) (Übersetzungen der Oberfläche: lang.json).
 *  Aus dieser Liste werden die Checkboxen in `.github/ISSUE_TEMPLATE/add-makerspace.yml`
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

/** Namen in der eingestellten Sprache @param {string[]} workshops @returns {string[]} */
export const getWorkshopNames = workshops => workshops.map(w => appContext.i18n?.t('workshops.' + w) || w);

/**
 * Spalten der Werkstätten im Popup: drei, auf schmalen Bildschirmen und bei langen Namen so viele, wie nebeneinander passen. Jede Spalte ist so breit wie ihr längster Name.
 * @param {string[]} names
 * @param {number} [viewport] @param {((text: string) => number) | null} [measure] (Parameter für Tests)
 */
export function workshopColumns(names, viewport = globalThis.innerWidth, measure = textMeasure(400)) {   // Regular wie im Popup (main-layout.css)
  if (!measure || !viewport) return 3;
  const widths = names.map(name => Math.ceil(measure(name)) + 18);               // 18 px Symbol samt Abstand (popup.css .popup-workshops)
  const room = Math.min(viewport, 440) - 75;                                      // Popup-Abstand zum Rand + Innenabstände + Spalte des Symbols links vom Namen
  const total = (/** @type {number} */ n) => Array.from({ length: n }, (_, c) => Math.max(0, ...widths.filter((_, i) => i % n === c))).reduce((a, w) => a + w + 8, -8);
  return [3, 2].find(n => total(n) <= room) ?? 1;
}

/**
 * Beschriftungen des Workshop-Tooltips: Überschrift („14 Werkstätten“, als EIN unteilbares Wort — NBSP — damit sie nicht umbricht, sondern bei zwei Spalten in die
 * leere erste Zeile der zweiten Spalte hineinragen darf) und die Namen (`workshops.<typ>`; lange Namen sind in lang.json bewusst kurz gehalten: „Fahrrad“, „Holz“ …).
 * @param {string[]} workshops
 * @returns {{heading: string, names: string[]}}
 */
export function getWorkshopsTooltipParts(workshops) {
  const header = appContext.i18n?.t('filter.workshops') || 'Werkstätten';
  return { heading: `${workshops.length} ${header}`.replace(/ /g, '\u00A0'), names: getWorkshopNames(workshops) };
}

/** Ab so vielen Werkstätten zwei Spalten: Tooltip am Listeneintrag */
const WORKSHOP_TIP_TWO_COLS_FROM = 8;
const tooltipCols = (/** @type {string[]} */ workshops) => (workshops.length >= WORKSHOP_TIP_TWO_COLS_FROM ? 2 : 1);

/** @param {string[]} workshops @returns {string} Text für aria-label (HTML) */
export function getWorkshopsTooltip(workshops, cols = tooltipCols(workshops)) {
  const { heading, names } = getWorkshopsTooltipParts(workshops);
  // Zeile 2 ist eine Leerzeile: die Unterstreichung zeichnet das CSS (popup.css, .listing-workshops::after) als EINE durchgehende Linie über die ganze Tooltip-Breite.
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
 * Maße des Tooltips als CSS-Variablen (popup.css): Breite = längste Zeile je Spalte in der echten Schrift (13 px, fett wie Microtip) + Lücke;
 * --ws-tab = Beginn der rechten Spalte als Tabulatorweite in Leerzeichen-Breiten (tab-size: <Zahl>, in allen Browsern gültig).
 * Einspaltig zählt die Überschrift mit, zweispaltig ragt sie in die leere erste Zeile der rechten Spalte.
 * @param {string[]} workshops
 * @param {((text: string) => number) | null} [measure] Textbreite in px (Parameter für Tests)
 * @returns {Record<string, string>}
 */
export function workshopsTooltipVars(workshops, measure = textMeasure()) {
  if (!measure) return {};   // ohne Canvas: Rückfallwerte im CSS
  const { heading, names } = getWorkshopsTooltipParts(workshops);
  const widest = (/** @type {string[]} */ lines) => Math.ceil(Math.max(...lines.map(measure))) + 6;
  if (tooltipCols(workshops) === 1) return { '--ws-width': `${widest([heading, ...names])}px` };
  const half = Math.ceil(names.length / 2), space = measure(' ') || 3.2;
  const tab = Math.ceil((widest(names.slice(0, half)) + 20) / space);
  return { '--ws-width': `${Math.ceil(tab * space) + widest(names.slice(half))}px`, '--ws-tab': `${tab}` };
}

/** @type {CanvasRenderingContext2D | null | undefined} */ let canvas;
/** Breitenmesser in der Schrift der Seite: Familie und Größe (--fs-s) kommen aus dem CSS, hier steht kein Schriftname
 * @param {400 | 600} [weight] @returns {((text: string) => number) | null} */
function textMeasure(weight = 600) {
  canvas ??= typeof document !== 'undefined' ? document.createElement?.('canvas').getContext?.('2d') : null;
  if (!canvas?.measureText) return null;
  const ctx = canvas, root = globalThis.getComputedStyle?.(document.documentElement);
  const size = parseFloat(root?.getPropertyValue('--fs-s') ?? '') * parseFloat(root?.fontSize ?? '') || 13;
  const font = `${weight} ${size}px ${root?.getPropertyValue('--font-family') || 'sans-serif'}`;
  return text => { ctx.font = font; return ctx.measureText(text).width; };
}
