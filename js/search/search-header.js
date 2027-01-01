// @ts-check
// search-header.js - Such-Kopf: Eingabe, Tastatur und Ablauf „Eingabe → Filter → Liste/Zähler/Zoom“, Klick auf einen Eintrag.
// Die Teile: category-filters.js (Filter-Logik), category-bar.js (Filter-Leiste), result-list.js (Trefferliste),
// search-counter.js (Trefferzahl, Chips in der Karte), search-pills.js (Werkzeug-Pillen), place-picker.js (Orte zur Eingabe)

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */

import { appContext, tr } from '../shared/app-context.js';
import { isAdminCommand, openAdminTab, isRegionCommand, toggleRegions, matchCommands } from './commands.js';
import { CategoryBar } from './category-bar.js';
import { CategoryFilters } from './category-filters.js';
import { isMobileUI, isPhone, isTouch, DOUBLE_TAP_MS } from '../shared/layout-mode.js';
import { rollInStep } from '../map/connection-line.js';
import { ResultList } from './result-list.js';
import { SearchCounter } from './search-counter.js';
import { keepCursorInSearch } from './search-cursor.js';
import { offerSuggestions } from './search-suggestions.js';
import { SearchPillsManager } from './search-pills.js';
import { ensureCss } from '../overlay/overlay-loader.js';
import { markerStateManager } from '../map/marker-state.js';
import { isZoomCommand } from '../map/zoom-manager.js';

/** Wächst die sichtbare Höhe um mehr, ist die Tastatur zugegangen (Browser-Leisten sind kleiner) */
const KEYBOARD_MIN_PX = 150;

const ITEM_ZOOM = 13;               // Zoomstufe nach dem Klick auf einen Eintrag (Desktop)
const NO_AUTO_ZOOM_MS = 1000;       // so lange nach dem Klick auf einen Eintrag bleibt die Karte dort

export class SearchHeader {
  /**
   * @param {{ map?: any, json?: MakerSpace[], zfill?: (plz: string | number, country: string) => string }} [options]
   */
  constructor({ map, json, zfill } = {}) {
    this.map = map;
    this.json = json ?? [];
    this.zfill = zfill || (plz => String(plz));
    this.searchBar = /** @type {HTMLInputElement} */ (document.getElementById('search-bar'));
    this.suggestionsDropdown = /** @type {HTMLElement} */ (document.getElementById('suggestions-dropdown'));

    /** @type {any} */ this.listingCore = null;
    /** @type {any} */ this.searchFilter = null;
    /** @type {any} */ this.zoomManager = null;
    /** @type {SearchPillsManager | null} */ this.pillsManager = null;
    /** Ortspfeil, geladen, sobald 2 Zeichen im Feld stehen @type {Promise<void> | null} */ this._placePicker = null;
    this.filters = new CategoryFilters(() => this.searchFilter, () => this.afterFilterChange());

    /** true = Klick auf einen Eintrag/Pin läuft: kein Auto-Zoom (auch von routing.js, marker-manager.js, nearby-header.js gesetzt) */
    this._manualSpaceClick = false;
    this._skipAutoZoom = false;
    /** Gewählte Filter des letzten Laufs; null vor dem ersten @type {string[] | null} */
    this._chosenFilters = null;
    /** Ein Filter wurde gesetzt oder weggenommen: der nächste Zoom wartet nicht auf die Eingabepause */
    this._zoomNow = false;
    /** true = die Liste gehört gerade „In der Nähe“ (Handy; nearby-header.js) */
    this._nearbyMode = false;
    /** @type {{ id: number, time: number }} */
    this._lastItemClick = { id: -1, time: 0 };
  }

  /**
   * Verbindet den Such-Kopf mit den anderen Modulen und startet die Listener.
   * @param {import('./listing-core.js').ListingCore} listingCore
   * @param {import('./search-filter.js').SearchFilter} searchFilter
   * @param {import('../map/zoom-manager.js').ZoomManager|null} [zoomManager]
   */
  init(listingCore, searchFilter, zoomManager = null) {
    this.listingCore = listingCore;
    this.searchFilter = searchFilter;
    this.zoomManager = zoomManager || appContext.zoomManager;

    const focusSearch = () => this.focusSearchBarIfDesktop();
    const countInCountry = (/** @type {string} */ country) =>
      searchFilter.styleStats?.get(country) ?? this.json.filter(l => l.loc?.country === country).length;
    this.list = new ResultList(this.suggestionsDropdown, {
      listingCore, focusSearch, zfill: this.zfill, onItemClick: location => this.handleItemClick(location),
      getTerms: () => this.searchTerms(), clearAll: () => this.clearAllFilters(),
      hasFilters: () => searchFilter.hasActiveFilters() || !!appContext.routingManager?._activeCountryFilter,
    });
    this.categoryBar = new CategoryBar({
      filters: this.filters, before: this.suggestionsDropdown, countInCountry, focusSearch, onClearAll: () => this.clearAllFilters(),
    });
    this.counter = new SearchCounter({
      getTerms: () => this.searchTerms(),
      isClearable: () => this.searchTerms().length > 0 || !!appContext.routingManager?.isListLink,
      onClear: () => this.clearSearchTerms(),
      isZoomShown: () => this.zoomManager.zoomIndicatorActive,
      hideZoom: () => this.zoomManager.deactivateZoomIndicator(),
    });

    this.focusSearchBarIfDesktop();
    keepCursorInSearch(focusSearch);
    this._bindSearchBar();
    this._bindDropdown();
    this.pillsManager = new SearchPillsManager(this.searchBar);
    this._bindZoomChip();
    searchFilter.onResultsChange((filtered, forZoom, idMatch) => this.handleFilterResults(filtered, forZoom, idMatch));
    this._bindGlobalEvents();
    this.counter.update(this.json.length);

    // Vor Init getippten Text übernehmen (index.html fokussiert die Leiste auf Desktop sofort): Filter + Liste wie bei normaler Eingabe
    if (this.searchBar.value.trim()) {
      if (document.activeElement === this.searchBar) this.handleSearchFocus();
      this.handleSearchInput();
    }
  }

  // Bedingung wird in index.html (Inline-Script nach #search-bar) für den frühen Fokus gespiegelt.
  focusSearchBarIfDesktop() {
    if (!isMobileUI() && !new URLSearchParams(location.search).has('nofocus')) this.searchBar.focus();
  }

  // ── Listener ────────────────────────────────────────────────────────────

  _bindSearchBar() {
    document.addEventListener('keydown', (e) => this.handleGlobalKeydown(e));
    this.searchBar.addEventListener('input', () => this._onInput());
    this.searchBar.addEventListener('focus', () => { this._valueBeforeCommand = this.searchBar.value; this.handleSearchFocus(); });
    this.searchBar.addEventListener('blur', () => this.handleSearchBlur());
    this._watchKeyboard();
    offerSuggestions(this.searchBar, () => this.json);
    // Filter-Button: Blur soll die Leiste nicht einklappen
    document.getElementById('filter-toggle-btn')?.addEventListener('pointerdown', () => { this._filterBtnDown = true; });
  }

  /** Eingabe im Suchfeld: erst Befehle (/admin, /regio, /zoom), sonst suchen */
  _onInput() {
    // „/admin“: Admin-Review sofort in neuem Tab (wie „/demo“, ohne Enter). Geblockt → Text bleibt, Enter öffnet (handleGlobalKeydown)
    if (isAdminCommand(this.searchBar.value) && openAdminTab()) { this.clearSearch(); return; }
    if (isRegionCommand(this.searchBar.value)) { this.clearSearch(); toggleRegions(); return; }
    // „/zoom“: Zoom-Anzeige ein/aus (Zahl am Mauszeiger/Berührpunkt, Chip „zoom“ in Suchleiste bzw. Karte, bis er entfernt wird).
    // Beim Tippen („/“, „/z“, …) und beim Absenden bleibt die Suche unberührt: kein Filter, kein Auto-Zoom (die Karte bleibt, wo sie ist).
    const value = this.searchBar.value;
    if (isZoomCommand(value)) {
      this.searchBar.value = this._valueBeforeCommand ?? '';
      this.zoomManager.toggleZoomIndicator();
      // Phone: das Filter-Pane deckt sonst die ganze Karte ab (Pins und Anzeige lägen dahinter)
      if (isPhone()) appContext.mobileFilterUI?.close?.();
      return;
    }
    if (matchCommands(value).length) { this.offerPlaces(); return; }   // angefangener Befehl: Auswahl am Feld, keine Suche, die Karte bleibt
    this._valueBeforeCommand = value;
    this.handleSearchInput();
    this.offerPlaces();
  }

  _bindDropdown() {
    const { suggestionsDropdown: dropdown } = this;
    dropdown.classList.add('listing-container');   // einheitliche Navigation (listing-core.js)
    this.listingCore.setupMouseTracking(dropdown);
    dropdown.addEventListener('scroll', () => this.listingCore.updateConnection());
    dropdown.addEventListener('wheel', (e) => { e.stopPropagation(); rollInStep(dropdown, e); }, { passive: false });   // Schweif bleibt am Eintrag
    dropdown.addEventListener('mousedown', (e) => e.preventDefault());   // Suchfeld behält den Fokus
  }

  /** Chip „zoom“: Pseudo-Suchbegriff, solange die Zoom-Anzeige an ist (Suchleiste: Pill; Phone zusätzlich in der Karte).
   *  Die Zahl selbst steht am Mauszeiger bzw. am letzten Berührpunkt (ZoomManager), nicht im Chip: die Suchzeile ist nicht immer sichtbar. */
  _bindZoomChip() {
    const sync = () => {
      if (this.zoomManager.zoomIndicatorActive) this.pillsManager?.setToolPill('tool-zoom', 'zoom', () => this.zoomManager.deactivateZoomIndicator());
      else this.pillsManager?.removeToolPill('tool-zoom');
      this.counter?.renderTerms();
    };
    document.addEventListener('zoomIndicatorChange', sync);
    sync();
  }

  _bindGlobalEvents() {
    document.addEventListener('languageChanged', () => {
      this.categoryBar?.render();
      if (this.list?.isVisible) this.triggerFilterUpdate();
    });
    window.addEventListener('resize', () => { if (this.list?.isVisible) this.list.fitHeight(); });
    window.addEventListener('bookmarksChanged', () => {
      this.categoryBar?.render();
      if (this.filters.active('bookmarks').length) this.triggerFilterUpdate();
    });
    appContext.spaceAPI?.onStatusUpdate(() => {
      this._skipAutoZoom = !!appContext.routingManager?._isOnLocationRoute || !!this.searchFilter.circle;   // ein Space oder Kreis wird gezeigt: neue Farben dürfen die Karte nicht wegfahren
      this.triggerFilterUpdate();
      this._skipAutoZoom = false;
    });
  }

  /** Ortspfeil zum Text im Feld, getippt oder von einem Stadt-Link */
  offerPlaces() {
    const value = this.searchBar.value.trim();
    if (value.length < 2 && !matchCommands(value).length) return;
    this._placePicker ??= import('./place-picker.js').then(m => m.attach(this.searchBar, ensureCss, {
      title: () => tr('commands.title'), describe: name => tr(`commands.${name.slice(1)}`), match: matchCommands, run: name => this._enterCommand(name),
    }));
  }

  /** Pille mit dem Suchbegriff (Handy, mobile-filter.js): Ortspfeil wie im Feld @param {HTMLElement} chip @param {string} term */
  offerPlaceOnPill(chip, term) {
    import('./place-picker.js').then(m => m.pillArrow(chip, term, ensureCss, () => this.clearSearchTerms()));
  }

  /** Ort, Land oder Link haben sich geändert: neu filtern, Adresse und Filterzeile nachführen */
  placeChanged() {
    this.offerPlaces();
    this.triggerFilterUpdate();
    appContext.routingManager?.updateAddress();
    this.categoryBar?.render();
  }

  // ── Eingabe ─────────────────────────────────────────────────────────────

  /** @param {KeyboardEvent} e */
  handleGlobalKeydown(e) {
    if (e.defaultPrevented) return;   // die Vorschlagsliste hat die Taste schon verbraucht (war: Enter wählte den Ort UND öffnete den einzigen Treffer)
    if (e.code === 'Escape') {
      e.preventDefault();
      if (this.searchBar.value) this.clearSearch();
      else if (!document.querySelector('.leaflet-popup') && this.searchFilter.circle) { if (!appContext.mapUtils?.stepBack?.()) this.leaveCircle(); }
      else {   // Popup am Pin, auch das per ↑/↓ geöffnete (Leaflet schließt nur, wenn die Karte selbst den Fokus hat)
        appContext.mapUtils?.clearStickyPopup();
        const item = this.listingCore.currentHoverItem, location = item && this.listingCore.getLocationFromItem(item);
        if (location) this.listingCore.removeHoverEffects(location);   // Linie und großer Pin weg, der Platz in der Liste bleibt
        appContext.map?.closePopup();
      }
      return;
    }
    if (document.activeElement !== this.searchBar) return;
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      e.preventDefault();
      this.listingCore.navigateDropdown(e.code === 'ArrowDown' ? 'down' : 'up', this.suggestionsDropdown);
    } else if (e.code === 'Enter') {
      e.preventDefault();
      // Rückfall, falls der Pop-up-Schutz den Tab beim Tippen geblockt hat: Enter (Tastendruck) öffnet ihn
      if (isAdminCommand(this.searchBar.value)) { openAdminTab(); this.clearSearch(); return; }
      if (matchCommands(this.searchBar.value).length) return;   // Befehle wählt die Auswahl am Feld (place-picker.js)
      this.handleEnterKey();
      if (isMobileUI()) this.searchBar.blur();   // Handy/Tablet: Enter schließt die Tastatur, die Suche steht
    }
  }

  /** Enter: markierter Eintrag, sonst der einzige */
  handleEnterKey() {
    const items = this.list?.items ?? [];
    const item = items[this.listingCore.keyboardIndex] ?? (items.length === 1 ? items[0] : null);
    const location = item && this.listingCore.getLocationFromItem(item);
    if (location) this.handleItemClick(location);
  }

  handleSearchInput() {
    this._leaveLocationRoute();
    this.searchFilter.circle = null;   // eine neue Suche gilt überall, nicht nur im gewählten Kreis
    this.zoomManager?.resetUserMoved();
    this.triggerFilterUpdate();
  }

  /** Handy/Tablet: Geschlossene Tastatur = inaktives Feld. Nicht jede Tastatur nimmt beim Schließen den Cursor mit (Android „zurück“) */
  _watchKeyboard() {
    const view = window.visualViewport;
    if (!view) return;
    let height = view.height;
    view.addEventListener('resize', () => {
      if (view.height - height > KEYBOARD_MIN_PX && isMobileUI() && document.activeElement === this.searchBar) this.searchBar.blur();
      height = view.height;
    });
  }

  /** Handy/Tablet: Tipp ins Suchfeld zeigt die Liste. Am Desktop ist sie immer da, der Cursor im Feld ändert nichts. */
  handleSearchFocus() {
    if (!isMobileUI()) return;
    this.zoomManager?.resetUserMoved();
    // Filter-Pane bleibt offen: Suche und Filter lassen sich kombinieren
    if (isPhone()) this.searchBar.closest('.search-container')?.classList.add('bar-focused');

    this.listingCore.clearAllHoverEffects();
    this.suggestionsDropdown.classList.add('is-active');
    this.searchBar.classList.add('has-suggestions');
    this.refresh();
  }

  handleSearchBlur() {
    if (!isPhone()) return;
    if (this._filterBtnDown) { this._filterBtnDown = false; return; }   // Filter-Button getippt → Leiste bleibt offen
    this.searchBar.closest('.search-container')?.classList.remove('bar-focused');
  }

  /** Aktive Suchbegriffe (Filter zählen nicht dazu) */
  searchTerms() {
    return [this.searchBar.value.trim()].filter(Boolean);
  }

  /** Löscht den Suchtext, lässt die Filter stehen */
  clearSearchTerms() {
    this.searchBar.value = '';
    this._leaveLocationRoute();
    this.focusSearchBarIfDesktop();
    this.triggerFilterUpdate();
  }

  /** Suche und Ansicht (Ort, Land) zurücksetzen @param {boolean} [shouldFocus] @param {boolean} [silent] ohne neue Filterung */
  clearSearch(shouldFocus = true, silent = false) {
    this.searchBar.value = '';
    if (shouldFocus && !silent) this.focusSearchBarIfDesktop();
    appContext.routingManager?.resetRouteState();   // Land, Orts-Link
    if (!silent) this.triggerFilterUpdate();
  }

  /** @param {boolean} [silent] ohne neue Filterung */
  clearAllFilters(silent = false) {
    this.searchBar.value = '';
    this.searchFilter?.clearAllStyleFilters();
    appContext.routingManager?.resetRouteState();
    if (silent) return;
    this.triggerFilterUpdate();
    this.afterFilterChange();
  }

  afterFilterChange() {
    this.list?.scrollToTop();
    this.focusSearchBarIfDesktop();
  }

  /** Kreis angeklickt: Liste auf seine Spaces einschränken; hinfahren macht map-clusters.js @param {number[]} ids @param {{ html: string, name: string }} [mark] Zeichen einer Region (region-layer.js) */
  showCircle(ids, mark = undefined) {
    this.zoomManager?.cancelAutoZoom();
    this.searchFilter.circle = Object.assign(new Set(ids), { mark });
    this._filterWithoutZoom();
  }

  /** Kreis aufheben: Liste und Ausschnitt zeigen wieder, was darüber gilt — der laufende Umkreis, sonst alles, was zum Filter passt */
  leaveCircle() {
    this.restoreCircle(null);
    this.zoomManager?.resetUserMoved();
    if (appContext.nearbyHeader?.isActive()) appContext.nearbyHeader.reactivate();
    else this.reZoom();   // sofort, nicht erst nach der Eingabepause
  }

  /** Liste auf einen früheren Kreis (oder keinen) stellen, ohne zu zoomen @param {Set<number> | null} circle */
  restoreCircle(circle) {
    this.searchFilter.circle = circle;
    this._filterWithoutZoom();
  }

  _filterWithoutZoom() {
    this.refresh();
    this.afterFilterChange();
  }

  /** Liste und Pins nach dem aktuellen Stand neu aufbauen; die Karte bleibt stehen */
  refresh() {
    this._skipAutoZoom = true;
    this.triggerFilterUpdate();
    this._skipAutoZoom = false;
  }

  /** Die Eingabe bestimmt ab jetzt die Treffer, nicht mehr der geöffnete Orts-Link (sonst bliebe dessen Vorfilter bei leerer Suche aktiv) */
  _leaveLocationRoute() {
    if (appContext.routingManager) appContext.routingManager._isOnLocationRoute = false;
  }

  // ── Filter → Anzeige ────────────────────────────────────────────────────

  triggerFilterUpdate() {
    const query = matchCommands(this.searchBar.value).length ? '' : this.searchBar.value.trim();
    // Orts-Link offen und nichts eingegeben: Vorfilter des Links behalten (sonst überschreiben ihn Status-Updates).
    // Mit Länderfilter immer über filterByText, damit die Vorauswahl das Land enthält.
    const routing = appContext.routingManager;
    if (routing?._isOnLocationRoute && !routing._activeCountryFilter && !query) {
      this.searchFilter.applyFilters();
      return;
    }
    this.searchFilter.applyPreFilters(this.searchFilter.filterByText(query, this.zfill));
  }

  /** @param {MakerSpace[]} locations @param {MakerSpace[]} locationsForZoom @param {MakerSpace | null} idMatch */
  handleFilterResults(locations, locationsForZoom, idMatch) {
    if (this._isFilterChanged()) this._zoomNow = true;   // vor dem Nearby-Ausstieg: der Stand muss stimmen
    if (this._nearbyMode) return;   // Handy: Liste zeigt „In der Nähe“ — nicht überschreiben, nicht zoomen (Status-Updates laufen dazwischen)
    this.counter?.update(locations.length);
    const shouldZoom = !this._manualSpaceClick && !this._skipAutoZoom;   // steht beim Aufruf fest, nicht erst beim Aufbau
    if (!shouldZoom) this._zoomNow = false;
    this._renderWhenPinsAreDrawn(() => {
      this._renderResults(locations, idMatch);
      // NACH der Liste: Der ZoomManager rechnet deren Fläche aus dem nutzbaren Kartenbereich heraus
      if (!shouldZoom) return;
      // Die Eingabepause gilt nur beim Tippen; ein Klick auf einen Filter fährt sofort (gezeichnet wird vorher, ZoomManager._whenPainted)
      if (this._zoomNow) { this._zoomNow = false; this.reZoom(); } else this.triggerAutoZoom(locationsForZoom);
    });
  }

  /** Wurde seit dem letzten Lauf ein Filter gesetzt oder weggenommen (Kategorie, Land, Kreis)? Der Suchtext zählt nicht. */
  _isFilterChanged() {
    const country = appContext.routingManager?._activeCountryFilter;
    const now = [
      ...this.searchFilter.selectedStyles,
      ...(this.searchFilter.circle ? ['circle'] : []),
      ...(country ? [`country:${country}`] : []),
    ];
    const before = this._chosenFilters;
    this._chosenFilters = now;
    return !!before && (now.length !== before.length || now.some(key => !before.includes(key)));   // der erste Aufbau ist kein Klick
  }

  /** @param {MakerSpace[]} locations @param {MakerSpace | null} idMatch */
  _renderResults(locations, idMatch) {
    const { list } = this;
    if (!list) return;
    const hadItems = list.items.length > 0;
    this.categoryBar?.render();
    list.render(locations, idMatch);
    appContext.mobileFilterUI?.updateChipBar?.();   // auch bei Änderungen durch einen Link
    if (hadItems && isPhone()) this.suggestionsDropdown.scrollTop = 0;   // erzwingt ein Layout → beim ersten Aufbau unnötig
    this._showList(locations.length > 0 || this.searchTerms().length > 0
      || !!appContext.routingManager?._activeCountryFilter || !!this.searchFilter?.hasActiveFilters());
  }

  /** Befehl aus der Auswahl: wie getippt, damit jeder Auslöser (auch demo-mode.js) ihn sieht @param {string} name */
  _enterCommand(name) {
    this.searchBar.value = name;
    this.searchBar.focus();
    this.searchBar.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /** @param {boolean} visible */
  _showList(visible) {
    this.searchBar.classList.toggle('has-suggestions', visible);
    this.list?.setVisible(visible);
  }

  /** Sperre: Die Liste ist auf allen Geräten das primäre Listing-UI und wird NIEMALS geschlossen (CLAUDE.md). Nicht entfernen, nicht umgehen. */
  closeDropdown() {
    return;
  }

  /** Liste und Zähler zeigen genau diese Spaces (Orts-Link, Klick auf einen Eintrag) @param {MakerSpace[]} locations */
  showOnly(locations) {
    this.list?.render(locations);
    this.counter?.update(locations.length);
    this._showList(true);
  }

  /**
   * Beim START kommt die Liste (Einträge bauen, Layout, Pager: auf dem langsamen Phone ≈ 0,4 s) erst nach dem Paint der Pins (rAF → Timeout 0) —
   * im selben Task hielte sie deren erste Darstellung zurück. Weitere Aufrufe bis dahin ersetzen nur die wartende Funktion; danach läuft alles sofort.
   * @param {() => void} render
   */
  _renderWhenPinsAreDrawn(render) {
    if (this._isListReady) { render(); return; }
    const isScheduled = !!this._pendingRender;
    this._pendingRender = render;
    if (isScheduled) return;
    requestAnimationFrame(() => setTimeout(() => {
      this._isListReady = true;
      this._pendingRender?.();
      this._pendingRender = undefined;
    }, 0));
  }

  /** @param {MakerSpace[]} locations */
  triggerAutoZoom(locations) {
    if (this._manualSpaceClick || this._skipAutoZoom) return;
    this.zoomManager?.triggerAutoZoom(locations, this._findMarker);
  }

  /** Sofort auf die aktuellen Filter-Ergebnisse zoomen (kein Debounce, keine Guards). */
  reZoom() {
    const locations = this.searchFilter?.lastLocationsForZoom ?? [];
    if (locations.length) this.zoomManager?.setupAutoZoom(locations, this._findMarker);
  }

  _findMarker = (/** @type {MakerSpace} */ location) => this.listingCore.findMarkerByLocation(location);

  // ── Klick auf einen Eintrag ─────────────────────────────────────────────

  /** Popup öffnen; Desktop: hinfliegen, Liste auf den Eintrag einschränken, Adresse setzen; Touch: nur markieren @param {MakerSpace} location */
  handleItemClick(location) {
    this.searchFilter.currentIdMatch = null;
    this.zoomManager?.cancelAutoZoom();
    this._manualSpaceClick = true;
    setTimeout(() => { this._manualSpaceClick = false; }, NO_AUTO_ZOOM_MS);

    const isCompact = isPhone() || isTouch();   // auch das schmale Desktop-Fenster
    const marker = this._findMarker(location);
    if (marker) {
      marker.activeId = location.ID;   // ein Pin für mehrere Einträge: markiert bleibt der angeklickte
      if (isCompact) this._bringMarkerIntoView(marker, () => this._openPopup(marker));
      else this._openPopup(marker);
    }
    if (isCompact) this._markTapped(location);
    else this._focusOnLocation(location, marker);
  }

  /** @param {any} marker */
  _openPopup(marker) {
    marker._openedByHover = false;
    markerStateManager.setState(marker.locationId, { isHovering: false, isDropdownHovering: false });

    const wasOpen = marker.isPopupOpen();
    marker._openedByItemClick = true;   // Signal an popupopen: Navigation erledigt dieser Klick
    marker.openPopup();
    if (wasOpen) appContext.mapUtils?.setStickyPopup?.(marker);   // sonst übernimmt das der popupopen-Handler
  }

  /** Touch: Pin ins Bild und aus dem Cluster holen, dann `then` (Popup öffnen) @param {any} marker @param {() => void} then */
  _bringMarkerIntoView(marker, then) {
    const { clusterGroup, map, mapUtils } = appContext;
    const show = () => { mapUtils?.revealPin?.(marker); then(); };
    // Pin außerhalb des Ausschnitts ist nicht gezeichnet (kein Elternteil) → sein Popup ginge nie auf: erst hinfahren (gleicher Zoom)
    if (!clusterGroup?.hasLayer(marker) || clusterGroup.getVisibleParent(marker)) return show();
    map.once('moveend', show);
    map.flyTo(marker.getLatLng(), map.getZoom(), { duration: 0.8 });
  }

  /** Touch: Eintrag hervorheben, Tastatur zu; Doppeltippen übernimmt den Namen in die Suche. Karte und Liste bleiben. @param {MakerSpace} location */
  _markTapped(location) {
    const { id, time } = this._lastItemClick, now = Date.now();
    this._lastItemClick = { id: location.ID, time: now };
    this.list?.items.forEach(item => item.classList.toggle('active', item.dataset.locationId === String(location.ID)));
    this.searchBar.blur();
    if (id === location.ID && now - time < DOUBLE_TAP_MS) this.searchBar.value = location.name;
  }

  /** Der Space wird zur Suche: Name im Feld, Liste und Pins nur er @param {MakerSpace} location */
  showFound(location) {
    this.searchBar.value = location.name;
    this.searchFilter.applyPreFilters([location]);
    this.showOnly([location]);
  }

  /** Desktop @param {MakerSpace} location @param {any} marker */
  _focusOnLocation(location, marker) {
    if (marker) {
      appContext.routingManager?.navigateToLocations([location.ID]);
      this.zoomManager?.map?.flyTo(marker.getLatLng(), ITEM_ZOOM, { duration: 1.0 });
    }
    this.showFound(location);
    // Der Pin steckte in einem Kreis: Jetzt steht er allein. Lag er außerhalb des Ausschnitts, zeichnet ihn Leaflet erst nach der Fahrt
    const open = () => { if (marker && !marker.isPopupOpen() && this.searchBar.value === location.name) this._openPopup(marker); };
    open();
    if (marker && !marker.isPopupOpen()) this.map?.once('moveend', open);
    const item = this.list?.items[0];
    if (!item) return;
    item.classList.add('active');
    this.listingCore.currentHoverItem = item;
    requestAnimationFrame(() => this.listingCore.updateConnection());   // Linie zum Pin; während der Fahrt geht sie mit
  }
}
