// @ts-check
// popup-morph.js — Bewegung zwischen dem Umriss des flachen und dem ganzen Popup (nachgeladen von popup-peek.js, nur mit Maus)

import AppConfig from '../shared/config.js';

/**
 * Fläche des ganzen Popups zwischen dem Umriss des flachen und der eigenen Größe bewegen. Es ändert sich die echte Größe, nichts wird verzerrt: Rand, Ecken und
 * Schatten bleiben scharf, die Spitze steht still. Der Inhalt behält seine Breite (kein Umbruch), wird mit der Fläche beschnitten und blendet weich ein bzw. aus.
 * @param {HTMLElement} element das ganze Popup @param {DOMRect} small Umriss des flachen @param {'normal' | 'reverse'} direction
 */
export function morph(element, small, direction) {
  const wrapper = /** @type {HTMLElement} */ (element.querySelector('.leaflet-popup-content-wrapper')), content = wrapper.firstElementChild;
  const full = wrapper.getBoundingClientRect(), own = getComputedStyle(wrapper), isBelow = element.classList.contains('popup-flipped');
  const less = { width: full.width - small.width, height: full.height - small.height, left: small.left - full.left };
  const top = isBelow ? 0 : less.height, bottom = less.height - top, right = less.width - less.left;
  const px = (/** @type {string} */ value, change = 0) => `${parseFloat(value) + change}px`;
  /** @type {KeyframeAnimationOptions} */ const timing = { duration: AppConfig.settings.popupMorphMs, easing: 'ease-out', direction, fill: direction === 'reverse' ? 'forwards' : 'none' };

  // der Rahmen behält seine Maße, sonst wanderte die Spitze mit
  const { offsetWidth, offsetHeight } = element;
  const frame = { width: `${offsetWidth}px`, height: `${offsetHeight}px` };
  element.animate([frame, frame], timing);
  element.animate([{ inset: `${(isBelow ? 21 : 1) + top}px ${1 + right}px ${1 + bottom}px ${1 + less.left}px` }, { inset: `${isBelow ? 21 : 1}px 1px 1px` }], { ...timing, pseudoElement: '::before' });
  content?.animate([{ opacity: 0, clipPath: `inset(0 ${less.width}px ${less.height}px 0)` }, { opacity: 1, clipPath: 'inset(0)' }], timing);
  return wrapper.animate([
    { width: px(own.width, -less.width), height: px(own.height, -less.height), marginLeft: px(own.marginLeft, less.left), marginTop: px(own.marginTop, top), borderRadius: '17px' },
    { width: own.width, height: own.height, marginLeft: own.marginLeft, marginTop: own.marginTop, borderRadius: own.borderRadius },
  ], timing);
}
