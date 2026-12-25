// @ts-check
// search-counter.js - Trefferzahl (Pille im Suchfeld, Handy: in der Karte) und Suchbegriffe als Chips in der Karte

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
    this.map = document.getElementById('map-counter');
    this.mapTerms = document.getElementById('map-terms');
    for (const el of [this.bar, document.getElementById('map-status')]) {
      el?.addEventListener('click', (e) => { e.stopPropagation(); if (o.isClearable()) o.onClear(); });
    }
  }

  /** @param {number} count */
  update(count) {
    const isClearable = this.o.isClearable();
    let label = `${count} ${appContext.i18n?.t('nearbySpaces.makerspaces') || 'makerspaces'}`;
    // beim × auch sagen, was der Klick tut: er löscht nur den Suchbegriff, die Filter bleiben
    if (isClearable && this.o.getTerms().length) label += ` – ${appContext.i18n?.t('searchResults.clearTerms') || 'clear search term'}?`;
    for (const el of [this.bar, this.map]) {
      if (!el) continue;
      el.classList.add('visible');
      el.classList.toggle('is-pill', count > 99);
      el.classList.toggle('is-clearable', isClearable);
      el.setAttribute('aria-label', label);
    }
    if (this.bar) {
      this.bar.innerHTML = count + '<span class="counter-x" aria-hidden="true"></span>';
      this.bar.classList.toggle('has-results', count > 0);
      this.bar.setAttribute('role', 'tooltip');
      if (isClearable) asButton(this.bar); else this.bar.removeAttribute('tabindex');
      this.bar.setAttribute('data-microtip-position', 'bottom-left');
    }
    if (this.map) this.map.textContent = String(count);
    this.renderTerms();
  }

  /** Handy: aktive Suchbegriffe als schwarze Chips vor dem Zähler; Zoom-Anzeige an: Chip „zoom“ hinten, Tippen schaltet sie aus */
  renderTerms() {
    if (!this.mapTerms) return;
    const chip = (/** @type {string} */ text, className = 'map-term') => Object.assign(document.createElement('span'), { className, textContent: text });
    this.mapTerms.replaceChildren(...this.o.getTerms().map(text => chip(text)));
    if (!this.o.isZoomShown()) return;
    const zoom = chip('zoom', 'map-term map-term-tool');
    asButton(zoom);
    zoom.addEventListener('click', (e) => { e.stopPropagation(); this.o.hideZoom(); });
    this.mapTerms.appendChild(zoom);
  }
}
