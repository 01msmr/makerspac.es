// @ts-check
// nearby-hint.js - Hinweis am Mauszeiger („Makerspaces im Umkreis [rechte Maustaste]“) mit gestricheltem Vorschaukreis: folgt der Maus, schrumpft zum Symbol, verblasst

import { appContext, tr } from '../shared/app-context.js';
import AppConfig from '../shared/config.js';
import { isTouch } from '../shared/layout-mode.js';

const REST_MS = 150;   // ruht die Maus so lange, gilt die Zahl für diese Stelle

/** Maus mit gefüllter rechter Taste (selbst gezeichnet: die Symbolschrift kennt nur die neutrale Maus); steht statt des Worts „Rechtsklick“ */
const RIGHT_CLICK = '<svg class="hint-mouse" viewBox="0 -4.6 16.6 22.6" width="12.5" height="17" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">'
  + '<path fill="currentColor" d="M6 1A5 5 0 0 1 11 6V8H6Z"/><rect x="1" y="1" width="10" height="16" rx="5"/><path d="M1 8H11M6 1V8"/>'
  + '<path stroke-width="1.1" stroke-linecap="round" d="M6.65 -1.47A7.5 7.5 0 0 1 13.47 5.35M6.87 -3.96A10 10 0 0 1 15.96 5.13"/></svg>';   // Bewegungslinien, Mittelpunkt wie die Rundung der Maus (6,6)

/** Mit Maus und Treffern: „3 [Pin] bis 10 km [Maus]“, der Pin steht für „Makerspaces“ (als HTML, nur eigene Texte und Zahlen) @param {{ count: number, radius: number }} [found] */
function hintText(found) {
  const { i18n } = appContext;
  if (isTouch()) return tr('nearbySpaces.hintTouch');
  if (!found?.count || !i18n) return `${tr('nearbySpaces.hint')} ${RIGHT_CLICK}`;
  const pin = `<i class="${AppConfig.icons.ui.marker} fa-width-auto" aria-hidden="true"></i><span class="visually-hidden">${i18n.spacesWord(found.count)}</span>`;
  return i18n.t('nearbySpaces.hintCount').replace('{count}', String(found.count)).replace('{spaces}', pin).replace('{radius}', String(found.radius)) + ` ${RIGHT_CLICK}`;
}

export class NearbyHint {
  /** @param {() => boolean} isSuppressed true = gerade nicht zeigen (Popover offen) @param {(event: MouseEvent) => { count: number, radius: number }} foundAt */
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
    this.el.dataset.show = 'off';   // erst die Maus zeigt ihn: sonst klebte er oben links (am Tablet für immer)
    this.el.innerHTML = `
      <div class="hint-icon-wrapper">
        <i class="${AppConfig.icons.ui.locationArrow}"></i>
      </div>
      <b></b>
      <i class="hint-back fas fa-angle-up back-chevron" aria-hidden="true"></i>
      <span>${hintText()}</span>
    `;
    // Vorschaukreis: zeigt, was der Rechtsklick tut. Jedes Mal, wenn der Text in voller Länge beginnt, blendet er leicht danach ein und wieder aus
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

  /** Nur der Zurück-Pfeil, an der Stelle des Mauszeigers @param {HTMLElement} target */
  point(target) {
    [this.restTimer, this.fadeTimer, this.shrinkTimer].forEach(clearTimeout);
    this.el.classList.add('is-up');
    this.el.classList.remove('icon-only');   // sonst bliebe die Trefferzahl neben dem Pfeil stehen
    target.closest('.leaflet-container')?.classList.add('is-back');
    this.el.dataset.show = 'move';
    this.ring.classList.remove('is-on', 'is-pulsing');
  }

  unpoint() {
    this.el.classList.remove('is-up');
    document.querySelector('.leaflet-container.is-back')?.classList.remove('is-back');
  }

  /** @param {MouseEvent | undefined} [pointer] Stelle, für die die Zahl gilt */
  updateText(pointer = this.pointer) {
    this.pointer = pointer;
    const found = pointer && !isTouch() ? this.foundAt(pointer) : undefined;
    const span = this.el.querySelector('span'), count = this.el.querySelector('b');
    if (span) span.innerHTML = hintText(found);
    if (count) count.textContent = String(found?.count || '');   // geschrumpft bleibt die Zahl neben dem Fadenkreuz
  }

  hide() {
    this.unpoint();
    clearTimeout(this.fadeTimer);   // sonst holte ihn das Verblassen zurück
    this.show('off');
  }

  /** @param {'off' | 'rest' | 'move'} state Text und Kreis gemeinsam; in Ruhe halb so deckend wie beim Bewegen */
  show(state) {
    this.el.dataset.show = state;
    this.ring.classList.toggle('is-on', state !== 'off');
  }

  /** Nach dem Schließen von „In der Nähe“: wieder in voller Länge */
  reset() {
    this.el.classList.remove('icon-only');
    this.shrinkLater();
  }

  shrinkLater() {
    this.isRingDue = true;   // voller Text beginnt neu: der Kreis zeigt sich bei der nächsten Bewegung einmal
    clearTimeout(this.shrinkTimer);
    this.shrinkTimer = setTimeout(() => this.el.classList.add('icon-only'), AppConfig.settings.hintShrinkMs);
  }

  /** @param {MouseEvent} e */
  follow(e) {
    this.el.style.translate = `${e.clientX + 8}px ${e.clientY + 8}px`;   // nur verschieben, wie beim Kreis darunter
    this.ring.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;   // nur verschieben: kein neues Layout je Bewegung

    // Nur auf der freien Karte sichtbar (nicht auf Knöpfen, Popups; auf Pins und Kreisen steht dort das Namensschild)
    const target = /** @type {HTMLElement} */ (e.target);
    const isOverMap = document.getElementById('map')?.contains(target) && !target.closest('.leaflet-control-container, .leaflet-popup, .leaflet-marker-icon, .cluster-names');
    const settingsOpen = document.querySelector('.settings-switcher .settings-popover:not(.is-hidden, .is-closing)');
    if (!isOverMap || settingsOpen || this.isSuppressed()) { this.hide(); return; }

    // Gewählte Region, Maus im Dunkeln: der Mauszeiger ist der Zurück-Pfeil (region-layer.js), statt „Rechtsklick“
    if (appContext.regions?.leadsUp(e)) { this.el.style.translate = `${e.clientX}px ${e.clientY}px`; this.point(target); return; }
    this.unpoint();
    if (appContext.regions?.holds()) { this.hide(); return; }   // Regionen-Navigation: kein Umkreis per Maus, also auch kein Hinweis darauf

    this.show('move');
    clearTimeout(this.fadeTimer);
    this.fadeTimer = setTimeout(() => { if (!this.isSuppressed()) this.show('rest'); }, AppConfig.settings.hintFadeMs);

    // Maus war länger still: wieder in voller Länge zeigen
    if (this.inactive) {
      this.inactive = false;
      this.el.classList.remove('icon-only');
      this.shrinkLater();
    }
    if (this.isRingDue) {
      this.isRingDue = false;
      this.ring.classList.add('is-pulsing');
      this.updateText(e);
    }
    clearTimeout(this.restTimer);
    this.restTimer = setTimeout(() => this.updateText(e), REST_MS);
    clearTimeout(this.inactivityTimer);
    this.inactivityTimer = setTimeout(() => { this.inactive = true; }, AppConfig.settings.inactivityMs);
  }
}
