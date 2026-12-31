// @ts-check
// nearby-panel.js - „In der Nähe“ am Handy und Tablet: Panel (Anzahl im Umkreis, Ort, Regler) über der normalen Liste; darin alle Spaces nach Entfernung

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { radiusSliderHtml, connectSlider } from './nearby-radius.js';

/** @typedef {import('../shared/types.js').MakerSpace & { distance: number }} NearbySpace */

/** Der Regler rollt aus dem Standort-Pfeil links heraus auf und wieder in ihn zurück; die Zeile selbst bleibt stehen.
 *  Dauer und Verlauf wie beim Vorschlags-Chip (offer-chip.js). Bei „Bewegung reduzieren“ keine Animation.
 *  @param {HTMLElement} el @param {boolean} opening */
function unroll(el, opening) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const hidden = { clipPath: 'inset(0 100% 0 0 round 999px)' }, shown = { clipPath: 'inset(0 0% 0 0 round 999px)' };
  const duration = parseFloat(getComputedStyle(el).getPropertyValue('--dur-base')) * 1000 || 300;
  return el.animate(opening ? [hidden, shown] : [shown, hidden], { duration, easing: 'ease-in-out', fill: opening ? 'none' : 'forwards' });
}

/** Der Länderfilter weicht dem Umkreis: eine Kopie seiner Pille wird von der Vorderkante des Reglers hinausgeschoben und beim Schließen wieder geholt.
 *  Gleiche Dauer und gleicher Verlauf wie `unroll`, deshalb bleiben beide beieinander.
 *  Zwischen Reglerkante und Pille bleibt der Abstand, den sie vorher zum Standort-Pfeil hatte.
 *  @param {HTMLElement} panel @param {HTMLElement} body @param {{ node: HTMLElement, rect: DOMRect, gap: number }[]} chips @param {Animation} motion */
function push(panel, body, chips, motion) {
  const frame = panel.getBoundingClientRect(), slider = body.getBoundingClientRect();
  const { duration, easing } = /** @type {EffectTiming} */ (motion.effect?.getTiming() ?? {});
  const opening = motion.effect?.getComputedTiming().fill !== 'forwards';
  for (const { node, rect, gap } of chips) {
    const middle = rect.top + rect.height / 2;
    if (middle < frame.top || middle > frame.bottom) continue;   // steht in einer eigenen Zeile
    node.classList.add('mf-pushed');
    node.style.setProperty('--push-left', `${rect.left - frame.left}px`);
    node.style.setProperty('--push-top', `${rect.top - frame.top}px`);
    panel.append(node);
    // Versatz der Pille, wenn die Kante bei `at` (0 bis 1) steht; sie beginnt, sobald die Kante den alten Abstand erreicht
    const shift = (/** @type {number} */ at) => Math.max(0, slider.left + at * slider.width + gap - rect.left);
    const start = Math.max(0.1, Math.min(1, (rect.left - gap - slider.left) / slider.width));   // schon zu nah: weich aufholen
    const frames = [0, start, 1].map((at, i) => ({ offset: at, translate: `${i ? shift(at) : 0}px` }));
    const back = frames.map(f => ({ offset: 1 - f.offset, translate: f.translate })).reverse();
    const move = node.animate(opening ? frames : back, { duration, easing, fill: 'forwards' });
    if (opening) move.finished.then(() => node.remove(), () => {});   // beim Schließen geht sie mit dem Panel
  }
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
    /** Der Inhalt; er bleibt beim Neuaufbau derselbe, damit die Animation durchläuft @type {HTMLElement | null} */
    this.body = null;
    /** @type {Animation | null} */
    this.leaving = null;
    /** @type {{ node: HTMLElement, rect: DOMRect, gap: number }[]} */
    this.chips = [];
  }

  /** Vor dem Öffnen: die Länder-Pille merken, solange sie noch steht */
  rememberChips() {
    this.chips = [...document.querySelectorAll('.mobile-active-filters .mf-chip[data-key="country"]')].map(chip => {
      const node = /** @type {HTMLElement} */ (chip.cloneNode(true));
      node.removeAttribute('data-key');   // das CSS zählt Filter-Pillen an diesem Merkmal
      node.setAttribute('aria-hidden', 'true');
      const rect = chip.getBoundingClientRect(), arrow = chip.parentElement?.querySelector('.mf-chip-locate')?.getBoundingClientRect();
      return { node, rect, gap: Math.max(0, rect.left - (arrow?.right ?? rect.left)) };
    });
  }

  get isOpen() { return this.el !== null; }

  /** Öffnen oder aktualisieren @param {{ spaces: NearbySpace[], radius: number, nearest?: number }} view */
  show({ spaces, radius, nearest }) {
    const opening = !this.el;
    this.leaving?.cancel();   // wieder geöffnet, während er hinausging
    this.leaving = null;
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.className = 'nearby-mobile-panel';
      this.body = this.el.appendChild(document.createElement('div'));
      // column-reverse im .search-container: letztes DOM-Kind = optisch oben (an der Karte)
      document.querySelector('.search-container')?.appendChild(this.el);
    }
    const body = /** @type {HTMLElement} */ (this.body);
    body.innerHTML = radiusSliderHtml(this.o.radii, radius, nearest);   // Trefferzahl und × stehen in der Orts-Pille (mobile-filter.js)
    connectSlider(this.el, { radii: this.o.radii, onPick: this.o.onRadius, onGrab: this.o.onGrab });
    const motion = opening && unroll(body, true);
    const panel = this.el;
    if (motion) queueMicrotask(() => push(panel, body, this.chips, motion));   // erst wenn die Orts-Pille steht, sitzt die Zeile an ihrem Platz
    this.fillList(spaces, radius);
  }

  /** Inhalt hinausrollen, dann `done` (schließt); ein zweiter Aufruf währenddessen tut nichts
   *  @param {() => void} done @param {boolean} [chipsReturn] kommt der gemerkte Länderfilter wieder? */
  leave(done, chipsReturn = false) {
    if (this.leaving) return;
    this.leaving = this.body && unroll(this.body, false);
    if (!this.leaving) return done();
    if (chipsReturn && this.el && this.body) push(this.el, this.body, this.chips, this.leaving);
    this.leaving.finished.then(() => { this.leaving = null; done(); }, () => {});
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
