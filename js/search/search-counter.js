// @ts-check
// search-counter.js - Trefferzahl (Pille im Suchfeld) (Suchbegriffe stehen am Handy in der Filterzeile, mobile-filter.js)

import { appContext, tr } from '../shared/app-context.js';
import { asButton } from '../shared/keyboard.js';

export class SearchCounter {
  /**
   * @param {{ getTerms: () => string[], isClearable: () => boolean, onClear: () => void }} o
   *   getTerms = aktive Suchbegriffe (Pillen + Text); Tippen auf Zahl oder Chips löscht sie (oder die Auswahl eines Listen-Links), die Filter bleiben
   */
  constructor(o) {
    this.o = o;
    this.bar = document.getElementById('search-counter');
    this.bar?.addEventListener('click', (e) => { e.stopPropagation(); if (o.isClearable()) o.onClear(); });
  }

  /** @param {number} count */
  update(count) {
    const isClearable = this.o.isClearable();
    let label = `${count} ${appContext.i18n?.spacesWord(count) || 'makerspaces'}`;
    // beim × auch sagen, was der Klick tut: er löscht nur den Suchbegriff, die Filter bleiben
    if (isClearable && this.o.getTerms().length) label += ` – ${tr('searchResults.clearTerms')}?`;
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
  }
}
