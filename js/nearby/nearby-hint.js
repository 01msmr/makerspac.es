// @ts-check
// nearby-hint.js - Hinweis am Mauszeiger („Rechtsklick: Makerspaces im Umkreis“) mit gestricheltem Vorschaukreis: folgt der Maus, schrumpft zum Symbol, verblasst

import { appContext } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { isTouch } from '../shared/layout-mode.js';

const REST_MS = 150;
const RING_MIN = 22;   // px Radius; kleiner ginge der Vorschaukreis im Zeichen an der Maus unter   // ruht die Maus so lange, gilt die Zahl für diese Stelle

/** Mit Maus und Treffern: „Rechtsklick: 3 [Pin] bis 10 km“, der Pin steht für „Makerspaces“ (als HTML, nur eigene Texte und Zahlen) @param {{ count: number, radius: number }} [found] */
function hintText(found) {
  const { i18n } = appContext;
  if (isTouch()) return i18n?.t('nearbySpaces.hintTouch') || 'Lange tippen: Makerspaces im Umkreis';
  if (!found?.count || !i18n) return i18n?.t('nearbySpaces.hint') || 'Rechtsklick: Makerspaces im Umkreis';
  const pin = `<i class="${AppConfig.icons.ui.marker} fa-width-auto" aria-hidden="true"></i><span class="visually-hidden">${i18n.spacesWord(found.count)}</span>`;
  return i18n.t('nearbySpaces.hintCount').replace('{count}', String(found.count)).replace('{spaces}', pin).replace('{radius}', String(found.radius));
}

export class NearbyHint {
  /** @param {() => boolean} isSuppressed true = gerade nicht zeigen (Popover offen) @param {(event: MouseEvent) => { count: number, radius: number, pixels: number }} foundAt */
  constructor(isSuppressed, foundAt) {
    this.isSuppressed = isSuppressed;
    this.foundAt = foundAt;
    /** @type {MouseEvent | undefined} */ this.pointer = undefined;
    /** @type {ReturnType<typeof setTimeout> | undefined} */ this.restTimer = undefined;
    this.inactive = true;   // die erste Bewegung zählt wie eine nach Ruhe: voller Text und Kreis, egal wie lange die Seite schon offen ist
    /** @type {ReturnType<typeof setTimeout> | undefined} */ this.shrinkTimer = undefined;
    /** @type {ReturnType<typeof setTimeout> | undefined} */ this.fadeTimer = undefined;
    /** @type {ReturnType<typeof setTimeout> | undefined} */ this.inactivityTimer = undefined;

    this.el = document.createElement('div');
    this.el.className = 'nearby-cursor-hint';
    this.el.innerHTML = `
      <div class="hint-icon-wrapper">
        <i class="${AppConfig.icons.ui.crosshairs}"></i>
      </div>
      <b></b>
      <span>${hintText()}</span>
    `;
    // Vorschaukreis: der Umkreis, den ein Rechtsklick hier zeichnete, maßstäblich. Ruht die Maus, blendet er ein und wieder aus
    // (nearby.css); nur mit Maus
    this.ring = document.createElement('div');
    this.ring.className = 'nearby-cursor-circle';
    this.ring.addEventListener('animationend', () => this.ring.classList.remove('is-pulsing'));
    document.body.append(this.ring, this.el);

    /** @type {MouseEvent | null} */
    let last = null;   // höchstens eine Aktualisierung je Bild
    document.addEventListener('mousemove', (e) => {
      if (!last) requestAnimationFrame(() => { const ev = last; last = null; if (ev) this.follow(ev); });
      last = e;
    });
  }

  /** @param {MouseEvent | undefined} [pointer] Stelle, für die die Zahl gilt */
  updateText(pointer = this.pointer) {
    this.pointer = pointer;
    const found = pointer && !isTouch() ? this.foundAt(pointer) : undefined;
    const span = this.el.querySelector('span'), count = this.el.querySelector('b');
    if (span) span.innerHTML = hintText(found);
    if (count) count.textContent = String(found?.count || '');   // geschrumpft bleibt die Zahl neben dem Fadenkreuz
    return found;
  }

  /** @param {number} [radius] px auf dem Bildschirm */
  pulse(radius = 0) {
    if (radius < RING_MIN) return;
    Object.assign(this.ring.style, { width: `${2 * radius}px`, height: `${2 * radius}px`, left: `${-radius}px`, top: `${-radius}px` });
    this.ring.classList.add('is-pulsing');
  }

  hide() {
    clearTimeout(this.fadeTimer);   // sonst holte ihn das Verblassen zurück
    this.show('0');
  }

  /** @param {'0' | '0.4' | '0.8'} opacity Text und Kreis gemeinsam; in Ruhe halb so deckend wie beim Bewegen */
  show(opacity) {
    this.el.style.opacity = opacity;
    this.ring.classList.toggle('is-on', opacity !== '0');
  }

  /** Solange die Zoom-Anzeige an der Maus hängt (zoom-manager.js) @param {boolean} isSuspended */
  suspend(isSuspended) {
    this.el.style.display = this.ring.style.display = isSuspended ? 'none' : '';
  }

  /** Nach dem Schließen von „In der Nähe“: wieder in voller Länge */
  reset() {
    this.el.classList.remove('icon-only');
    this.shrinkLater();
  }

  shrinkLater() {
    this.isRingDue = true;   // voller Text beginnt neu: Zahl und Umkreis bei der nächsten Bewegung sofort
    clearTimeout(this.shrinkTimer);
    this.shrinkTimer = setTimeout(() => this.el.classList.add('icon-only'), AppConfig.settings.hintShrinkMs);
  }

  /** @param {MouseEvent} e */
  follow(e) {
    this.el.style.left = (e.clientX + 8) + 'px';
    this.el.style.top = (e.clientY + 8) + 'px';
    this.ring.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;   // nur verschieben: kein neues Layout je Bewegung

    // Nur auf der freien Karte sichtbar (nicht auf Knöpfen, Popups; auf Pins und Kreisen steht dort das Namensschild)
    const target = /** @type {HTMLElement} */ (e.target);
    const isOverMap = document.getElementById('map')?.contains(target) && !target.closest('.leaflet-control-container, .leaflet-popup, .leaflet-marker-icon, .cluster-names');
    const settingsOpen = document.querySelector('.settings-switcher .settings-popover:not(.is-hidden, .is-closing)');
    if (!isOverMap || settingsOpen || this.isSuppressed()) { this.hide(); return; }

    this.show('0.8');
    clearTimeout(this.fadeTimer);
    this.fadeTimer = setTimeout(() => { if (!this.isSuppressed()) this.show('0.4'); }, AppConfig.settings.hintFadeMs);

    // Maus war länger still: wieder in voller Länge zeigen
    if (this.inactive) {
      this.inactive = false;
      this.el.classList.remove('icon-only');
      this.shrinkLater();
    }
    if (this.isRingDue) {
      this.isRingDue = false;
      this.updateText(e);
    }
    this.ring.classList.remove('is-pulsing');   // seine Größe gälte der alten Stelle
    clearTimeout(this.restTimer);
    this.restTimer = setTimeout(() => this.pulse(this.updateText(e)?.pixels), REST_MS);
    clearTimeout(this.inactivityTimer);
    this.inactivityTimer = setTimeout(() => { this.inactive = true; }, AppConfig.settings.inactivityMs);
  }
}
