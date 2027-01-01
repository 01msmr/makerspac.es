import { reducedMotion } from '../shared/layout-mode.js';
// @ts-check
// pill-motion.js — Bewegung in der zweiten Zeile der Filter-Leiste (category-bar.js lädt es nach dem Start)

/** Wo die Kreise der zweiten Zeile gerade stehen @param {Element | null} bar */
export function places(bar) {
  return new Map([.../** @type {NodeListOf<HTMLElement>} */ (bar?.querySelectorAll('[data-anim]') ?? [])]
    .map(el => [el.dataset.anim, { el, at: el.getBoundingClientRect() }]));
}

/** Neue Kreise wachsen, entfernte schrumpfen, die übrigen rutschen zur selben Zeit nach @param {HTMLElement} bar @param {ReturnType<typeof places>} before */
export function animate(bar, before) {
  if (!bar.offsetWidth || reducedMotion()) return;
  const duration = parseFloat(getComputedStyle(bar).getPropertyValue('--dur-quick')) * 1000 || 0;
  const timing = { duration, easing: 'ease-out' };
  for (const [id, now] of places(bar)) {
    const was = before.get(id);
    before.delete(id);
    if (was?.at.width) now.el.animate({ translate: [`${was.at.x - now.at.x}px ${was.at.y - now.at.y}px`, '0 0'] }, timing);
    else now.el.animate({ scale: [0, 1], opacity: [0, 1] }, timing);
  }
  for (const { el, at } of before.values()) {
    if (!at.width) continue;
    // Abschied über der Seite: in der neuen Zeile nimmt der Kreis keinen Platz mehr ein
    ['data-category', 'data-value', 'data-anim', 'role', 'tabindex'].forEach(name => el.removeAttribute(name));
    el.setAttribute('aria-hidden', 'true');
    el.classList.remove('filter-pill-radius', 'filter-pill-circle', 'filter-pill-clear-all');
    el.classList.add('filter-pill-leaving');
    el.style.setProperty('--at-x', `${at.x}px`);
    el.style.setProperty('--at-y', `${at.y}px`);
    document.body.appendChild(el);
    el.animate({ scale: [1, 0], opacity: [1, 0] }, { ...timing, fill: 'forwards' }).finished.then(() => el.remove());
  }
}
