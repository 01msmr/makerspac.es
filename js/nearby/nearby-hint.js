// @ts-check
// nearby-hint.js - Hinweis am Mauszeiger („Rechtsklick für lokale Makerspaces“): folgt der Maus, schrumpft zum Symbol, verblasst

import { appContext } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { isTouch } from '../shared/layout-mode.js';

const hintText = () => (isTouch()
  ? appContext.i18n?.t('nearbySpaces.hintTouch') || 'Lange tippen für lokale Makerspaces'
  : appContext.i18n?.t('nearbySpaces.hint') || 'Rechtsklick für lokale Makerspaces');

export class NearbyHint {
  /** @param {() => boolean} isSuppressed true = gerade nicht zeigen (Popover offen) */
  constructor(isSuppressed) {
    this.isSuppressed = isSuppressed;
    this.inactive = false;
    /** @type {ReturnType<typeof setTimeout> | undefined} */ this.shrinkTimer = undefined;
    /** @type {ReturnType<typeof setTimeout> | undefined} */ this.fadeTimer = undefined;
    /** @type {ReturnType<typeof setTimeout> | undefined} */ this.inactivityTimer = undefined;

    this.el = document.createElement('div');
    this.el.className = 'nearby-cursor-hint';
    this.el.innerHTML = `
      <div class="hint-icon-wrapper">
        <i class="${AppConfig.icons.ui.crosshairs}"></i>
      </div>
      <span>${hintText()}</span>
    `;
    document.body.appendChild(this.el);
    this.shrinkLater();

    /** @type {MouseEvent | null} */
    let last = null;   // höchstens eine Aktualisierung je Bild
    document.addEventListener('mousemove', (e) => {
      if (!last) requestAnimationFrame(() => { const ev = last; last = null; if (ev) this.follow(ev); });
      last = e;
    });
  }

  updateText() {
    const span = this.el.querySelector('span');
    if (span) span.textContent = hintText();
  }

  hide() {
    clearTimeout(this.fadeTimer);   // sonst holte ihn das Verblassen (30 %) zurück
    this.el.style.opacity = '0';
  }

  /** Nach dem Schließen von „In der Nähe“: wieder in voller Länge */
  reset() {
    this.el.classList.remove('icon-only');
    this.shrinkLater();
  }

  shrinkLater() {
    clearTimeout(this.shrinkTimer);
    this.shrinkTimer = setTimeout(() => this.el.classList.add('icon-only'), AppConfig.settings.hintShrinkMs);
  }

  /** @param {MouseEvent} e */
  follow(e) {
    this.el.style.left = (e.clientX + 8) + 'px';
    this.el.style.top = (e.clientY + 8) + 'px';

    // Nur auf der freien Karte sichtbar (nicht auf Knöpfen, Popups; auf Pins und Kreisen steht dort das Namensschild)
    const target = /** @type {HTMLElement} */ (e.target);
    const isOverMap = document.getElementById('map')?.contains(target) && !target.closest('.leaflet-control-container, .leaflet-popup, .leaflet-marker-icon, .cluster-names');
    const settingsOpen = document.querySelector('.settings-switcher .settings-popover:not(.is-hidden, .is-closing)');
    if (!isOverMap || settingsOpen || this.isSuppressed()) { this.hide(); return; }

    this.el.style.opacity = '1';
    clearTimeout(this.fadeTimer);
    this.fadeTimer = setTimeout(() => { if (!this.isSuppressed()) this.el.style.opacity = '0.3'; }, AppConfig.settings.hintFadeMs);

    // Maus war länger still: wieder in voller Länge zeigen
    if (this.inactive) {
      this.inactive = false;
      this.el.classList.remove('icon-only');
      this.shrinkLater();
    }
    clearTimeout(this.inactivityTimer);
    this.inactivityTimer = setTimeout(() => { this.inactive = true; }, AppConfig.settings.inactivityMs);
  }
}
