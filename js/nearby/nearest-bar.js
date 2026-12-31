// @ts-check
// nearest-bar.js — der Umkreis in der Filterzeile (mit Maus): Pille mit Fadenkreuz, ihr Menü und die Größen. Ergänzt Vorhandenes.

import AppConfig from '../shared/config.js';

/**
 * @param {import('./nearest-mode.js').NearestContext} ctx
 * @param {{ choose: (km: number) => void, end: () => void, previewOn: (el: Element, km: number) => void, hidePreview: () => void }} actions
 */
export function extendFilterBar(ctx, { choose, end, previewOn, hidePreview }) {
  const { header, bar, filters, extend, asButton } = ctx;

  // Die Größe in der Filterzeile: sieht aus wie ein Filter, filtert aber nichts
  extend(filters, 'options', (old, key) => (key === 'radius' ? ctx.rings().map(String) : old(key)));
  extend(filters, 'active', (old, key) => (key === 'radius' ? (ctx.at ? [String(ctx.at.km)] : []) : old(key)));
  extend(filters, 'toggle', (old, key, option) => (key !== 'radius' ? old(key, option) : choose(Number(option))));
  extend(filters, 'clear', (old, key) => (key === 'radius' ? end() : old(key)));   // × der Pille: Kreis und Ort
  extend(bar, 'activeHtml', (old, key, ...args) => (key !== 'radius' ? old(key, ...args) : `<i class="${AppConfig.icons.ui.locationArrow}"></i>${ctx.at ? ` ${ctx.at.place ? `${AppConfig.escapeHtml(ctx.at.place)} · ` : ''}${ctx.at.km} km` : ''}`));   // wie die anderen: beim Überfahren sitzt das × über dem Symbol
  extend(bar, 'optionHtml', (old, key, option) => (key === 'radius'
    ? `<span>${ctx.t('lcUpTo').replace('{km}', option)}</span> <span class="country-total-count">(${ctx.totalWithin(Number(option))})</span>` : old(key, option)));

  // Fadenkreuz-Pille vorn in der Filterzeile
  bar.extra.push({ key: 'radius', icon: AppConfig.icons.ui.locationArrow, label: 'radius', fallback: 'radius' });
  extend(bar, 'pill', (old, category, value) => {
    const pill = old(category, value);
    if (category.key !== 'radius') return pill;
    pill.classList.add('filter-pill-radius');
    const tip = !ctx.at ? ctx.t('lcTipNone') : ctx.t('lcTipLimit').replace('{km}', String(ctx.at.km)).replace('{place}', ctx.at.place || '…');
    pill.setAttribute('aria-label', tip);
    return pill;
  });
  // Ihr Menü: über den Grenzen der eigene Standort
  extend(bar, 'togglePopover', (old, pill, key) => {
    old(pill, key);
    const menu = key === 'radius' && document.querySelector('.filter-popover[data-pill-category="radius"]');
    if (!menu) return;
    const own = document.createElement('div');
    own.className = `filter-popover-item${ctx.at?.own ? ' active' : ''}`;
    own.innerHTML = `<i class="${AppConfig.icons.ui.locationArrow}"></i> <span></span>`;
    /** @type {HTMLElement} */ (own.lastElementChild).textContent = ctx.t('lcLocate');
    asButton(own, { pressed: !!ctx.at?.own });
    own.addEventListener('click', () => { menu.remove(); header.locate(); });
    menu.querySelectorAll('.filter-popover-item').forEach(row => previewOn(row, parseInt(row.textContent ?? '', 10)));
    menu.addEventListener('click', hidePreview);
    menu.prepend(own);
    bar.placeAt(menu, pill);
  });
}
