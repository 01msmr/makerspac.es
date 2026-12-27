// @ts-check
// category-bar.js - Filter-Leiste unter dem Suchfeld (Desktop/Tablet): eine Pille je Kategorie, Klick öffnet die Auswahl. Logik: category-filters.js

import { appContext } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { todayWeekday } from '../data/date-utils.js';
import { WEEKLY_ANY, STATUS_ANY } from './filter-config.js';
import { placePopover } from '../shared/layout-mode.js';
import { arrowKeys, asButton } from '../shared/keyboard.js';

const { ui: ICONS } = AppConfig.icons;

/** Reihenfolge in der Leiste; Name = filter.<label> in lang.json */
const BAR = [
  { key: 'bookmarks', icon: ICONS.bookmarkFilled, label: 'bookmarks', fallback: 'Bookmarks' },
  { key: 'style',     icon: ICONS.peopleGroup,    label: 'style',     fallback: 'Style' },
  { key: 'doorState', icon: ICONS.doorOpen,       label: 'status',    fallback: 'Status' },
  { key: 'weekly',    icon: ICONS.calendarDay,    label: 'weekly',    fallback: 'Meeting' },
  { key: 'workshops', icon: ICONS.workshops,      label: 'workshops', fallback: 'Werkstätten' },
  { key: 'country',   icon: ICONS.flag,           label: 'country',   fallback: 'Country' },
];

/** @param {string} tag @param {string} className @param {(() => void) | null} [onClick] */
function element(tag, className, onClick) {
  const el = document.createElement(tag);
  el.className = className;
  if (onClick) el.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
  return el;
}

/** @param {HTMLElement} el @param {string} text @param {string} position */
function setTooltip(el, text, position) {
  el.setAttribute('aria-label', text);
  el.setAttribute('role', 'tooltip');
  el.setAttribute('data-microtip-position', position);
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
    const categories = [...this.extra, ...BAR];
    const pills = categories.map((category, i) => this.pill(category, i < categories.length / 2 ? 'top-right' : 'top-left'));
    if (filters.active('circle').length) pills.push(this.circlePill());
    const active = pills.filter(pill => pill.classList.contains('filter-pill-active'));
    bar.append(...pills.filter(pill => !active.includes(pill)));   // erste Zeile: was noch zur Wahl steht
    if (active.length) {                                          // zweite Zeile: „alles löschen“, dann was gerade filtert
      const clearAll = element('div', 'filter-pill filter-pill-clear-all', onClearAll);
      setTooltip(clearAll, appContext.i18n?.t('filter.clearAll') || 'Clear all filters', 'top-right');
      asButton(clearAll);
      clearAll.innerHTML = `<i class="${ICONS.close}"></i>`;
      active.forEach((pill, i) => pill.setAttribute('data-microtip-position', i < 2 ? 'top-right' : 'top-left'));
      bar.append(element('div', 'filter-row-break'), clearAll, ...active);
    }
    parent.insertBefore(bar, before);
  }

  /** Angeklickter Kreis: „7 um Dresden“; Klick hebt ihn auf, Liste und Karte zeigen wieder alles */
  circlePill() {
    const { filters } = this.o;
    const pill = element('div', 'filter-pill filter-pill-active filter-pill-circle', () => filters.clear('circle'));
    pill.dataset.category = 'circle';
    setTooltip(pill, appContext.i18n?.t('searchResults.clearFilters') || 'Clear filter', 'top-right');
    asButton(pill, { name: `${filters.label('circle', 'circle')}, ${pill.getAttribute('aria-label')}` });
    pill.innerHTML = `<i class="${ICONS.close} pill-clear-x"></i>${filters.label('circle', 'circle')}`;
    return pill;
  }

  /** @param {typeof BAR[number]} category @param {string} tooltipPosition */
  pill({ key, icon, label, fallback }, tooltipPosition) {
    const { filters } = this.o;
    const active = filters.active(key);
    const isBookmarks = key === 'bookmarks';
    const name = appContext.i18n?.t(`filter.${label}`) || fallback;

    const pill = element('div', `filter-pill ${active.length ? 'filter-pill-active' : 'filter-pill-passive'}`,
      () => { if (isBookmarks) filters.select('bookmarks', 'bookmarked'); else this.togglePopover(pill, key); });
    pill.dataset.category = key;
    const hint = (appContext.i18n?.t('filter.tooltip') || '{name}').replace('{name}', name);   // „Favoriten-Filter“
    setTooltip(pill, isBookmarks ? `${hint} (${appContext.bookmarks?.getCount() || 0})` : hint, tooltipPosition);
    asButton(pill, { pressed: active.length > 0 });
    pill.innerHTML = active.length && !isBookmarks ? this.activeHtml(key, active, icon) : `<i class="${icon}"></i>`;   // ohne Auswahl: Name nur im Tooltip
    if (!active.length) return pill;

    if (key === 'doorState') pill.classList.add(`filter-pill-${active[0]}`);
    pill.prepend(element('i', `${ICONS.close} pill-clear-x`, () => filters.clear(key)));   // anstelle des Symbols der Kategorie
    return pill;
  }

  /** Gewählter Wert; mehrere: „Wert +N“ @param {string} key @param {string[]} active @param {string} _categoryIcon für Werte ohne Text (nearest-mode.js) */
  activeHtml(key, active, _categoryIcon) {
    const { filters } = this.o, [value] = active;
    if (key === 'country') {
      const code = AppConfig.getCountryCode(value);
      return `<span class="fi fi-${code} flag-in-pill"></span> ${code.toUpperCase()}`;
    }
    return `${filters.label(key, value)}${active.length > 1 ? ` +${active.length - 1}` : ''}`;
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

    const none = element('div', 'filter-popover-item filter-clear-option', choose(() => filters.clear(key)));
    const all = appContext.i18n?.t('filter.all') || 'All';
    none.innerHTML = `<i class="fas fa-times pill-clear-x"></i>${all}`;   // dasselbe × wie an der Pille
    asButton(none, { name: all });
    popover.appendChild(none);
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
    popover.style.minWidth = rect.width + 'px';
    // Bei left/top 0 messen (CSS), sonst drückt der rechte Rand das Popover zusammen
    const pos = placePopover(rect, { width: popover.offsetWidth, height: popover.offsetHeight },
      { width: document.documentElement.clientWidth, height: window.innerHeight });
    popover.style.left = pos.left + 'px';
    popover.style.top = pos.top + 'px';
    popover.style.maxHeight = pos.maxHeight + 'px';
  }

  /** @param {HTMLElement} popover @param {HTMLElement} pill */
  closeOnOutsideClick(popover, pill) {
    const onClick = (/** @type {MouseEvent} */ e) => {
      const target = /** @type {Node} */ (e.target);
      if (popover.isConnected && (popover.contains(target) || pill.contains(target))) return;
      document.removeEventListener('click', onClick);
      if (!popover.isConnected) return;   // schon geschlossen (Pille oder Auswahl)
      popover.remove();
      this.o.focusSearch();
    };
    setTimeout(() => document.addEventListener('click', onClick), 100);
  }
}
