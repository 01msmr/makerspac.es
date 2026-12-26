// @ts-check
// nearby-hint.js - Hinweis am Mauszeiger in zwei Zuständen: bewegt sich die Maus, eine kurze Pille (Fadenkreuz, Trefferzahl); ruht sie, der Umkreis mit Erklärung

import { appContext } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { isTouch } from '../shared/layout-mode.js';

const REST_MS = 150;        // ruht die Maus so lange, gilt die Zahl für diese Stelle
const PILL = 22;            // px; so klein wird der Kreis, wenn er in der Pille verschwindet
const LABEL_FITS = 75;      // px Radius; ab hier steht die Erklärung im Kreis, darunter über ihm
const RING_HOLD_MS = 2500;  // so lange bleibt der Kreis bei ruhender Maus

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
    /** @type {ReturnType<typeof setTimeout> | undefined} */ this.holdTimer = undefined;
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
    // Vorschaukreis: der Umkreis, den ein Rechtsklick hier zeichnete, maßstäblich. Er wächst aus der Pille und schnappt in sie zurück
    // (nearby.css); nur mit Maus
    this.ring = document.createElement('div');
    this.ring.className = 'nearby-cursor-circle';
    this.label = document.createElement('span');
    this.label.className = 'nearby-cursor-label';
    this.ring.append(this.label);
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
    if (count) count.textContent = String(found?.count || '');   // geschrumpft bleiben Fadenkreuz und Zahl
    return found;
  }

  /** Kreis-Zustand @param {{ count: number, radius: number, pixels: number }} [found] */
  open(found) {
    if (!found?.count || this.isSuppressed()) return;
    const radius = found.pixels;
    this.label.innerHTML = hintText(found).replace(': ', ':<br>');
    this.label.classList.toggle('is-above', radius < LABEL_FITS);
    Object.assign(this.ring.style, { width: `${2 * radius}px`, height: `${2 * radius}px`, left: `${-radius}px`, top: `${-radius}px` });
    this.ring.style.setProperty('--ring-to', String(Math.min(1, PILL / (2 * radius))));
    void this.ring.offsetWidth;   // neue Größe gilt, bevor das Wachsen beginnt
    this.ring.classList.add('is-open');
    this.el.classList.add('is-morphed');
    this.holdTimer = setTimeout(() => this.close(), RING_HOLD_MS);
  }

  /** Zurück zur Pille */
  close() {
    clearTimeout(this.holdTimer);
    this.ring.classList.remove('is-open');
    this.el.classList.remove('is-morphed');
  }

  hide() {
    clearTimeout(this.fadeTimer);   // sonst holte ihn das Verblassen zurück
    clearTimeout(this.restTimer);
    this.close();
    this.show('0');
  }

  /** @param {'0' | '0.4' | '0.8'} opacity der Pille; in Ruhe halb so deckend wie beim Bewegen */
  show(opacity) {
    this.el.style.opacity = opacity;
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
    this.isCountDue = true;   // nach Ruhe: Zahl bei der nächsten Bewegung sofort
    clearTimeout(this.shrinkTimer);
    this.shrinkTimer = setTimeout(() => this.el.classList.add('icon-only'), AppConfig.settings.hintShrinkMs);
  }

  /** @param {MouseEvent} e */
  follow(e) {
    this.el.style.left = (e.clientX + 8) + 'px';
    this.el.style.top = (e.clientY + 8) + 'px';
    this.ring.style.translate = `${e.clientX}px ${e.clientY}px`;   // nur verschieben: kein neues Layout je Bewegung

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
    if (this.isCountDue) {
      this.isCountDue = false;
      this.updateText(e);
    }
    this.close();   // Bewegung: Pille
    clearTimeout(this.restTimer);
    this.restTimer = setTimeout(() => this.open(this.updateText(e)), REST_MS);
    clearTimeout(this.inactivityTimer);
    this.inactivityTimer = setTimeout(() => { this.inactive = true; }, AppConfig.settings.inactivityMs);
  }
}
