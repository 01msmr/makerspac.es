// @ts-check
// result-list.js - Trefferliste unter der Suche (#suggestions-dropdown): Einträge nach Ländern gruppiert, Länder-Überschriften, Höhe

import { asButton } from '../shared/keyboard.js';
import { appContext } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { isMobileUI, isPhone } from '../shared/layout-mode.js';
import { openOverlayTab } from '../overlay/overlay-loader.js';

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */

const { ui: ICONS } = AppConfig.icons;
const MAX_ITEMS = 6;            // Desktop: höchstens so viele Einträge sichtbar …
const MAX_SCREEN_SHARE = 0.7;   // … und unten bleiben 30 % des Fensters frei
const { itemHeight: ITEM_HEIGHT } = AppConfig.settings;

/** @param {MakerSpace[]} locations @returns {[string, MakerSpace[]][]} größtes Land zuerst, darin von Nord nach Süd */
function groupByCountry(locations) {
  /** @type {Map<string, MakerSpace[]>} */
  const groups = new Map();
  for (const location of locations) {
    const country = location.loc?.country || 'Unknown';
    const group = groups.get(country);
    if (group) group.push(location); else groups.set(country, [location]);
  }
  for (const group of groups.values()) group.sort((a, b) => b.loc.lat - a.loc.lat);
  return [...groups].sort((a, b) => b[1].length - a[1].length);
}

export class ResultList {
  /**
   * @param {HTMLElement} el
   * @param {{ listingCore: import('./listing-core.js').ListingCore, zfill: (plz: string | number, country: string) => string,
   *           onItemClick: (location: MakerSpace) => void, focusSearch: () => void,
   *           getTerms: () => string[], clearTerms: () => void, hasFilters: () => boolean, clearFilters: () => void }} o
   */
  constructor(el, o) {
    this.el = el;
    this.o = o;
  }

  get items() { return /** @type {NodeListOf<HTMLElement>} */ (this.el.querySelectorAll('.listing-item')); }
  get isVisible() { return this.el.classList.contains('is-active'); }

  /** @param {MakerSpace[]} locations @param {MakerSpace | null} [idMatch] Treffer einer eingegebenen ID (steht über der Liste) */
  render(locations, idMatch = null) {
    const { listingCore, onItemClick } = this.o;
    // Verbindungslinie weg, BEVOR die Einträge verschwinden — sonst zeigt currentHoverItem auf ein entferntes Element (Linie nach 0,0)
    if (listingCore.currentHoverItem) {
      listingCore.clearConnection();
    }
    this.el.querySelectorAll('.listing-item, .country-group-header, .id-match-separator, .no-results').forEach(el => el.remove());
    listingCore.resetKeyboardNavigation();
    if (!idMatch && !locations.length) { this.el.appendChild(this.emptyMessage()); return; }

    const fragment = document.createDocumentFragment();
    if (idMatch) {
      const header = document.createElement('div');
      header.className = 'country-group-header id-match-header';
      header.innerHTML = '<span class="country-title-content">exact ID found:</span>';
      fragment.append(header, this.item(idMatch));
    }
    for (const [country, group] of groupByCountry(locations)) {
      fragment.append(this.countryHeader(country, group.length), ...group.map(location => this.item(location)));
    }
    this.el.appendChild(fragment);
    listingCore.setupItemListeners(this.el, { onItemClick, connectionWeight: AppConfig.settings.connectionWeightSearch });
    if (listingCore.stickyId != null) listingCore.setSticky(listingCore.stickyId);   // Popup noch offen: Linie und Tastaturplatz am neuen Eintrag
  }

  /** Kein Treffer: sagen, woran es liegt, und den Weg heraus anbieten (nur Knöpfe, die auch etwas ändern) */
  emptyMessage() {
    const { getTerms, clearTerms, hasFilters, clearFilters } = this.o;
    const t = (/** @type {string} */ key) => appContext.i18n?.t(`searchResults.${key}`) || key;
    const box = Object.assign(document.createElement('div'), { className: 'no-results' });
    box.setAttribute('role', 'status');
    const terms = getTerms();
    box.append(Object.assign(document.createElement('p'), { textContent: t('noResults') + (terms.length ? `: ${terms.join(', ')}` : '') }));
    for (const [isUseful, key, action] of /** @type {[boolean, string, () => void][]} */ ([[terms.length > 0, 'clearTerms', clearTerms], [hasFilters(), 'clearFilters', clearFilters]])) {
      if (!isUseful) continue;
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'no-results-btn', textContent: t(key) });
      button.addEventListener('click', e => { e.stopPropagation(); action(); });
      box.append(button);
    }
    const add = Object.assign(document.createElement('button'), { type: 'button', className: 'no-results-add', textContent: t('addSpace') });
    add.addEventListener('click', e => { e.stopPropagation(); openOverlayTab('addspace'); });
    const question = document.createElement('p');
    question.append(`${t('addSpaceQuestion')} `, add);   // nur „Trag ihn ein“ ist der Link
    box.append(question);
    return box;
  }

  /** @param {MakerSpace} location */
  item(location) {
    return this.o.listingCore.createItem(location, { showDistance: false, showBookmark: true, showStreet: true, showFlag: false, zfill: this.o.zfill });
  }

  /** Land, mittig in Versalien. Ohne Länderfilter: Name unterstrichen (Klick filtert), Trefferzahl, Pfeile zum Nachbarland ganz außen.
   *  Mit Länderfilter: die ganze Zeile blau, ein Klick hebt ihn auf. @param {string} country @param {number} count */
  countryHeader(country, count) {
    const isFiltered = appContext.routingManager?._activeCountryFilter === country;
    const header = document.createElement('div');
    header.className = `country-group-header country-header${isFiltered ? ' is-filtered' : ''}`;
    header.dataset.countryName = country;
    const name = appContext.i18n?.t(`countries.${country}`) || country;
    const caret = (/** @type {string} */ icon, /** @type {string} */ direction) => `<span class="country-nav-carets"><i class="${icon} country-nav-caret" data-direction="${direction}"></i></span>`;
    header.innerHTML = isFiltered ? `<span class="country-filter-name">${name}</span>` : `
        ${caret(ICONS.caretUp, 'prev')}
        <div class="country-title-content">
          <div class="country-filter-button" data-country="${country}" role="button" tabindex="0">
            <span class="country-filter-name">${name}</span>
          </div>
          <span class="country-count">${count}</span>
        </div>
        ${caret(ICONS.caretDown, 'next')}
      `;

    if (isFiltered) {
      asButton(header, { name: `${appContext.i18n?.t('searchResults.clearFilters') || 'Clear filter'}: ${name}`, pressed: true });
      header.addEventListener('click', (e) => {
        e.stopPropagation();
        appContext.searchHeader?.filters.clear('country');
        this.o.focusSearch();
      });
    }
    header.querySelector('.country-filter-button')?.addEventListener('click', (e) => {
      e.stopPropagation();
      appContext.routingManager?.applyCountryFilter(country);
      this.o.focusSearch();
    });
    header.querySelectorAll('.country-nav-caret').forEach(caretEl => caretEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.scrollToNeighbour(header, /** @type {HTMLElement} */ (caretEl).dataset.direction === 'next' ? 1 : -1);
    }));
    return header;
  }

  /** @param {HTMLElement} header @param {1 | -1} step */
  scrollToNeighbour(header, step) {
    const headers = /** @type {HTMLElement[]} */ ([...this.el.querySelectorAll('.country-group-header:not(.id-match-header)')]);
    const target = headers[headers.indexOf(header) + step];
    // Nicht target.offsetTop: eine oben haftende Überschrift meldet ihre haftende Lage, nicht ihren Platz in der Liste
    const first = /** @type {HTMLElement | null} */ (target?.nextElementSibling);
    if (first) this.el.scrollTo({ top: first.offsetTop - target.offsetHeight, behavior: 'instant' });
  }

  scrollToTop() {
    this.el.scrollTo({ top: 0, behavior: isPhone() ? 'instant' : 'smooth' });
    this.o.listingCore.keyboardIndex = -1;   // nichts gewählt: ↓ nimmt den ersten Eintrag (0 übersprang ihn)
  }

  /** @param {boolean} visible */
  setVisible(visible) {
    this.el.classList.toggle('is-active', visible);
    this.el.closest('.dropdown-wrap')?.classList.toggle('is-active', visible);   // Handy/Tablet: Sichtbarkeit der Nav-Spalte
    if (visible) this.fitHeight();
  }

  /** Desktop: ganze Einträge zeigen; Handy/Tablet: Höhe steht im CSS (Raster) */
  fitHeight() {
    if (isMobileUI()) { this.el.classList.remove('is-fitted'); return; }
    const style = getComputedStyle(this.el);
    const paddingTop = parseFloat(style.paddingTop) || 0;
    const stickyHeader = (parseFloat(style.scrollPaddingTop) || 0) - paddingTop;
    // content-box: Höhe des Elements = max-height + padding
    const room = window.innerHeight * MAX_SCREEN_SHARE - this.el.getBoundingClientRect().top - paddingTop - stickyHeader;
    const items = Math.max(1, Math.min(MAX_ITEMS, Math.floor(room / ITEM_HEIGHT)));
    this.el.style.setProperty('--list-h', `${stickyHeader + items * ITEM_HEIGHT}px`);
    this.el.classList.add('is-fitted');
  }
}
