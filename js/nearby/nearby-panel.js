// @ts-check
// nearby-panel.js - „In der Nähe“ auf dem Handy: kompaktes Panel (Anzahl, Ort, Umkreis) über der normalen Liste, Treffer in der Liste

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { radiusSliderHtml, connectSlider } from './nearby-radius.js';
import { closeButtonHtml } from '../shared/close-button.js';

export class NearbyPanel {
  /**
   * @param {{ listingCore: import('../search/listing-core.js').ListingCore, radii: number[],
   *           onRadius: (radius: number) => void, onStep: (delta: number) => void, onClose: () => void, onGrab?: () => void }} o
   */
  constructor(o) {
    this.o = o;
    /** @type {HTMLElement | null} */
    this.el = null;
  }

  get isOpen() { return this.el !== null; }

  /** Öffnen oder aktualisieren @param {{ spaces: import('./nearby-popover.js').NearbySpace[], radius: number, place: string, nearest?: number }} view */
  show({ spaces, radius, place, nearest }) {
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.className = 'nearby-mobile-panel';
      // column-reverse im .search-container: letztes DOM-Kind = optisch oben (an der Karte)
      document.querySelector('.search-container')?.appendChild(this.el);
    }
    const t = (/** @type {string} */ k) => appContext.i18n?.t(`nearbySpaces.${k}`);
    this.el.innerHTML = `
      <div class="nearby-mobile-row-top">
        <span class="nearby-mobile-title"><b>${spaces.length} ${appContext.i18n?.spacesWord(spaces.length) || 'Makerspaces'}</b>&nbsp;${t('nearLocation') || 'nahe'}&nbsp;<span class="nearby-mobile-place"></span></span>
        ${closeButtonHtml(appContext.i18n?.t('close') || 'close', 'nearby-mobile-close')}
      </div>
      ${radiusSliderHtml(this.o.radii, radius, nearest)}
    `;
    this.setPlace(place);
    this.el.querySelector('.nearby-mobile-close')?.addEventListener('click', () => this.o.onClose());
    connectSlider(this.el, { radii: this.o.radii, onPick: this.o.onRadius, onStep: this.o.onStep, onGrab: this.o.onGrab });
    this.fillList(spaces);
  }

  /** @param {string} place */
  setPlace(place) {
    const el = this.el?.querySelector('.nearby-mobile-place');
    if (el) el.textContent = place;
  }

  close() {
    this.el?.remove();
    this.el = null;
  }

  /** Treffer (nach Entfernung) in die normale Liste setzen @param {import('./nearby-popover.js').NearbySpace[]} spaces */
  fillList(spaces) {
    const { listingCore } = this.o, { searchHeader } = appContext;
    const dropdown = document.getElementById('suggestions-dropdown');
    if (!searchHeader || !dropdown) return;

    dropdown.querySelectorAll('.listing-item, .country-group-header, .id-match-separator, .nearby-empty').forEach(el => el.remove());
    // showStreet: Das Handy-CSS versteckt die erste Adresszeile (result-list.css: address-lines > div:first-child); ohne Straße träfe es die PLZ-Zeile.
    dropdown.append(...spaces.map(space => listingCore.createItem(space, {
      distanceLine: true, distance: space.distance, showBookmark: true, showStreet: true, showFlag: true, zfill: searchHeader.zfill
    })));
    dropdown.classList.add('is-active');
    searchHeader.counter.update(spaces.length);

    // Tippen → Popup, wie in der Suchliste
    listingCore.setupItemListeners(dropdown, {
      onItemClick: (/** @type {any} */ location) => searchHeader.handleItemClick(location),
      connectionWeight: AppConfig.settings.connectionWeightSearch
    });
  }
}
