// @ts-check
// nearby-panel.js - „In der Nähe“ am Handy und Tablet: Panel (Anzahl im Umkreis, Ort, Regler) über der normalen Liste; darin alle Spaces nach Entfernung

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { radiusSliderHtml, connectSlider } from './nearby-radius.js';

/** @typedef {import('../shared/types.js').MakerSpace & { distance: number }} NearbySpace */

const SLIDE_MS = 250;   // Reglerzeile gleitet herein und hinaus
/** Unten ist die Zeile an der Pillenleiste abgeschnitten, oben bleibt der Schatten */
const HIDDEN = { transform: 'translateY(100%)', clipPath: 'inset(-40px 0 100% 0)' }, SHOWN = { transform: 'translateY(0)', clipPath: 'inset(-40px 0 0% 0)' };

/**
 * Gleiten über der Karte statt Höhe wachsen lassen: so ändert die Karte ihre Größe nur einmal und unsichtbar (kein Ruckeln).
 * Solange es läuft, liegt die Zeile frei über ihrem Platz (`is-sliding`).
 * @param {HTMLElement} el @param {boolean} opening @param {() => void} [done]
 */
function slide(el, opening, done) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return done?.();
  el.classList.add('is-sliding');
  el.animate(opening ? [HIDDEN, SHOWN] : [SHOWN, HIDDEN], { duration: SLIDE_MS, easing: opening ? 'ease-out' : 'ease-in', fill: 'forwards' })
    .finished.then(animation => { if (opening) { animation.cancel(); el.classList.remove('is-sliding'); } done?.(); }, () => {});
}

export class NearbyPanel {
  /**
   * @param {{ listingCore: import('../search/listing-core.js').ListingCore, radii: number[],
   *           onRadius: (radius: number) => void, onClose: () => void, onGrab?: () => void }} o
   */
  constructor(o) {
    this.o = o;
    /** @type {HTMLElement | null} */
    this.el = null;
  }

  get isOpen() { return this.el !== null; }

  /** Öffnen oder aktualisieren @param {{ spaces: NearbySpace[], radius: number, nearest?: number }} view */
  show({ spaces, radius, nearest }) {
    const opening = !this.el;
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.className = 'nearby-mobile-panel';
      // column-reverse im .search-container: letztes DOM-Kind = optisch oben (an der Karte)
      document.querySelector('.search-container')?.appendChild(this.el);
    }
    this.el.innerHTML = radiusSliderHtml(this.o.radii, radius, nearest);   // Trefferzahl und × stehen in der Orts-Pille (mobile-filter.js)
    connectSlider(this.el, { radii: this.o.radii, onPick: this.o.onRadius, onGrab: this.o.onGrab });
    if (opening) slide(this.el, true);
    this.fillList(spaces, radius);
  }

  close() {
    const el = this.el;
    this.el = null;
    if (el) slide(el, false, () => el.remove());
  }

  /** Alle Spaces nach Entfernung in die normale Liste setzen @param {NearbySpace[]} spaces @param {number} radius */
  fillList(spaces, radius) {
    const { listingCore } = this.o, { searchHeader } = appContext;
    const dropdown = document.getElementById('suggestions-dropdown');
    if (!searchHeader || !dropdown) return;

    dropdown.querySelectorAll('.listing-item, .country-group-header, .id-match-separator, .no-results, .nearby-empty').forEach(el => el.remove());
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
