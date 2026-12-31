// @ts-check
// offer-chip.js — Handy/Tablet, beim Start: der Standort-Chip der Chip-Leiste zeigt sich kurz mit Text („In deiner Nähe suchen ×“).
// Jede andere Aktion oder 12 s, und er ist wieder nur der Pfeil. Wiederkehr: benutzt nie, × nach 30 Tagen, ignoriert am nächsten Tag.

import { appContext } from '../shared/app-context.js';
import { closeButtonHtml } from '../shared/close-button.js';
import { showToast } from '../shared/toast.js';

const KEY = 'nearbyOffer';        // „never“ oder der Zeitpunkt, ab dem er wieder darf
const SHOW_MS = 12000;
const START_MS = 1500;            // erst wenn die Karte steht und die Filter-Chips geblinkt haben
const SNOOZE_MS = 30 * 864e5;
const TIP_MS = 1000;              // Kreis steht, dann der Hinweis aufs lange Tippen

/** @param {string|number} value */
const remember = (value) => { try { localStorage.setItem(KEY, String(value)); } catch { /* ohne Speicher kommt er wieder */ } };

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
    this.timer = setTimeout(this.end, SHOW_MS);
    for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, this.outside, true);
    this.redraw();
  }

  end() {
    if (!this.isOn) return;
    this.isOn = false;
    clearTimeout(this.timer);
    for (const type of ['pointerdown', 'keydown']) document.removeEventListener(type, this.outside, true);
    // erst nach dem laufenden Tipp: ein Neubau unter dem Finger verschluckt ihn
    setTimeout(this.redraw, 300);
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
      appContext.nearbyHeader?.locate(() => setTimeout(() => showToast(appContext.i18n?.t('nearbySpaces.hintTouch') || '', { quiet: true }), TIP_MS));
    }, true);
  }
}
