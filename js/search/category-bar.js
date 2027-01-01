// @ts-check
// category-bar.js - Filter-Leiste unter dem Suchfeld (Desktop/Tablet): eine Pille je Kategorie, Klick öffnet die Auswahl. Logik: category-filters.js

import { appContext, tr } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { todayWeekday } from '../data/date-utils.js';
import { WEEKLY_ANY, STATUS_ANY } from './filter-config.js';
import { placePopover } from '../shared/layout-mode.js';
import { arrowKeys, asButton } from '../shared/keyboard.js';

const { ui: ICONS } = AppConfig.icons;

/** Symbol und Name je Kategorie; Name = filter.<label> in lang.json. Die Reihenfolge kommt aus filter-config.js */
const LOOK = {
  country:   { icon: ICONS.flag,           label: 'country' },
  doorState: { icon: ICONS.doorOpen,       label: 'status' },
  style:     { icon: ICONS.peopleGroup,    label: 'style' },
  workshops: { icon: ICONS.workshops,      label: 'workshops' },
  weekly:    { icon: ICONS.calendarDay,    label: 'weekly' },
  bookmarks: { icon: ICONS.bookmarkFilled, label: 'bookmarks' },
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

/** Sprechblase eines Chips, dessen Klick ihn entfernt: was er ist, dahinter abgesetzt „löschen“. Zwei Teile, eine microtip-Blase (::after) kann nur eine Farbe
 *  @param {HTMLElement} chip @param {string} what */
function removeTip(chip, what) {
  const action = tr('searchResults.clear');
  asButton(chip, { name: `${what} ${action}` });
  const tip = element('span', 'chip-tip');
  tip.setAttribute('aria-hidden', 'true');
  tip.append(Object.assign(element('span', ''), { textContent: what }), Object.assign(element('span', 'chip-tip-action'), { textContent: action }));
  chip.append(tip);
}

/** „MO“, „TU“ … in der gewählten Sprache; 0 = Sonntag @param {number} day */
function shortDay(day) {
  const lang = appContext.i18n?.currentLang || 'en';
  const name = new Intl.DateTimeFormat(lang, { weekday: 'short', timeZone: 'UTC' }).format(Date.UTC(2024, 0, 7 + day));   // 7.1.2024 war ein Sonntag
  return name.replace('.', '').slice(0, 2).toLocaleUpperCase(lang);
}

/** Inhalt des runden Knopfs für einen gewählten Wert (Desktop-Leiste und Mobile-Chips): Flagge, Wochentag oder Symbol
 *  @param {string} key @param {string} value @param {string} categoryIcon @param {string} [flagClass] */
export function valueHtml(key, value, categoryIcon, flagClass = 'flag-in-pill') {
  const mark = key === 'circle' && appContext.searchFilter?.circle?.mark;
  if (mark) return mark.html;
  if (key === 'country') return `<span class="fi fi-${AppConfig.getCountryCode(value)} ${flagClass}"></span>`;
  if (key === 'weekly' && value !== WEEKLY_ANY) return `<span class="pill-day">${shortDay(Number(value))}</span>`;
  return `<i class="${(key !== 'weekly' && appContext.searchHeader?.filters.icon(key, value)) || categoryIcon}"></i>`;
}

/** Das Auswahlfenster an einer Pille; zweiter Klick auf dieselbe schließt
 *  @param {HTMLElement} anchor @param {string} key @param {{ html: string, active: boolean, pick: () => void }[]} entries @param {() => void} [dismissed] */
function openPopover(anchor, key, entries, dismissed = () => {}) {
  const wasOpen = document.querySelector(`.filter-popover[data-pill-category="${key}"]`);
  document.querySelectorAll('.filter-popover').forEach(p => p.remove());
  if (wasOpen) return;
  const popover = element('div', 'filter-popover');
  popover.dataset.pillCategory = key;
  for (const { html, active, pick } of entries) {
    const item = element('div', `filter-popover-item${active ? ' active' : ''}`, () => { pick(); popover.remove(); });
    item.innerHTML = html;
    asButton(item, { pressed: active });
    popover.appendChild(item);
  }
  document.body.appendChild(popover);
  placeAt(popover, anchor);
  closeOnOutsideClick(popover, anchor, dismissed);
  arrowKeys(popover, () => { popover.remove(); anchor.focus(); });
  if (anchor.matches(':focus-visible')) /** @type {HTMLElement} */ (popover.querySelector('.active') ?? popover.firstElementChild).focus();   // mit der Tastatur geöffnet
}

/** @param {HTMLElement} popover @param {HTMLElement} pill */
function placeAt(popover, pill) {
  const rect = pill.getBoundingClientRect();
  popover.style.setProperty('--at-w', `${rect.width}px`);
  // Bei left/top 0 messen (CSS), sonst drückt der rechte Rand das Popover zusammen
  const pos = placePopover(rect, { width: popover.offsetWidth, height: popover.offsetHeight },
    { width: document.documentElement.clientWidth, height: window.innerHeight });
  popover.style.setProperty('--at-x', `${pos.left}px`);
  popover.style.setProperty('--at-y', `${pos.top}px`);
  popover.style.setProperty('--list-h', `${pos.maxHeight}px`);
}

/** @param {HTMLElement} popover @param {HTMLElement} pill @param {() => void} dismissed nach einem Klick ins Freie */
function closeOnOutsideClick(popover, pill, dismissed) {
  // In der Erfassungsphase: greift auch, wo ein Knopf den Klick für sich behält (andere Pille, ×, Überschriften); auch Blättern in der Liste schließt
  const events = ['click', 'wheel'];
  const onAct = (/** @type {Event} */ e) => {
    const target = /** @type {Element} */ (e.target);
    if (popover.isConnected && (popover.contains(target) || pill.contains(target))) return;
    events.forEach(type => document.removeEventListener(type, onAct, true));
    if (!popover.isConnected) return;   // schon geschlossen (Pille oder Auswahl)
    popover.remove();
    if (e.type === 'click' && !target.closest('.active-filters-section, input')) dismissed();
  };
  events.forEach(type => document.addEventListener(type, onAct, { capture: true, passive: true }));
}

export class CategoryBar {
  /**
   * @param {{ filters: import('./category-filters.js').CategoryFilters, before: HTMLElement,
   *           countInCountry: (country: string) => number, onClearAll: () => void, focusSearch: () => void }} o  before = Element, vor dem die Leiste steht
   */
  constructor(o) {
    this.o = o;
    /** weitere Kategorien vorn in der Leiste (nearest-mode.js) @type {typeof BAR} */ this.extra = [];
    /** Bewegung der Kreise: nachgeladen, beim Start bewegt sich nichts @type {typeof import('./pill-motion.js') | null} */ this.motion = null;
    import('./pill-motion.js').then(m => { this.motion = m; });
  }

  /** Auswahlfenster und Lösch-Sprechblase auch für die Brotkrumen (region-layer.js, importfrei) */
  popover = openPopover;
  placeAt = placeAt;
  removeTip = removeTip;

  /** Leiste neu aufbauen (nach jeder Änderung von Auswahl, Sprache oder Favoriten) */
  render() {
    const { filters, before, onClearAll } = this.o;
    const parent = /** @type {HTMLElement} */ (before.parentElement);
    const old = parent.querySelector('.active-filters-section');
    const moved = this.motion?.places(old);
    old?.remove();

    const bar = element('div', 'active-filters-section');
    const categories = [...this.extra, ...BAR];
    // zweite Zeile: je gewähltem Wert ein Kreis, der Umkreis mit Ort und km als Text; die Merkliste schaltet oben an ihrem Platz
    const crumbs = appContext.regions?.crumbs() ?? null;   // Länder und Regionen: eine Brotkrumen-Zeile statt ihrer Chips
    const chosen = categories.filter(c => c.key !== 'bookmarks' && !(crumbs && c.key === 'country'));
    const active = chosen.flatMap(category => filters.active(category.key)
      .map(value => (category.key === 'radius' ? this.pill(category) : this.chip(category, value))));
    if (filters.active('circle').length && !(crumbs && appContext.searchFilter?.circle?.mark)) active.push(this.circlePill());
    active.sort((a, b) => filters.rank(a.dataset.category ?? '', a.dataset.value) - filters.rank(b.dataset.category ?? '', b.dataset.value));
    active.forEach(pill => { pill.dataset.anim = `${pill.dataset.category}:${pill.dataset.value ?? ''}`; });
    // erste Zeile: die Knöpfe, immer alle am selben Platz
    const rows = [categories.map(category => this.knob(category))];
    if (active.length) {
      if (active.length + (crumbs?.querySelector('.region-crumb-x') ? 1 : 0) > 1) {   // „alles löschen“ davor erst, wenn es mehr entfernt als der eine Kreis
        const clearAll = element('div', 'filter-pill filter-pill-round filter-pill-clear-all', onClearAll);
        clearAll.dataset.anim = 'clear-all';
        setTooltip(clearAll, tr('filter.clearAll'));
        asButton(clearAll);
        clearAll.innerHTML = `<i class="${ICONS.close}"></i>`;
        active.unshift(clearAll);
      }
    }
    if (crumbs) active.unshift(crumbs);
    if (active.length) rows.push(active);
    rows.forEach((row, n) => {
      if (n) bar.append(element('div', 'filter-row-break'));
      row.forEach((pill, i) => { pill.dataset.microtipPosition = i < 3 ? 'top-right' : 'top-left'; bar.append(pill); });
    });
    parent.insertBefore(bar, before);
    if (old && moved) this.motion?.animate(bar, moved);
  }

  /** Knopf der ersten Zeile: öffnet die Auswahl und bleibt, wie er ist; die Merkliste ist selbst der Filter und zeigt ihn @param {typeof BAR[number]} category */
  knob(category) {
    const bookmarks = category.key === 'bookmarks';
    const pill = this.pill(category, bookmarks ? undefined : null);
    pill.classList.add('filter-pill-round', 'filter-knob');
    // der gestrichelte Umkreis heißt „ohne Ort“: mit Ort steht seine Pille unten
    if (category.key === 'radius' && this.o.filters.active('radius').length) pill.classList.remove('filter-pill-radius');
    if (bookmarks && pill.classList.contains('filter-pill-active')) pill.appendChild(element('i', `${ICONS.close} pill-clear-x`));   // nur Hinweis, der Klick schaltet ohnehin
    return pill;
  }

  /** Ein gewählter Wert als Kreis: Flagge, Wochentag oder Symbol; Klick hebt genau ihn auf @param {typeof BAR[number]} category @param {string} value */
  chip({ key, icon }, value) {
    const { filters } = this.o;
    const chip = element('div', 'filter-pill filter-pill-round filter-pill-active',
      () => { if (filters.isMulti(key)) filters.deselect(key, value); else filters.clear(key); });
    chip.dataset.category = key;
    chip.dataset.value = value;
    if (key === 'doorState') chip.classList.add(`filter-pill-${value}`);
    const label = filters.label(key, value);
    const what = (key === 'country' && appContext.i18n?.get(`countriesIn.${value}`)) || label;   // „in Deutschland“
    chip.innerHTML = `${valueHtml(key, value, icon)}<i class="${ICONS.close} pill-clear-x"></i>`;
    removeTip(chip, what);
    return chip;
  }

  /** Angeklickter Kreis: „7 um Dresden“; Klick hebt ihn auf, Liste und Karte zeigen wieder alles */
  circlePill() {
    const { filters } = this.o;
    const pill = element('div', 'filter-pill filter-pill-active filter-pill-circle', () => filters.clear('circle'));
    pill.dataset.category = 'circle';
    pill.innerHTML = `${filters.label('circle', 'circle')} <i class="${ICONS.close}"></i>`;
    removeTip(pill, filters.spoken('circle', 'circle').replace(/<[^>]*>/g, ''));   // „9 in Hamburg“ bringt Auszeichnung mit
    return pill;
  }

  /** Pille einer Kategorie (Knopf, Umkreis, Merkliste) @param {typeof BAR[number]} category @param {null} [none] null = ohne Auswahl zeigen */
  pill({ key, icon, label }, none) {
    const { filters } = this.o;
    const active = none === null ? [] : filters.active(key);
    const isBookmarks = key === 'bookmarks';
    const name = tr(`filter.${label}`);

    const pill = element('div', `filter-pill ${active.length ? 'filter-pill-active' : 'filter-pill-passive'}`,
      () => { if (isBookmarks) filters.select('bookmarks', 'bookmarked'); else if (active.length) filters.clear(key); else this.togglePopover(pill, key); });   // oben wird gewählt, unten aufgehoben
    pill.dataset.category = key;
    const hint = tr('filter.tooltip').replace('{name}', name);   // „Favoriten-Filter“
    setTooltip(pill, isBookmarks ? `${hint} (${appContext.bookmarks?.getCount() || 0})` : hint);
    asButton(pill, { pressed: active.length > 0 });
    pill.innerHTML = active.length ? this.activeHtml(key, icon) : `<i class="${icon}"></i>`;   // ohne Auswahl: Name nur im Tooltip
    if (!active.length || isBookmarks) return pill;

    pill.appendChild(element('i', `${ICONS.close} pill-clear-x`, () => filters.clear(key)));   // erst beim Überfahren, über dem Symbol (CSS)
    return pill;
  }

  /** Inhalt mit Auswahl: das Symbol; die Umkreis-Pille ergänzt Ort und km (nearest-bar.js) @param {string} _key @param {string} categoryIcon */
  activeHtml(_key, categoryIcon) { return `<i class="${categoryIcon}"></i>`; }

  // ── Auswahl ─────────────────────────────────────────────────────────────

  /** @param {HTMLElement} pill @param {string} key */
  togglePopover(pill, key) {
    const { filters, focusSearch } = this.o;
    const active = filters.active(key);
    openPopover(pill, key, filters.options(key).map(option => ({ html: this.optionHtml(key, option), active: active.includes(option), pick: () => { filters.toggle(key, option); focusSearch(); } })), focusSearch);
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
    const name = isToday ? ` role="img" aria-label="${tr('weekly.today')}"` : '';   // Vorleseprogramme
    return (icon ? `<i class="${icon}"${name} style="margin-right: 8px; width: 20px; text-align: center;"></i>` : '') + label;
  }
}
