// @ts-check
// nearby-panel.js - „In der Nähe“ am Handy und Tablet: Panel (Anzahl im Umkreis, Ort, Regler) über der normalen Liste; darin alle Spaces nach Entfernung

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { radiusSliderHtml, connectSlider } from './nearby-radius.js';
import { reducedMotion } from '../shared/layout-mode.js';

/** @typedef {import('../shared/types.js').MakerSpace & { distance: number }} NearbySpace */

/** Der Regler ist ein Element der Filterleiste und wächst aus dem Standort-Pfeil heraus (und zurück). Die Schiene wird dabei selbst länger (beide Enden
 *  bleiben rund); Werte und Pille stehen von Anfang an auf ihrem Platz (`--run`). Was nach dem Regler in der Zeile steht, schiebt er vor sich her. Dauer und Verlauf wie beim Vorschlags-Chip (offer-chip.js).
 *  Bei „Bewegung reduzieren“ keine Animation.
 *  @param {HTMLElement} el @param {HTMLElement | undefined} chip die Länder-Pille, die dem Umkreis weicht bzw. wiederkommt @param {boolean} opening */
function slide(el, chip, opening) {
  const bar = el.parentElement;
  if (!bar || reducedMotion()) return null;
  const width = el.getBoundingClientRect().width, run = el.querySelector('.nearby-radius-track')?.clientWidth;   // gemessen ohne die Pille daneben
  bar.classList.add('is-sliding');
  el.style.setProperty('--run', `${run}px`);
  if (chip) el.after(chip);
  const duration = parseFloat(getComputedStyle(el).getPropertyValue('--dur-base')) * 1000 || 300;
  const gap = getComputedStyle(bar).columnGap;
  const shut = { flex: '0 0 auto', width: '0px', marginLeft: `-${gap}` }, open = { flex: '0 0 auto', width: `${width}px`, marginLeft: '0px' };
  const motion = el.animate(opening ? [shut, open] : [open, shut], { duration, easing: 'ease-in-out', fill: opening ? 'none' : 'forwards' });
  const end = () => { bar.classList.remove('is-sliding'); el.style.removeProperty('--run'); chip?.remove(); };
  motion.addEventListener('cancel', end);
  if (opening) motion.addEventListener('finish', end);
  return motion;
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
    /** @type {HTMLElement | undefined} */
    this.chip = undefined;
  }

  /** Vor dem Öffnen: die Länder-Pille merken, solange sie noch steht */
  rememberChip() {
    const chip = document.querySelector('.mobile-active-filters .mf-chip[data-key="country"]');
    this.chip = /** @type {HTMLElement | undefined} */ (chip?.cloneNode(true));
    this.chip?.removeAttribute('data-key');   // sie ist nur noch Bild: weder Filter noch bedienbar
    this.chip?.setAttribute('aria-hidden', 'true');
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
      // eine Zeile mit den Filtern; Pfeil davor und weitere Pillen dahinter setzt mobile-filter.js
      const bar = document.getElementById('mobile-active-filters');
      bar?.classList.add('is-shown');
      bar?.appendChild(this.el);
    }
    const body = /** @type {HTMLElement} */ (this.body);
    body.innerHTML = radiusSliderHtml(this.o.radii, radius, nearest);   // Trefferzahl und × stehen in der Orts-Pille (mobile-filter.js)
    connectSlider(this.el, { radii: this.o.radii, onPick: this.o.onRadius, onGrab: this.o.onGrab });
    const panel = this.el;
    if (opening) queueMicrotask(() => slide(panel, this.chip, true));   // erst wenn die Orts-Pille davor steht, stimmt die Breite
    this.fillList(spaces, radius);
  }

  /** Regler einfahren, dann `done` (schließt); ein zweiter Aufruf währenddessen tut nichts
   *  @param {() => void} done @param {boolean} [chipReturns] kommt der gemerkte Länderfilter wieder? */
  leave(done, chipReturns = false) {
    if (this.leaving) return;
    this.leaving = this.el && slide(this.el, chipReturns ? this.chip : undefined, false);
    if (!this.leaving) return done();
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
