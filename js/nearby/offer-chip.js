// @ts-check
// offer-chip.js — Handy/Tablet, beim Start: der Standort-Chip der Chip-Leiste zeigt sich kurz mit Text („In deiner Nähe suchen ×“).
// Jede andere Aktion oder 8 s, und er ist wieder nur der Pfeil. Wiederkehr: benutzt nie, × nach 30 Tagen, ignoriert am nächsten Tag.

import { appContext } from '../shared/app-context.js';
import { closeButtonHtml } from '../shared/close-button.js';
import { showToast } from '../shared/toast.js';

const KEY = 'nearbyOffer';        // „never“ oder der Zeitpunkt, ab dem er wieder darf
const SHOW_MS = 8000;             // so lange steht auch der Hinweis danach
const START_MS = 1500;            // erst wenn die Karte steht und die Filter-Chips geblinkt haben
const SNOOZE_MS = 30 * 864e5;
const TIP_MS = 1000;              // Kreis steht, dann der Hinweis aufs lange Tippen

/** @param {string|number} value */
const remember = (value) => { try { localStorage.setItem(KEY, String(value)); } catch { /* ohne Speicher kommt er wieder */ } };

/** Aufklappen (`shrink` = false) oder Einklappen zwischen Pfeil und Text; der Ruhezustand wird am Chip selbst gemessen
 *  @param {HTMLElement} chip @param {boolean} shrink */
function morph(chip, shrink) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const read = () => {
    const s = getComputedStyle(chip);
    return { width: `${chip.getBoundingClientRect().width}px`, marginLeft: s.marginLeft, marginRight: s.marginRight, paddingLeft: s.paddingLeft, paddingRight: s.paddingRight, backgroundColor: s.backgroundColor, color: s.color };
  };
  const open = read();
  chip.classList.remove('is-offer');
  const extra = [...chip.children].slice(1);   // Text und × nehmen dabei keinen Platz
  for (const el of extra) /** @type {HTMLElement} */ (el).hidden = true;
  const rest = read();
  for (const el of extra) /** @type {HTMLElement} */ (el).hidden = false;
  chip.classList.add('is-offer');
  const duration = parseFloat(getComputedStyle(chip).getPropertyValue('--dur-base')) * 1000 || 300;
  return chip.animate(shrink ? [open, rest] : [rest, open], { duration, easing: 'ease-in-out', fill: shrink ? 'forwards' : 'none' });
}

/** Nicht bei einem Link (auf einen Space, ein Land, Filter) und nicht vor der gemerkten Zeit */
function isDue() {
  const [entry] = performance.getEntriesByType('navigation');
  if (/#\/?./.test((entry?.name ?? '').replace(/#\/$/, '')) || !navigator.geolocation) return false;
  const stored = localStorage.getItem(KEY);
  return stored !== 'never' && !(Date.now() < Number(stored));
}

export class OfferChip {
  /** @param {() => void} redraw baut die Chip-Leiste neu */
  constructor(redraw) {
    this.redraw = redraw;
    this.isOn = false;
    this.isNew = false;
    this.end = this.end.bind(this);
    this.outside = (/** @type {Event} */ e) => { if (!(/** @type {Element} */ (e.target)).closest?.('.mf-chip-locate')) this.end(); };
    if (isDue()) setTimeout(() => this.start(), START_MS);
  }

  start() {
    if (appContext.nearbyHeader?.panel.isOpen) return;
    const tomorrow = new Date();
    tomorrow.setHours(24, 0, 0, 0);
    remember(tomorrow.getTime());   // gilt, wenn er ignoriert wird
    this.isOn = true;
    this.isNew = true;
    this.timer = setTimeout(this.end, SHOW_MS);
    for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, this.outside, true);
    this.redraw();
  }

  end() {
    if (!this.isOn) return;
    this.isOn = false;
    clearTimeout(this.timer);
    for (const type of ['pointerdown', 'keydown']) document.removeEventListener(type, this.outside, true);
    // erst nach dem laufenden Tipp: was unter dem Finger rückt oder neu entsteht, verschluckt ihn
    setTimeout(() => {
      const chip = /** @type {HTMLElement|null} */ (document.querySelector('.mf-chip-locate.is-offer'));
      const motion = chip && morph(chip, true);
      if (motion) motion.finished.then(this.redraw, this.redraw);
      else this.redraw();
    }, 300);
  }

  /** @param {HTMLElement} chip der eben gebaute Standort-Chip */
  decorate(chip) {
    if (!this.isOn) return;
    chip.classList.add('is-offer');
    const label = document.createElement('span');
    label.textContent = appContext.i18n?.t('nearbySpaces.offer') || 'search near you';
    chip.append(label);
    chip.insertAdjacentHTML('beforeend', closeButtonHtml(appContext.i18n?.t('sync.close') || 'close', ''));
    chip.setAttribute('aria-label', label.textContent);
    chip.addEventListener('click', (e) => {
      e.stopImmediatePropagation();
      if ((/** @type {Element} */ (e.target)).closest('.close-btn')) { remember(Date.now() + SNOOZE_MS); this.end(); return; }
      remember('never');
      this.end();
      appContext.nearbyHeader?.locate(() => setTimeout(() => showToast(appContext.i18n?.t('nearbySpaces.hintTouch') || '', {
        quiet: true, ms: SHOW_MS, above: [appContext.nearbyHeader?.panel.el, document.getElementById('mobile-active-filters')],   // unten, über allen Leisten
      }), TIP_MS));
    }, true);
    // die Leiste baut sich öfter neu: aufgeklappt wird nur beim ersten Mal (erst im Dokument messbar)
    if (this.isNew) { this.isNew = false; requestAnimationFrame(() => chip.isConnected && morph(chip, false)); }
  }
}
