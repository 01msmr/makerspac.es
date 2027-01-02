// data-store.js - Einstellungen: Zustand (Sprache, Farbschema), Knöpfe oben rechts, Umzugslink.
// Das Menü selbst (viel DOM) liegt in settings-menu.js und wird erst beim ersten Öffnen geladen.

import { appContext, STORE, tr } from '../shared/app-context.js';
import { consent, regions } from './datasync.js';
import { ensureCss } from '../overlay/overlay-loader.js';
import { showToast } from '../shared/toast.js';
import { resolveLanguage } from '../shared/i18n.js';
import { isTouch } from '../shared/layout-mode.js';
import { applyCssColours, applyColorScheme } from '../shared/colours.js';

class DataStore {
  constructor() {
    this.container = null;
    /** @type {HTMLButtonElement | null} Zahnrad */
    this.gearButton = null;
    /** @type {(() => void) | undefined} */
    this.showRegionButton = undefined;
    /** @type {import('./settings-menu.js').SettingsMenu | null} */
    this.menu = null;
    this.init();
  }

  init() {
    const noUI = new URLSearchParams(location.search).has('noui');
    if (!noUI) this.createSettingsButton();
    this.loadColorScheme();
    // Aktive Push-Meldungen: Favoriten-Änderungen nachmelden (Modul nur laden, wenn es das Abo gibt)
    try { if (localStorage.getItem(STORE.push) === '1') import('./push-notify.js').then(m => m.initSync()).catch(() => {}); } catch { /* kein localStorage */ }
  }

  /** Text aus lang.json → settings; vor dem Laden leer (i18n.load ruft danach refreshUI) */
  t(key) {
    return tr(`settings.${key}`);
  }


  createSettingsButton() {
    this.container = document.createElement('div');
    this.container.className = 'settings-switcher';

    const settingsButton = document.createElement('button');
    settingsButton.className = 'settings-gear-button-solo settings-button';
    settingsButton.innerHTML = '<i class="fas fa-gear"></i>';
    settingsButton.setAttribute('aria-label', this.t('title'));
    settingsButton.setAttribute('role', 'tooltip');
    settingsButton.setAttribute('data-microtip-position', 'left');
    settingsButton.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleSettingsPopover();
    });

    // Rezoom button — links vom Gear, nur Desktop, Sichtbarkeit via map.js
    if (!(isTouch())) {
      const rezoomButton = document.createElement('button');
      rezoomButton.id = 'desktop-rezoom-btn';
      rezoomButton.className = 'settings-gear-button-solo desktop-rezoom-btn';
      rezoomButton.innerHTML = '<i class="fas fa-angle-up back-chevron"></i>';
      rezoomButton.setAttribute('aria-label', 'Zurück');
      this.container.appendChild(rezoomButton);
    }

    this.gearButton = settingsButton;
    this.container.append(this.createRegionButton(), settingsButton);
    document.body.appendChild(this.container);
  }

  /** Länder und Regionen an/aus, direkt auf der Karte: immer dasselbe Symbol, kräftig = an, blass = aus (nicht im iFrame: dort gibt es keine) */
  createRegionButton() {
    const button = Object.assign(document.createElement('button'), { className: 'settings-gear-button-solo regio-button', innerHTML: '<i class="region-icon"></i>', hidden: window !== window.top });
    button.setAttribute('role', 'tooltip');
    button.setAttribute('data-microtip-position', 'left');
    const show = () => {
      button.setAttribute('aria-pressed', String(regions.on()));
      button.setAttribute('aria-label', this.t('regions'));
    };
    this.showRegionButton = show;
    button.addEventListener('click', (e) => { e.stopPropagation(); regions.set(!regions.on()); });
    document.addEventListener('regionsToggled', show);
    // Kurzer Hinweis, was jetzt auf der Karte steht: wie bei den Filtern unter dem Logo
    document.addEventListener('regionsToggled', () => showToast(regions.on() ? `<i class="region-icon"></i> ${this.t('regions')}` : `<i class="fas fa-circle-nodes"></i> ${this.t('circles')}`));
    show();
    return button;
  }

  async toggleSettingsPopover() {
    // Stile und Modul liegen meist schon im Cache; hier abwarten, damit nichts ungestylt aufblitzt
    const [{ SettingsMenu }] = await Promise.all([import('./settings-menu.js'), ensureCss('css/settings.css')]);
    this.menu ||= new SettingsMenu(this);
    this.menu.toggle();
  }

  /** „Alle löschen“: Favoriten und nicht gesendeter Entwurf weg, Sprache und Farbschema auf Standard */
  resetAll() {
    appContext.bookmarks?.clearAllBookmarks();
    localStorage.removeItem(STORE.scheme);
    localStorage.removeItem(STORE.language);
    localStorage.removeItem(STORE.submitDraft);
    regions.set(true);
    this.setColorScheme('auto');
    this.changeLanguage(resolveLanguage(null, navigator.languages));
  }

  // Color Scheme
  setColorScheme(mode) {
    this.applyColorScheme(mode);
    this.copySettingsLink();
  }

  applyColorScheme(mode) {
    consent.set('color-scheme', mode);
    applyColorScheme(mode);
    applyCssColours();
  }

  loadColorScheme() {
    // Nicht setColorScheme: das kopierte bei jedem Start den Umzugslink
    this.applyColorScheme(consent.get('color-scheme') || 'auto');
  }

  // Language
  async changeLanguage(langCode) {
    consent.set('preferred_language', langCode);

    if (appContext.i18n) {
      await appContext.i18n.setLanguage(langCode);   // lädt die Sprachdatei bei Bedarf nach; danach erst UI aktualisieren
    }

    this.refreshUI();
    document.dispatchEvent(new CustomEvent('languageChanged', {
      detail: { language: langCode }
    }));

    this.copySettingsLink();
  }

  refreshUI() {
    const searchBar = /** @type {HTMLInputElement} */ (document.getElementById('search-bar'));
    if (searchBar && appContext.i18n) {
      searchBar.placeholder = appContext.i18n.t('searchPlaceholder');
    }
    this.gearButton?.setAttribute('aria-label', this.t('title'));   // Tooltip auch bei geschlossenem Menü
    this.showRegionButton?.();
    if (this.menu?.isOpen) this.menu.refresh();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // UMZUGSLINK (#s=…): Farbe, Sprache und Favoriten für ein anderes Gerät oder als Sicherung.
  // Steht nie in der Adresse (dort nur, was man sieht → routing.js viewHash); datasync.js übernimmt ihn beim Öffnen.
  // ═══════════════════════════════════════════════════════════════════════════

  encodeSettingsHash() {
    const colorSchemes = ['auto', 'light', 'dark'];
    const cs = colorSchemes.indexOf(consent.get('color-scheme') || 'auto');
    const lang = consent.get('preferred_language') || appContext.i18n?.currentLang || 'de';   // nicht fest „de“: der Link stellt die Sprache beim Öffnen um

    let hash = `#s=${Math.max(0, cs)}${lang}`;

    const bookmarks = appContext.bookmarks?.getBookmarkedIds?.() || [];
    if (bookmarks.length > 0) {
      hash += '-' + bookmarks.slice().sort((a, b) => a - b).join('.');
    }

    return hash;
  }

  /** Vollständiger Umzugslink (QR-Code, Zwischenablage), unabhängig von der aktuellen Adresse */
  settingsLink() {
    return new URL(this.encodeSettingsHash(), window.location.href).href;
  }

  /** Nach jeder eigenen Änderung: aktueller Umzugslink in die Zwischenablage (als Lesezeichen = Sicherung) */
  copySettingsLink() {
    clearTimeout(this._copyDebounce);
    this._copyDebounce = setTimeout(async () => {
      try {
        await navigator.clipboard.writeText(this.settingsLink());

        const now = Date.now();
        const isRapid = this._lastHashToastTime && (now - this._lastHashToastTime < 10000);
        this._lastHashToastTime = now;

        if (isRapid) {
          const msg = this.t('linkCopiedNew');
          showToast(msg);
        } else {
          const msg = this.t('linkCopied');
          showToast(msg);
        }
      } catch (err) {
        // Clipboard nicht verfügbar (z.B. HTTP, iframe)
      }
    }, 300);
  }
}

export { DataStore };
export const dataStore = new DataStore();
