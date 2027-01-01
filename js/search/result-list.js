// @ts-check
// result-list.js - Trefferliste unter der Suche (#suggestions-dropdown): Einträge nach Ländern gruppiert, Länder-Überschriften, Höhe

import { COMPLETE_LIST } from './listing-core.js';
import { asButton } from '../shared/keyboard.js';
import { appContext } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { isMobileUI, isPhone, afterPaint } from '../shared/layout-mode.js';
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

/** Einträge je Portion: am Handy 10 Seiten (2 × 3) */
const CHUNK = 60;
/** So lange laufen nach einer Kartenfahrt noch die Pins zu ihren Gruppen (Leaflet.markercluster) */
const PINS_MOVE_MS = 350;

export class ResultList {
  /**
   * @param {HTMLElement} el
   * @param {{ listingCore: import('./listing-core.js').ListingCore, zfill: (plz: string | number, country: string) => string,
   *           onItemClick: (location: MakerSpace) => void, focusSearch: () => void,
   *           getTerms: () => string[], hasFilters: () => boolean, clearAll: () => void }} o
   */
  constructor(el, o) {
    this.el = el;
    /** Noch nicht gebaute Einträge und Überschriften @type {(() => HTMLElement)[]} */ this._rest = [];
    // Wer die Liste anfasst, bekommt sie ganz
    for (const type of [COMPLETE_LIST, 'pointerdown', 'wheel']) el.addEventListener(type, () => this.complete(), { passive: true });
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
    this._rest = [];
    if (!idMatch && !locations.length) { this.el.appendChild(this.emptyMessage()); return; }

    /** @type {(() => HTMLElement)[]} */
    const parts = [];
    if (idMatch) {
      parts.push(() => {
        const header = document.createElement('div');
        header.className = 'country-group-header id-match-header';
        header.innerHTML = '<span class="country-title-content">exact ID found:</span>';
        return header;
      }, () => this.item(idMatch));
    }
    for (const [country, group] of groupByCountry(locations)) {
      parts.push(() => this.countryHeader(country, group.length), ...group.map(location => () => this.item(location)));
    }
    this._rest = parts;
    this._bind = this._last = undefined;
    this._append(CHUNK);
    this._bind = listingCore.setupItemListeners(this.el, { onItemClick, connectionWeight: AppConfig.settings.connectionWeightSearch });
    this._appendWhenStill();
  }

  /** Die nächsten Einträge anhängen @param {number} count */
  _append(count) {
    const rest = this._rest, { listingCore } = this.o;
    // Liste inzwischen anders belegt (z. B. „In der Nähe“): nichts mehr dazu
    if (!rest.length || (this._last && !this._last.isConnected)) return;
    const nodes = rest.splice(0, count).map(part => part());
    this.el.append(...nodes);
    this._last = nodes[nodes.length - 1];
    this._bind?.(nodes.filter(node => node.classList.contains('listing-item')));
    // Popup noch offen: Linie und Tastaturplatz am neuen Eintrag
    if (listingCore.stickyId != null && nodes.some(n => n.dataset.locationId === String(listingCore.stickyId))) listingCore.setSticky(listingCore.stickyId);
  }

  /** Der Rest in einem Stück, sobald Karte und Pins stehen: dann sieht man den Aufbau nicht. Häppchen je Bild ruckelten sichtbar. */
  _appendWhenStill() {
    const rest = this._rest;
    if (!rest.length) return;
    const wait = () => {
      if (rest !== this._rest) return;
      if (appContext.zoomManager?._isAutoZooming) afterPaint(wait);
      else setTimeout(() => { if (rest === this._rest) this.complete(); }, PINS_MOVE_MS);
    };
    afterPaint(wait);
  }

  /** Alle noch fehlenden Einträge sofort */
  complete() { this._append(Infinity); }

  /** Kein Treffer: sagen, woran es liegt, und den Weg heraus anbieten (nur Knöpfe, die auch etwas ändern) */
  emptyMessage() {
    const { getTerms, hasFilters, clearAll } = this.o;
    const t = (/** @type {string} */ key) => appContext.i18n?.t(`searchResults.${key}`) || key;
    const box = Object.assign(document.createElement('div'), { className: 'no-results' });
    box.setAttribute('role', 'status');
    const terms = getTerms();
    box.append(Object.assign(document.createElement('p'), { textContent: t('noResults') + (terms.length ? `: ${terms.join(', ')}` : '') }));
    const filtered = hasFilters();
    if (terms.length || filtered) {   // ein Knopf; er nennt nur, was gesetzt ist
      const key = terms.length && filtered ? 'deleteBoth' : filtered ? 'deleteFilters' : 'deleteSearch';
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'no-results-btn', textContent: t(key) });
      button.addEventListener('click', e => { e.stopPropagation(); clearAll(); });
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
    return this.o.listingCore.createItem(location, { zfill: this.o.zfill });
  }

  /** Land, mittig in Versalien. Ohne Länderfilter: Name unterstrichen (Klick filtert), Trefferzahl, Pfeile zum Nachbarland ganz außen.
   *  Mit Länderfilter: die ganze Zeile schwarz, ein Klick hebt ihn auf. @param {string} country @param {number} count */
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
