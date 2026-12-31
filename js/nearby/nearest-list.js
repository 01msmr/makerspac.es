// @ts-check
// nearest-list.js — die Trefferliste im Umkreis (mit Maus): Zählen je Größe, Sortieren nach Entfernung, Abschnittstitel.

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { MIN_SPACES, RADII, ringOf } from './nearby-radius.js';

export const FRAME_KM = RADII[RADII.length - 1];   // größte Stufe; dahinter „> 65 km“

/** Entfernungen und Treffer je Größe @param {any} filter Such-Filter @param {{ at: import('./nearest-mode.js').Circle | null }} ctx */
export function radiusCounts(filter, ctx) {
  const kmFrom = (/** @type {number} */ lat, /** @type {number} */ lng, /** @type {any} */ space) => AppConfig.calculateDistance(lat, lng, space.loc.lat, space.loc.long);
  /** Was die Filter als Pins übrig lassen @returns {any[]} */
  const candidates = () => filter.lastOnMap ?? appContext.locations ?? [];
  /** Alle aktiven Spaces bis `km`, ohne Rücksicht auf Filter (das „von m“, wie bei den Ländern) */
  const totalWithin = (/** @type {number} */ km) => ctx.at ? filter.json.filter((/** @type {any} */ s) => kmFrom(ctx.at.lat, ctx.at.lng, s) <= km).length : 0;
  /** Kleinste Größe mit genug Spaces, sonst die größte (auch ohne Treffer) */
  const autoLimit = (/** @type {number} */ lat, /** @type {number} */ lng) => {
    const near = candidates().map(s => kmFrom(lat, lng, s)), within = (/** @type {number} */ km) => near.filter(d => d <= km).length;
    return RADII.find(step => within(step) >= MIN_SPACES) ?? FRAME_KM;
  };
  /** Grenzen, hinter denen etwas Neues liegt */
  const rings = () => RADII.filter((step, i) => totalWithin(step) > (i ? totalWithin(RADII[i - 1]) : 0));

  return { kmFrom, candidates, totalWithin, autoLimit, rings };
}

/**
 * @param {import('./nearest-mode.js').NearestContext} ctx
 * @param {{ choose: (km: number) => void, previewOn: (el: Element, km: number) => void }} actions
 */
export function radiusList(ctx, { choose, previewOn }) {
  const { list, listingCore, filter, asButton, kmFrom, totalWithin } = ctx;

  /** Abschnittstitel wie bei den Ländern; ein Klick stellt den Kreis auf diese Größe. Hinter der größten steht nur „> 65 km“
      @param {number} ring @param {number} count @param {number} total */
  const section = (ring, count, total) => {
    const head = document.createElement('div');
    const far = ring === Infinity, active = ctx.at?.km === ring;
    head.className = `country-group-header radius-header${active ? ' is-current' : ''}`;
    head.dataset.ring = String(ring);
    const { caretUp, caretDown, crosshairs } = AppConfig.icons.ui;
    head.innerHTML = `<div class="country-title-content"><div class="country-filter-button${active ? ' country-filter-active' : ''}">${far ? '' : `<i class="${crosshairs} filter-icon-in-header"></i>`}<span class="country-filter-name radius-title"></span></div>
      <span class="country-count">[${count} ${appContext.i18n?.t('searchResults.of') || 'of'} ${total}]</span></div>
      <div class="country-nav-carets"><i class="${caretUp} country-nav-caret" data-step="-1"></i><i class="${caretDown} country-nav-caret" data-step="1"></i></div>`;
    /** @type {HTMLElement} */ (head.querySelector('.radius-title')).textContent = far ? `> ${FRAME_KM} km` : ctx.t('lcUpTo').replace('{km}', String(ring));
    if (!far) {
      const button = /** @type {HTMLElement} */ (head.querySelector('.country-filter-button'));
      asButton(button, { pressed: active });
      button.addEventListener('click', (e) => { e.stopPropagation(); choose(ring); });
      previewOn(button, ring);
    }
    head.querySelectorAll('.country-nav-caret').forEach(caret => caret.addEventListener('click', (e) => {
      e.stopPropagation();
      list.scrollToNeighbour(head, Number(/** @type {HTMLElement} */ (caret).dataset.step));
    }));
    return head;
  };

  /** Kennzeichnet, was im Umkreis liegt (CSS füllt dort die Entfernung) */
  const mark = () => list.el.querySelectorAll('.listing-item').forEach((/** @type {HTMLElement} */ el) =>
    el.classList.toggle('is-inside', !!ctx.at && Number(el.dataset.km) <= ctx.at.km));

  /** Gezeigte Liste nach Entfernung mit Sprungmarken. Stellt nur um: die Einträge und ihre Zuhörer bleiben */
  const split = () => {
    if (!ctx.at) return;
    const { lat, lng } = ctx.at;
    list.el.querySelectorAll('.country-group-header:not(.id-match-header)').forEach((/** @type {Element} */ h) => h.remove());
    const exact = list.el.querySelector('.id-match-header')?.nextElementSibling;   // Treffer über die ID bleibt ganz oben
    const rows = /** @type {HTMLElement[]} */ ([...list.items]).filter(item => item !== exact)
      .map(item => ({ item, km: kmFrom(lat, lng, listingCore.getLocationFromItem(item)) }))
      .sort((a, b) => a.km - b.km);
    let ring = 0;
    for (const { item, km } of rows) {
      let badge = item.querySelector('.listing-km');
      if (!badge) {
        badge = Object.assign(document.createElement('span'), { className: 'listing-km' });
        item.querySelector('.listing-item-name')?.insertBefore(badge, item.querySelector('.listing-item-name > .listing-bookmark'));
      }
      badge.textContent = listingCore.formatDistance(km);
      if (ringOf(km) !== ring) {
        ring = ringOf(km);
        const far = ring === Infinity, inside = rows.filter(row => (far ? row.km > FRAME_KM : row.km <= ring)).length;   // „25 km“ zählt alles bis 25 km
        list.el.append(section(ring, inside, far ? filter.json.length - totalWithin(FRAME_KM) : totalWithin(ring)));
      }
      item.dataset.km = String(km);
      list.el.append(item);
    }
    mark();
  };

  /** Andere Größe: nur die Titel und die Markierung ändern sich @param {number} km */
  const select = (km) => {
    list.el.querySelectorAll('.radius-header').forEach((/** @type {HTMLElement} */ head) => {
      const on = Number(head.dataset.ring) === km, button = head.querySelector('.country-filter-button');
      head.classList.toggle('is-current', on);
      button?.classList.toggle('country-filter-active', on);
      button?.setAttribute('aria-pressed', String(on));
    });
    mark();
  };

  return { split, select };
}
