// @ts-check
// category-filters.js - Filter nach Kategorie (Favoriten, Art, Status, Treffen, Werkstätten, Land): was ist aktiv, wählen, löschen, Name, Symbol.
// Kein DOM. Genutzt von category-bar.js (Desktop/Tablet) und mobile-filter.js (Handy-Pane, Chips); erreichbar als searchHeader.filters.

import { appContext, tr } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { escapeHtml, groupLabel } from '../shared/place.js';
import { WEEKLY_ANY, STATUS_ANY, STUDENTS_YOUTH, styleTextKey } from './filter-config.js';

/** 'circle' = angeklickter Kreis der Karte, nur abwählbar @typedef {'circle'|'bookmarks'|'style'|'doorState'|'weekly'|'workshops'|'country'} CategoryKey */

const CATEGORIES = AppConfig.filterCategories;

/** Wert → Schlüssel in lang.json (Werte ohne Eintrag: `<Bereich>.<Wert>`) @type {Record<string, string>} */
const LABEL_KEYS = {
  'for all': styleTextKey('for all'), [STUDENTS_YOUTH]: styleTextKey(STUDENTS_YOUTH), commercial: styleTextKey('commercial'),
  open: 'doorState.open', closed: 'doorState.closed', [STATUS_ANY]: 'doorState.any',
  [WEEKLY_ANY]: 'weekdays.any', bookmarked: 'filter.bookmarks',
};
/** @type {Record<string, string>} */
const LABEL_SECTIONS = { weekly: 'weekdays', country: 'countries', workshops: 'workshops' };

export class CategoryFilters {
  /**
   * @param {() => any} getSearchFilter liefert den SearchFilter (wird erst nach dem Konstruktor des Such-Kopfs gesetzt)
   * @param {() => void} onUserChange nach jeder Auswahl (Liste nach oben, Fokus zurück ins Suchfeld)
   */
  constructor(getSearchFilter, onUserChange) {
    this.getSearchFilter = getSearchFilter;
    this.onUserChange = onUserChange;
    /** @type {string[]} aktive Filter, der zuletzt dazugekommene hinten */
    this.since = [];
  }

  /**
   * Platz eines aktiven Filters in der Filterzeile: das Land vorn, alles Weitere rechts angehängt, wie es dazukam
   * (Einzelauswahl behält beim Wechsel ihren Platz). Ohne `value`: der früheste Wert der Kategorie. @param {string} key @param {string} [value]
   */
  rank(key, value) {
    if (key === 'country') return -1;
    const now = Object.keys(CATEGORIES).concat('circle').filter(k => k !== 'country')
      .flatMap(k => this.active(k).map(v => this.isMulti(k) ? `${k}:${v}` : k));
    this.since = [...this.since.filter(id => now.includes(id)), ...now.filter(id => !this.since.includes(id))];
    return this.since.findIndex(id => id === key || (value === undefined ? id.startsWith(`${key}:`) : id === `${key}:${value}`));
  }

  /** @returns {string[]} */
  get selected() { return this.getSearchFilter()?.getSelectedStyles() ?? []; }

  /** Wählbare Werte @param {string} key @returns {string[]} */
  options(key) {
    if (key === 'country') return this.getSearchFilter()?.getUniqueCountries() ?? [];
    return key === 'weekly' ? [...CATEGORIES.weekly.options, WEEKLY_ANY] : CATEGORIES[key].options;
  }

  /** Mehrere Werte zugleich möglich? (filter-config.js `multiSelect`) @param {string} key */
  isMulti(key) { return !!CATEGORIES[key]?.multiSelect; }

  /** Aktive Werte in Optionsreihenfolge (Einzelauswahl: höchstens einer) @param {string} key @returns {string[]} */
  active(key) {
    if (key === 'circle') return this.getSearchFilter()?.circle ? ['circle'] : [];
    if (key === 'country') {
      const country = appContext.routingManager?._activeCountryFilter;
      return country ? [country] : [];
    }
    const { selected } = this;
    const active = this.options(key).filter(o => selected.includes(o));
    return this.isMulti(key) ? active : active.slice(0, 1);
  }

  /** Wert wählen; bei Einzelauswahl ersetzt er den bisherigen, „Favoriten“ schaltet um @param {string} key @param {string} option */
  select(key, option) {
    if (key === 'country') {
      appContext.routingManager?.applyCountryFilter(option);
      this.onUserChange();
      return;
    }
    const turnOn = key !== 'bookmarks' || !this.selected.includes(option);
    if (!this.isMulti(key)) this.setAll(key, false);
    this.getSearchFilter()?.setStyleFilter(option, turnOn);
    this.apply();
  }

  /** Einen einzelnen Wert abwählen, die anderen bleiben @param {string} _key @param {string} option */
  deselect(_key, option) {
    this.getSearchFilter()?.setStyleFilter(option, false);
    this.apply();
  }

  /** Mehrfachauswahl: Wert umschalten; Einzelauswahl: Wert wählen @param {string} key @param {string} option */
  toggle(key, option) {
    if (this.isMulti(key) && this.active(key).includes(option)) this.deselect(key, option);
    else this.select(key, option);
  }

  /** Alle Werte der Kategorie abwählen @param {string} key */
  clear(key) {
    if (key === 'circle') { appContext.searchHeader?.leaveCircle(); return; }
    if (key === 'country') {
      appContext.routingManager?.clearAllPillsAndFilters();
      appContext.regions?.up();
      return;
    }
    this.setAll(key, false);
    this.apply();
  }

  /** @param {string} key @param {boolean} on */
  setAll(key, on) { this.options(key).forEach(o => this.getSearchFilter()?.setStyleFilter(o, on)); }

  apply() {
    this.getSearchFilter()?.applyFilters();
    this.onUserChange();
  }

  /** Übersetzter Name eines Werts @param {string} key @param {string} value @returns {string} */
  label(key, value) {
    if (key === 'circle') return this.circleLabel();
    const path = LABEL_KEYS[value] ?? `${LABEL_SECTIONS[key]}.${value}`;
    return tr(path) || value;
  }

  /** „9 in Hamburg“, „7 um Dresden“, ohne bekannte Stadt „2 in dieser Gegend“ */
  circleLabel() {
    const { circle, lastFilteredLocations, lastOnMap } = this.getSearchFilter();
    if (circle.mark) return circle.mark.html;   // Region: ihr Zeichen von der Karte
    const spaces = [...circle].map(id => appContext.locationById.get(id));
    return groupLabel(spaces, lastFilteredLocations.length, tr, escapeHtml, lastOnMap);
  }

  /** Name zum Vorlesen und für Hinweise (das Zeichen einer Region hat keinen Text) @param {string} key @param {string} value */
  spoken(key, value) {
    return (key === 'circle' && this.getSearchFilter().circle?.mark?.name) || this.label(key, value);
  }

  /** Symbol eines Werts (null = das Symbol der Kategorie nehmen) @param {string} key @param {string} value @returns {string | null} */
  icon(key, value) {
    if (key === 'circle') return 'fas fa-circle';
    if (key === 'weekly' && value === WEEKLY_ANY) return 'fas fa-rotate';   // „mit Treffen“; einzelne Tage haben kein Symbol
    if (key === 'workshops') return AppConfig.getWorkshopIcon(value);
    if (key === 'style') return AppConfig.getStyleIcon(value);
    if (key === 'doorState' && value === STATUS_ANY) return 'icon-door-live';   // „mit Status“: die Tür meldet ihn (main-layout.css)
    return null;
  }
}
