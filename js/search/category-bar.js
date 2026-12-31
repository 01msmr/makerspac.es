// @ts-check
// category-bar.js - Filter-Leiste unter dem Suchfeld (Desktop/Tablet): eine Pille je Kategorie, Klick öffnet die Auswahl. Logik: category-filters.js

import { appContext } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { todayWeekday } from '../data/date-utils.js';
import { WEEKLY_ANY, STATUS_ANY } from './filter-config.js';
import { placePopover } from '../shared/layout-mode.js';
import { arrowKeys, asButton } from '../shared/keyboard.js';

const { ui: ICONS } = AppConfig.icons;

/** Symbol und Name je Kategorie; Name = filter.<label> in lang.json. Die Reihenfolge kommt aus filter-config.js */
const LOOK = {
  country:   { icon: ICONS.flag,           label: 'country',   fallback: 'Country' },
  doorState: { icon: ICONS.doorOpen,       label: 'status',    fallback: 'Status' },
  style:     { icon: ICONS.peopleGroup,    label: 'style',     fallback: 'Style' },
  workshops: { icon: ICONS.workshops,      label: 'workshops', fallback: 'Werkstätten' },
  weekly:    { icon: ICONS.calendarDay,    label: 'weekly',    fallback: 'Meeting' },
  bookmarks: { icon: ICONS.bookmarkFilled, label: 'bookmarks', fallback: 'Bookmarks' },
};
const BAR = Object.keys(AppConfig.filterCategories).map(key => ({ key, ...LOOK[/** @type {keyof typeof LOOK} */ (key)] }));

/** @param {string} tag @param {string} className @param {(() => void) | null} [onClick] */
function element(tag, className, onClick) {
  const el = document.createElement(tag);
  el.className = className;
  if (onClick) el.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
  return el;
}

/** Sprechblase; nach welcher Seite sie sich öffnet, setzt render() je Zeile @param {HTMLElement} el @param {string} text */
function setTooltip(el, text) {
  el.setAttribute('aria-label', text);
  el.setAttribute('role', 'tooltip');
}

export class CategoryBar {
  /**
   * @param {{ filters: import('./category-filters.js').CategoryFilters, before: HTMLElement,
   *           countInCountry: (country: string) => number, onClearAll: () => void, focusSearch: () => void }} o  before = Element, vor dem die Leiste steht
   */
  constructor(o) { this.o = o; /** weitere Kategorien vorn in der Leiste (nearest-mode.js) @type {typeof BAR} */ this.extra = []; }

  /** Leiste neu aufbauen (nach jeder Änderung von Auswahl, Sprache oder Favoriten) */
  render() {
    const { filters, before, onClearAll } = this.o;
    const parent = /** @type {HTMLElement} */ (before.parentElement);
    parent.querySelector('.active-filters-section')?.remove();

    const bar = element('div', 'active-filters-section');
    // Mehrfachauswahl: eine Pille je Wert, wie am Handy (mobile-filter.js)
    const pills = [...this.extra, ...BAR].flatMap(category => {
      const values = filters.isMulti(category.key) ? filters.active(category.key) : [];
      return values.length > 1 ? values.map(value => this.pill(category, value)) : [this.pill(category)];
    });
    if (filters.active('circle').length) pills.push(this.circlePill());
    const active = pills.filter(pill => pill.classList.contains('filter-pill-active'));
    active.sort((a, b) => filters.rank(a.dataset.category ?? '', a.dataset.value) - filters.rank(b.dataset.category ?? '', b.dataset.value));
    // erste Zeile: was noch zur Wahl steht; jede Kategorie behält ihren Platz, eine aktive steht dort ausgegraut
    const rows = [[...this.extra, ...BAR].map(category => pills.find(pill => pill.dataset.category === category.key && !active.includes(pill)) ?? this.slot(category))];
    if (active.length) {                                          // zweite Zeile: was gerade filtert
      if (active.length > 1) {   // „alles löschen“ davor erst, wenn es mehr entfernt als das × an der einen Pille
        const clearAll = element('div', 'filter-pill filter-pill-clear-all', onClearAll);
        setTooltip(clearAll, appContext.i18n?.t('filter.clearAll') || 'Clear all filters');
        asButton(clearAll);
        clearAll.innerHTML = `<i class="${ICONS.close}"></i>`;
        active.unshift(clearAll);
      }
      rows.push(active);
    }
    rows.forEach((row, n) => {
      if (n) bar.append(element('div', 'filter-row-break'));
      row.forEach((pill, i) => { pill.dataset.microtipPosition = i < 3 ? 'top-right' : 'top-left'; bar.append(pill); });
    });
    parent.insertBefore(bar, before);
  }

  /** Angeklickter Kreis: „7 um Dresden“; Klick hebt ihn auf, Liste und Karte zeigen wieder alles */
  circlePill() {
    const { filters } = this.o;
    const pill = element('div', 'filter-pill filter-pill-active filter-pill-circle', () => filters.clear('circle'));
    pill.dataset.category = 'circle';
    setTooltip(pill, appContext.i18n?.t('searchResults.clearFilters') || 'Clear filter');
    asButton(pill, { name: `${filters.label('circle', 'circle')}, ${pill.getAttribute('aria-label')}` });
    pill.innerHTML = `${filters.label('circle', 'circle')} <i class="${ICONS.close}"></i>`;
    return pill;
  }

  /** Platzhalter einer aktiven Kategorie: sieht aus wie ihre Pille ohne Auswahl, ausgegraut und ohne Funktion @param {typeof BAR[number]} category */
  slot({ icon }) {
    const slot = element('div', 'filter-pill filter-pill-passive filter-pill-slot');
    slot.setAttribute('aria-hidden', 'true');
    slot.innerHTML = `<i class="${icon}"></i>`;
    return slot;
  }

  /** @param {typeof BAR[number]} category @param {string} [value] nur dieser Wert (Mehrfachauswahl) */
  pill({ key, icon, label, fallback }, value) {
    const { filters } = this.o;
    const active = value ? [value] : filters.active(key);
    const isBookmarks = key === 'bookmarks';
    const name = appContext.i18n?.t(`filter.${label}`) || fallback;

    const pill = element('div', `filter-pill ${active.length ? 'filter-pill-active' : 'filter-pill-passive'}`,
      () => { if (isBookmarks) filters.select('bookmarks', 'bookmarked'); else this.togglePopover(pill, key); });
    pill.dataset.category = key;
    if (value) pill.dataset.value = value;
    const hint = (appContext.i18n?.t('filter.tooltip') || '{name}').replace('{name}', name);   // „Favoriten-Filter“
    setTooltip(pill, isBookmarks ? `${hint} (${appContext.bookmarks?.getCount() || 0})` : hint);
    asButton(pill, { pressed: active.length > 0 });
    pill.innerHTML = active.length && !isBookmarks ? this.activeHtml(key, active, icon) : `<i class="${icon}"></i>`;   // ohne Auswahl: Name nur im Tooltip
    if (!active.length || isBookmarks) return pill;

    if (key === 'doorState') pill.classList.add(`filter-pill-${active[0]}`);
    pill.appendChild(element('i', `${ICONS.close} pill-clear-x`, () => { if (value) filters.deselect(key, value); else filters.clear(key); }));   // erst beim Überfahren, über dem Symbol (CSS)
    return pill;
  }

  /** Symbol + gewählter Wert @param {string} key @param {string[]} active @param {string} categoryIcon */
  activeHtml(key, active, categoryIcon) {
    const { filters } = this.o, [value] = active;
    if (key === 'country') {
      const code = AppConfig.getCountryCode(value);
      return `<span class="fi fi-${code} flag-in-pill"></span> ${code.toUpperCase()}`;
    }
    return `<i class="${filters.icon(key, value) || categoryIcon}"></i> ${filters.label(key, value)}`;
  }

  // ── Auswahl ─────────────────────────────────────────────────────────────

  /** @param {HTMLElement} pill @param {string} key */
  togglePopover(pill, key) {
    const wasOpen = document.querySelector(`.filter-popover[data-pill-category="${key}"]`);
    document.querySelectorAll('.filter-popover').forEach(p => p.remove());
    if (wasOpen) return;   // zweiter Klick auf dieselbe Pille schließt

    const { filters, focusSearch } = this.o;
    const popover = element('div', 'filter-popover');
    popover.dataset.pillCategory = key;
    const choose = (/** @type {() => void} */ action) => () => { action(); popover.remove(); focusSearch(); };

    const active = filters.active(key);
    filters.options(key).forEach(option => {
      const item = element('div', `filter-popover-item${active.includes(option) ? ' active' : ''}`, choose(() => filters.toggle(key, option)));
      item.innerHTML = this.optionHtml(key, option);
      asButton(item, { pressed: active.includes(option) });
      popover.appendChild(item);
    });
    document.body.appendChild(popover);
    this.placeAt(popover, pill);
    this.closeOnOutsideClick(popover, pill);
    arrowKeys(popover, () => { popover.remove(); pill.focus(); });
    if (pill.matches(':focus-visible')) /** @type {HTMLElement} */ (popover.querySelector('.active') ?? popover.firstElementChild).focus();   // mit der Tastatur geöffnet
  }

  /** @param {string} key @param {string} option */
  optionHtml(key, option) {
    const { filters, countInCountry } = this.o;
    const label = filters.label(key, option);
    if (key === 'country') {
      return `
          <span class="fi fi-${AppConfig.getCountryCode(option)}" style="margin-right: 8px;"></span>
          <span>${label}</span>
          <span class="country-total-count"> (${countInCountry(option)})</span>
        `;
    }
    const isToday = key === 'weekly' && option !== WEEKLY_ANY && Number(option) === todayWeekday();
    const icon = key === 'doorState' && option !== STATUS_ANY ? AppConfig.getStatusIcon(option === 'open')
      : isToday ? AppConfig.icons.ui.calendarDay                                     // heute: Kalendertag vorn
      : filters.icon(key, option) || (key === 'weekly' ? 'fas' : null);              // andere Tage: nur der Platz dafür
    const name = isToday ? ` role="img" aria-label="${appContext.i18n?.t('weekly.today') || 'heute'}"` : '';   // Vorleseprogramme
    return (icon ? `<i class="${icon}"${name} style="margin-right: 8px; width: 20px; text-align: center;"></i>` : '') + label;
  }

  /** @param {HTMLElement} popover @param {HTMLElement} pill */
  placeAt(popover, pill) {
    const rect = pill.getBoundingClientRect();
    popover.style.setProperty('--at-w', `${rect.width}px`);
    // Bei left/top 0 messen (CSS), sonst drückt der rechte Rand das Popover zusammen
    const pos = placePopover(rect, { width: popover.offsetWidth, height: popover.offsetHeight },
      { width: document.documentElement.clientWidth, height: window.innerHeight });
    popover.style.setProperty('--at-x', `${pos.left}px`);
    popover.style.setProperty('--at-y', `${pos.top}px`);
    popover.style.setProperty('--list-h', `${pos.maxHeight}px`);
  }

  /** @param {HTMLElement} popover @param {HTMLElement} pill */
  closeOnOutsideClick(popover, pill) {
    // In der Erfassungsphase: greift auch, wo ein Knopf den Klick für sich behält (andere Pille, ×, Überschriften); auch Blättern in der Liste schließt
    const events = ['click', 'wheel'];
    const onAct = (/** @type {Event} */ e) => {
      const target = /** @type {Element} */ (e.target);
      if (popover.isConnected && (popover.contains(target) || pill.contains(target))) return;
      events.forEach(type => document.removeEventListener(type, onAct, true));
      if (!popover.isConnected) return;   // schon geschlossen (Pille oder Auswahl)
      popover.remove();
      if (e.type === 'click' && !target.closest('.active-filters-section, input')) this.o.focusSearch();
    };
    events.forEach(type => document.addEventListener(type, onAct, { capture: true, passive: true }));
  }
}
