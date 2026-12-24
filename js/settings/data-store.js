// data-store.js - Einstellungen: Zustand (Sprache, Farbschema), Knöpfe oben rechts, Umzugslink.
// Das Menü selbst (viel DOM) liegt in settings-menu.js und wird erst beim ersten Öffnen geladen.

import { consent } from './datasync.js';
import { ensureCss } from '../overlay/overlay-loader.js';
import { showToast } from '../shared/toast.js';
import { isTouch } from '../shared/layout-mode.js';
import { isDarkMode as prefersDark } from '../shared/colours.js';

class DataStore {
  constructor() {
    this.container = null;
    /** @type {HTMLButtonElement | null} Zahnrad */
    this.gearButton = null;
    /** @type {import('./settings-menu.js').SettingsMenu | null} */
    this.menu = null;
    this.init();
  }

  init() {
    const noUI = new URLSearchParams(location.search).has('noui');
    if (!noUI) this.createSettingsButton();
    this.loadColorScheme();
    // Aktive Push-Meldungen: Favoriten-Änderungen nachmelden (Modul nur laden, wenn es das Abo gibt)
    try { if (localStorage.getItem('pushEnabled') === '1') import('./push-notify.js').then(m => m.initSync()).catch(() => {}); } catch { /* kein localStorage */ }
  }

  // ✅ Hole Übersetzungen aus i18n (lang.json)
  t(key) {
    if (window.i18n && window.i18n.t) {
      const translation = window.i18n.t(`settings.${key}`);
      if (translation === `settings.${key}`) {
        return this.getFallbackTranslation(key);
      }
      return translation;
    }
    return this.getFallbackTranslation(key);
  }

  getFallbackTranslation(key) {
    const fallbacks = {
      title: 'Einstellungen',
      language: 'Sprache',
      colorScheme: 'Farbschema',
      clustering: 'Orte clustern',
      clusteringOn: 'aktivieren',
      clusteringOff: 'deaktivieren',
      mapService: 'Navigation mit',
      light: 'Hell',
      auto: 'Automatisch',
      dark: 'Dunkel',
      bookmarks: 'Favoriten',
      share: 'Teilen',
      import: 'Importieren',
      deleteAll: 'Alle löschen',
      confirmDelete: 'Alle Favoriten löschen?',
      aboutLink: 'Über Makerspaces ›',
      embedLink: 'Karte einbetten ›'
    };
    return fallbacks[key] || key;
  }


  createSettingsButton() {
    this.container = document.createElement('div');
    this.container.className = 'settings-switcher';

    const settingsButton = document.createElement('button');
    settingsButton.className = 'settings-gear-button-solo';
    settingsButton.innerHTML = '<i class="fas fa-gear"></i>';
    settingsButton.setAttribute('aria-label', this.t('title'));
    settingsButton.setAttribute('role', 'tooltip');
    settingsButton.setAttribute('data-microtip-position', 'left');
    settingsButton.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleSettingsPopover();
    });
    settingsButton.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      window.zoomManager?.toggleZoomIndicator();
    });

    // Rezoom button — links vom Gear, nur Desktop, Sichtbarkeit via map.js
    if (!(isTouch())) {
      const rezoomButton = document.createElement('button');
      rezoomButton.id = 'desktop-rezoom-btn';
      rezoomButton.className = 'settings-gear-button-solo desktop-rezoom-btn';
      rezoomButton.innerHTML = '<i class="fas fa-compress"></i>';
      rezoomButton.setAttribute('aria-label', 'Auf gefilterte Ergebnisse zoomen');
      this.container.appendChild(rezoomButton);
    }

    this.gearButton = settingsButton;
    this.container.appendChild(settingsButton);
    document.body.appendChild(this.container);
  }

  async toggleSettingsPopover() {
    // Stile und Modul liegen meist schon im Cache; hier abwarten, damit nichts ungestylt aufblitzt
    const [{ SettingsMenu }] = await Promise.all([import('./settings-menu.js'), ensureCss('css/settings.css')]);
    this.menu ||= new SettingsMenu(this);
    this.menu.toggle();
  }

  /** „Alle löschen“: Favoriten weg, Sprache und Farbschema auf Standard */
  resetAll() {
    window.bookmarkManager?.clearAllBookmarks();
    localStorage.removeItem('color-scheme');
    localStorage.removeItem('preferred_language');
    this.setColorScheme('auto');
    this.changeLanguage('de');
  }

  // Color Scheme
  setColorScheme(mode) {
    this.applyColorScheme(mode);
    this.copySettingsLink();
  }

  applyColorScheme(mode) {
    consent.set('color-scheme', mode);
    if (mode === 'auto') {
      document.documentElement.removeAttribute('data-color-scheme');
    } else {
      document.documentElement.setAttribute('data-color-scheme', mode);
    }
    this.updateMapColorScheme(mode);
  }

  updateMapColorScheme(mode) {
    let isDarkMode = false;
    if (mode === 'dark') {
      isDarkMode = true;
    } else if (mode === 'auto') {
      isDarkMode = prefersDark();
    }
    const mapContainer = document.getElementById('map');
    if (mapContainer) {
      if (isDarkMode) mapContainer.classList.add('dark-mode-map');
      else mapContainer.classList.remove('dark-mode-map');
    }
    // Wirksames Schema unverändert (z. B. auto → hell bei hellem System und zurück): Kartenstil nicht neu aufbauen (kein Aufblitzen)
    if (window.__appliedMapDark === isDarkMode) return;   // map-tiles.js merkt, welches Schema die Kacheln wirklich haben
    if (window.updateMapTiles && typeof window.updateMapTiles === 'function') {
      window.updateMapTiles();
    }
  }

  loadColorScheme() {
    // Nicht setColorScheme: das kopierte bei jedem Start den Umzugslink
    this.applyColorScheme(consent.get('color-scheme') || 'auto');
  }

  // Language
  async changeLanguage(langCode) {
    window.currentLanguage = langCode;
    consent.set('preferred_language', langCode);

    if (window.i18n) {
      await window.i18n.setLanguage(langCode);   // lädt die Sprachdatei bei Bedarf nach; danach erst UI aktualisieren
    }

    this.refreshUI();
    document.dispatchEvent(new CustomEvent('languageChanged', {
      detail: { language: langCode }
    }));

    this.copySettingsLink();
  }

  refreshUI() {
    const searchBar = document.getElementById('search-bar');
    if (searchBar && window.i18n) {
      searchBar.placeholder = window.i18n.t('searchPlaceholder');
    }
    this.gearButton?.setAttribute('aria-label', this.t('title'));   // Tooltip auch bei geschlossenem Menü
    if (this.menu?.isOpen) this.menu.refresh();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // UMZUGSLINK (#s=…): Farbe, Sprache und Favoriten für ein anderes Gerät oder als Sicherung.
  // Steht nie in der Adresse (dort nur, was man sieht → routing.js viewHash); datasync.js übernimmt ihn beim Öffnen.
  // ═══════════════════════════════════════════════════════════════════════════

  encodeSettingsHash() {
    const colorSchemes = ['auto', 'light', 'dark'];
    const cs = colorSchemes.indexOf(consent.get('color-scheme') || 'auto');
    const lang = consent.get('preferred_language') || window.currentLanguage || 'de';   // nicht fest „de“: der Link stellt die Sprache beim Öffnen um

    let hash = `#s=${Math.max(0, cs)}${lang}`;

    const bookmarks = window.bookmarkManager?.getBookmarkedIds?.() || [];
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
          const msg = this.t('linkCopiedNew') || '<b>neuen</b> Settings-Link kopiert';
          showToast(msg);
        } else {
          const msg = this.t('linkCopied') || 'Für Lesezeichen: Settings-Link kopiert';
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
