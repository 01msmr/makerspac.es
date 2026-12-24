// settings-menu.js - Einstellungs-Menü (.settings-popover): öffnen/schließen und Verhalten der Zeilen.
// Lazy: data-store.js lädt es beim ersten Klick auf das Zahnrad. HTML: settings-view.js · Dialoge: settings-dialogs.js · Zustand: data-store.js

import { appContext } from '../shared/app-context.js';
import { consent } from './datasync.js';
import { openOverlayTab } from '../overlay/overlay-loader.js';
import { isTouch } from '../shared/layout-mode.js';
import { hideToast } from '../shared/toast.js';
import { menuHtml } from './settings-view.js';
import { showQrDialog, confirmAt } from './settings-dialogs.js';

export class SettingsMenu {
  /** @param {import('./data-store.js').DataStore} store */
  constructor(store) {
    this.store = store;
    /** @type {typeof import('./push-notify.js') | null} */
    this.push = null;
    this.el = document.createElement('div');
    this.el.className = 'settings-popover is-hidden';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', store.t('title'));
    this.el.innerHTML = menuHtml(key => store.t(key));
    this.connectRows();
    if (isTouch()) this.makeMoreCollapsible();
    store.container.appendChild(this.el);
  }

  // ── Öffnen / Schließen ──────────────────────────────────────────────────

  get isOpen() { return !this.el.classList.contains('is-hidden'); }

  toggle() { if (this.isOpen) this.close(); else this.open(); }

  open() {
    const byKeyboard = this.store.gearButton.matches(':focus-visible');
    this.el.classList.remove('is-hidden');
    hideToast();   // läge auf dem Handy über den ersten Zeilen
    window.dispatchEvent(new Event('settingsPopoverOpened'));   // favorite-greeting.js: Begrüßungskarten schließen
    this.store.gearButton.style.visibility = 'hidden';
    this.refresh();
    if (byKeyboard) this.el.querySelector('.settings-close-btn').focus();

    this.onKeydown = (e) => {
      if (e.key !== 'Escape') return;
      const dialog = document.querySelector('.sync-dialog-overlay');   // QR-Code offen: zuerst nur ihn schließen
      if (dialog) dialog.remove(); else this.close();
    };
    document.addEventListener('keydown', this.onKeydown);

    this.onOutsideClick = (e) => {
      if (!this.store.container.contains(e.target) && !e.target.closest('.sync-dialog-overlay')) this.close();
    };
    // verzögert: der Klick, der das Menü öffnet, soll es nicht gleich wieder schließen
    this.outsideTimer = setTimeout(() => document.addEventListener('click', this.onOutsideClick), 100);
  }

  close() {
    const byKeyboard = this.el.contains(document.activeElement?.closest(':focus-visible') ?? null);
    this.el.classList.add('is-hidden');
    this.store.gearButton.style.visibility = '';
    if (byKeyboard) {
      const { gearButton } = this.store;
      gearButton.style.transition = 'none';   // solange das Zahnrad noch einblendet, nimmt es keinen Fokus an
      gearButton.focus();
      gearButton.style.transition = '';
    }
    clearTimeout(this.outsideTimer);
    document.removeEventListener('click', this.onOutsideClick);
    document.removeEventListener('keydown', this.onKeydown);
  }

  // ── Anzeige ─────────────────────────────────────────────────────────────

  /** Beschriftungen in der aktuellen Sprache, aktive Knöpfe nach aktuellem Zustand */
  refresh() {
    const { store } = this;
    this.el.querySelectorAll('[data-label]').forEach(n => { n.textContent = store.t(n.dataset.label); });
    this.el.querySelectorAll('[data-aria]').forEach(n => { n.setAttribute('aria-label', store.t(n.dataset.aria)); });
    this.markActive('lang', appContext.i18n?.currentLang ?? 'de');
    this.markActive('mode', consent.get('color-scheme') || 'auto');
    this.markActive('nav', consent.get('mapService') || 'osm');
    this.markActive('cluster', (appContext.mapUtils?.isClusteringEnabled() ?? true) ? 'on' : 'off');
    this.refreshNotifications().catch(() => {});
  }

  /** Von den Knöpfen mit data-<name> genau den mit diesem Wert hervorheben @param {string} name @param {string} value */
  markActive(name, value) {
    this.el.querySelectorAll(`[data-${name}]`).forEach(b => {
      const isActive = b.dataset[name] === value;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-pressed', String(isActive));
    });
  }

  // ── Zeilen ──────────────────────────────────────────────────────────────

  /** Klick auf jeden Knopf mit data-<name>: handler(Wert, Knopf) @param {string} name @param {(value: string, button: HTMLElement) => void} handler */
  onPick(name, handler) {
    this.el.querySelectorAll(`[data-${name}]`).forEach(button => button.addEventListener('click', (e) => {
      e.stopPropagation();
      handler(button.dataset[name], button);
    }));
  }

  connectRows() {
    const { store } = this;
    this.el.querySelector('.settings-close-btn').addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
    this.onPick('lang', code => store.changeLanguage(code));
    this.onPick('mode', mode => { store.setColorScheme(mode); this.markActive('mode', mode); });
    this.onPick('cluster', value => { appContext.mapUtils?.toggleClustering(value === 'on'); this.refresh(); });
    this.onPick('nav', service => this.setNavigationService(service));
    this.onPick('push', value => this.setNotifications(value === 'on'));
    this.onPick('action', (action, button) => {
      if (action === 'qr-settings') showQrDialog(store.settingsLink());   // nicht location.href: dort steht oft ein Link wie #/germany
      else this.confirmDeleteAll(button);
    });
    this.onPick('tab', tab => { this.close(); openOverlayTab(tab); });
  }

  /** @param {string} service */
  setNavigationService(service) {
    consent.set('mapService', service);
    consent.remove('mapServiceTimestamp');
    this.markActive('nav', service);
    document.querySelectorAll('.navigation-icon').forEach(link => link.setAttribute('data-service', service));
  }

  /** @param {HTMLElement} button */
  confirmDeleteAll(button) {
    const { store } = this;
    confirmAt(button, {
      question: store.t('confirmDeleteSettings'),
      yes: store.t('confirmYes'),
      onConfirm: () => store.resetAll(),
    });
  }

  // ── Meldungen (Web Push für Favoriten, push-notify.js) ──────────────────

  async loadPush() { return this.push ||= await import('./push-notify.js'); }

  async refreshNotifications() {
    const state = await (await this.loadPush()).pushState(isTouch());
    this.el.querySelector('.settings-header-notify').classList.toggle('is-hidden', state === 'unsupported');
    this.markActive('push', state === 'on' ? 'on' : 'off');
    const key = { 'needs-install': 'notificationsInstall', denied: 'notificationsDenied' }[state];
    this.showHint(key ? this.store.t(key) : '');
  }

  /** @param {boolean} on */
  async setNotifications(on) {
    let failure = '';
    try {
      const push = await this.loadPush();
      if (!on) await push.disable();
      else if (await push.enable()) push.initSync();
    } catch (err) {
      console.warn('Push:', err);
      if (on) failure = `${this.store.t('notificationsError')}: ${err?.message || err}`;
    }
    await this.refreshNotifications().catch(() => {});
    if (failure) this.showHint(failure);   // Grund sichtbar (sonst bliebe der Schalter ohne Erklärung auf „aus“)
  }

  /** @param {string} text leer = ausblenden */
  showHint(text) {
    const hint = this.el.querySelector('.settings-hint');
    hint.textContent = text;
    hint.hidden = !text;
  }

  // ── „Mehr zu makerspac.es“ ──────────────────────────────────────────────

  /** Nur Touch: Überschrift = Klapp-Knopf (Pfeil rechts), Zeilen anfangs versteckt */
  makeMoreCollapsible() {
    const head = this.el.querySelector('.settings-more-heading');
    const links = this.el.querySelectorAll('.settings-more-link');
    head.insertAdjacentHTML('beforeend', '<i class="fas fa-angle-down settings-more-chevron" aria-hidden="true"></i>');
    head.setAttribute('role', 'button');
    head.tabIndex = 0;
    const setOpen = (open) => {
      links.forEach(l => { l.hidden = !open; });
      head.setAttribute('aria-expanded', String(open));
      head.classList.toggle('is-collapsed', !open);   // zugeklappt ist die Überschrift die letzte Zeile (untere Rundung)
    };
    const toggle = (e) => { e.stopPropagation(); setOpen(links[0].hidden); };
    setOpen(false);
    head.addEventListener('click', toggle);
    head.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(e); } });
  }
}
