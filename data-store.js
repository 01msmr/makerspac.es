// data-store.js - Settings: Sprache, Farbschema, Clustering, Bookmarks, Consent

import { consent } from './datasync.js';
import { openOverlayTab, loadQrCode, ensureCss } from './overlay-loader.js';
import { showToast } from './toast.js';
import { isTouch } from './layout-mode.js';
import { isDarkMode as prefersDark } from './colours.js';

class DataStore {
  constructor() {
    // ✅ Lade Sprache SOFORT aus localStorage (synchron!)
    const savedLang = consent.get('preferred_language');
    this.currentLanguage = savedLang || 'de'; // Fallback zu 'de'


    this.container = null;
    this.settingsPopover = null;
    this.documentClickHandler = null;
    this.init();
  }

  init() {
    const noUI = new URLSearchParams(location.search).has('noui');
    if (!noUI) this.createSettingsButton();
    // Das Einstellungs-Menü (viel DOM) wird erst beim ersten Öffnen gebaut (toggleSettingsPopover) — nicht im Startpfad
    this.loadLanguagePreference();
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

    this.container.appendChild(settingsButton);
    document.body.appendChild(this.container);
  }

  /**
   * Erstellt das Popover nur einmal beim Initialisieren der Seite.
   */
  createSettingsPopover() {
    if (this.settingsPopover) return;

    this.settingsPopover = document.createElement('div');
    this.settingsPopover.className = 'settings-popover is-hidden'; // Standardmäßig unsichtbar

    // 0. TITEL-ZEILE mit Close-Button
    const titleHeader = document.createElement('div');
    titleHeader.className = 'settings-header settings-title-header';
    titleHeader.innerHTML = `
      <div class="settings-header-content">
        <i class="fas fa-gear"></i>
        <span>${this.t('title')}</span>
      </div>
      <button class="settings-close-btn"><i class="fas fa-xmark"></i></button>
    `;
    titleHeader.querySelector('.settings-close-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeSettingsPopover();
    });
    this.settingsPopover.appendChild(titleHeader);

    // 1. SPRACHE SECTION - ZWEIZEILIG
    const languageHeader = document.createElement('div');
    languageHeader.className = 'settings-header settings-header-languages';

    const languages = [
      { code: 'de', flag: 'de', name: 'Deutsch' },
      { code: 'en', flag: 'gb', name: 'English' },
      { code: 'fr', flag: 'fr', name: 'Français' },
      { code: 'nl', flag: 'nl', name: 'Nederlands' },
      { code: 'it', flag: 'it', name: 'Italiano' },
      { code: 'da', flag: 'dk', name: 'Dansk' },
      { code: 'uk', flag: 'ua', name: 'Українська' }
    ];

    const languageIconsHTML = languages.map((lang, i) => {
      const isActive = lang.code === this.currentLanguage ? 'active' : '';
      const pos = i >= languages.length - 2 ? 'bottom-left' : 'bottom';
      return `<span class="fi fi-${lang.flag} settings-icon-btn settings-flag-btn ${isActive}" data-lang="${lang.code}" aria-label="${lang.name}" role="tooltip" data-microtip-position="${pos}"></span>`;
    }).join('');

    languageHeader.innerHTML = `
      <div class="settings-header-row">
        <div class="settings-header-content">
          <i class="fas fa-language"></i>
          <span>${this.t('language')}</span>
        </div>
      </div>
      <div class="settings-header-row">
        <div class="settings-header-icons settings-language-icons">
          ${languageIconsHTML}
        </div>
      </div>
    `;

    this.settingsPopover.appendChild(languageHeader);

    languageHeader.querySelectorAll('[data-lang]').forEach(flag => {
      flag.addEventListener('click', (e) => {
        e.stopPropagation();
        const langCode = flag.dataset.lang;
        this.changeLanguage(langCode);
      });
    });

    // 2. DARK MODE SECTION
    const darkModeHeader = document.createElement('div');
    darkModeHeader.className = 'settings-header';
    const currentMode = consent.get('color-scheme') || 'auto';

    darkModeHeader.innerHTML = `
      <div class="settings-header-content">
        <i class="fas fa-circle-half-stroke"></i>
        <span>${this.t('colorScheme')}</span>
      </div>
      <div class="settings-header-icons">
        <span class="settings-icon-btn ${currentMode === 'auto' ? 'active' : ''}" data-mode="auto" aria-label="${this.t('auto')}" role="tooltip" data-microtip-position="bottom"><i class="fas fa-adjust"></i></span>
        <span class="settings-icon-btn ${currentMode === 'light' ? 'active' : ''}" data-mode="light" aria-label="${this.t('light')}" role="tooltip" data-microtip-position="bottom-left"><i class="far fa-circle"></i></span>
        <span class="settings-icon-btn ${currentMode === 'dark' ? 'active' : ''}" data-mode="dark" aria-label="${this.t('dark')}" role="tooltip" data-microtip-position="bottom-left"><i class="fas fa-circle"></i></span>
      </div>
    `;

    darkModeHeader.querySelectorAll('[data-mode]').forEach(icon => {
      icon.addEventListener('click', (e) => {
        e.stopPropagation();
        const mode = icon.dataset.mode;
        this.setColorScheme(mode);
        darkModeHeader.querySelectorAll('[data-mode]').forEach(i => i.classList.remove('active'));
        icon.classList.add('active');
      });
    });

    this.settingsPopover.appendChild(darkModeHeader);

    // 3. CLUSTERING SECTION - JETZT ALS EINZELNER TOGGLE
    const clusteringHeader = document.createElement('div');
    clusteringHeader.className = 'settings-header';

    const isClusteringActive = window.mapUtils ? window.mapUtils.isClusteringEnabled() : true;
    clusteringHeader.innerHTML = `
      <div class="settings-header-content">
        <i class="fas fa-circle-nodes"></i>
        <span>${this.t('clustering')}</span>
      </div>
      <div class="settings-header-icons">
        <span class="settings-icon-btn ${isClusteringActive ? 'active' : ''}" id="clustering-btn-cluster" aria-label="${this.t('clusteringOn')}" role="tooltip" data-microtip-position="bottom"><i class="fas fa-circle-nodes"></i></span>
        <span class="settings-icon-btn ${!isClusteringActive ? 'active' : ''}" id="clustering-btn-pin" aria-label="${this.t('clusteringOff')}" role="tooltip" data-microtip-position="bottom-left"><i class="fas fa-location-dot"></i></span>
      </div>
    `;

    clusteringHeader.querySelector('#clustering-btn-cluster').addEventListener('click', (e) => {
      e.stopPropagation();
      window.mapUtils?.toggleClustering(true);
      this.updateClusteringToggleUI();
    });
    clusteringHeader.querySelector('#clustering-btn-pin').addEventListener('click', (e) => {
      e.stopPropagation();
      window.mapUtils?.toggleClustering(false);
      this.updateClusteringToggleUI();
    });

    this.settingsPopover.appendChild(clusteringHeader);

    // 4. NAVIGATION SERVICE SECTION
    const navServiceHeader = document.createElement('div');
    navServiceHeader.className = 'settings-header';
    const currentNavService = consent.get('mapService') || 'osm';

    navServiceHeader.innerHTML = `
      <div class="settings-header-content">
        <i class="fas fa-route"></i>
        <span>${this.t('mapService')}</span>
      </div>
      <div class="settings-header-icons">
        <span class="settings-icon-btn ${currentNavService === 'osm' ? 'active' : ''}" data-nav="osm" aria-label="OpenStreetMap" role="tooltip" data-microtip-position="bottom"><i class="fas fa-map"></i></span>
        <span class="settings-icon-btn ${currentNavService === 'google' ? 'active' : ''}" data-nav="google" aria-label="Google Maps" role="tooltip" data-microtip-position="bottom"><i class="fab fa-google"></i></span>
        <span class="settings-icon-btn ${currentNavService === 'apple' ? 'active' : ''}" data-nav="apple" aria-label="Apple Maps" role="tooltip" data-microtip-position="bottom"><i class="fab fa-apple"></i></span>
      </div>
    `;

    navServiceHeader.querySelectorAll('[data-nav]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const service = btn.dataset.nav;
        consent.set('mapService', service);
        consent.remove('mapServiceTimestamp');
        navServiceHeader.querySelectorAll('[data-nav]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.querySelectorAll('.navigation-icon').forEach(navLink => {
          navLink.setAttribute('data-service', service);
        });
      });
    });

    this.settingsPopover.appendChild(navServiceHeader);

    // 4b. BENACHRICHTIGUNGEN (Web Push: Favoriten, die in 3 Std. öffnen) — nur sichtbar, wenn der Browser es kann (push-notify.js)
    this.createNotificationsSection();

    // 5. SAVED SETTINGS SECTION
    const settingsSection = document.createElement('div');
    settingsSection.className = 'settings-header';
    settingsSection.innerHTML = `
      <div class="settings-header-content">
        <i class="fas fa-floppy-disk"></i>
        <span>${this.t('savedSettings')}</span>
      </div>
      <div class="settings-header-icons">
        <span class="settings-icon-btn" data-action="qr-settings" aria-label="${this.t('qrSettings')}" role="tooltip" data-microtip-position="bottom-left"><i class="fas fa-qrcode"></i></span>
        <span class="settings-icon-btn settings-icon-danger" data-action="delete-all" aria-label="${this.t('deleteAll')}" role="tooltip" data-microtip-position="bottom-left"><i class="fas fa-trash"></i></span>
      </div>
    `;

    settingsSection.querySelector('[data-action="qr-settings"]').addEventListener('click', (e) => {
      e.stopPropagation();
      this.showSettingsQRCode();
    });
    settingsSection.querySelector('[data-action="delete-all"]').addEventListener('click', (e) => {
      e.stopPropagation();
      this.showDeleteConfirmation(e.target.closest('.settings-icon-btn'));
    });

    this.settingsPopover.appendChild(settingsSection);

    // ===================================================================
    // === STORAGE/CONSENT SECTION — DEAKTIVIERT ========================
    // ===================================================================
    /*
    const storageHeader = document.createElement('div');
    storageHeader.className = 'settings-header';
    storageHeader.id = 'settings-storage-section';

    const stateText = this._getConsentStateText();
    storageHeader.innerHTML = `
      <div class="settings-header-content">
        <i class="fas fa-database"></i>
        <span>${this.t('storage')}: ${stateText}</span>
      </div>
      <div class="settings-header-icons">
        <i class="fas fa-rotate settings-icon-btn" data-action="reset-consent" title="${this.t('resetConsent')}"></i>
      </div>
    `;

    storageHeader.querySelector('[data-action="reset-consent"]').addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleSettingsPopover();
      if (window.consent) {
        window.consent.resetAndAsk();
      }
    });

    this.settingsPopover.appendChild(storageHeader);
    */
    // ===================================================================
    // === STORAGE/CONSENT SECTION — ENDE ===============================
    // ===================================================================
    // Footer: „Mehr zu makerspac.es“ — alle Overlay-Bereiche als Liste (Icon + Text); Desktop offen, Touch eingeklappt
    this.createMoreSection();

    this.container.appendChild(this.settingsPopover);

    // Führe die Übersetzung und Zustands-Aktualisierung beim Erstellen aus
    this.updateSettingsLabels();
    this.updateClusteringToggleUI();
  }

  /**
   * Bereich „Mehr zu makerspac.es“ am Ende der Einstellungen: Zwischenüberschrift (gleiche Bauart wie der Titel „Einstellungen“, nur
   * kleiner) und darunter die fünf Overlay-Bereiche als Zeilen (gleiche Zeilen wie die Einstellungen: Icon + Text; gleiche Icons und
   * Namen wie die Reiter im Overlay, embed-overlay.js). Ein Tipp schließt das Popup und öffnet den Reiter.
   * Desktop: immer offen, nicht einklappbar. Nur Touch (Phone/Tablet): eingeklappt, die Überschrift klappt auf (Popup bleibt niedrig).
   * Alles aus vorhandenen Klassen (.settings-header …) — keine eigene Zeilen-Optik; die Zeilen sind direkte Kinder des Popovers
   * (damit :last-child die untere Rundung setzt).
   */
  createMoreSection() {
    // Beschriftungen aus settings.more* (Schreibweise wie die übrigen Einstellungen: außer Deutsch klein)
    const entries = [
      { tab: 'addspace',  icon: 'fa-square-plus',    key: 'moreAdd' },
      { tab: 'editspace', icon: 'fa-pen-to-square',  key: 'moreEdit' },
      { tab: 'embed',     icon: 'fa-code',           key: 'moreEmbed' },
      { tab: 'about',     icon: 'fa-circle-info',    key: 'moreAbout' },
      { tab: 'changes',   icon: 'fa-newspaper',      key: 'moreNews' },
    ];
    const collapsible = isTouch();

    const head = document.createElement('div');
    head.className = 'settings-header settings-title-header settings-more-heading';
    head.innerHTML = `<div class="settings-header-content"><span>${this.t('moreTitle')}</span></div>`;
    this.settingsPopover.appendChild(head);

    const links = entries.map(e => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'settings-header settings-more-link';
      btn.dataset.tab = e.tab;
      btn.dataset.key = e.key;
      btn.innerHTML = `<div class="settings-header-content"><i class="fas ${e.icon}" aria-hidden="true"></i><span>${this.t(e.key)}</span></div>`;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.closeSettingsPopover?.();
        openOverlayTab(e.tab);
      });
      this.settingsPopover.appendChild(btn);
      return btn;
    });

    if (!collapsible) return;
    // Nur Touch: Überschrift = Klapp-Knopf (Pfeil rechts), Zeilen anfangs versteckt
    head.insertAdjacentHTML('beforeend', '<i class="fas fa-angle-down settings-more-chevron" aria-hidden="true"></i>');
    head.setAttribute('role', 'button');
    head.tabIndex = 0;
    const set = (open) => {
      links.forEach(l => { l.hidden = !open; });
      head.setAttribute('aria-expanded', String(open));
      head.classList.toggle('is-collapsed', !open);   // zugeklappt ist die Überschrift die letzte Zeile (untere Rundung)
    };
    set(false);
    const toggle = (ev) => { ev.stopPropagation(); set(links[0].hidden); };
    head.addEventListener('click', toggle);
    head.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(ev); } });
  }

  /** Einstellungs-Zeile „Meldungen: Favoriten“ (Glocke ein / durchgestrichen aus); Zustand kommt asynchron aus push-notify.js */
  createNotificationsSection() {
    const row = document.createElement('div');
    row.className = 'settings-header settings-header-notify is-hidden';
    row.innerHTML = `
      <div class="settings-header-content">
        <i class="fas fa-bell"></i>
        <span>${this.t('notifications')}</span>
      </div>
      <div class="settings-header-icons">
        <span class="settings-icon-btn" data-push="on" aria-label="${this.t('notificationsOn')}" role="tooltip" data-microtip-position="bottom-left" data-microtip-size="large"><i class="fas fa-bell"></i></span>
        <span class="settings-icon-btn" data-push="off" aria-label="${this.t('notificationsOff')}" role="tooltip" data-microtip-position="bottom-left" data-microtip-size="large"><i class="fas fa-bell-slash"></i></span>
      </div>
      <p class="settings-hint" hidden></p>
    `;
    const hint = row.querySelector('.settings-hint');
    const btnOn = row.querySelector('[data-push="on"]');
    const btnOff = row.querySelector('[data-push="off"]');
    /** @type {typeof import('./push-notify.js') | null} */
    let push = null;
    const refresh = async () => {
      push ||= await import('./push-notify.js');
      const st = await push.pushState();
      row.classList.toggle('is-hidden', st === 'unsupported');
      btnOn.classList.toggle('active', st === 'on');
      btnOff.classList.toggle('active', st !== 'on');
      const msg = st === 'needs-install' ? this.t('notificationsInstall') : st === 'denied' ? this.t('notificationsDenied') : '';
      hint.textContent = msg;
      hint.hidden = !msg;
    };
    btnOn.addEventListener('click', async (e) => {
      e.stopPropagation();
      let failure = '';
      try { push ||= await import('./push-notify.js'); if (await push.enable()) push.initSync(); } catch (err) { console.warn('Push:', err); failure = `${this.t('notificationsError')}: ${err?.message || err}`; }
      await refresh().catch(() => {});
      if (failure) { hint.textContent = failure; hint.hidden = false; }   // Grund sichtbar (sonst bliebe der Schalter ohne Erklärung auf „aus“)
    });
    btnOff.addEventListener('click', async (e) => {
      e.stopPropagation();
      try { push ||= await import('./push-notify.js'); await push.disable(); } catch (err) { console.warn('Push:', err); }
      refresh().catch(() => {});
    });
    this.settingsPopover.appendChild(row);
    this._refreshNotifications = refresh;
    refresh().catch(() => {});
  }

  async toggleSettingsPopover() {
    await ensureCss('settings.css');   // meist schon im Leerlauf geladen (map.js preloadStyles); sonst hier abwarten, damit nichts ungestylt aufblitzt
    if (!this.settingsPopover) {
      this.createSettingsPopover();
    }

    const isVisible = !this.settingsPopover.classList.contains('is-hidden');

    if (isVisible) {
      this.closeSettingsPopover();
    } else {
      // Öffnen
      this.settingsPopover.classList.remove('is-hidden');
      window.dispatchEvent(new Event('settingsPopoverOpened'));   // favorite-greeting.js: Begrüßungskarten schließen
      // Zahnrad verstecken
      const gearBtn = this.container.querySelector('.settings-gear-button-solo:not(.desktop-rezoom-btn)');
      if (gearBtn) gearBtn.style.visibility = 'hidden';
      this.updateSettingsLabels();
      this.updateClusteringToggleUI();

      // ESC-Handler hinzufügen
      this.escHandler = (e) => {
        if (e.key === 'Escape') {
          // Falls ein Bookmark-Sync-Dialog offen ist, diesen schließen
          if (document.querySelector('.sync-dialog-overlay')) {
            if (window.bookmarkSync) window.bookmarkSync.closeDialog();
          } else {
            this.closeSettingsPopover();
          }
        }
      };
      document.addEventListener('keydown', this.escHandler);

      // Click Outside
      setTimeout(() => {
        this.documentClickHandler = (e) => {
          if (!this.container.contains(e.target) && !e.target.closest('.sync-dialog-overlay')) {
            this.closeSettingsPopover();
          }
        };
        document.addEventListener('click', this.documentClickHandler);
      }, 100);
    }
  }


  closeSettingsPopover() {
    if (this.settingsPopover) {
      this.settingsPopover.classList.add('is-hidden');
    }
    // Zahnrad wieder einblenden
    const gearBtn = this.container?.querySelector('.settings-gear-button-solo:not(.desktop-rezoom-btn)');
    if (gearBtn) gearBtn.style.visibility = '';
    // Listener entfernen
    if (this.documentClickHandler) {
      document.removeEventListener('click', this.documentClickHandler);
      this.documentClickHandler = null;
    }
    if (this.escHandler) {
      document.removeEventListener('keydown', this.escHandler);
      this.escHandler = null;
    }
  }


  // Bookmark Actions
  async showSettingsQRCode() {
    await ensureCss('settings.css');
    const url = this.settingsLink();   // nicht location.href: dort steht oft ein Link wie #/germany
    const currentLang = window.currentLanguage || 'de';
    const t = window.translations || {};

    const dialog = document.createElement('div');
    dialog.className = 'sync-dialog-overlay';
    dialog.innerHTML = `
      <div class="sync-dialog">
        <h2>${t.settings?.qrTitle?.[currentLang] || 'Übergib Einstellungen und Lesezeichen an ein anderes Gerät'}</h2>
        <div class="sync-section">
          <div class="sync-qr-container" id="qr-settings-code"></div>
        </div>
        <div class="sync-actions">
          <button class="sync-btn sync-btn-primary" id="qr-settings-copy">
            <i class="fas fa-copy"></i> URL kopieren
          </button>
          <button class="sync-btn sync-btn-secondary" id="qr-settings-close">
            ${t.sync?.close?.[currentLang] || 'Schließen'}
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(dialog);

    // Bibliothek erst jetzt laden (Dialog steht schon; der Code erscheint, sobald sie da ist)
    loadQrCode().then(QR => new QR(document.getElementById('qr-settings-code'), {
      text: url,
      width: 200,
      height: 200,
      colorDark: '#000000',
      colorLight: '#ffffff',
      correctLevel: QR.CorrectLevel.M
    })).catch(() => { /* offline: Dialog bleibt ohne QR, die URL lässt sich kopieren */ });

    dialog.querySelector('#qr-settings-close').addEventListener('click', () => dialog.remove());
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.remove();
    });

    dialog.querySelector('#qr-settings-copy').addEventListener('click', () => {
      navigator.clipboard.writeText(url).then(() => showToast('✓ URL kopiert'));
    });
  }

  showDeleteConfirmation(anchorEl) {
    // Vorherige Bestätigung entfernen
    document.querySelector('.settings-confirm-tooltip')?.remove();

    const tooltip = document.createElement('div');
    tooltip.className = 'settings-confirm-tooltip';
    tooltip.innerHTML = `
      <span>${this.t('confirmDeleteSettings')}</span>
      <button class="settings-confirm-yes">${this.t('confirmYes')}</button>
    `;

    document.body.appendChild(tooltip);

    // Position über dem Icon (wie Microtip)
    const rect = anchorEl.getBoundingClientRect();
    tooltip.style.left = (rect.left + rect.width / 2) + 'px';
    tooltip.style.top = (rect.top - 8) + 'px';

    requestAnimationFrame(() => tooltip.classList.add('show'));

    tooltip.querySelector('.settings-confirm-yes').addEventListener('click', (e) => {
      e.stopPropagation();
      // Bookmarks löschen
      if (window.bookmarkManager) {
        window.bookmarkManager.clearAllBookmarks();
      }
      // localStorage-Settings zurücksetzen
      localStorage.removeItem('color-scheme');
      localStorage.removeItem('preferred_language');
      // Hash entfernen
      history.replaceState(null, '', window.location.pathname);
      // UI auf Defaults zurücksetzen
      this.setColorScheme('auto');
      this.changeLanguage('de');
      tooltip.remove();
    });

    // Wegklicken = schließen
    const dismiss = (e) => {
      if (!tooltip.contains(e.target) && e.target !== anchorEl) {
        tooltip.remove();
        document.removeEventListener('click', dismiss, true);
      }
    };
    setTimeout(() => document.addEventListener('click', dismiss, true), 0);
  }

  // Color Scheme
  setColorScheme(mode) {
    this.applyColorScheme(mode);
    this.updateSettingsHash();
  }

  applyColorScheme(mode) {
    consent.set('color-scheme', mode);
    if (mode === 'auto') {
      document.documentElement.removeAttribute('data-color-scheme');
    } else {
      document.documentElement.setAttribute('data-color-scheme', mode);
    }
    this.updateMapColorScheme(mode);

    if (window.bookmarkSync && typeof window.bookmarkSync.syncSettings === 'function') {
      window.bookmarkSync.syncSettings({
        colorScheme: mode,
        language: this.currentLanguage
      });
    }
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
    if (window.__appliedMapDark === isDarkMode) return;   // map.js attachVectorLayer merkt, welches Schema die Kacheln wirklich haben
    if (window.updateMapTiles && typeof window.updateMapTiles === 'function') {
      window.updateMapTiles();
    }
  }

  loadColorScheme() {
    // Nicht setColorScheme: Es schriebe #s=… in die Adresse, bevor das Routing Links wie #/austria gelesen hat (→ keepStatusInAddress)
    this.applyColorScheme(consent.get('color-scheme') || 'auto');
  }

  // Language
  async changeLanguage(langCode) {
    this.currentLanguage = langCode;
    window.currentLanguage = langCode;
    consent.set('preferred_language', langCode);

    if (window.i18n) {
      await window.i18n.setLanguage(langCode);   // lädt die Sprachdatei bei Bedarf nach; danach erst UI aktualisieren
    }

    if (window.bookmarkSync && typeof window.bookmarkSync.syncSettings === 'function') {
      window.bookmarkSync.syncSettings({
        colorScheme: consent.get('color-scheme') || 'auto',
        language: langCode
      });
    }

    this.refreshUI();
    document.dispatchEvent(new CustomEvent('languageChanged', {
      detail: { language: langCode }
    }));

    this.updateSettingsHash();
  }

  refreshUI() {
    const searchBar = document.getElementById('search-bar');
    if (searchBar && window.i18n) {
      searchBar.placeholder = window.i18n.t('searchPlaceholder');
    }
    // Always update gear button tooltip regardless of popover state
    const gearBtn = this.container?.querySelector('.settings-gear-button-solo:not(.desktop-rezoom-btn)');
    if (gearBtn) gearBtn.setAttribute('aria-label', this.t('title'));
    if (this.settingsPopover && !this.settingsPopover.classList.contains('is-hidden')) {
      this.updateSettingsLabels();
      this.updateClusteringToggleUI();
    }
  }

  updateSettingsLabels() {
    if (!this.settingsPopover) return;

    const headers = this.settingsPopover.querySelectorAll('.settings-header-content span');
    if (headers.length >= 7) {
      headers[0].textContent = this.t('title');
      headers[1].textContent = this.t('language');
      headers[2].textContent = this.t('colorScheme');
      headers[3].textContent = this.t('clustering');
      headers[4].textContent = this.t('mapService');
      headers[5].textContent = this.t('notifications');
      headers[6].textContent = this.t('savedSettings');
    }
    this.settingsPopover.querySelector('[data-push="on"]')?.setAttribute('aria-label', this.t('notificationsOn'));
    this.settingsPopover.querySelector('[data-push="off"]')?.setAttribute('aria-label', this.t('notificationsOff'));
    this._refreshNotifications?.();   // Hinweistext in der neuen Sprache
    this.settingsPopover.querySelector('.settings-more-heading span').textContent = this.t('moreTitle');   // „Mehr zu makerspac.es“ in der neuen Sprache
    this.settingsPopover.querySelectorAll('.settings-more-link').forEach(b => { b.querySelector('span').textContent = this.t(b.dataset.key); });

    const currentService = consent.get('mapService') || 'osm';
    this.settingsPopover.querySelectorAll('[data-nav]').forEach(b => {
      b.classList.toggle('active', b.dataset.nav === currentService);
    });

    const allFlags = this.settingsPopover.querySelectorAll('[data-lang]');
    allFlags.forEach(flag => {
      flag.classList.toggle('active', flag.dataset.lang === this.currentLanguage);
    });

    const lightBtn = this.settingsPopover.querySelector('[data-mode="light"]');
    const autoBtn = this.settingsPopover.querySelector('[data-mode="auto"]');
    const darkBtn = this.settingsPopover.querySelector('[data-mode="dark"]');
    const qrBtn = this.settingsPopover.querySelector('[data-action="qr-settings"]');
    const deleteBtn = this.settingsPopover.querySelector('[data-action="delete-all"]');

    if (lightBtn) lightBtn.setAttribute('aria-label', this.t('light'));
    if (autoBtn) autoBtn.setAttribute('aria-label', this.t('auto'));
    if (darkBtn) darkBtn.setAttribute('aria-label', this.t('dark'));
    if (qrBtn) qrBtn.setAttribute('aria-label', this.t('qrSettings'));
    if (deleteBtn) deleteBtn.setAttribute('aria-label', this.t('deleteAll'));

    const gearBtn = this.container?.querySelector('.settings-gear-button-solo:not(.desktop-rezoom-btn)');
    if (gearBtn) gearBtn.setAttribute('aria-label', this.t('title'));

    // Add / Embed / About labels are fixed English short strings, no i18n needed

    // Clustering aria-label Update
    const clusterBtn = this.settingsPopover.querySelector('#clustering-btn-cluster');
    const pinBtn = this.settingsPopover.querySelector('#clustering-btn-pin');
    if (clusterBtn) clusterBtn.setAttribute('aria-label', this.t('clusteringOn'));
    if (pinBtn) pinBtn.setAttribute('aria-label', this.t('clusteringOff'));
  }

  /**
   * Aktualisiert den visuellen Zustand des Clustering-Schalters (Icon & active-Klasse)
   */
  updateClusteringToggleUI() {
    if (!this.settingsPopover) return;
    const clusterBtn = this.settingsPopover.querySelector('#clustering-btn-cluster');
    const pinBtn = this.settingsPopover.querySelector('#clustering-btn-pin');
    if (!clusterBtn || !pinBtn) return;
    const isClusteringActive = window.mapUtils?.isClusteringEnabled() ?? true;
    clusterBtn.classList.toggle('active', isClusteringActive);
    pinBtn.classList.toggle('active', !isClusteringActive);
  }

  _getConsentStateText() {
    const state = consent._state || 'unknown';
    if (state === 'accepted') return this.t('storageAllowed');
    if (state === 'declined') return this.t('storageDenied');
    return this.t('storageNotSet');
  }

  loadLanguagePreference() {
    const savedLang = consent.get('preferred_language');
    if (!savedLang && window.i18n && window.i18n.currentLang) {
      this.currentLanguage = window.i18n.currentLang;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SETTINGS HASH — URL-basierte Settings-Persistenz (#s=...)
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

  /**
   * Eigene Wahl (Farbe, Sprache, Favoriten) in die Adresse schreiben (#s=…), damit ein Lesezeichen sie enthält. Ohne eigene Wahl bleibt sie sauber.
   * @param {boolean} [replaceLink] true nach einer Favoriten-Änderung; sonst (Start, Einstellungen) bleibt ein Link wie #/austria stehen
   */
  keepStatusInAddress(replaceLink = false) {
    const hasStatus = (consent.get('color-scheme') || 'auto') !== 'auto' || !!consent.get('preferred_language') || !!window.bookmarkManager?.getBookmarkedIds?.().length;
    if (hasStatus && (replaceLink || /^(#\/?|#s=.*)?$/.test(location.hash))) history.replaceState(null, '', this.encodeSettingsHash());
    else if (!hasStatus && location.hash.startsWith('#s=')) history.replaceState(null, '', location.pathname + location.search);
  }

  /** Vollständiger Link mit Farbe, Sprache und Favoriten (QR-Code, Zwischenablage), unabhängig von der aktuellen Adresse */
  settingsLink() {
    return new URL(this.encodeSettingsHash(), window.location.href).href;
  }

  /** Settings-Link (Farbe, Sprache, Favoriten) in die Zwischenablage; einen Link in der Adresse ersetzt nur eine Favoriten-Änderung. */
  updateSettingsHash({ favoritesChanged = false } = {}) {
    clearTimeout(this._hashDebounce);
    this._hashDebounce = setTimeout(async () => {
      this.keepStatusInAddress(favoritesChanged);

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