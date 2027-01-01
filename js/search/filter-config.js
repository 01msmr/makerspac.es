// @ts-check
// filter-config.js — Filter-Kategorien, Style-Definitionen und Style-Helpers
// Importiert WORKSHOP_TYPES aus workshop-types.js

/** @typedef {import('../shared/types.js').SpaceStyle} SpaceStyle */

import { WORKSHOP_TYPES } from '../data/workshop-types.js';

/** Sonderwerte der Filter „irgendein Wochentag“ und „mit Status“ (SpaceAPI-Status vorhanden: offen ODER geschlossen).
 *  Bewusst verschiedene Werte: Beide leben in derselben Auswahlliste (selectedStyles) — ein gemeinsames 'any' würde beide Pillen aktivieren. */
export const WEEKLY_ANY = 'weekly-any';
export const STATUS_ANY = 'status-any';

/** Wählbare Stile eines Space (Formular, Admin) */
export const SPACE_STYLES = ['for all', 'for youth', 'for students', 'commercial'];
/** Zusammengefasster Filter, zugleich Altwert in den Daten */
export const STUDENTS_YOUTH = 'for students & youth';
const STUDENTS_COMMERCIAL = 'for students // commercial';
/** Werte, die in locations.json noch stehen dürfen, aber nicht mehr wählbar sind */
export const LEGACY_STYLES = [STUDENTS_YOUTH, STUDENTS_COMMERCIAL, 'unknown'];
/** Stil → Schlüssel in lang.json (`style.forStudentsAndYouth`) */
export const styleTextKey = style => `style.${style.replace('&', 'and').replace(/ (\w)/g, (_, c) => c.toUpperCase())}`;

/** @type {Record<string, { icon: string, options: string[], iconOnly?: boolean, multiSelect?: boolean }>} */
export const FILTER_CATEGORIES = {
  // Die Reihenfolge hier ist die der Filter-Leiste (category-bar.js) und des Filters am Handy (mobile-filter.js)
  country: {
    icon: 'fas fa-flag',
    options: [], // Wird dynamisch befüllt
  },
  doorState: {
    icon: 'fas fa-door-open',
    options: ['open', 'closed', STATUS_ANY],
  },
  style: {
    icon: 'fas fa-people-group',
    options: ['for all', STUDENTS_YOUTH, 'commercial'],
  },
  weekly: {
    icon: 'fas fa-calendar-day',
    options: ['1', '2', '3', '4', '5', '6', '0'], // Mon–Son
  },
  workshops: {
    icon: 'fas fa-wrench',
    options: Object.keys(WORKSHOP_TYPES),
    multiSelect: true, // Werkstätten schließen sich nicht aus (mehrere wählbar; UND-Verknüpfung: matchesAllWorkshops in search-filter.js)
  },
  bookmarks: {
    icon: 'fas fa-bookmark',
    options: ['bookmarked'],
    iconOnly: true,
  },
};

/** Namen in der Adresse, wo der Filterwert selbst nicht taugt (Werkstätten heißen wie ihr Schlüssel: laser, 3d, …) */
const LINK_NAMES = {
  'for all': 'for-all', [STUDENTS_YOUTH]: 'for-students',
  [STATUS_ANY]: 'status', [WEEKLY_ANY]: 'weekly', bookmarked: 'fav',
  1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri', 6: 'sat', 0: 'sun',
};

/** Alle Filter, die in der Adresse stehen können (#/germany?open&laser): Name → Wert + Kategorie, in der Reihenfolge der Adresse.
 *  @type {Map<string, { value: string, category: string }>} */
export const FILTER_LINKS = new Map(['doorState', 'workshops', 'weekly', 'style', 'bookmarks'].flatMap(category =>
  [...FILTER_CATEGORIES[category].options, ...(category === 'weekly' ? [WEEKLY_ANY] : [])]
    .map(value => /** @type {[string, { value: string, category: string }]} */ ([LINK_NAMES[value] || value, { value, category }]))));

/** Namen aus älteren Links: werden gelesen, nie geschrieben @type {Record<string, string>} */
const LINK_ALIASES = { 'for-youth': 'for-students' };

/** Ein Filter findet auch diese Werte aus den Daten (ein Space kann zu zwei Filtern gehören) @type {Record<string, string[]>} */
export const STYLE_MATCHES = {
  [STUDENTS_YOUTH]: ['for youth', 'for students', STUDENTS_YOUTH, STUDENTS_COMMERCIAL],
  commercial: ['commercial', STUDENTS_COMMERCIAL],
};

/**
 * Filternamen aus einem Link → Filterwerte. Unbekannte fallen weg; Kategorien mit Einzelauswahl nehmen den ersten.
 * @param {string[]} names
 * @returns {string[]}
 */
export function filtersFromLink(names) {
  const taken = new Set();
  return names.map(n => FILTER_LINKS.get(LINK_ALIASES[n] ?? n)).filter(f => {
    if (!f || (taken.has(f.category) && !FILTER_CATEGORIES[f.category].multiSelect)) return false;
    taken.add(f.category);
    return true;
  }).map(f => f.value);
}

/** Styles die nicht in Filtern angezeigt werden. */
export const IGNORED_STYLES = [
  'unknown',
  'STYLE_STYLE',
  'for youth',
  'for students',
  STUDENTS_COMMERCIAL,
];
/** Set-Version für O(1)-Lookup in hot paths */
export const IGNORED_STYLES_SET = new Set(IGNORED_STYLES);

/** Feste Anzeigereihenfolge für Style-Filter-Pills. */
export const FILTER_ORDER = [
  'for all', STUDENTS_YOUTH, 'commercial', 'open', 'closed',
];
/** Set-Version für O(1)-Lookup in hot paths */
export const FILTER_ORDER_SET = new Set(FILTER_ORDER);

/** Style-Icons (FontAwesome) – für Makerspace-Typen */
const STYLE_ICONS = {
  'for all':              'fas fa-people-group',
  'for students':         'fas fa-graduation-cap',
  'for youth':            'fas fa-child',
  [STUDENTS_YOUTH]: 'fas fa-graduation-cap',
  'commercial':           'fas fa-money-bill-wave',
};

/**
 * @param {string} style - Style-String (z.B. 'for all') — string statt SpaceStyle wegen .toLowerCase()-Aufruf
 * @returns {string} FontAwesome-Klasse oder leerer String
 */
export function getStyleIcon(style) {
  return STYLE_ICONS[style?.toLowerCase()] || '';
}
