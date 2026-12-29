// @ts-check
// search-counter.js - Trefferzahl (Pille im Suchfeld) und in der Karte (Handy) der Chip „zoom“

import { appContext } from '../shared/app-context.js';
import { asButton } from '../shared/keyboard.js';

export class SearchCounter {
  /**
   * @param {{ getTerms: () => string[], isClearable: () => boolean, onClear: () => void, isZoomShown: () => boolean, hideZoom: () => void }} o
   *   getTerms = aktive Suchbegriffe (Pillen + Text); Tippen auf Zahl oder Chips löscht sie (oder die Auswahl eines Listen-Links), die Filter bleiben
   */
  constructor(o) {
    this.o = o;
    this.bar = document.getElementById('search-counter');
    this.mapTerms = document.getElementById('map-terms');
    this.bar?.addEventListener('click', (e) => { e.stopPropagation(); if (o.isClearable()) o.onClear(); });
  }

  /** @param {number} count */
  update(count) {
    const isClearable = this.o.isClearable();
    let label = `${count} ${appContext.i18n?.spacesWord(count) || 'makerspaces'}`;
    // beim × auch sagen, was der Klick tut: er löscht nur den Suchbegriff, die Filter bleiben
    if (isClearable && this.o.getTerms().length) label += ` – ${appContext.i18n?.t('searchResults.clearTerms') || 'clear search term'}?`;
    if (this.bar) {
      this.bar.innerHTML = count + '<span class="counter-x" aria-hidden="true"></span>';
      this.bar.classList.add('visible');
      this.bar.classList.toggle('is-pill', count > 99);
      this.bar.classList.toggle('is-clearable', isClearable);
      this.bar.classList.toggle('has-results', count > 0);
      this.bar.setAttribute('aria-label', label);
      this.bar.setAttribute('role', 'tooltip');
      if (isClearable) asButton(this.bar); else this.bar.removeAttribute('tabindex');
      this.bar.setAttribute('data-microtip-position', 'bottom-left');
    }
    this.renderTerms();
  }

  /** Handy, Zoom-Anzeige an: Chip „zoom“ in der Karte, Tippen schaltet sie aus (Suchbegriffe stehen in der Filterzeile, mobile-filter.js) */
  renderTerms() {
    if (!this.mapTerms) return;
    const chip = (/** @type {string} */ text, className = 'map-term') => Object.assign(document.createElement('span'), { className, textContent: text });
    this.mapTerms.replaceChildren();
    if (!this.o.isZoomShown()) return;
    const zoom = chip('zoom', 'map-term map-term-tool');
    asButton(zoom);
    zoom.addEventListener('click', (e) => { e.stopPropagation(); this.o.hideZoom(); });
    this.mapTerms.appendChild(zoom);
  }
}
