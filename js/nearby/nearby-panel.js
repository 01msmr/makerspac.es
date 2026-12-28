// @ts-check
// nearby-panel.js - „In der Nähe“ am Handy und Tablet: Panel (Anzahl im Umkreis, Ort, Regler) über der normalen Liste; darin alle Spaces nach Entfernung

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { radiusSliderHtml, connectSlider } from './nearby-radius.js';
import { closeButtonHtml } from '../shared/close-button.js';

/** @typedef {import('../shared/types.js').MakerSpace & { distance: number }} NearbySpace */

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

  /** Öffnen oder aktualisieren @param {{ spaces: NearbySpace[], radius: number, place: string, nearest?: number }} view */
  show({ spaces, radius, place, nearest }) {
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.className = 'nearby-mobile-panel';
      // column-reverse im .search-container: letztes DOM-Kind = optisch oben (an der Karte)
      document.querySelector('.search-container')?.appendChild(this.el);
    }
    const t = (/** @type {string} */ k) => appContext.i18n?.t(`nearbySpaces.${k}`);
    const inside = spaces.filter(space => space.distance <= radius).length;
    this.el.innerHTML = `
      <div class="nearby-mobile-row-top">
        <span class="nearby-mobile-title"><b>${inside}<span class="nearby-mobile-word"> ${appContext.i18n?.spacesWord(inside) || 'Makerspaces'}</span></b>&nbsp;${t('nearLocation') || 'nahe'}&nbsp;<span class="nearby-mobile-place"></span></span>
        ${closeButtonHtml(appContext.i18n?.t('close') || 'close', 'nearby-mobile-close')}
      </div>
      ${radiusSliderHtml(this.o.radii, radius, nearest)}
    `;
    this.setPlace(place);
    this.el.querySelector('.nearby-mobile-close')?.addEventListener('click', () => this.o.onClose());
    connectSlider(this.el, { radii: this.o.radii, onPick: this.o.onRadius, onStep: this.o.onStep, onGrab: this.o.onGrab });
    this.fillList(spaces, radius);
  }

  /** @param {string} place */
  setPlace(place) {
    const el = this.el?.querySelector('.nearby-mobile-place');
    if (!el) return;
    const [, plz = place, town = ''] = /^(\d{4,5})( .*)$/.exec(place) ?? [];   // Ort einzeln: hochkant am Tablet bleibt nur die PLZ
    el.replaceChildren(plz, Object.assign(document.createElement('span'), { className: 'nearby-mobile-town', textContent: town }));
  }

  close() {
    this.el?.remove();
    this.el = null;
  }

  /** Alle Spaces nach Entfernung in die normale Liste setzen @param {NearbySpace[]} spaces @param {number} radius */
  fillList(spaces, radius) {
    const { listingCore } = this.o, { searchHeader } = appContext;
    const dropdown = document.getElementById('suggestions-dropdown');
    if (!searchHeader || !dropdown) return;

    dropdown.querySelectorAll('.listing-item, .country-group-header, .id-match-separator, .nearby-empty').forEach(el => el.remove());
    // showStreet: Das Handy-CSS versteckt die erste Adresszeile (result-list.css: address-lines > div:first-child); ohne Straße träfe es die PLZ-Zeile.
    dropdown.append(...spaces.map(space => {
      const item = listingCore.createItem(space, {
        distanceLine: true, distance: space.distance, showBookmark: true, showStreet: true, showFlag: true, zfill: searchHeader.zfill
      });
      item.classList.toggle('is-outside', space.distance > radius);
      return item;
    }));
    dropdown.classList.add('is-active');
    searchHeader.counter.update(spaces.filter(space => space.distance <= radius).length);

    // Tippen → Popup, wie in der Suchliste
    listingCore.setupItemListeners(dropdown, {
      onItemClick: (/** @type {any} */ location) => searchHeader.handleItemClick(location),
      connectionWeight: AppConfig.settings.connectionWeightSearch
    });
  }
}
