import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { todayWeekday } from '../data/date-utils.js';
import { WEEKLY_ANY, STATUS_ANY } from './filter-config.js';
import { isMobileUI, isTablet, isPhone, isTouch } from '../shared/layout-mode.js';
import { asButton } from '../shared/keyboard.js';
import { DropdownPager } from './dropdown-pager.js';

// Das Fenster schließt von selbst: so lange nach der letzten Berührung, dann kurz der Hinweis
const CLOSE_AFTER_MS        = 8000;   // noch nichts gewählt
const CLOSE_AFTER_CHOICE_MS = 4000;   // nach einer Auswahl
const CLOSING_TIP_MS        = 1750;

class MobileFilterUI {
  constructor() {
    this.sheet = null;
    this._autoCloseTimer = null;
    this._toastTimer = null;
    this._resizeHandler = null;
    this._hasInteracted = false;
  }

  // ISO 3166-1 alpha-2 → Länderbezeichnung (wie in locations.json verwendet)
  static COUNTRY_CODE_MAP = {
    'AT': 'Austria', 'BE': 'Belgium', 'CH': 'Switzerland', 'CZ': 'Czechia',
    'DE': 'Germany', 'DK': 'Denmark', 'ES': 'Spain', 'FI': 'Finland',
    'FR': 'France', 'GB': 'United Kingdom', 'GR': 'Greece', 'HU': 'Hungary',
    'IE': 'Ireland', 'IT': 'Italy', 'LU': 'Luxembourg', 'NL': 'Netherlands',
    'NO': 'Norway', 'PL': 'Poland', 'PT': 'Portugal', 'SE': 'Sweden',
    'SK': 'Slovakia', 'UA': 'Ukraine', 'US': 'United States',
  };

  init() {
    // Phone: Lupe in der Nav-Spalte (öffnet Eingabezeile + Filter-Pane); Tablet/Desktop: Filter-Button
    for (const id of ['filter-toggle-btn', 'search-open-btn']) {
      document.getElementById(id)
        ?.addEventListener('click', () => this.sheet ? this.close() : this.open());
    }

    // Cursor im Suchfeld hält das Pane offen; danach läuft die Zeit neu
    for (const type of ['focus', 'blur']) document.getElementById('search-bar')?.addEventListener(type, () => this._resetAutoClose());

    // Treffer gewählt → Pane + Tastatur weg, Karte sichtbar
    document.getElementById('suggestions-dropdown')
      ?.addEventListener('click', e => { if (this.sheet && e.target.closest('.listing-item')) this.close(); });

    // Map-Bottom dynamisch an Search-Container anpassen (Mobile)
    const searchContainer = document.querySelector('.search-container');
    if (searchContainer) {
      let mapResizeFrame = 0;
      const updateMapBottom = () => {
        document.documentElement.style.setProperty('--mobile-ui-height', searchContainer.offsetHeight + 'px');
        this._positionSheet(); // Pane sitzt direkt über dem Container (Höhe ändert sich mit der Eingabezeile)
        // #map folgt `bottom: var(--mobile-ui-height)`: Leaflet muss die neue Containergröße kennen,
        // sonst rechnen fitBounds/GL-Canvas mit der alten Höhe (beim Start 844 statt 655px).
        cancelAnimationFrame(mapResizeFrame);
        mapResizeFrame = requestAnimationFrame(() => appContext.map?.invalidateSize());
      };
      updateMapBottom();
      new ResizeObserver(updateMapBottom).observe(searchContainer);

      // Android: Keyboard open/close changes visualViewport — Leaflet canvas muss neu berechnet werden
      // sonst bleibt ein schwarzer Streifen rechts (Canvas-Breite stimmt nicht mit Container überein)
      if (isTouch() && window.visualViewport) {
        window.visualViewport.addEventListener('resize', updateMapBottom);
      }
    }

    // Seitenweises Blättern, Snap-Grid, Item-Nummern, Hoch/Runter-Buttons
    this.pager = new DropdownPager();
    this.pager.init();
  }

  getCategories() {
    return {
      bookmarks: { icon: 'fas fa-bookmark',           label: appContext.i18n?.t('filter.bookmarks') || 'Favoriten' },
      style:     { icon: 'fas fa-people-group',       label: appContext.i18n?.t('filter.style')     || 'Style' },
      doorState: { icon: 'fas fa-door-open',          label: appContext.i18n?.t('filter.status')    || 'Status' },
      weekly:    { icon: 'fas fa-calendar-day',       label: appContext.i18n?.t('filter.weekly')    || 'Meeting' },
      workshops: { icon: 'fas fa-wrench',             label: appContext.i18n?.t('filter.workshops') || 'Werkstätten' },
      country:   { icon: 'fas fa-flag',               label: appContext.i18n?.t('filter.country')   || 'Land' },
    };
  }

  getOptions(key) {
    const fc = AppConfig.filterCategories;
    if (key === 'weekly')    return [...(fc?.weekly?.options || []), WEEKLY_ANY];
    if (key === 'country')   return appContext.searchFilter?.getUniqueCountries?.() || [];
    if (key === 'bookmarks') return ['bookmarked'];
    return fc?.[key]?.options || [];
  }

  // Ermittelt das Land des Nutzers anhand der Browser-Sprache
  getUserCountry() {
    const available = appContext.searchFilter?.getUniqueCountries?.() || [];
    const langs = navigator.languages?.length ? Array.from(navigator.languages) : [navigator.language || ''];
    for (const lang of langs) {
      const code = lang.split('-')[1]?.toUpperCase();
      if (!code) continue;
      const name = MobileFilterUI.COUNTRY_CODE_MAP[code];
      if (name && available.includes(name)) return name;
    }
    return null;
  }

  // ISO-Code für fi fi-XX Flag-Icons
  getCountryCode(countryName) {
    const code = AppConfig.getCountryCode(countryName);
    return (!code || code === 'un') ? null : code;
  }

  open() {
    if (this.sheet) return;

    this.sheet = this.buildSheet();
    document.body.appendChild(this.sheet);

    // Suche offen: das Pane (z-index 10001) liegt über der Liste; auf Phone sitzt die Eingabezeile ganz unten im Pane.
    // Kein Auto-Fokus: Tastatur erst beim Tippen ins Feld.
    document.querySelector('.search-container')?.classList.add('search-open');
    if (isPhone()) this._moveInputRowIntoSheet();
    this.sheet.style.left  = '0';
    this.sheet.style.right = '0';
    this._positionSheet();
    this._fitRows();

    // Slide-in Animation
    requestAnimationFrame(() => requestAnimationFrame(() => {
      this.sheet?.querySelector('.mf-sheet')?.classList.add('mf-sheet-open');
    }));

    // Tippen auf Overlay-Hintergrund → schließen
    this.sheet.addEventListener('click', e => {
      if (e.target === this.sheet) this.close();
    });

    // Tippen, Wischen oder Weitergehen per Tastatur im Pane → Zeit neu starten
    for (const type of ['click', 'scroll', 'focusin']) this.sheet.addEventListener(type, () => this._resetAutoClose(), { capture: true, passive: true });

    // Außerhalb tippen → schließen (Filter-Button ausgenommen)
    this._outsideHandler = (e) => {
      const filterBtn = document.getElementById('filter-toggle-btn');
      const container = document.querySelector('.search-container');
      // Die Ortsauswahl (place-picker.js) hängt am <body>, gehört aber zur Suche: sonst nähme schon das Aufsetzen des Fingers die Tastatur weg und der Tipp ginge ins Leere
      if (this.sheet && !this.sheet.contains(e.target) && !container?.contains(e.target) && !filterBtn?.contains(e.target) && !e.target.closest?.('.place-picker')) this.close();
    };
    setTimeout(() => document.addEventListener('pointerdown', this._outsideHandler), 0);

    // Orientierungswechsel (Breite ändert sich) → schließen. Höhenänderungen (Tastatur) schließen NICHT.
    const openWidth = window.innerWidth;
    this._resizeHandler = () => { if (window.innerWidth !== openWidth) this.close(); else this._fitRows(); };
    window.addEventListener('resize', this._resizeHandler);
    // Real verfügbare Höhe (Safari-Leisten, Tastatur): visualViewport meldet jede Änderung, window.resize nicht immer
    window.visualViewport?.addEventListener('resize', this._resizeHandler);

    document.querySelector('#filter-toggle-btn i')?.setAttribute('class', 'fas fa-angle-down');
    document.querySelector('#search-open-btn i')?.setAttribute('class', 'fas fa-angle-down');

    this._hasInteracted = false;
    this._resetAutoClose();
  }

  close() {
    if (!this.sheet) return;
    clearTimeout(this._autoCloseTimer);
    this._autoCloseTimer = null;
    clearTimeout(this._toastTimer);
    this._toastTimer = null;
    this._clearClosingTip();
    if (this._resizeHandler) {
      window.removeEventListener('resize', this._resizeHandler);
      window.visualViewport?.removeEventListener('resize', this._resizeHandler);
      this._resizeHandler = null;
    }
    document.removeEventListener('pointerdown', this._outsideHandler);
    this._outsideHandler = null;

    // Slide-out Animation, dann DOM-Entfernung
    const overlay = this.sheet;
    const panel = overlay.querySelector('.mf-sheet');
    this.sheet = null;
    this._track = null;
    if (panel) {
      panel.classList.remove('mf-sheet-open');
      panel.addEventListener('transitionend', () => overlay.remove(), { once: true });
    } else {
      overlay.remove();
    }

    document.querySelector('#filter-toggle-btn i')?.setAttribute('class', 'fas fa-filter');
    document.querySelector('#search-open-btn i')?.setAttribute('class', 'fas fa-magnifying-glass');

    this._restoreInputRow(); // vor dem Slide-out: die Zeile darf nicht mit dem Overlay entfernt werden
    document.querySelector('.search-container')?.classList.remove('search-open');
    document.getElementById('search-bar')?.blur(); // Tastatur weg

    this.updateChipBar();
  }

  _moveInputRowIntoSheet() {
    this._inputRow = document.querySelector('.search-input-row');
    if (this._inputRow) this.sheet.appendChild(this._inputRow);
  }

  _restoreInputRow() {
    if (!this._inputRow) return;
    document.querySelector('.search-container')?.prepend(this._inputRow);
    this._inputRow = null;
  }

  /**
   * Pane-Unterkante: Phone = unterer Rand (die Eingabezeile sitzt im Pane); Tablet = Oberkante der Eingabezeile
   * (sie bleibt im Container). Das Pane überdeckt in beiden Fällen die Liste (z-Achse).
   */
  _positionSheet() {
    if (!this.sheet) return;
    if (isPhone()) { this.sheet.style.bottom = '0'; return; }
    const rect = document.querySelector('.search-input-row')?.getBoundingClientRect();
    this.sheet.style.bottom = (rect ? window.innerHeight - rect.top : 44) + 'px';
  }

  /**
   * Zeilenhöhe so klein wie nötig (höchstens 32 px), damit ALLE Zeilen ins Pane passen — nur so viel kürzen, wie fehlt.
   * Verfügbar = sichtbare Höhe (visualViewport; läuft bei Größenänderung neu) − Abstand der Pane-Unterkante − Eingabezeile (Phone: im Pane) ; Titel behalten ihre Höhe (CSS), Gitterlinien 1 px.
   * Ergebnis als --mf-row-h am Track (CSS .mf-opt-item, Ghost-Zellen). Untergrenze 20 px: darunter scrollt der Track statt zu schrumpfen.
   */
  _fitRows() {
    const track = this._track, overlay = this.sheet;
    if (!track || !overlay) return;
    const MAX = 24, MIN = 20;
    track.style.removeProperty('--mf-row-h');
    const rows = new Set(), titleRows = new Set();
    track.querySelectorAll('.mf-section-title, .mf-opt-item, .mf-ghost-cell').forEach(el => {
      const r = el.style.gridRow; rows.add(r);
      if (el.classList.contains('mf-section-title')) titleRows.add(r);
    });
    const items = rows.size - titleRows.size;
    if (!items) return;
    const titleH = track.querySelector('.mf-section-title')?.offsetHeight || 21;
    const inputH = isPhone() && this._inputRow ? this._inputRow.offsetHeight : 0;
    const viewH = window.visualViewport?.height ?? window.innerHeight;   // sichtbare Höhe, nicht Layout-Höhe
    const avail = viewH - (parseFloat(overlay.style.bottom) || 0) - inputH;
    const fixed = 2 + (rows.size - 1) + titleRows.size * titleH;   // Track-Padding + Gitterlinien + Titelzeilen
    const h = Math.max(MIN, Math.min(MAX, Math.floor((avail - fixed) / items)));
    if (h < MAX) track.style.setProperty('--mf-row-h', h + 'px');
  }

  _setupDragToClose(panel) {
    let startY = 0, startX = 0, currentY = 0, isDragging = false;

    const onStart = (e) => {
      const t = e.touches[0];
      startY = t.clientY; startX = t.clientX;
      currentY = 0; isDragging = false;
    };

    const onMove = (e) => {
      const t = e.touches[0];
      const dy = t.clientY - startY;
      const dx = t.clientX - startX;

      if (isDragging) {
        currentY = dy;
        panel.style.transform = `translateY(${currentY}px)`;
        e.preventDefault();
        return;
      }

      // Decide direction as early as possible — call preventDefault before iOS claims the touch
      if (Math.abs(dy) < 4 && Math.abs(dx) < 4) return;
      if (Math.abs(dx) >= Math.abs(dy) || dy <= 0) return; // horizontal or upward → ignore

      isDragging = true;
      currentY = dy;
      panel.style.transition = 'none';
      panel.style.transform = `translateY(${currentY}px)`;
      e.preventDefault();
    };

    const onEnd = () => {
      if (!isDragging) return;
      isDragging = false;

      if (currentY > Math.min(80, panel.offsetHeight * 0.3)) {
        panel.style.transition = '';
        panel.style.transform = '';
        this.close();
      } else {
        panel.style.transition = 'transform 0.25s ease-out';
        panel.style.transform = '';
        panel.addEventListener('transitionend', () => { panel.style.transition = ''; }, { once: true });
      }
      currentY = 0;
    };

    panel.addEventListener('touchstart', onStart, { passive: true });
    panel.addEventListener('touchmove', onMove, { passive: false });
    panel.addEventListener('touchend', onEnd, { passive: true });
    panel.addEventListener('touchcancel', onEnd, { passive: true });
  }

  buildSheet() {
    const overlay = document.createElement('div');
    overlay.className = 'mf-overlay';

    const panel = document.createElement('div');
    panel.className = 'mf-sheet';

    this._setupDragToClose(panel);

    const track = document.createElement('div');
    track.className = 'mf-sections-track';

    for (const [key, cfg] of Object.entries(this.getCategories())) {
      track.appendChild(this.renderSection(key, cfg));
    }

    this._applyUnifiedGrid(track);

    panel.appendChild(track);
    this._track = track;

    overlay.appendChild(panel);
    return overlay;
  }

  renderSection(key, cfg) {
    const section = document.createElement('div');
    section.className = 'mf-section';
    section.dataset.key = key;

    const activeValues = appContext.searchHeader?.filters.active(key) ?? [];
    const activeValue = activeValues[0];
    const isMulti = !!appContext.searchHeader?.filters.isMulti(key);

    const title = document.createElement('div');
    title.className = 'mf-section-title' + (activeValue ? ' mf-has-value' : '');
    title.textContent = (cfg.label || key).toUpperCase();

    // Title first — becomes row 0 in the unified grid
    section.appendChild(title);

    const options = this.getOptions(key);
    const userCountry = (key === 'country' && !activeValue) ? this.getUserCountry() : null;

    let activeItem = null;

    options.forEach(opt => {
      const isActive = activeValues.includes(opt);
      const isUserCountry = opt === userCountry;
      const isDoorOpen   = key === 'doorState' && opt === 'open';
      const isDoorClosed = key === 'doorState' && opt === 'closed';

      const item = document.createElement('div');
      item.className = 'mf-opt-item'
        + (isActive      ? ' mf-opt-active'      : '')
        + (isDoorOpen    ? ' mf-opt-door-open'    : '')
        + (isDoorClosed  ? ' mf-opt-door-closed'  : '');

      asButton(item, { pressed: isActive });

      // Flag (country only)
      if (key === 'country') {
        const code = this.getCountryCode(opt);
        if (code) {
          const flag = document.createElement('span');
          flag.className = `fi fi-${code} mf-opt-flag`;
          item.appendChild(flag);
        }
      }

      // Workshop icon
      if (key === 'workshops') {
        const iconClass = AppConfig.getWorkshopIcon(opt);
        if (iconClass) {
          const workshopIcon = document.createElement('i');
          workshopIcon.className = `${iconClass} mf-opt-workshop-icon`;
          item.appendChild(workshopIcon);
        }
      }

      // Wochentag: heute der Kalendertag, sonst leerer Platz; „mit Treffen“ Kreispfeile
      if (key === 'weekly') {
        const dayIcon = document.createElement('i');
        const isToday = opt !== WEEKLY_ANY && parseInt(opt) === todayWeekday();
        dayIcon.className = `${isToday ? AppConfig.icons.ui.calendarDay : appContext.searchHeader?.filters.icon(key, opt) || 'fas'} mf-opt-day-icon`;
        if (isToday) { dayIcon.setAttribute('role', 'img'); dayIcon.setAttribute('aria-label', appContext.i18n?.t('weekly.today') || 'heute'); }   // Vorleseprogramme
        item.appendChild(dayIcon);
      }

      // Style icon
      if (key === 'style') {
        const iconClass = AppConfig.getStyleIcon(opt);
        if (iconClass) {
          const styleIcon = document.createElement('i');
          styleIcon.className = `${iconClass} mf-opt-style-icon`;
          item.appendChild(styleIcon);
        }
      }

      // Door state icon
      if (key === 'doorState') {
        const iconClass = opt === STATUS_ANY ? appContext.searchHeader?.filters.icon('doorState', opt) : (isDoorOpen ? AppConfig.icons.status.open : AppConfig.icons.status.closed);
        const doorIcon = document.createElement('i');
        doorIcon.className = `${iconClass} mf-opt-door-icon`;
        item.appendChild(doorIcon);
      }

      // Bookmark icon
      if (key === 'bookmarks') {
        const bookmarkIcon = document.createElement('i');
        bookmarkIcon.className = 'fas fa-bookmark mf-opt-bookmark-icon';
        item.appendChild(bookmarkIcon);
      }

      // Label text
      const label = document.createElement('span');
      label.textContent = this.translateValue(key, opt);
      item.appendChild(label);


      item.addEventListener('click', (e) => {
        // Bail out if the pane is already closing (this.sheet is null) or if the
        // ghost click coordinates land outside the still-visible sheet area.
        if (!this.sheet) return;
        const sheetEl = this.sheet.querySelector('.mf-sheet');
        if (sheetEl) {
          const r = sheetEl.getBoundingClientRect();
          if (e.detail && (e.clientY > r.bottom || e.clientY < r.top)) return;   // detail 0 = Tastatur/Vorlese-Programm: ohne Koordinaten
        }
        this._hasInteracted = true;
        const isCurrentlyActive = item.classList.contains('mf-opt-active');
        if (isCurrentlyActive) {
          // Toggle off: Mehrfachkategorie nur diesen Wert, sonst die ganze Kategorie
          if (isMulti) appContext.searchHeader?.filters.deselect(key, opt);
          else appContext.searchHeader?.filters.clear(key);
          item.classList.remove('mf-opt-active');
          item.setAttribute('aria-pressed', 'false');
          if (!section.querySelector('.mf-opt-active')) {
            title.classList.remove('mf-has-value');
          }
        } else {
          appContext.searchHeader?.filters.select(key, opt);
          // Einzelauswahl: übrige Optionen abwählen; Mehrfachauswahl: bisherige bleiben aktiv
          if (!isMulti) section.querySelectorAll('.mf-opt-item').forEach(el => { el.classList.remove('mf-opt-active'); el.setAttribute('aria-pressed', 'false'); });
          item.classList.add('mf-opt-active');
          item.setAttribute('aria-pressed', 'true');
          title.classList.add('mf-has-value');
        }
        this._resetAutoClose();
      });

      // Direct child of section — becomes a grid row in the unified grid
      section.appendChild(item);
      if (isActive || isUserCountry) activeItem = item;
    });

    if (key === 'bookmarks' && appContext.nearbyHeader) section.appendChild(this.renderLocate());

    if (activeItem) {
      requestAnimationFrame(() => activeItem.scrollIntoView({ block: 'nearest' }));
    }

    return section;
  }

  /** „In meiner Nähe“ unter den Favoriten: der offene Bereich verdeckt das Fadenkreuz in der Filterleiste */
  renderLocate() {
    const item = document.createElement('div');
    item.className = 'mf-opt-item mf-opt-locate';
    item.innerHTML = `<i class="${AppConfig.icons.ui.crosshairs}"></i> <span></span>`;
    asButton(item);
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      const header = appContext.nearbyHeader;
      if (header?.panel.isOpen) return header.hide();   // aktiv: wie jeder Eintrag schaltet ein zweiter Tipp ab
      this.close();
      header?.locate();
    });
    this.syncLocate(item);
    return item;
  }

  /** Läuft der Umkreis, steht sein Eintrag im Filter wie jeder aktive Filter da, mit dem Ort @param {HTMLElement | null} [item] */
  syncLocate(item = /** @type {HTMLElement | null} */ (document.querySelector('.mf-opt-locate'))) {
    if (!item) return;
    const header = appContext.nearbyHeader, near = header?.panel.isOpen ? header : null;
    item.classList.toggle('mf-opt-active', !!near);
    item.setAttribute('aria-pressed', String(!!near));
    /** @type {HTMLElement} */ (item.lastElementChild).textContent = near && (near.label || near.address?.city) ? near.pillPlace() : appContext.i18n?.t('nearbySpaces.lcLocate') || 'near me';
  }

  _resetAutoClose() {
    if (!this.sheet) return;
    clearTimeout(this._autoCloseTimer);
    clearTimeout(this._toastTimer);
    this._toastTimer = null;
    this._clearClosingTip();
    if (document.activeElement?.id === 'search-bar') return;   // beim Tippen bleibt es offen
    this._autoCloseTimer = setTimeout(() => this._startClosing(), this._hasInteracted ? CLOSE_AFTER_CHOICE_MS : CLOSE_AFTER_MS);
  }

  _clearClosingTip() {
    this._closingTip?.remove();
    this._closingTip = null;
  }

  _startClosing() {
    if (!this.sheet) return;
    const pane = this.sheet.querySelector('.mf-sheet');
    if (pane) {
      const rect = pane.getBoundingClientRect();
      const tip = document.createElement('div');
      tip.className = 'mf-closing-tip';
      tip.textContent = appContext.i18n?.t('filter.closingPane') || '… closing filter pane …';
      tip.style.top = Math.round(rect.top + rect.height / 2) + 'px';
      document.body.appendChild(tip);
      this._closingTip = tip;
    }
    this._toastTimer = setTimeout(() => this.close(), CLOSING_TIP_MS);
  }

  // Build a real CSS Grid across all sections so horizontal borders align.
  // Phone: two 3-column tables stacked — second half on top, first half on bottom.
  // Tablet: one 6-column table in normal order.
  _applyUnifiedGrid(track) {
    const sections = Array.from(track.querySelectorAll('.mf-section'));
    const phoneLayout = isPhone() && !isTablet();
    const numCols = phoneLayout ? 3 : sections.length;
    const numGroups = Math.ceil(sections.length / numCols);

    track.style.display = 'grid';
    track.style.gridTemplateColumns = `repeat(${numCols}, 1fr)`;

    // Sections become transparent to the grid — their children are placed directly
    sections.forEach(s => { s.style.display = 'contents'; });

    // Max rows per group
    const groupMaxRows = [];
    for (let g = 0; g < numGroups; g++) {
      let maxRows = 0;
      for (let c = 0; c < numCols; c++) {
        const s = sections[g * numCols + c];
        if (s) maxRows = Math.max(maxRows, s.children.length);
      }
      groupMaxRows.push(maxRows);
    }

    // Phone: second group on top (rows start at 0), first group below it.
    // Tablet: natural top-to-bottom order.
    const groupOffsets = new Array(numGroups);
    if (phoneLayout && numGroups === 2) {
      groupOffsets[1] = 0;
      groupOffsets[0] = groupMaxRows[1];
    } else {
      let offset = 0;
      for (let g = 0; g < numGroups; g++) {
        groupOffsets[g] = offset;
        offset += groupMaxRows[g];
      }
    }

    // Assign explicit grid-column and grid-row to every cell;
    // add white ghost cells to fill shorter columns so track bg stays hidden
    sections.forEach((section, i) => {
      const colIdx   = i % numCols;
      const groupIdx = Math.floor(i / numCols);
      const rowBase  = groupOffsets[groupIdx];
      const locate = section.querySelector('.mf-opt-locate'), max = groupMaxRows[groupIdx];
      Array.from(section.children).forEach((child, rowIdx) => {
        child.style.gridColumn = String(colIdx + 1);
        child.style.gridRow    = String(rowBase + (child === locate ? max : rowIdx + 1));   // „In meiner Nähe“ steht ganz unten
      });

      const realRows = section.children.length - (locate ? 1 : 0);
      for (let r = realRows; r < max - (locate ? 1 : 0); r++) {
        const ghost = document.createElement('div');
        ghost.className = 'mf-ghost-cell';
        ghost.style.gridColumn = String(colIdx + 1);
        ghost.style.gridRow    = String(rowBase + r + 1);
        ghost.style.background = 'var(--dropdown-bg)';
        ghost.style.height     = 'var(--mf-row-h, 24px)';
        ghost.style.boxSizing  = 'border-box';
        track.appendChild(ghost);
      }
    });
  }

  translateValue(key, value) {
    if (key === 'bookmarks') return appContext.i18n?.t('filter.bookmarks') || 'Favoriten';
    // Delegate to SearchHeader's canonical translation (avoids duplication)
    return appContext.searchHeader?.filters.label(key, value) ?? value;
  }

  updateChipBar() {
    const bar = document.getElementById('mobile-active-filters');
    if (!bar) return;
    this.syncLocate();   // Umkreis an, aus oder Ort erkannt: auch sein Eintrag im Filter

    const categories = { circle: { icon: 'fas fa-circle' }, ...this.getCategories() };
    const activeEntries = Object.keys(categories).flatMap(key =>
      (appContext.searchHeader?.filters.active(key) ?? []).map(val => ({ key, cfg: categories[key], val })));

    const near = appContext.nearbyHeader?.panel.isOpen ? appContext.nearbyHeader : null;   // Orts-Pille des Umkreises; beendet wird er im Panel (×)
    const offer = !near && !!appContext.nearbyHeader && !appContext.nearbyHeader.listParts;   // Touch: „Mein Standort“ (mit Maus steht das in der Filterzeile)
    // Handy: Die Eingabezeile ist zu, der Suchbegriff steht deshalb als Pille in der Leiste (Tablet: er steht sichtbar im Suchfeld)
    const terms = isPhone() ? appContext.searchHeader?.searchTerms() ?? [] : [];
    if ((!activeEntries.length && !terms.length && !near && !offer) || !isMobileUI()) {
      bar.style.display = 'none';
      bar.innerHTML = '';
    } else {
      bar.style.display = 'flex';
      bar.innerHTML = '';

      if (near) {   // „3 bei ( ⊕ 33335 × )“: Trefferzahl davor, × beendet den Umkreis
        const known = !!(near.label || near.address?.city);   // eigener Standort, Ort (noch) unbekannt: die Säule bleibt leer, nie Koordinaten
        const count = document.createElement('span');
        count.className = 'mf-chip-count';
        count.textContent = known ? `${near.spacesWithin(near.radius).length} ${appContext.i18n?.t('nearbySpaces.lcAt') || 'bei'}` : '';
        const chip = document.createElement('span');
        chip.className = 'mf-chip mf-chip-place';
        chip.innerHTML = `<span class="mf-chip-go"><i class="${AppConfig.icons.ui.crosshairs}"></i> <span class="mf-chip-label"></span></span><span class="mf-chip-remove"><i class="fas fa-xmark"></i></span>`;
        const [go, remove] = /** @type {HTMLElement[]} */ ([...chip.children]);
        /** @type {HTMLElement} */ (go.lastElementChild).textContent = [known ? near.pillPlace() : '', isPhone() ? '' : `${near.radius} km`].filter(Boolean).join(' · ');   // am Handy steht die Größe am Regler
        asButton(go);
        asButton(remove, { name: appContext.i18n?.t('close') || 'close' });
        go.addEventListener('click', e => { e.stopPropagation(); near.reactivate(); });
        remove.addEventListener('click', e => { e.stopPropagation(); near.hide(); });
        bar.append(count, chip);
      }

      if (offer) {
        const chip = document.createElement('span');
        chip.className = 'mf-chip mf-chip-locate';
        chip.innerHTML = `<i class="${AppConfig.icons.ui.crosshairs}"></i>`;
        asButton(chip, { name: appContext.i18n?.t('nearbySpaces.lcLocate') || 'near me' });
        chip.addEventListener('click', e => { e.stopPropagation(); appContext.nearbyHeader?.locate(); });
        bar.appendChild(chip);
      }

      activeEntries.forEach(({ key, cfg, val }) => {
        const statusClass = key === 'doorState' || key === 'circle' ? ` mf-chip-${val}` : '';
        const countryCode = key === 'country' ? this.getCountryCode(val) : null;
        const specificIcon = appContext.searchHeader?.filters.icon(key, val);
        const iconHtml = countryCode
          ? `<span class="fi fi-${countryCode} mf-country-flag"></span>`
          : `<i class="${specificIcon || cfg.icon}"></i>`;

        const chip = document.createElement('span');
        chip.className = `mf-chip${statusClass}`;
        chip.dataset.key = key;
        // Land: Kürzel (DE, AT, CH …) statt Name — die Chip-Leiste ist schmal; die Flagge steht davor
        const chipLabel = countryCode ? countryCode.toUpperCase() : this.translateValue(key, val);
        chip.innerHTML = `${iconHtml} <span class="mf-chip-label">${chipLabel}</span><span class="mf-chip-remove"><i class="fas fa-xmark"></i></span>`;

        asButton(chip.querySelector('.mf-chip-remove'), { name: `${appContext.i18n?.t('searchResults.clearFilters') || 'Clear filter'}: ${this.translateValue(key, val)}` });
        chip.querySelector('.mf-chip-remove').addEventListener('click', e => {
          e.stopPropagation();
          if (appContext.searchHeader?.filters.isMulti(key)) appContext.searchHeader.filters.deselect(key, val);
          else appContext.searchHeader?.filters.clear(key);
          this.updateChipBar();
        });

        bar.appendChild(chip);
      });

      terms.forEach(term => {
        const chip = document.createElement('span');
        chip.className = 'mf-chip mf-chip-term';
        chip.innerHTML = `<i class="${AppConfig.icons.ui.search}"></i> <span class="mf-chip-label"></span><span class="mf-chip-remove"><i class="fas fa-xmark"></i></span>`;
        /** @type {HTMLElement} */ (chip.querySelector('.mf-chip-label')).textContent = term;
        const remove = /** @type {HTMLElement} */ (chip.querySelector('.mf-chip-remove'));
        asButton(remove, { name: `${appContext.i18n?.t('searchResults.clearTerms') || 'clear search term'}: ${term}` });
        remove.addEventListener('click', e => { e.stopPropagation(); appContext.searchHeader?.clearSearchTerms(); });
        bar.appendChild(chip);
        appContext.searchHeader?.offerPlaceOnPill(chip, term);
      });

      // „Alles löschen“ ganz rechts, wie am Desktop erst ab zwei Dingen (category-bar.js)
      if (activeEntries.length + terms.length + (near ? 1 : 0) > 1) {
        const clearAll = document.createElement('span');
        clearAll.className = 'filter-pill filter-pill-clear-all mf-clear-all-btn';
        clearAll.setAttribute('role', 'tooltip');
        clearAll.setAttribute('data-microtip-position', 'top-left');
        clearAll.setAttribute('aria-label', appContext.i18n?.t('filter.clearAll') || 'clear all filters');
        asButton(clearAll);
        clearAll.innerHTML = `<i class="${AppConfig.icons.ui.close}"></i>`;
        clearAll.addEventListener('click', e => {
          e.stopPropagation();
          appContext.nearbyHeader?.hide();
          if (terms.length) appContext.searchHeader?.clearSearchTerms();
          appContext.searchHeader?.clearAllFilters();
          this.updateChipBar();
        });
        bar.appendChild(clearAll);
      }
    }

  }
}

export { MobileFilterUI };
