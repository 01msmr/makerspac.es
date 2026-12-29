// embed.js - Präzise Zentrierung mit Sidebar-Offset

import { appContext } from './shared/app-context.js';
import { I18n, SUPPORTED_LANGS } from './shared/i18n.js';
import AppConfig, { createLeafletIcon, POPUP_OFFSET, useEvenPopupWidth } from './shared/config.js';
import { buildPopupHTML } from './map/popup-builder.js';
import { getTileMode, loadMaplibreIfNeeded, loadTrimmedStyle, MAPLIBRE_STYLE_URL } from './map/tile-loader.js';
import { isWeeklyToday } from './data/date-utils.js';

/** Text aus lang.json → embedMap.<key> */
const text = (key) => appContext.i18n.t(`embedMap.${key}`);

class EmbedMapExtended {
  constructor() {
    const params = new URLSearchParams(window.location.search);
    this.targetId = parseInt(params.get('id'));
    this.friendIds = (params.get('friends') || '')
      .split(',')
      .map(Number)
      .filter(Boolean);
    this.friendsRows = parseInt(params.get('friendsrows')) || 0;
    this.showMinimap = params.has('minimap');

    /** Sprache aus der Adresse (&lang=fr); ohne gilt die des Landes, in dem der Space liegt */
    this.wantedLang = SUPPORTED_LANGS.includes(params.get('lang')) ? params.get('lang') : null;

    this.allIds = [this.targetId, ...this.friendIds];
    this.targetSpace = null;
    this.friendSpaces = [];
    this.markers = new Map();
    this.map = null;
    this.stickyMarker = null;
    this.minimapMarkersBySpaceId = new Map();

    console.log('🎯 Extended Embed Map initialized:', {
      target: this.targetId,
      friends: this.friendIds
    });
  }

  async init() {
    try {
      // i18n laden
      appContext.i18n = new I18n();
      await appContext.i18n.load('./lang.json');   // Embed: alle Sprachen auf einmal (Startsprache = Land des Spaces, Umschalter ohne Nachladen)
      if (this.wantedLang) appContext.i18n.setLanguage(this.wantedLang);
      if (!this.targetId) { this.showError(text('badId')); return; }
      await this.loadData();
      if (!this.targetSpace) { this.showError(text('notFound').replace('{id}', String(this.targetId))); return; }
      this.currentLang = this.wantedLang || this.getLanguageForCountry(this.targetSpace.loc?.country);   // vor Popups und Listen: sie werden gleich in dieser Sprache gebaut
      appContext.i18n.setLanguage(this.currentLang);
      await this.createMap();
      this.createMarkers();
      this.showLogo();
      this.createTargetDropdown();
      this.createLanguageSwitcher();
      if (this.showMinimap) this.createMinimap();

      if (this.friendSpaces.length > 0) {
        this.createFriendsDropdown();
      }

      this.setupKeyboardNavigation();
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.recolourPins());

      // ✅ Initialer Aufruf: Kurz warten, bis der Container stabil ist
      setTimeout(() => {
        this.selectSpace(this.targetId, false);
        this.snapFriendsDropdownHeight();
      }, 400);

      document.getElementById('loading').style.display = 'none';
    } catch (error) {
      console.error('❌ Extended Embed Map error:', error);
      this.showError(text('loadError'));
    }
  }

  async loadData() {
    const response = await fetch('data/spaces-all.json');
    if (!response.ok) throw new Error('Failed to load locations.json');

    const allSpaces = await response.json();
    this.targetSpace = allSpaces.find(s => s.ID === this.targetId);
    this.friendSpaces = this.friendIds
      .map(id => allSpaces.find(s => s.ID === id))
      .filter(Boolean);

    if (!this.targetSpace) return;

    try {
      const statusResponse = await fetch('status.json');
      if (statusResponse.ok) {
        const statusData = await statusResponse.json();
        const allData = [this.targetSpace, ...this.friendSpaces];
        allData.forEach(space => {
          const entry = statusData.spaces[space.spaceapi?.endpoint];
          if (entry && entry.status !== undefined) {
            space.isOpen = entry.status;
            if (entry.message) space.statusMessage = entry.message;
          }
        });
      }
    } catch (error) {
      console.warn('⚠️ SpaceAPI Status Update failed');
    }
  }

  async createMap() {
    const params = new URLSearchParams(window.location.search);
    this.map = L.map('map', {
      zoomControl: false,
      attributionControl: true,
      maxZoom: 18,
      minZoom: 3,
      scrollWheelZoom: !params.has('noscroll'),
      closePopupOnClick: false   // WICHTIG: Klick in die Karte schließt das geöffnete Popup NICHT
    });

    // ✅ Initialer Viewport, damit Leaflet ein Koordinatensystem hat
    this.map.setView([51.1657, 10.4515], 6);

    if (getTileMode() === 'vector') {
      await loadMaplibreIfNeeded();
      const style = await loadTrimmedStyle().catch(() => MAPLIBRE_STYLE_URL); // ohne 1,4 MB Relief-PNGs im Start-Ausschnitt
      try {
        const mapLibreLayer = L.maplibreGL({
          style,
          attribution: '&copy; <a href="https://openfreemap.org/">OpenFreeMap</a>'
        });
        mapLibreLayer.addTo(this.map);
      } catch (error) {
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(this.map);
      }
    } else {
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(this.map);
    }
    appContext.map = this.map;
  }

  createMarkers() {
    useEvenPopupWidth();
    this.createMarker(this.targetSpace, true);
    this.friendSpaces.forEach(space => this.createMarker(space, false));
  }

  createMarker(space, isTarget) {
    const color = AppConfig.getDynamicSpaceColor(space);
    const icon = createLeafletIcon(color, isTarget ? 1.2 : 1.0);

    const marker = L.marker([space.loc.lat, space.loc.long], {
      icon, riseOnHover: true, interactive: false
    });
    marker.bindPopup(() => buildPopupHTML(space), { maxWidth: 440, minWidth: 160, autoPan: false, closeButton: false, offset: POPUP_OFFSET });
    marker.on('popupopen', () => { marker._icon?.classList.add('pin-big'); this.handlePopupOpen(marker, space); });
    marker.on('popupclose', () => marker._icon?.classList.remove('pin-big'));   // Pin groß, solange das Popup offen ist (Popup-Anker gilt für den großen Pin)
    marker.addTo(this.map);
    this.markers.set(space.ID, marker);
  }

  /** Gerät wechselt Hell/Dunkel: Pins ohne Türstatus haben je Schema ein anderes Blau, den Rest macht das CSS */
  recolourPins() {
    for (const space of [this.targetSpace, ...this.friendSpaces]) {
      const color = AppConfig.getDynamicSpaceColor(space);
      this.markers.get(space.ID)?._icon?.querySelector('.pin-fill')?.setAttribute('fill', color);
      this.minimapMarkersBySpaceId.get(space.ID)?.marker._icon?.querySelector('path')?.setAttribute('fill', color);
    }
  }

  /**
   * ✅ PRÄZISE ZENTRIERUNG:
   * Berechnet den Ziel-Mittelpunkt so, dass der Marker im freien Bereich 
   * rechts neben der Sidebar landet.
   */
  selectSpace(spaceId, animate = true) {
    console.log('🎯 Selecting space:', spaceId);
    const marker = this.markers.get(spaceId);
    if (!marker) return;

    this.activeSpaceId = spaceId;

    // Sidebar UI Sync
    document.querySelectorAll('.space-item.active').forEach(item => item.classList.remove('active'));
    const item = document.querySelector(`.space-item[data-space-id="${spaceId}"]`);
    if (item) {
      item.classList.add('active');
      const friendsDropdown = document.querySelector('.friends-dropdown');
      if (friendsDropdown && friendsDropdown.contains(item)) {
        const items = friendsDropdown.querySelectorAll('.listing-item');
        if (item === items[0]) {
          friendsDropdown.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (item === items[items.length - 1]) {
          friendsDropdown.scrollTo({ top: friendsDropdown.scrollHeight, behavior: 'smooth' });
        } else {
          item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      }
    }

    // Minimap Sync
    this.highlightMinimapMarker(spaceId);

    // Popup Logic
    this.markers.forEach((m, id) => { if (id !== spaceId) m.closePopup(); });
    marker.openPopup();
    this.stickyMarker = marker;

    // --- BERECHNUNG DES OFFSETS ---
    const zoom = 14;
    const sidebarWidth = 316; // Breite + Gap
    const targetLatLng = marker.getLatLng();

    // 1. Projiziere die Koordinaten des Markers in Pixel (bei Zoom 14)
    const targetPoint = this.map.project(targetLatLng, zoom);

    // 2. Verschiebe den Kartenmittelpunkt-Pixelwert nach LINKS.
    // Wenn der Kartenmittelpunkt nach links wandert, rückt der Marker nach rechts.
    const offsetPoint = L.point(targetPoint.x - (sidebarWidth / 2 - 20), targetPoint.y - 120);

    // 3. Rückumrechnung in Geokoordinaten
    const offsetLatLng = this.map.unproject(offsetPoint, zoom);

    // 4. "Last mile" animation: jump near the target, then short-animate the final stretch
    if (animate) {
      const cur = this.map.getCenter();
      const dlat = offsetLatLng.lat - cur.lat;
      const dlng = offsetLatLng.lng - cur.lng;
      const dist = Math.sqrt(dlat * dlat + dlng * dlng);
      const lastMile = Math.min(dist * 0.18, 0.06); // 18% of journey, max 0.06°
      if (dist > lastMile * 2) {
        const r = lastMile / dist;
        this.map.setView(
          [offsetLatLng.lat - dlat * r, offsetLatLng.lng - dlng * r],
          zoom, { animate: false }
        );
      }
    }
    this.map.setView(offsetLatLng, zoom, {
      animate: animate,
      duration: animate ? 0.45 : 0
    });
  }

  createDropdownItem(space, isTarget) {
    let statusIconHtml = '<i class="fas fa-question-circle door-icon-unknown" style="opacity:0"></i>';
    let statusClass = 'space-default';
    if (space.spaceapi?.endpoint) {
      if (space.isOpen === true) { statusIconHtml = '<i class="fas fa-door-open door-icon-open"></i>'; statusClass = 'space-open'; }
      else if (space.isOpen === false) { statusIconHtml = '<i class="fas fa-lock door-icon-closed"></i>'; statusClass = 'space-closed'; }
      else { statusIconHtml = '<i class="fas fa-question-circle door-icon-unknown"></i>'; statusClass = 'space-unknown'; }
    }
    const styleClass2 = AppConfig.getStyleIcon(space.style?.toLowerCase() || '');
    const styleIconHtml = styleClass2 ? `<i class="${styleClass2} style-icon"></i> ` : '';
    const statusColorMap = { 'space-open': 'var(--space-open)', 'space-closed': 'var(--space-closed)', 'space-unknown': 'var(--space-unknown)' };
    const item = document.createElement('div');
    item.className = `space-item listing-item ${statusClass} ${isTarget ? 'target' : ''}`;
    item.style.setProperty('--status-color', statusColorMap[statusClass] || 'var(--space-hover)');
    item.dataset.spaceId = space.ID;
    const country = appContext.i18n.get(`countries.${space.loc?.country}`) || space.loc?.country || '';
    const addressLines = (isTarget && this.friendIds.length === 0) ? `
      <div class="listing-item-details">${space.loc?.street?.name || ''} ${space.loc?.street?.number || ''}</div>
      <div class="listing-item-details">${AppConfig.zfill(space.loc?.plz, space.loc?.country)} <b>${space.loc?.city || ''}</b></div>
      <div class="listing-item-details"><span class="fi fi-${AppConfig.getCountryCode(space.loc?.country)}"></span> ${country}</div>` : `
      <div class="listing-item-details"><b>${space.loc?.city || ''}</b>, ${country}</div>`;
    // Weekly Meeting Badge
    let meetingHtml = '';
    if (isWeeklyToday(space)) {
      const _t = (k) => appContext.i18n ? appContext.i18n.t(k) : '';
      const todayLabel = _t('weekly.today') || 'heute';
      const weeklyTooltip = _t('weekly.tooltip') || 'wöchentliches Treffen';
      const timeStr = String(space.weekly.time).padStart(4, '0').replace(/(\d{2})(\d{2})/, '$1:$2');
      const timeSuffix = _t('weekly.timeSuffix') || '';
      meetingHtml = `<span class="listing-meeting-today" aria-label="◷ ${timeStr}${timeSuffix} — ${weeklyTooltip}" role="tooltip" data-microtip-position="bottom-left"><i class="fas fa-calendar-day"></i> ${todayLabel}</span>`;
    }

    const workshopsCount = space.workshops ? space.workshops.length : 0;
    const workshopsHtml = workshopsCount > 0 ? `
      <span class="listing-workshops" style="font-weight: bold; margin-left: 8px; font-size: 0.8em; opacity: 1;">
        <i class="fas fa-wrench"></i> ${workshopsCount}
      </span>` : '';

    item.innerHTML = `
      <div class="listing-item-content">
        ${isTarget ? `<div class="our-space-pill">${text('ourSpace')}</div>` : ''}
        <div class="listing-item-name"><span>${styleIconHtml}${space.name}</span></div>
        <div class="listing-item-address">
          <span class="listing-status-icon">${statusIconHtml}</span>
          <div class="listing-item-address-lines">
            ${addressLines}
          </div>
          ${workshopsHtml}${meetingHtml}
        </div>
      </div>`;
    return item;
  }

  showLogo() {
    const container = document.createElement('div');
    container.id = 'embed-sidebar';
    // Rundum-Polster --embed-pad: Platz für die Schatten (Logo-Schatten reicht ≈ 31 px nach rechts, 29 nach oben, 20 nach links; overflow:hidden würde
    // ihn sonst „zu früh“ abschneiden). Der Container sitzt um das Polster nach links/oben versetzt → der Inhalt bleibt bei 1em/1em.
    container.style.cssText = `position: absolute; left: calc(1em - var(--embed-pad)); top: calc(1em - var(--embed-pad)); z-index: 400; display: flex; flex-direction: column; align-items: flex-start; gap: 16px; max-height: calc(100vh - 2em + var(--embed-pad) * 2 - 14px); overflow: hidden; padding: var(--embed-pad); box-sizing: border-box;`;
    container.innerHTML = `<a href="./" target="_blank"><div class="title">📍maker<span class="frame"><span class="spac">spac</span><span class="smaller">.es</span></span></div></a>`;
    document.body.appendChild(container);
  }

  createTargetDropdown() {
    // Wrapper für Target-Dropdown + Sprach-Switcher nebeneinander
    const row = document.createElement('div');
    row.className = 'embed-target-row';
    document.getElementById('embed-sidebar').appendChild(row);

    const dropdown = document.createElement('div');
    dropdown.className = 'embed-dropdown target-dropdown is-active';
    const item = this.createDropdownItem(this.targetSpace, true);
    item.addEventListener('click', () => this.selectSpace(this.targetId));
    dropdown.appendChild(item);
    row.appendChild(dropdown);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // LANGUAGE SWITCHER
  // ═══════════════════════════════════════════════════════════════════════════

  getLanguageForCountry(country) {
    const map = { 'Germany': 'de', 'Austria': 'de', 'Switzerland': 'de', 'France': 'fr', 'Italy': 'it', 'Netherlands': 'nl', 'Belgium': 'nl', 'Denmark': 'da', 'Ukraine': 'uk', 'Poland': 'pl' };
    return map[country] || 'en';
  }

  createLanguageSwitcher() {
    this.languages = [
      { code: 'de', flag: 'de' },
      { code: 'en', flag: 'gb' },
      { code: 'fr', flag: 'fr' },
      { code: 'nl', flag: 'nl' },
      { code: 'it', flag: 'it' },
      { code: 'da', flag: 'dk' },
      { code: 'uk', flag: 'ua' },
      { code: 'pl', flag: 'pl' }
    ];

    const startLang = this.currentLang;

    const switcher = document.createElement('div');
    switcher.className = 'embed-lang-switcher';
    this.langSwitcher = switcher;

    const activeBtn = document.createElement('span');
    const activeLang = this.languages.find(l => l.code === startLang) || this.languages[0];
    activeBtn.className = `fi fi-${activeLang.flag} embed-lang-active`;
    activeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      switcher.classList.toggle('expanded');
    });
    switcher.appendChild(activeBtn);

    const options = document.createElement('div');
    options.className = 'embed-lang-options';
    this.languages.forEach(lang => {
      if (lang.code === startLang) return; // aktive Sprache nicht doppelt
      const btn = document.createElement('span');
      btn.className = `fi fi-${lang.flag} embed-lang-btn`;
      btn.dataset.lang = lang.code;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.switchLanguage(lang.code);
      });
      options.appendChild(btn);
    });
    switcher.appendChild(options);

    // In die Target-Row hängen (rechts neben dem Dropdown)
    document.querySelector('.embed-target-row').appendChild(switcher);

    // Schließen bei Klick außerhalb
    document.addEventListener('click', () => switcher.classList.remove('expanded'));
  }

  switchLanguage(langCode) {
    if (!appContext.i18n) return;
    appContext.i18n.setLanguage(langCode);
    this.currentLang = langCode;

    // Aktive Flagge aktualisieren
    const lang = this.languages.find(l => l.code === langCode);
    if (lang) {
      const activeBtn = this.langSwitcher.querySelector('.embed-lang-active');
      activeBtn.className = `fi fi-${lang.flag} embed-lang-active`;
    }

    // Options neu rendern (ohne aktive Sprache)
    const options = this.langSwitcher.querySelector('.embed-lang-options');
    options.innerHTML = '';
    this.languages.forEach(l => {
      if (l.code === langCode) return;
      const btn = document.createElement('span');
      btn.className = `fi fi-${l.flag} embed-lang-btn`;
      btn.dataset.lang = l.code;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.switchLanguage(l.code);
      });
      options.appendChild(btn);
    });

    // Schließen
    this.langSwitcher.classList.remove('expanded');

    // Popups und Dropdowns neu rendern
    this.refreshAllContent();
  }

  refreshAllContent() {
    // Alle Popups neu bauen
    this.markers.forEach((marker, spaceId) => {
      const space = spaceId === this.targetId ? this.targetSpace : this.friendSpaces.find(s => s.ID === spaceId);
      if (space) {
        const isTarget = spaceId === this.targetId;
        marker.setPopupContent(buildPopupHTML(space));
      }
    });

    // Target-Dropdown neu bauen
    const targetDropdown = document.querySelector('.target-dropdown');
    if (targetDropdown) {
      targetDropdown.innerHTML = '';
      const item = this.createDropdownItem(this.targetSpace, true);
      item.addEventListener('click', () => this.selectSpace(this.targetId));
      targetDropdown.appendChild(item);
    }

    // Friends-Dropdown neu bauen (inkl. Header — innerHTML='' löscht ihn sonst dauerhaft)
    const friendsDropdown = document.querySelector('.friends-dropdown');
    if (friendsDropdown) {
      friendsDropdown.innerHTML = `<div class="dropdown-header">${text('friends')}</div>`;
      this.friendSpaces.forEach(space => {
        const item = this.createDropdownItem(space, false);
        item.addEventListener('click', () => this.selectSpace(space.ID));
        friendsDropdown.appendChild(item);
      });
      this.snapFriendsDropdownHeight();
    }

    // Aktiven Makerspace im Dropdown markiert lassen
    const activeItem = document.querySelector(`.space-item[data-space-id="${this.targetId}"]`);
    if (activeItem) activeItem.classList.add('active');
  }

  createMinimap() {
    const minimapContainer = document.createElement('div');
    minimapContainer.id = 'minimap-container';
    minimapContainer.innerHTML = '<div id="minimap"></div>';
    document.getElementById('embed-sidebar').appendChild(minimapContainer);
    const minimap = L.map('minimap', { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(minimap);
    const coords = [];
    [this.targetSpace, ...this.friendSpaces].forEach(space => {
      const color = AppConfig.getDynamicSpaceColor(space);
      const icon = L.divIcon({ className: 'minimap-marker', html: `<svg viewBox="0 0 25 41" width="12" height="20"><path fill="${color}" stroke="#000" d="M12.5,1 C6,1 1,6 1,12.5 C1,21 12.5,39 12.5,39 C12.5,39 24,21 24,12.5 C24,6 19,1 12.5,1 Z"/><circle fill="#fff" cx="12.5" cy="12.5" r="3"/></svg>`, iconSize: [12, 20], iconAnchor: [6, 20] });
      const m = L.marker([space.loc.lat, space.loc.long], { icon, title: space.name }).addTo(minimap);  // ✅ title hinzugefügt
      m.on('click', () => this.selectSpace(space.ID));
      this.minimapMarkersBySpaceId.set(space.ID, { marker: m });
      coords.push([space.loc.lat, space.loc.long]);
    });
    if (coords.length) minimap.fitBounds(L.latLngBounds(coords), { padding: [2, 2] });
    this.minimap = minimap;
  }

  highlightMinimapMarker(spaceId) {
    this.minimapMarkersBySpaceId.forEach((data) => data.marker._icon?.classList.remove('active'));
    this.minimapMarkersBySpaceId.get(spaceId)?.marker._icon?.classList.add('active');
  }

  createFriendsDropdown() {
    const dropdown = document.createElement('div');
    dropdown.className = 'embed-dropdown friends-dropdown is-active';
    dropdown.innerHTML = `<div class="dropdown-header">${text('friends')}</div>`;
    this.friendSpaces.forEach(space => {
      const item = this.createDropdownItem(space, false);
      item.addEventListener('click', () => this.selectSpace(space.ID));
      dropdown.appendChild(item);
    });
    document.getElementById('embed-sidebar').appendChild(dropdown);
  }

  snapFriendsDropdownHeight() {
    const dropdown = document.querySelector('.friends-dropdown');
    if (!dropdown) return;
    const items = dropdown.querySelectorAll('.listing-item');
    if (!items.length) return;

    // offsetHeight statt getBoundingClientRect: ignoriert transform: scale(0.8)
    // (#embed-sidebar wird unter 800px skaliert — Rect-Werte wären verfälscht)
    const header = dropdown.querySelector('.dropdown-header');
    const headerHeight = header ? header.offsetHeight : 0;
    const itemHeight = items[0].offsetHeight;
    if (!itemHeight) return;

    dropdown.style.scrollPaddingTop = headerHeight + 'px';

    if (this.friendsRows > 0) {
      const rows = Math.min(this.friendsRows, items.length);
      const h = (headerHeight + rows * itemHeight) + 'px';
      dropdown.style.height = h;
      dropdown.style.minHeight = h;
      dropdown.style.maxHeight = h;
      dropdown.style.flexShrink = '0';
      const targetRow = document.querySelector('.embed-target-row');
      if (targetRow) targetRow.style.flexShrink = '1';
    } else {
      const availableHeight = dropdown.offsetHeight;
      const visibleItems = Math.floor((availableHeight - headerHeight) / itemHeight);
      if (visibleItems > 0 && visibleItems < items.length) {
        dropdown.style.maxHeight = (headerHeight + visibleItems * itemHeight) + 'px';
      }
    }
  }

  /**
   * Maus/Tastatur-Mutex (wie in der Hauptkarte, listing-core.js): in der Liste ist immer nur EIN Eintrag markiert, das zuletzt benutzte Gerät
   * gewinnt. Tastatur: Einträge bekommen pointer-events: none (kein CSS-:hover, keine mouseover-Ereignisse unter der ruhenden Maus) und die
   * Markierung liegt auf dem gewählten Space. Maus: pointer-events zurück; der überfahrene Eintrag trägt die Markierung, beim Verlassen kehrt sie
   * zum gewählten Space zurück.
   */
  setupInputMutex() {
    this.lastInputMethod = 'mouse';
    const side = document.getElementById('embed-sidebar');
    if (!side) return;
    let last = null;
    side.addEventListener('mousemove', (e) => {
      if (last && last.x === e.clientX && last.y === e.clientY) return;   // synthetische Bewegung (Scrollen) ignorieren
      last = { x: e.clientX, y: e.clientY };
      if (this.lastInputMethod !== 'mouse') this.setInputMethod('mouse');
      const item = e.target.closest?.('.space-item');
      if (item) this.markHovered(item); else this.syncActiveItem();
    });
    side.addEventListener('mouseover', (e) => {
      if (this.lastInputMethod !== 'mouse') return;
      const item = e.target.closest?.('.space-item');
      if (item) this.markHovered(item); else this.syncActiveItem();
    });
    side.addEventListener('mouseleave', () => { if (this.lastInputMethod === 'mouse') this.syncActiveItem(); });
  }

  setInputMethod(method) {
    this.lastInputMethod = method;
    document.querySelectorAll('#embed-sidebar .space-item').forEach(i => { i.style.pointerEvents = method === 'keyboard' ? 'none' : ''; });
    if (method === 'keyboard') this.syncActiveItem();
  }

  /** Markierung auf genau den überfahrenen Eintrag */
  markHovered(item) {
    document.querySelectorAll('#embed-sidebar .space-item').forEach(i => i.classList.toggle('active', i === item));
  }

  /** Markierung zurück auf den gewählten Space (activeSpaceId) */
  syncActiveItem() {
    document.querySelectorAll('#embed-sidebar .space-item').forEach(i => i.classList.toggle('active', String(i.dataset.spaceId) === String(this.activeSpaceId)));
  }

  setupKeyboardNavigation() {
    this.activeSpaceId = this.targetId;
    this.setupInputMutex();

    document.addEventListener('keydown', (e) => {
      if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return;
      e.preventDefault();
      this.setInputMethod('keyboard');   // Tastatur übernimmt: Maus-Hover aus, Markierung folgt dem gewählten Space

      const idx = this.allIds.indexOf(this.activeSpaceId);
      let next;

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        next = (idx + 1) % this.allIds.length;
      } else {
        next = (idx - 1 + this.allIds.length) % this.allIds.length;
      }

      this.activeSpaceId = this.allIds[next];
      this.selectSpace(this.activeSpaceId);
    });
  }

  handlePopupOpen(marker, space) {
    document.querySelectorAll('.space-item.active').forEach(item => item.classList.remove('active'));
    document.querySelector(`.space-item[data-space-id="${space.ID}"]`)?.classList.add('active');
    this.highlightMinimapMarker(space.ID);

    // Wire up the navigation link (popup uses href="#"; we open OSM on click)
    const navLink = marker.getPopup()?.getElement()?.querySelector('.navigation-icon');
    if (navLink && space.loc?.lat != null && space.loc?.long != null) {
      navLink.setAttribute('data-service', 'osm');
      navLink.addEventListener('click', (e) => {
        e.preventDefault();
        window.open(`https://www.openstreetmap.org/directions?to=${space.loc.lat},${space.loc.long}`, '_blank');
      }, { once: true });
    }
  }

  showError(message) {
    const load = document.getElementById('loading'); if (load) load.style.display = 'none';
    const errorDiv = document.createElement('div'); errorDiv.className = 'error';
    errorDiv.innerHTML = `<div class="error-title">⚠️ ${text('errorTitle')}</div><div class="error-message">${message}</div>`;
    document.body.appendChild(errorDiv);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new EmbedMapExtended().init();
});