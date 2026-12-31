// routing.js (ES MODULE)
import { appContext } from './app-context.js';
import AppConfig from './config.js';
import { showToast } from './toast.js';
import { zfill } from '../map/marker-manager.js';
import { isTouch } from './layout-mode.js';
import { citySlug, countryFromLanguages, houseNumber, slug } from './place.js';
import { FILTER_LINKS, filtersFromLink } from '../search/filter-config.js';

function blinkFilterChips() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const chip of document.querySelectorAll('#mobile-active-filters .mf-chip[data-key]')) {   // aufleuchten: kurz zur Hälfte Weiß
    const rest = getComputedStyle(chip).backgroundColor;
    chip.animate({ backgroundColor: [rest, `color-mix(in srgb, white 50%, ${rest})`, rest] }, { duration: 750, iterations: 2, easing: 'ease-in-out' });
  }
}

export class RoutingManager {
  constructor(styleFilterManager, searchManager, json) {
    appContext.routingManager = this;
    this.styleFilterManager = styleFilterManager ?? appContext.searchFilter;
    this.searchManager = searchManager ?? appContext.searchHeader;
    this.json = json?.length ? json : appContext.locations;

    this._homeMeta = { title: document.title || 'makerspac.es', description: document.querySelector('meta[name="description"]')?.getAttribute('content') || '' };

    this._countries = null;
    /** @type {string | null} Stadt des geöffneten Links */
    this._linkCity = null;

    /** Adresse gerade nicht nachführen (mehrere Änderungen gehören zusammen, oder die Start-Adresse ist noch nicht gelesen) */
    this._addressLocked = true;
    /** Zuletzt selbst geschriebene Adresse: ihr hashchange ist kein neuer Link */
    this._ownHash = null;
    this._isOnLocationRoute = false;
    this._activeCountryFilter = null;

    // WICHTIG: Erst am Ende des Constructors aufrufen
    this.initRoutingListeners();
  }

  _ensureDataLoaded() {
    if (this._countries !== null) return;
    if (!this.json || this.json.length === 0) return;

    this._countries = this._findAllCountries();
  }

  // ========================================
  // NEU: AUTO-DETECTION & TOAST
  // ========================================

  autoDetectAndApplyCountry() {
    this._ensureDataLoaded();
    if (!this._countries) return;

    const detectedCountry = countryFromLanguages(navigator.languages || [navigator.language], this._countries);

    if (detectedCountry) {
      this._showPlace({ country: detectedCountry });
      this._announceFilters();   // ein erkanntes Land ist ein aktiver Filter: derselbe Hinweis wie bei einem Link
    } else {
      this._showPlace();
    }
  }

  // ========================================
  // ROUTING LOGIK
  // ========================================

  initRoutingListeners() {
    window.addEventListener('hashchange', () => this.handleRoute());

    // Warten bis appContext.ready('app') — stellt sicher dass searchHeader/searchFilter bereit sind
    appContext.waitFor('app').then(() => {
      // Sync mit aktuellsten Referenzen (könnten sich nach Konstruktor-Aufruf geändert haben)
      if (!this.styleFilterManager) this.styleFilterManager = appContext.searchFilter;
      if (!this.searchManager) this.searchManager = appContext.searchHeader;
      if (!this.json?.length) this.json = appContext.locations;
      this._ownHash = null;
      const linked = /^#\/./.test(window.location.hash);
      this.handleRoute();
      if (linked) this._announceFilters();   // ohne Link meldet sich die Länder-Erkennung selbst
    });
  }

  /**
   * Adresse → Anzeige. `#/` = alle Länder (bewusst), ganz ohne Adresse = Land automatisch erkennen.
   * Danach steht in der Adresse, was man sieht (ohne neuen Verlaufseintrag: „Zurück“ führt sonst im Kreis).
   */
  handleRoute() {
    const hash = window.location.hash;
    if (hash === this._ownHash) return;
    if (hash.startsWith('#s=')) { window.location.reload(); return; }   // Umzugslink auf der offenen Seite: datasync.js liest ihn beim Laden
    this._ensureDataLoaded();
    this._addressLocked = true;
    const spaceId = this._showRoute(hash, this._ownHash === null);
    this._addressLocked = false;
    if (spaceId) this.navigateToLocations([spaceId], true);
    else if (hash.startsWith('#/bookmarks/')) this._ownHash = hash;   // bleibt stehen, bis gesucht oder gefiltert wird
    else this.updateAddress(true);
  }

  /** Beim Start kurz nennen, was gefiltert ist („aktive Filter“ als Kopf, darunter je Filterart ein Listenpunkt: „in Deutschland“ / „offen“ / „Laser • Holz“) — sonst wirkt eine kurze Liste wie die ganze Karte. */
  _announceFilters() {
    if (this._isOnLocationRoute) return;   // einzelner Space oder alte Favoriten-Liste
    const label = (category, value) => this.searchManager?.filters?.label(category, value) || value;
    const selected = this.styleFilterManager?.selectedStyles;
    // Ort mit Verhältniswort: je Land ganz ausgeschrieben („in der Schweiz“, „aux Pays-Bas“), für Städte eine Vorlage
    const translated = (/** @type {string} */ path) => appContext.i18n?.get?.(path);
    const country = this._activeCountryFilter, city = this._linkCity;
    const place = country ? translated(`countriesIn.${country}`) || label('country', country) : city && (translated('filter.inPlace')?.replace('{place}', city) || city);
    const lines = new Map([['place', place ? [place] : []]]);
    for (const { value, category } of FILTER_LINKS.values()) {
      if (selected?.has(value)) lines.set(category, [...(lines.get(category) || []), label(category, value)]);
    }
    const text = [...lines.values()].map(l => l.join(' • ')).filter(Boolean);
    if (!text.length) return;
    // Handy und Tablet: die Filter stehen als Chips da; sie leuchten zweimal statt einer Meldung
    if (isTouch()) { setTimeout(blinkFilterChips, 600); return; }
    showToast(`<strong class="toast-head">${appContext.i18n?.t('filter.active') || ''}</strong><ul class="toast-list">${text.map(line => `<li>${line}</li>`).join('')}</ul>`);
  }

  /** @param {string} hash @param {boolean} isStart Adresse beim Laden der Seite @returns {number|undefined} ID, wenn der Link genau einen Space zeigt */
  _showRoute(hash, isStart) {
    if (hash === '' || hash === '#') { this.autoDetectAndApplyCountry(); return; }
    const [path, query = ''] = hash.replace(/^#\/?/, '').toLowerCase().split('?');
    const isFilter = name => FILTER_LINKS.has(name);
    const parts = path.split('/').filter(p => p && !isFilter(p));

    // Spaces: #/12 · #/land/stadt/12/name · #/bookmarks/12,234 (alte Links)
    const list = /^\d+$/.test(parts[0]) ? parts[0] : parts[0] === 'bookmarks' ? parts[1] : parts[2];
    const locations = (list || '').split(',').map(id => appContext.locationById.get(parseInt(id, 10))).filter(Boolean);
    if (locations.length === 1) { this.showSpace(locations[0], isStart); return locations[0].ID; }
    if (locations.length) { this.showLocations(locations); return; }

    const country = this.findCountryBySlug(parts[0] || '');
    const city = this.findCityBySlug((country ? parts[1] : parts[0]) || '');   // #/berlin geht auch ohne Land
    // Filter: #/germany?open&laser, kurz auch #/open oder #/germany/laser (makerspac.es/open → 404.html → #/open)
    const filters = filtersFromLink([...path.split('/').filter(isFilter), ...query.split('&').map(q => q.split('=')[0])])
      .filter(f => f !== 'bookmarked' || appContext.bookmarks?.getCount());   // ohne eigene Favoriten wäre die Liste leer
    this._showPlace({ country: city ? null : country, city, filters });
  }

  /**
   * Zeigt einen Ort (oder alles), verbunden per UND mit den Filtern.
   * @param {{ country?: string|null, city?: string|null, filters?: string[] }} [view] `filters` weggelassen = Filter bleiben, wie sie sind
   */
  _showPlace({ country = null, city = null, filters } = {}) {
    this._isOnLocationRoute = false;
    this._activeCountryFilter = country;
    if (filters) {
      this.styleFilterManager?.clearAllStyleFilters();
      filters.forEach(f => this.styleFilterManager?.setStyleFilter(f, true));
    }
    // Die Stadt eines Links steht als Suchtext da; ein früher so gesetzter Text geht wieder, Getipptes bleibt
    const bar = this.searchManager?.searchBar;
    if (bar && (city || (this._linkCity && bar.value === this._linkCity))) bar.value = city || '';
    this._linkCity = city;
    this.searchManager?.placeChanged();
    if (city) this.updatePageMeta(`Makerspaces in ${city}`, `Find makerspaces in ${city}`);
    else this.updatePageMeta(this._homeMeta.title, this._homeMeta.description);   // so steht die Startseite auch in Suchmaschinen (sie führen das Skript aus)
  }

  findCountryBySlug(slug) {
    this._ensureDataLoaded();
    const countries = this._countries || [];
    for (const country of countries) {
      if (this.countryToSlug(country) === slug) return country;
    }
    return null;
  }

  findCityBySlug(slug) {
    this._ensureDataLoaded();
    if (!slug) return null;
    for (const location of this.json) {
      const city = location.loc?.city;
      if (city && city !== 'CITY_CITY') {
        if (this.cityToSlug(city) === slug) return city;
      }
    }
    return null;
  }

  applyCountryFilter(countryName) {
    if (this._activeCountryFilter === countryName) { this.clearAllPillsAndFilters(); return; }
    this._withoutAddress(() => this._showPlace({ country: countryName }));
  }

  _findAllCountries() {
    const countries = new Set();
    this.json.forEach(loc => {
      const c = loc.loc?.country;
      if (c && c !== 'COUNTRY_COUNTRY') countries.add(c);
    });
    return Array.from(countries).sort();
  }

  countryToSlug(str) { return slug(str); }
  cityToSlug(str) { return citySlug(str); }
  normalizeSlug(str) { return slug(str); }

  /** Mehrere Änderungen auf einmal: die Adresse erst danach nachführen (ein Verlaufseintrag statt mehrerer). */
  _withoutAddress(change) {
    const before = this._addressLocked;
    this._addressLocked = true;
    change();
    this._addressLocked = before;
    this.updateAddress();
  }

  /** Was man sieht, als Adresse: #/land, #/land/stadt oder #/ (alle Länder), dazu die aktiven Filter (?open&laser&fav). Favoriten selbst stehen nie darin. */
  viewHash() {
    // die Stadt bleibt in der Adresse, solange ihr Name unverändert im Suchfeld steht
    const city = this._linkCity && this.searchManager?.searchBar?.value.trim() === this._linkCity ? this._linkCity : null;
    const place = city ? this.citySlugPath(city) : this._activeCountryFilter ? this.countryToSlug(this._activeCountryFilter) : '';
    const selected = this.styleFilterManager?.selectedStyles;
    const filters = [...FILTER_LINKS].filter(([, f]) => selected?.has(f.value)).map(([name]) => name).join('&');
    return `#/${place}${filters && '?' + filters}`;
  }

  /** @param {boolean} [replace] ohne neuen Verlaufseintrag */
  updateAddress(replace = false) {
    if (!this._addressLocked) this._setHash(this.viewHash(), replace);
  }

  /** Nach jedem Filterlauf: Adresse nachführen — nicht, solange ein einzelner Space (auch als offenes Popup) oder eine alte Favoriten-Liste gezeigt wird. */
  onFiltersApplied() {
    const [, spaceId] = window.location.hash.match(/^#\/[^/]+\/[^/]+\/(\d+)/) || [];
    const isSpaceView = spaceId || window.location.hash.startsWith('#/bookmarks/');
    if (isSpaceView && (this._isOnLocationRoute || appContext.markerById?.get(Number(spaceId))?.isPopupOpen())) return;
    this.updateAddress();
  }

  citySlugPath(name) {
    const location = this.json.find(loc => loc.loc?.city === name);
    const city = this.cityToSlug(name);
    return location?.loc?.country ? `${this.countryToSlug(location.loc.country)}/${city}` : city;
  }

  updatePageMeta(title, desc, loc = null) {
    document.title = title.includes('makerspac.es') ? title : `${title} | makerspac.es`;
    let meta = /** @type {HTMLMetaElement | null} */ (document.querySelector('meta[name="description"]'));
    if (!meta) { meta = document.createElement('meta'); meta.name = 'description'; document.head.appendChild(meta); }
    meta.content = desc;

    let ldScript = /** @type {HTMLScriptElement | null} */ (document.getElementById('ld-space'));
    if (loc) {
      if (!ldScript) {
        ldScript = document.createElement('script');
        ldScript.id = 'ld-space';
        ldScript.type = 'application/ld+json';
        document.head.appendChild(ldScript);
      }
      const cc = AppConfig.getCountryCode(loc.loc?.country)?.toUpperCase() || '';
      const street = loc.loc?.street ? `${loc.loc.street.name || ''} ${houseNumber(loc.loc.street.number, loc.loc.street.ext)}`.trim() : '';
      ldScript.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'LocalBusiness',
        'name': loc.name,
        'url': loc.link?.url || undefined,
        'address': {
          '@type': 'PostalAddress',
          'streetAddress': street || undefined,
          'addressLocality': loc.loc?.city || undefined,
          'postalCode': loc.loc?.plz ? String(loc.loc.plz) : undefined,
          'addressCountry': cc || undefined,
        },
        'geo': loc.loc?.lat != null ? {
          '@type': 'GeoCoordinates',
          'latitude': loc.loc.lat,
          'longitude': loc.loc.long,
        } : undefined,
      });
    } else if (ldScript) {
      ldScript.remove();
    }
  }

  /** Hebt nur den Länderfilter auf; Suchtext und übrige Filter bleiben. */
  clearAllPillsAndFilters() {
    this._withoutAddress(() => {
      this._activeCountryFilter = null;
      this._isOnLocationRoute = false;
      this.searchManager?.placeChanged();
    });
  }

  /**
   * Link auf einen Space (Meldung, Push, geteilter Link): Karte dorthin, Popup auf. In der offenen Seite (Tipp auf eine Meldung) wird er zur Suche
   * (Name im Feld, Liste nur er); zurück führen Suche löschen und „‹“. Beim Laden der Seite nicht: die Adresse steht auch nach jedem Popup da,
   * nach dem Neuladen stünde sonst nur noch er in der Liste.
   * Kommt er in der aktuellen Liste nicht vor (oder wird die Seite gerade geladen), zeigt sie sein Land — ohne Pin ginge kein Popup auf.
   */
  showSpace(location, isStart = false) {
    const search = this.searchManager;
    if (!search || search._manualSpaceClick) return;   // gerade ein Item angeklickt: Popup und Filter stehen schon richtig
    const before = { country: this._activeCountryFilter, filters: [...(this.styleFilterManager?.selectedStyles ?? [])], text: search.searchBar?.value ?? '' };   // für „‹“
    if (isStart || !this.styleFilterManager?.lastFilteredIds?.has(location.ID)) {
      if (search.searchBar) search.searchBar.value = '';
      search._skipAutoZoom = true;                     // nicht erst auf das Land zoomen
      this._showPlace({ country: location.loc.country, filters: [] });
      search._skipAutoZoom = false;
    }
    search.zoomManager?.cancelAutoZoom();
    const enter = () => {
      if (!isStart) search.showFound(location);
      if (isTouch()) {
        search.zoomManager?.resetUserMoved();
        search.zoomManager?.triggerAutoZoom([location], search._findMarker);
      } else {
        this.zoomToLocations([location]);
      }
    };
    const record = appContext.mapUtils?.recordStep;
    if (record && !isStart) record(appContext.map, enter, () => this._leaveSpace(before));
    else enter();
    setTimeout(() => this.openLocationPopup(location), 500);
  }

  /** „‹“ nach einem Link auf einen Space: Suchtext, Land und Filter von davor; den Ausschnitt stellt der Schritt selbst wieder her */
  _leaveSpace({ country, filters, text }) {
    const search = this.searchManager;
    search._skipAutoZoom = true;
    search.clearSearch(false, true);
    search.searchBar.value = text;
    this._withoutAddress(() => this._showPlace({ country, filters }));
    search._skipAutoZoom = false;
  }

  /** Ein gezielt gewählter Space aus einem anderen Land (Reiter „news“): der Länderfilter geht, sonst hätte er keinen Pin. */
  releaseCountryFor(location) {
    if (!this._activeCountryFilter || location.loc?.country === this._activeCountryFilter) return;
    if (this.searchManager) this.searchManager._skipAutoZoom = true;   // nicht erst auf alle Länder zoomen
    this.clearAllPillsAndFilters();
    if (this.searchManager) this.searchManager._skipAutoZoom = false;
  }

  /** Zeigt die Liste gerade nur die Spaces eines solchen Links? Dann hebt das × an der Trefferzahl die Auswahl auf. */
  get isListLink() { return this._isOnLocationRoute && window.location.hash.startsWith('#/bookmarks/'); }

  /** Alter Link auf mehrere Spaces (#/bookmarks/12,234): Liste und Karte zeigen genau diese. */
  showLocations(locations) {
    if (!this.searchManager) return;
    // Gerade ein Item angeklickt: Popup und Filter stehen schon richtig
    if (appContext.searchHeader?._manualSpaceClick) return;
    this._isOnLocationRoute = true;
    // Der Link gilt allein: sonst blendet z. B. der automatische Länderfilter Spaces im Ausland aus (kein Pin → kein Popup),
    // alter Suchtext filtert weiter, und der noch wartende Auto-Zoom fährt vom Space wieder weg.
    this._activeCountryFilter = null;
    if (this.searchManager.searchBar) this.searchManager.searchBar.value = '';
    this.searchManager.zoomManager?.cancelAutoZoom();
    this._linkCity = null;
    this.searchManager.placeChanged();
    if (this.styleFilterManager) {
      this.styleFilterManager.selectedStyles.clear();
      this.styleFilterManager.applyPreFilters(locations);
    }
    this.searchManager.showOnly(locations);
    this.zoomToLocations(locations);
  }

  /** Seitentitel/Meta für einen einzelnen Space. */
  _setLocationMeta(loc) {
    const cc = AppConfig.getCountryCode(loc.loc?.country)?.toUpperCase() || '';
    const plz = loc.loc?.plz ? zfill(loc.loc.plz, loc.loc.country) : '';
    this.updatePageMeta(`makerspac.es > ${cc}-${plz} ${loc.loc?.city} > ${loc.name}`, `View ${loc.name} on the map`, loc);
  }

  zoomToLocations(locations) {
    if (isTouch()) return; // Touch-Geräte (Phone + Tablet): kein URL-getriggerter Zoom
    if (appContext.searchHeader?._manualSpaceClick) return; // Kein Zoom bei direktem Marker-Klick/Tap
    if (!appContext.map || locations.length === 0) return;
    if (locations.length === 1) {
      appContext.map.setView([locations[0].loc.lat, locations[0].loc.long], 15);
    } else {
      const bounds = L.latLngBounds(locations.map(loc => [loc.loc.lat, loc.loc.long]));
      appContext.map.fitBounds(bounds, { padding: [12, 12] });
    }
  }

  /** @param {number} [tries] so oft noch warten: auf das Ende des Auto-Zooms bzw. bis die Karte steht @param {string} [before] letzter Ausschnitt */
  openLocationPopup(location, tries = 40, before = '') {
    const marker = appContext.markerById.get(location.ID);
    if (!marker) return;
    // Touch: erst öffnen, wenn die Karte steht — sonst wählt das Popup seinen Platz für einen Pin, der noch woanders ist, und springt danach um
    if (isTouch() && tries > 0 && this.searchManager?.zoomManager?.isBusy) { setTimeout(() => this.openLocationPopup(location, tries - 1), 50); return; }
    if (!this._isRouteTo(location)) return;
    const map = appContext.map;
    if (!map) return;
    if (!map.hasLayer(marker)) {
      // Pin noch nicht im Bild oder im Kreis: warten, bis die Karte steht, dann notfalls einzeln dazulegen
      const view = `${map.getZoom()} ${map.getCenter()}`;
      if (tries > 0 && view !== before) { setTimeout(() => this.openLocationPopup(location, tries - 1, view), 150); return; }
      appContext.mapUtils?.revealPin?.(marker);
    }
    marker.openPopup();
  }

  /** Steht dieser Space (noch) in der Adresse? */
  _isRouteTo(location) { return new RegExp(`/${location.ID}\\b`).test(window.location.hash); }

  createLocationURL(id) {
    const loc = appContext.locationById.get(id);
    return loc ? `#/${this.normalizeSlug(loc.loc.country)}/${this.normalizeSlug(loc.loc.city)}/${loc.ID}/${this.normalizeSlug(loc.name)}` : '';
  }

  /** Adresse eines einzelnen Space (Popup offen). */
  navigateToLocations([id], replace = false) {
    const url = this.createLocationURL(id);
    if (!url) return;
    this._isOnLocationRoute = true;
    this._setHash(url, replace);
    this._setLocationMeta(appContext.locationById.get(id));
  }

  /** Popup zu: wieder die Ansicht in die Adresse. @param {number|string} closedId steht schon ein anderer Link darin, bleibt er */
  clearLocationURL(closedId) {
    if (window.location.hash.includes(`/${closedId}/`)) this.updateAddress();
  }

  /** Eigene Änderung der Adresse; handleRoute() erkennt sie an `_ownHash`. */
  _setHash(hash, replace = false) {
    this._ownHash = hash;
    if (window.location.hash === hash) return;
    if (replace) window.history.replaceState(null, '', hash);
    else window.location.hash = hash;
  }

  /** „Alles löschen“: kein Ort mehr (Land, Stadt, Space) → alle Länder. */
  resetRouteState() {
    this._withoutAddress(() => {
      this._activeCountryFilter = null;
      this._isOnLocationRoute = false;
      this._linkCity = null;
      this.searchManager?.placeChanged();
    });
  }
}
