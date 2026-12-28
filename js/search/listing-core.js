// @ts-check
import { statusColorVar, statusFillVar } from '../shared/colours.js';
import AppConfig from '../shared/config.js';
import { workshopsTooltipVars } from '../data/workshop-types.js';
import { bookmarkManager } from '../data/bookmark-manager.js';
import { appContext } from '../shared/app-context.js';
import { isWeeklyToday } from '../data/date-utils.js';
import { isPhone, isTouch } from '../shared/layout-mode.js';
import { announce } from '../shared/keyboard.js';
import { connect, disconnect, glideRest } from '../map/connection-line.js';

// listing-core.js - Gemeinsame Item-Darstellung, Navigation und Hover-Effekte
// Wird von search-header.js und nearby-header.js genutzt

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */
/** @typedef {import('leaflet').Marker} LeafletMarker */
/** @typedef {import('leaflet').DivIcon} LeafletDivIcon */

/**
 * @typedef {Object} CreateItemOptions
 * @property {boolean} [showDistance]  - Zeige km-Badge (nur nearby)
 * @property {number|null} [distance]  - Entfernung in km
 * @property {boolean} [distanceLine]  - Entfernung als eigene Zeile unter der Stadt (Handy „In der Nähe“)
 * @property {boolean} [showBookmark]  - Zeige Bookmark-Icon
 * @property {boolean} [showStreet]    - Zeige Straßendetails
 * @property {boolean} [showFlag]      - Zeige Länder-Flagge in Details
 * @property {(plz: any, country?: string) => string} [zfill] - PLZ-Formatierung
 */

/**
 * @typedef {Object} SetupItemListenersOptions
 * @property {(location: MakerSpace, item: HTMLElement) => void} [onItemClick]
 * @property {number} [connectionWeight]
 * @property {boolean} [keepHoverOnLeave]
 */

// Hover-Effekte nur auf Desktop ohne Touch (nicht Smartphone/Tablet)
const isDesktopNonTouch = () => !isPhone() && !(isTouch());

/** Die Fahrt beim Umbruch (list-rewind.js), geladen bei der ersten Pfeiltaste @type {typeof import('./list-rewind.js').rewind | null} */
let rewind = null;

/**
 * Gemeinsame Rendering- und Interaktions-Logik für Listing-Items.
 * Wird von SearchHeader (Suchdropdown) und NearbyHeader (Nearby-Popover) geteilt.
 *
 * Verantwortlich für:
 * - Item-Erstellung (createItem)
 * - Hover-Effekte inkl. Linie zum Pin
 * - Keyboard-Navigation im Dropdown
 * - Touch-Events (Tap vs. Scroll)
 * - Gegenseitiger Ausschluss von Maus- und Tastatureingabe
 */
class ListingCore {
  constructor() {
    this.currentHoverItem = null;
    this.keyboardIndex = -1;
    /** @type {number|null} Space des fest offenen Popups */ this.stickyId = null;
    this.dropdownItems = [];
    this.connectionWeight = AppConfig.settings.connectionWeightSearch;
    this.popupTimeout = null;
    this.popupPans = true;         // false: ein Popup rückt die Karte nie (nearest-mode.js)
    this.hoverOpensPopup = true;   // false: nur Linie und Pin (nearest-mode.js)
    this.isDropdownHovering = false;

    // Mutual Exclusion zwischen Maus und Tastatur
    this.lastInputMethod = null;
    this._mouseHasMoved = false;
    this._lastMousePos = { x: 0, y: 0 };

    // i18n-Cache: Tooltip-Strings einmal pro Sprache halten, nicht per Item
    this._i18nCache = null;
    document.addEventListener('languageChanged', () => { this._i18nCache = null; });
  }

  /**
   * Gibt gecachte i18n-Strings zurück. Cache wird bei Sprachwechsel invalidiert.
   * @returns {{ spaceOpen: string, spaceClosed: string, spaceUnknown: string, weeklyToday: string, weeklyTooltip: string, weeklyTimeSuffix: string, weeklyEventsCalendar: string }}
   */
  _t() {
    if (!this._i18nCache || !appContext.i18n) {
      const t = (k, fb) => appContext.i18n ? appContext.i18n.t(k) : fb;
      this._i18nCache = {
        spaceOpen:           t('tooltips.spaceOpen', ''),
        spaceClosed:         t('tooltips.spaceClosed', ''),
        spaceUnknown:        t('tooltips.spaceUnknown', ''),
        weeklyToday:         t('weekly.today', 'heute'),
        weeklyTooltip:       t('weekly.tooltip', 'wöchentliches Treffen'),
        weeklyTimeSuffix:    t('weekly.timeSuffix', ' Uhr'),
        weeklyEventsCalendar:t('weekly.eventsCalendar', 'events calendar'),
      };
    }
    return this._i18nCache;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ITEM-ERSTELLUNG (Gemeinsam für Search und Nearby)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Erstellt ein einheitliches Listing-Item
   * @param {MakerSpace} location
   * @param {CreateItemOptions} [options]
   * @returns {HTMLElement} Das erstellte Item-Element
   */
  createItem(location, options = {}) {
    const {
      showDistance = false,
      distance = null,
      distanceLine = false,
      showBookmark = true,
      showStreet = true,
      showFlag = false,
      zfill = AppConfig.zfill   // „07745“: ohne Angabe nicht die nackte Zahl zeigen
    } = options;

    const item = document.createElement('div');
    item.classList.add('listing-item');
    item.dataset.locationId = String(location.ID);

    // Status-Farbe bestimmen
    const statusColor = statusColorVar(location);
    item.style.setProperty('--status-color', statusColor);

    // Icons generieren
    const styleIconHtml = this.getStyleIconHtml(location);
    const statusIconHtml = this.getStatusIconHtml(location);
    const nameClass = this.getNameClass(location);

    // Bookmark-Icon
    const bookmarkIcon = showBookmark
      ? bookmarkManager.createBookmarkIcon(location.ID, 'listing-bookmark')
      : '';

    // Country-Flag (für Nearby)
    const countryCode = AppConfig.getCountryCode(location.loc.country);
    const flagHtml = showFlag
      ? `<span class="fi fi-${countryCode}" style="margin-right: 4px;"></span>`
      : '';

    // PLZ formatieren
    const formattedPlz = zfill(location.loc.plz, location.loc.country);

    // Distance Badge (nur für Nearby, Desktop-Popover: links vor dem Style-Icon)
    const distanceBadgeHtml = showDistance && distance !== null
      ? `<span class="listing-dist-badge">${Math.round(distance)} km</span>`
      : '';

    // Distance als 3. Zeile unter PLZ/Stadt (Mobile Nearby): kontrastierende Pill
    const distanceLineHtml = distanceLine && distance !== null
      ? `<div class="listing-dist-line"><span class="listing-dist-pill">${this.formatDistance(distance)}</span></div>`
      : '';

    // Street-Details
    // Zeile immer rendern (auch ohne Straße): Die Stadt steht in jedem Eintrag gleich, und das Phone-CSS blendet die erste Adresszeile aus —
    // ohne Straßenzeile wäre das die Stadt
    const street = /** @type {{ name?: string, number?: string, ext?: string }} */ (location.loc.street || {});
    const streetText = [street.name, street.number, street.ext].map(v => AppConfig.escapeHtml(v || '')).join(' ').trim();
    const streetHtml = showStreet ? `<div class="listing-item-details">${streetText || '&nbsp;'}</div>` : '';

    // Status icon placeholder (always rendered for consistent indentation)
    const addressStatusIcon = `<span class="listing-status-icon">${statusIconHtml}</span>`;

    // Weekly meeting icon (nur wenn Meeting heute ist)
    const meetingIconHtml = this.getMeetingIconHtml(location);

    // Workshop-Anzahl
    const workshopsHtml = this.getWorkshopsHtml(location);



    

    // Item-HTML zusammenbauen
    item.innerHTML = `
      ${distanceBadgeHtml}
      <div class="listing-item-content">
        <div class="listing-item-name">
          <span class="${nameClass}">${styleIconHtml}${AppConfig.escapeHtml(location.name)}</span>
          ${bookmarkIcon} <!-- Bookmark ist hier oben rechts -->
        </div>
        <div class="listing-item-address">
          ${addressStatusIcon}
          <div class="listing-item-address-lines">
            ${streetHtml}
            <div class="listing-item-details listing-city-line"><span class="loc-plz">${flagHtml}${formattedPlz || ''}</span> <b class="loc-city">${AppConfig.escapeHtml(location.loc.city)}</b></div>
            ${distanceLineHtml}
          </div>
          ${meetingIconHtml} <!-- Erst das Heute-Badge -->
          ${workshopsHtml}   <!-- Dann die Workshops (wird per CSS nach rechts geschoben) -->
        </div>
      </div>
    `;


    return item;
  }

  /**
   * Formatiert eine Entfernung: unter 10 km mit einer Dezimalstelle (lokalisiert),
   * darüber gerundet. Für die Distanz-Pill (Mobile Nearby).
   * @param {number} distance - Entfernung in km
   * @returns {string} z.B. "3,2 km" / "17 km"
   */
  formatDistance(distance) {
    const locale = appContext.i18n?.currentLang || undefined;
    const value = distance < 10
      ? distance.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      : String(Math.round(distance));
    return `${value} km`;
  }

  /**
   * Generiert das Style-Icon HTML (FontAwesome-Klasse als `<i>`).
   * @param {MakerSpace} location
   * @returns {string} HTML-String oder ''
   */
  getStyleIconHtml(location) {
    const locationStyle = location.style ? location.style.toLowerCase() : '';
    const styleIconClass = AppConfig.getStyleIcon(locationStyle);
    if (styleIconClass) {
      return `<i class="${styleIconClass} style-icon" title="${location.style || ''}"></i> `;
    }
    return '';
  }

  /**
   * Generiert das SpaceAPI-Status-Icon HTML (Tür offen/zu/unbekannt).
   * @param {MakerSpace} location
   * @returns {string} HTML-String mit `<i>`-Element
   */
  getStatusIconHtml(location) {
    if (!location.spaceapi || !location.spaceapi.endpoint) {
      return `<i class="${AppConfig.icons.status.unknown} door-icon-unknown" style="opacity:0"></i> `;
    }

    const s = this._t();
    if (location.isOpen === true) {
      return `<span aria-label="${s.spaceOpen}" role="tooltip" data-microtip-position="right"><i class="${AppConfig.icons.status.open} door-icon-open"></i></span> `;
    } else if (location.isOpen === false) {
      return `<span aria-label="${s.spaceClosed}" role="tooltip" data-microtip-position="right"><i class="${AppConfig.icons.status.closed} door-icon-closed"></i></span> `;
    } else {
      return `<span aria-label="${s.spaceUnknown}" role="tooltip" data-microtip-position="right"><i class="${AppConfig.icons.status.unknown} door-icon-unknown"></i></span> `;
    }
  }

  /**
   * Bestimmt die CSS-Klasse für den Makerspace-Namen (open/closed/unknown/default).
   * @param {MakerSpace} location
   * @returns {'space-name-open'|'space-name-closed'|'space-name-unknown'|'space-name-default'}
   */
  getNameClass(location) {
    if (!location.spaceapi || !location.spaceapi.endpoint) {
      return 'space-name-default';
    }
    if (location.isOpen === true) return 'space-name-open';
    if (location.isOpen === false) return 'space-name-closed';
    return 'space-name-unknown';
  }

  /**
   * Generiert das Workshops-Badge HTML (Anzahl + Icon).
   * @param {MakerSpace} location
   * @returns {string} HTML-String oder ''
   */
  getWorkshopsHtml(location) {
    const known = AppConfig.getSortedWorkshops(location.workshops);
    if (known.length === 0) return '';

    return `
  <span class="listing-workshops"
        aria-label="${AppConfig.getWorkshopsTooltip(known)}"
        role="tooltip"
        data-microtip-position="bottom-left">
    ${known.length} <i class="${AppConfig.icons.ui.workshops}"></i>
  </span>`;
  }

  /**
   * Generiert das "Heute"-Meeting-Badge HTML (nur wenn wöchentliches Treffen heute stattfindet).
   * @param {MakerSpace} location
   * @returns {string} HTML-String oder ''
   */
  getMeetingIconHtml(location) {
    if (!isWeeklyToday(location)) return '';

    const s = this._t();
    const todayLabel = s.weeklyToday;
    const weeklyTooltip = s.weeklyTooltip;
    const timeStr = String(location.weekly.time).padStart(4, '0').replace(/(\d{2})(\d{2})/, '$1:$2');
    const timeSuffix = s.weeklyTimeSuffix;
    const eventsLabel = s.weeklyEventsCalendar;
    const calIcon = location.events
      ? `<a href="${location.events}" target="_blank" class="popup-events-link" aria-label="${eventsLabel}" role="tooltip" data-microtip-position="bottom-left"><i class="${AppConfig.icons.ui.calendarDay}"></i></a>`
      : `<i class="${AppConfig.icons.ui.calendarDay}"></i>`;
    return `<span class="listing-meeting-today">${calIcon} <span aria-label="◷ ${timeStr}${timeSuffix} — ${weeklyTooltip}" role="tooltip" data-microtip-position="bottom-left">${todayLabel}</span></span>`;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TOOLTIP-RICHTUNG
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Tooltips der Badges klappen in der unteren Hälfte der Liste nach oben, der hohe Werkstatt-Tooltip nur, wenn er dort Platz hat (nach unten
   * darf er über die Liste hinaus, popup.css). Entschieden wird erst beim Überfahren und nur für dieses eine Badge
   * (vorher: alle ≈ 200 Badges nach jedem Aufbau und bei jedem Scroll-Schritt vermessen). Der Container bleibt bestehen → nur ein Listener.
   * @param {HTMLElement} container
   */
  initTooltipDirection(container) {
    if (container._tooltipDirection) return;
    container._tooltipDirection = (e) => {
      const badge = e.target.closest?.('.listing-workshops, .listing-meeting-today [role="tooltip"]');
      if (!badge) return;
      if (badge.matches('.listing-workshops')) {   // Breite erst hier messen, nicht für alle Einträge beim Aufbau
        const location = appContext.locationById.get(Number(badge.closest('.listing-item')?.dataset.locationId));
        if (location) for (const [name, value] of Object.entries(workshopsTooltipVars(AppConfig.getSortedWorkshops(location.workshops)))) badge.style.setProperty(name, value);
      }
      const list = container.getBoundingClientRect();
      const above = badge.getBoundingClientRect().top - list.top;
      const low = above > list.height / 2 && (above > 200 || !badge.matches('.listing-workshops'));
      badge.setAttribute('data-microtip-position', low ? 'top-left' : 'bottom-left');
    };
    container.addEventListener('pointerover', container._tooltipDirection, { passive: true });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // KEYBOARD-NAVIGATION
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Navigiert im Dropdown (hoch/runter)
   * @param {string} direction - 'up' oder 'down'
   * @param {HTMLElement} container - Der Container mit den Items
   */
  navigateDropdown(direction, container) {
    const items = container.querySelectorAll('.listing-item');
    if (items.length === 0) return;

    // Tastatur übernimmt Kontrolle
    this.setKeyboardInput();

    // pointer-events deaktivieren um CSS :hover zu unterdrücken
    items.forEach(item => {
      item.style.pointerEvents = 'none';
    });

    // Einfache Index-Berechnung (wie Nearby)
    if (direction === 'down') {
      this.keyboardIndex = (this.keyboardIndex + 1) % items.length;
    } else if (direction === 'up') {
      this.keyboardIndex = this.keyboardIndex <= 0
        ? items.length - 1
        : this.keyboardIndex - 1;
    }

    this.updateKeyboardSelection(items);
  }

  /**
   * Aktualisiert die visuelle Keyboard-Selektion.
   * Verwendet die GLEICHEN Methoden wie Maus-Navigation!
   * @param {ArrayLike<HTMLElement> & Iterable<HTMLElement>} items
   */
  updateKeyboardSelection(items) {
    const newIndex = this.keyboardIndex;
    const newItem = items[newIndex];
    if (!newItem) return;

    const newLocationId = parseInt(newItem.dataset.locationId);
    const newLocation = appContext.locationById.get(newLocationId);

    // 1. Altes Item: Effekte entfernen (wenn unterschiedlich)
    if (this.currentHoverItem && this.currentHoverItem !== newItem) {
      const oldLocationId = parseInt(this.currentHoverItem.dataset.locationId);
      const oldLocation = appContext.locationById.get(oldLocationId);
      const oldIndex = Array.from(items).indexOf(this.currentHoverItem);

      // CSS-Klassen entfernen (Item + Nachbarn)
      for (let i = oldIndex - 1; i <= oldIndex + 1; i++) {
        if (items[i]) items[i].classList.remove('active');
      }

      // Alle visuellen Effekte entfernen (Marker, Linie) - GLEICHE Methode wie Maus!
      if (oldLocation) {
        this.removeHoverEffects(oldLocation);
      }
    }

    // 2. Neues Item: CSS-Klassen setzen (Item + Nachbarn bereinigen)
    for (let i = newIndex - 1; i <= newIndex + 1; i++) {
      if (items[i]) items[i].classList.remove('active');
    }
    newItem.classList.add('active');
    this.scrollItemIntoContainer(newItem);

    // 3. Neues Item: Alle visuellen Effekte anwenden - GLEICHE Methode wie Maus!
    if (newLocation) {
      this.applyHoverEffects(newItem, newLocation);
      announce(`${newLocation.name}, ${newLocation.loc.city}`);   // der Cursor bleibt im Suchfeld: Vorlese-Programme bekommen die Auswahl sonst nicht mit

      setTimeout(() => this.updateConnection(), 150);   // nach dem Rollen der Liste
    }
  }

  /**
   * Setzt Keyboard-Index und aktive CSS-Klassen zurück.
   */
  resetKeyboardNavigation() {
    this.keyboardIndex = -1;
    this.clearActiveItem();
  }

  /**
   * Entfernt `.active`-Klasse von allen `.listing-item`-Elementen im DOM.
   */
  clearActiveItem() {
    document.querySelectorAll('.listing-item.active').forEach(item => {
      item.classList.remove('active');
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // HOVER-EFFEKTE
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Wendet Hover-Effekte auf ein Item an
   * @param {HTMLElement} item - Das Item-Element
   * @param {MakerSpace} location
   * @param {number} [weight] - Liniendicke für Connection Line
   */
  applyHoverEffects(item, location, weight = AppConfig.settings.connectionWeightSearch) {
    this.connectionWeight = weight;
    this.isDropdownHovering = true;
    this.currentHoverItem = item;
    this._flushPopupGrace(this.findMarkerByLocation(location));   // altes Karenz-Popup (anderer Space) sofort schließen

    // NUR visuelle Effekte - CSS-Klassen werden woanders verwaltet!
    const targetMarker = this.findMarkerByLocation(location);

    clearTimeout(this.popupTimeout);   // ein noch wartender voriger Eintrag öffnet nichts mehr
    if (targetMarker) {
      this.updateConnection();   // zuerst: danach ist bekannt, wie lange die Linie noch gleitet

      // Pin aus dem Cluster holen und groß zeigen (Marker-Zustand → syncPinBig, kein Icon-Tausch)
      const showPin = () => {
        const clusterGroup = appContext.clusterGroup;
        if (appContext.mapUtils?.isClusteringEnabled() && clusterGroup) {
          const visibleParent = clusterGroup.getVisibleParent(targetMarker);
          if (visibleParent && visibleParent !== targetMarker) {
            targetMarker.addTo(appContext.map);
            targetMarker._isTemporarilyUnclustered = true;
          }
        }
        appContext.markerStateManager?.setState(targetMarker.locationId, { isDropdownHovering: true });
        appContext.mapUtils?.setMarkerDropdownHover?.(targetMarker, true);
      };

      // Pin und Popup erst, wenn die Linie angekommen ist; ohne Gleiten ist der Pin sofort da
      const wait = glideRest();
      if (!wait) showPin();
      this.popupTimeout = setTimeout(() => {
        if (this.isDropdownHovering) {
          if (wait) showPin();
          if (!this.hoverOpensPopup) return;
          targetMarker._openedByHover = true;
          targetMarker.openPopup();
        }
      }, Math.max(AppConfig.settings.popupDelayMs, glideRest()));
    }
  }

  /**
   * Entfernt Hover-Effekte
   * @param {MakerSpace} location
   */
  removeHoverEffects(location, { graceMs = 0 } = {}) {
    // NUR visuelle Effekte entfernen - CSS-Klassen werden woanders verwaltet!
    this.isDropdownHovering = false;
    this.currentHoverItem = null;
    this.updateConnection();   // zurück zum fest offenen Popup, sonst keine Linie

    if (this.popupTimeout) {
      clearTimeout(this.popupTimeout);
      this.popupTimeout = null;
    }

    const targetMarker = this.findMarkerByLocation(location);
    if (targetMarker) {
      // Hover-Intent: offenes, nicht-stickies Popup bleibt kurz stehen (Marker ggf. noch auf der Karte),
      // damit die Maus es erreichen kann; Betreten macht es sticky (marker-manager: handlePopupEnter).
      const keepOpen = graceMs > 0 && targetMarker.isPopupOpen() && !this.isStickyMarker(targetMarker);

      // Marker zurück ins Cluster geben (entfernt auch das Popup → bei Karenz erst danach)
      if (!keepOpen && targetMarker._isTemporarilyUnclustered) {
        appContext.map.removeLayer(targetMarker);
        targetMarker._isTemporarilyUnclustered = false;
      }

      // Marker-State zurücksetzen
      if (appContext.markerStateManager) {
        appContext.markerStateManager.setState(targetMarker.locationId, { isDropdownHovering: false });
      }

      if (appContext.mapUtils?.clearMarkerDropdownHover) {
        appContext.mapUtils.clearMarkerDropdownHover(targetMarker);
      }

      // Popup schließen (außer sticky)
      if (keepOpen) {
        this._schedulePopupGrace(targetMarker, graceMs);
      } else if (!this.isStickyMarker(targetMarker)) {
        targetMarker.closePopup();
      }

      // Original-Icon wiederherstellen
      if (appContext.mapUtils?.updateMarkerIcon) {
        appContext.mapUtils.updateMarkerIcon(targetMarker, location);
      }
    }
  }

  /** Schließt das Popup nach `ms`, außer Maus/Sticky haben es inzwischen übernommen. */
  _schedulePopupGrace(marker, ms) {
    this._flushPopupGrace();
    this._popupGrace = { marker, timer: setTimeout(() => this._flushPopupGrace(), ms) };
  }

  /** Beendet eine laufende Karenz sofort (neuer Hover, Timer-Ablauf); `except` = dieser Marker bleibt unberührt. */
  _flushPopupGrace(except = null) {
    const grace = this._popupGrace;
    if (!grace) return;
    clearTimeout(grace.timer);
    this._popupGrace = null;
    const m = grace.marker;
    if (m === except) return;
    const st = appContext.markerStateManager?.getState(m.locationId) || {};
    const popupEl = m.getPopup?.()?._container;
    if (st.isHovering || st.isDropdownHovering || this.isStickyMarker(m) || popupEl?.matches(':hover')) return;
    if (m._isTemporarilyUnclustered) {
      appContext.map.removeLayer(m);   // schließt das Popup mit
      m._isTemporarilyUnclustered = false;
    } else {
      m.closePopup();
    }
  }

  /**
   * Setzt nur Marker-Effekte zurück (Icon, State, Popup) ohne currentHoverItem/Linie zu ändern.
   * Wird beim Wechsel zwischen Items verwendet.
   * @param {MakerSpace} location
   */
  resetMarkerEffects(location) {
    const targetMarker = this.findMarkerByLocation(location);
    if (!targetMarker) return;

    // Marker zurück ins Cluster
    if (targetMarker._isTemporarilyUnclustered) {
      appContext.map.removeLayer(targetMarker);
      targetMarker._isTemporarilyUnclustered = false;
    }

    // Marker-State zurücksetzen
    if (appContext.markerStateManager) {
      appContext.markerStateManager.setState(targetMarker.locationId, { isDropdownHovering: false });
    }

    if (appContext.mapUtils?.clearMarkerDropdownHover) {
      appContext.mapUtils.clearMarkerDropdownHover(targetMarker);
    }

    // Popup schließen (außer sticky)
    if (!this.isStickyMarker(targetMarker)) {
      targetMarker.closePopup();
    }

    // Kein Icon-Rücktausch nötig: der Pin schrumpft über den Marker-Zustand (syncPinBig) animiert zurück
  }

  /**
   * Entfernt alle Hover-Effekte im gesamten DOM (für vollständigen Cleanup, z.B. beim Schließen).
   */
  clearAllHoverEffects() {
    document.querySelectorAll('.listing-item.active').forEach(item => {
      item.classList.remove('active');
    });

    if (this.currentHoverItem) {
      const locationId = parseInt(this.currentHoverItem.dataset.locationId);
      const location = appContext.locationById.get(locationId);
      if (location) {
        this.removeHoverEffects(location);
      }
      this.currentHoverItem = null;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // LINIE ZUM PIN (Umriss und Bewegung: connection-line.js)
  // ═══════════════════════════════════════════════════════════════════════════

  /** Markierten Eintrag mit seinem Pin verbinden; auch nach jeder Bewegung der Liste aufrufen */
  updateConnection() {
    const item = this.currentHoverItem ?? this._stickyItem(), location = item && this.getLocationFromItem(item), marker = location && this.findMarkerByLocation(location);
    if (marker) connect(item, marker, statusFillVar(location), this.connectionWeight ?? AppConfig.settings.connectionWeightSearch);
    else disconnect();
  }

  /** Eintrag des fest offenen Popups in der Trefferliste */
  _stickyItem() {
    return this.stickyId == null ? null : document.querySelector(`#suggestions-dropdown .listing-item[data-location-id="${this.stickyId}"]`);
  }

  /**
   * Fest offenes Popup (oder keines): Die Linie verbindet es mit seinem Eintrag, und ↑/↓ gehen von dort weiter. Nur am Desktop.
   * @param {number|null} id
   */
  setSticky(id) {
    if (isTouch() || isPhone()) return;
    this.stickyId = id;
    const item = this._stickyItem();
    if (item) this.keyboardIndex = Array.from(document.querySelectorAll('#suggestions-dropdown .listing-item')).indexOf(item);
    this.updateConnection();
  }

  /** Nichts mehr markiert, Linie weg */
  clearConnection() {
    this.currentHoverItem = null;
    disconnect();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SCROLL-HELFER
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Scrollt ein Item sichtbar innerhalb seines Scroll-Containers.
   * Ersetzt scrollIntoView — vermeidet Konflikte mit scroll-margin und scroll-snap.
   * Nutzt scroll-padding-top aus CSS (deckt sticky-Elemente ab).
   */
  scrollItemIntoContainer(item) {
    const container = item.closest('.nearby-popover-list, #suggestions-dropdown');
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();

    // scroll-padding-top aus CSS lesen (deckt sticky-Header ab), Fallback auf padding-top
    const style = getComputedStyle(container);
    const scrollPadding = parseFloat(style.scrollPaddingTop) || 0;
    const topOffset = scrollPadding > 0 ? scrollPadding : (parseFloat(style.paddingTop) || 0);
    const visibleTop = containerRect.top + topOffset;

    // Weg, bis der Eintrag ganz zu sehen ist (0 = ist er schon)
    const delta = () => {
      if (!item.isConnected) return 0;   // Liste inzwischen neu aufgebaut
      const r = item.getBoundingClientRect();
      return r.top < visibleTop ? r.top - visibleTop : r.bottom > containerRect.bottom ? r.bottom - containerRect.bottom : 0;
    };
    if (!rewind) import('./list-rewind.js').then(m => { rewind = m.rewind; });
    this._stopRewind?.();   // eine noch laufende Fahrt erst abschließen, sonst zählt der Weg ab der Mitte
    const way = delta();
    if (!way) return;
    // Weiter Sprung (Umbruch Ende ↔ Anfang): die ganze Fahrt zeigen, aber gerafft. In Listen mit Rasten springt jeder Zwischenschritt zurück.
    if (rewind && Math.abs(way) > containerRect.height && style.scrollSnapType === 'none' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this._stopRewind = rewind(container, delta);
      return;
    }
    container.scrollTo({ top: container.scrollTop + way, behavior: 'smooth' });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MARKER-HELFER
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Findet den Leaflet-Marker zur Location via appContext.markerById.
   * @param {MakerSpace} location
   * @returns {LeafletMarker|null}
   */
  findMarkerByLocation(location) {
    return appContext.markerById.get(location.ID) || null;
  }

  /**
   * Prüft ob ein Marker aktuell als sticky (Popup dauerhaft offen) markiert ist.
   * @param {LeafletMarker} marker
   * @returns {boolean}
   */
  isStickyMarker(marker) {
    return appContext.mapUtils?.isStickyMarker?.(marker) ?? false;
  }

  /**
   * Liest die Location aus dem `data-location-id`-Attribut eines Item-Elements.
   * @param {HTMLElement} item
   * @returns {MakerSpace|null}
   */
  getLocationFromItem(item) {
    const locationId = item.dataset.locationId;
    if (locationId) {
      const id = parseInt(locationId, 10);
      return appContext.locationById.get(id) || null;
    }
    return null;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MAUS-TRACKING (Mutual Exclusion)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Registriert mousemove-Tracking auf einem Container für Maus/Tastatur-Mutex.
   * @param {HTMLElement} container
   */
  setupMouseTracking(container) {
    container.addEventListener('mousemove', (e) => {
      if (e.clientX !== this._lastMousePos.x || e.clientY !== this._lastMousePos.y) {
        this._lastMousePos = { x: e.clientX, y: e.clientY };
        this._mouseHasMoved = true;

        // ✨ Maus übernimmt Kontrolle zurück von Tastatur
        if (this.lastInputMethod === 'keyboard') {
          this.lastInputMethod = 'mouse';
        }

        // pointer-events wieder aktivieren
        container.querySelectorAll('.listing-item').forEach(item => {
          if (item.style.pointerEvents === 'none') {
            item.style.pointerEvents = '';
          }
        });
      }
    });
  }

  /**
   * Gibt an ob sich die Maus seit der letzten Tastatureingabe bewegt hat.
   * Verhindert ungewollte mouseenter-Reaktionen nach Keyboard-Navigation.
   * @returns {boolean}
   */
  hasMouseMoved() {
    return this._mouseHasMoved;
  }

  /**
   * Setzt das Maus-Bewegt-Flag zurück (nach Keyboard-Aktion).
   */
  resetMouseTracking() {
    this._mouseHasMoved = false;
  }

  /**
   * Setzt Eingabemethode auf Maus
   */
  setMouseInput() {
    this.lastInputMethod = 'mouse';
  }

  /**
   * Setzt Eingabemethode auf Tastatur
   */
  setKeyboardInput() {
    this.lastInputMethod = 'keyboard';
    this._mouseHasMoved = false;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ZENTRALE ITEM-LISTENER (für Search UND Nearby)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Setup Event-Listener für alle Items in einem Container
   * @param {HTMLElement} container - Der Container mit .listing-item Elementen
   * @param {SetupItemListenersOptions} [options]
   */
  setupItemListeners(container, options = {}) {
    const {
      onItemClick,
      connectionWeight = AppConfig.settings.connectionWeightSearch,
      keepHoverOnLeave = false
    } = options;

    this.initTooltipDirection(container);

    // Mobile: Scroll vs. Tap – verzögertes visuelles Feedback
    // touchstart → 30ms Timer → active-Klasse (nur wenn kein Scroll erkannt)
    // touchmove  → Timer abbrechen, active-Klasse sofort entfernen
    // touchend   → Tap auslösen, synthetic click unterdrücken
    //
    // WICHTIG: setupItemListeners wird bei jedem Dropdown-Rebuild aufgerufen.
    // Alte Container-Listener werden entfernt, damit kein mehrfacher onItemClick entsteht.
    let _touchStartX = 0, _touchStartY = 0, _touchDidMove = false;
    let _tapTimer = null, _tapItem = null, _tapLoc = null, _tapFired = false;
    const TAP_THRESHOLD = 8;

    // Alte Listener vom vorherigen Aufruf entfernen
    if (container._tapHandlers) {
      container.removeEventListener('touchstart', container._tapHandlers.start);
      container.removeEventListener('touchmove',  container._tapHandlers.move);
      container.removeEventListener('touchend',   container._tapHandlers.end);
    }

    const onTouchStart = e => {
      _touchStartX = e.touches[0].clientX;
      _touchStartY = e.touches[0].clientY;
      _touchDidMove = false;
      _tapFired = false;
      clearTimeout(_tapTimer);
      const target = e.target.closest('.listing-item');
      _tapItem = target;
      _tapLoc = target ? appContext.locationById.get(parseInt(target.dataset.locationId)) : null;
      if (_tapItem) {
        _tapTimer = setTimeout(() => _tapItem?.classList.add('active'), 30);
      }
    };

    const onTouchMove = e => {
      if (Math.abs(e.touches[0].clientX - _touchStartX) > TAP_THRESHOLD ||
          Math.abs(e.touches[0].clientY - _touchStartY) > TAP_THRESHOLD) {
        _touchDidMove = true;
        clearTimeout(_tapTimer);
        _tapItem?.classList.remove('active');
        _tapItem = null;
      }
    };

    const onTouchEnd = () => {
      clearTimeout(_tapTimer);
      if (!_touchDidMove && _tapItem && _tapLoc && onItemClick) {
        _tapFired = true;
        onItemClick(_tapLoc, _tapItem);
      }
      _tapItem = null;
      _tapLoc = null;
    };

    container._tapHandlers = { start: onTouchStart, move: onTouchMove, end: onTouchEnd };
    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove',  onTouchMove,  { passive: true });
    container.addEventListener('touchend',   onTouchEnd,   { passive: true });

    container.querySelectorAll('.listing-item').forEach(item => {
      const locationId = parseInt(item.dataset.locationId);
      const location = appContext.locationById.get(locationId);
      if (!location) return;

      // Mouseenter: von außen (Suchzeile, Karte) erst nach kurzem Verweilen, von Eintrag zu Eintrag sofort
      /** @type {ReturnType<typeof setTimeout> | undefined} */ let enterTimer;
      const activate = () => {
        enterTimer = undefined;
        // Altes Item: CSS-Klasse und Marker-Effekte entfernen
        if (this.currentHoverItem && this.currentHoverItem !== item) {
          this.currentHoverItem.classList.remove('active');
          const oldLocation = this.getLocationFromItem(this.currentHoverItem);
          if (oldLocation) {
            this.resetMarkerEffects(oldLocation);
          }
        }

        // CSS-Klasse: Neues Item aktivieren
        item.classList.add('active');

        // Index synchronisieren
        const items = container.querySelectorAll('.listing-item');
        this.keyboardIndex = Array.from(items).indexOf(item);

        // Visuelle Effekte
        this.applyHoverEffects(item, location, connectionWeight);
      };
      item.addEventListener('mouseenter', (e) => {
        if (!isDesktopNonTouch()) return;
        if (!this.hasMouseMoved()) return;
        this.setMouseInput();
        clearTimeout(enterTimer);
        if (e.relatedTarget?.closest?.('.listing-item')) activate();
        else enterTimer = setTimeout(() => { if (item.isConnected) activate(); }, AppConfig.settings.listEnterMs);
      });

      // Mouseleave
      item.addEventListener('mouseleave', (e) => {
        if (!isDesktopNonTouch()) return;
        if (enterTimer !== undefined) {   // nur darübergewischt: nichts wurde aktiv, also nichts aufzuräumen
          clearTimeout(enterTimer);
          enterTimer = undefined;
          return;
        }
        // Ignorieren wenn wir zu einem anderen Item wechseln
        if (e.relatedTarget?.closest('.listing-item')) return;

        // Nearby-Modus: Alles beim Verlassen behalten
        if (keepHoverOnLeave) {
          return;
        }

        // Nicht aufräumen wenn Tastatur die Kontrolle übernommen hat
        // (pointer-events: none löst verzögertes mouseleave aus, das sonst
        // die frische Linie des neuen Keyboard-Items zerstören würde)
        if (this.lastInputMethod === 'keyboard') {
          return;
        }

        // Standard (Dropdown): Alles entfernen
        item.classList.remove('active');
        this.removeHoverEffects(location, { graceMs: AppConfig.settings.popupGraceFromListMs });   // Dropdown → Pin: 1,5 s Zeit, das Popup zu erreichen
      });

      // Click (Desktop); Touch-Geräte (Phone + Tablet) werden über touchend abgehandelt.
      // Der synthetic click ~300ms nach touchend muss auf ALLEN Touch-Geräten unterdrückt
      // werden – sonst wird handleItemClick doppelt aufgerufen, was den Popup-Flicker verursacht.
      if (onItemClick) {
        item.addEventListener('click', (e) => {
          if (isTouch()) {
            if (_tapFired) { _tapFired = false; return; }
            if (_touchDidMove) return;
            e.stopPropagation();
          }
          onItemClick(location, item);
        });
      }

      // Bookmarks
      bookmarkManager.initializeBookmarkListeners(item);
    });
  }
}


export { ListingCore };
