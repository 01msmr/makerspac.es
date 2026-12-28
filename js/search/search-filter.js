// @ts-check
import AppConfig from '../shared/config.js';
import { bookmarkManager } from '../data/bookmark-manager.js';
import { appContext } from '../shared/app-context.js';
import { isPhone } from '../shared/layout-mode.js';
import { WEEKLY_ANY, STATUS_ANY, STYLE_MATCHES } from './filter-config.js';

// search-filter.js - Zentrale Such- und Filter-Logik
// Reine Geschäftslogik ohne UI-Komponenten

// Static option sets — built once at module load (arrays never change at runtime)
const WEEKLY_OPTIONS  = new Set(AppConfig.filterCategories.weekly?.options   || []);
/**
 * Werkstatt-Filter: UND — der Space muss ALLE gewählten Werkstätten haben (ohne Auswahl passt jeder Space).
 * Einzige Stelle dieser Logik; gilt für Desktop, Tablet und Mobile (applyFilters).
 * @param {{workshops?: string[]}} location
 * @param {Set<string>} selected
 */
export function matchesAllWorkshops(location, selected) {
  if (selected.size === 0) return true;
  const have = location.workshops;
  return !!have && [...selected].every(w => have.includes(w));
}

const WORKSHOP_OPTIONS = new Set(AppConfig.filterCategories.workshops?.options || []);

/** @typedef {import('../shared/types.js').MakerSpace} MakerSpace */
/** @typedef {import('../shared/types.js').Pill} Pill */

class SearchFilter {
  /**
   * @param {MakerSpace[]} json - Alle Makerspace-Einträge
   * @param {any[]} allMarkers - Leaflet-Marker-Array
   * @param {{ greenIcon: any, redIcon: any, unknownStatusIcon: any, highlightIcon: any }} icons
   */
  constructor(json, allMarkers, icons) {
    this.json = json;
    this.allMarkers = allMarkers;
    this.icons = icons;

    // Filter-State
    this.selectedStyles = new Set();
    this.styleStats = new Map();
    this.preFilteredLocations = null;
    /** Angeklickter Kreis der Karte: Die Liste zeigt nur seine Spaces, auf der Karte bleiben auch die übrigen Pins @type {Set<number> | null} */
    this.circle = null;

    // Marker-Visibility-Tracking für diff-basiertes updateMarkers()
    this._visibleMarkerIds = new Set();

    // ID-Match für exakte ID-Suche
    this._currentIdMatch = null;

    // Callbacks
    this._onResultsChange = null;

    // Last filter results — used by desktop rezoom button
    /** @type {MakerSpace[]} */
    this.lastFilteredLocations = [];
    /** @type {MakerSpace[]} alle zum Filter passenden Pins (mehr als die Liste, wenn ein Kreis gewählt ist) */
    this.lastOnMap = [];
    /** @type {MakerSpace[]} */
    this.lastLocationsForZoom = [];
    /** @type {Set<number>|null} Set der IDs aus lastFilteredLocations — O(1)-Lookup für Marker-Icon-Updates */
    this.lastFilteredIds = null;

    // Cached country set (static data, built once in initializeStyleStats)
    this._allCountries = new Set();

    // Reusable Sets for applyFilters — avoids GC pressure on every filter change
    this._selectedNormalStyles = new Set();
    this._selectedStateFilters = new Set();
    this._selectedCountries = new Set();
    this._selectedWeekdays = new Set();
    this._selectedWorkshops = new Set();

    this.initializeStyleStats();

  }

  // ═══════════════════════════════════════════════════════════════════════════
  // STYLE-STATISTIKEN
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Initialisiert die Style-Statistiken
   */
  initializeStyleStats() {
    const tempStats = new Map();
    const countryStats = new Map();
    let openCount = 0, closedCount = 0;

    // Single pass: styles + open/closed counts + countries
    this.json.forEach(location => {
      const style = location.style || 'unknown';
      if (!AppConfig.ignoredStylesSet.has(style)) {
        tempStats.set(style, (tempStats.get(style) || 0) + 1);
      }
      if (location.isOpen === true) openCount++;
      else if (location.isOpen === false) closedCount++;
      if (location.loc?.country) {
        const country = location.loc.country;
        countryStats.set(country, (countryStats.get(country) || 0) + 1);
      }
    });

    tempStats.set('open', openCount);
    tempStats.set('closed', closedCount);
    tempStats.set(STATUS_ANY, openCount + closedCount);

    // Rebuild cached country set
    this._allCountries = new Set(countryStats.keys());

    // Finale Map in gewünschter Reihenfolge erstellen
    this.styleStats = new Map();

    // Feste Reihenfolge zuerst
    AppConfig.filterOrder.forEach(style => {
      if (tempStats.has(style)) {
        this.styleStats.set(style, tempStats.get(style));
      }
    });

    // Restliche Styles nach Anzahl sortiert
    const remainingStyles = [...tempStats.entries()]
      .filter(([style]) => !AppConfig.filterOrderSet.has(style))
      .sort((a, b) => b[1] - a[1]);

    remainingStyles.forEach(([style, count]) => {
      this.styleStats.set(style, count);
    });

    // Länder alphabetisch am Ende
    const sortedCountries = [...countryStats.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    sortedCountries.forEach(([country, count]) => {
      this.styleStats.set(country, count);
    });
  }

  /**
   * Aktualisiert die Style-Statistiken
   */
  refreshStyleStats() {
    this.initializeStyleStats();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // FILTER-VERWALTUNG
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Setzt einen Style-Filter (ohne sofortigen applyFilters()-Aufruf).
   * @param {string} style
   * @param {boolean} active
   */
  setStyleFilter(style, active) {
    if (active) {
      this.selectedStyles.add(style);
    } else {
      this.selectedStyles.delete(style);
    }
  }

  /**
   * Löscht alle Style-Filter
   */
  clearAllStyleFilters() {
    this.selectedStyles.clear();
    this.circle = null;
  }

  /**
   * Prüft ob irgendein Style-Filter aktiv ist.
   * @returns {boolean}
   */
  hasActiveFilters() {
    return this.selectedStyles.size > 0 || !!this.circle;
  }

  /**
   * Gibt aktive Filter als Array zurück.
   * @returns {string[]}
   */
  getSelectedStyles() {
    return Array.from(this.selectedStyles);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PRE-FILTER (von Text-/Pill-Suche)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Setzt die vorgefilterte Liste (von SearchHeader)
   * @param {MakerSpace[]|null} locations
   */
  applyPreFilters(locations) {
    this.preFilteredLocations = locations;
    this.applyFilters();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // HAUPT-FILTER-LOGIK
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Wendet alle Filter an und aktualisiert die Ergebnisse
   */
  applyFilters() {
    // Basisliste
    const baseLocations = this.preFilteredLocations || this.json;

    const hasStyleFilters = this.hasActiveFilters();
    const hasPillFilters = this.preFilteredLocations !== null;

    // Keine Filter aktiv → alle zeigen
    if (!hasStyleFilters && !hasPillFilters) {
      this.updateMarkers(this.json);
      appContext.routingManager?.onFiltersApplied();
      this._notifyResultsChange(this.json, this.json);
      return;
    }

    // Filter-Kategorien aufteilen — reuse instance Sets to avoid GC pressure
    const selectedNormalStyles = this._selectedNormalStyles;
    const selectedStateFilters = this._selectedStateFilters;
    const selectedCountries = this._selectedCountries;
    const selectedWeekdays = this._selectedWeekdays;
    const selectedWorkshops = this._selectedWorkshops;
    selectedNormalStyles.clear();
    selectedStateFilters.clear();
    selectedCountries.clear();
    selectedWeekdays.clear();
    selectedWorkshops.clear();

    let bookmarkFilterActive = false;
    let weeklyAnyActive = false;

    // Weekly-Optionen (module-level constants, nicht per Call neu erstellen)
    const weeklyOptions = WEEKLY_OPTIONS;
    const workshopOptions = WORKSHOP_OPTIONS;

    // Filter kategorisieren — use cached _allCountries (built once in initializeStyleStats)
    this.selectedStyles.forEach(style => {
      if (style === 'bookmarked') {
        bookmarkFilterActive = true;
      } else if (style === WEEKLY_ANY) {
        weeklyAnyActive = true;
      } else if (style === 'open' || style === 'closed' || style === STATUS_ANY) {
        selectedStateFilters.add(style);
      } else if (weeklyOptions.has(style)) {
        selectedWeekdays.add(parseInt(style));
      } else if (this._allCountries.has(style)) {
        selectedCountries.add(style);
      } else if (workshopOptions.has(style)) {
        selectedWorkshops.add(style);
      } else {
        selectedNormalStyles.add(style);
      }
    });

    // Bookmarks laden
    const bookmarkedIds = bookmarkFilterActive && bookmarkManager
      ? new Set(bookmarkManager.getBookmarkedIds())
      : null;

    // Filter anwenden
    const finalFiltered = baseLocations.filter(location => {
      const locationStyle = location.style || 'unknown';
      const locationCountry = location.loc?.country || null;

      // Style-Match (OR innerhalb der Kategorie)
      const styleMatch = selectedNormalStyles.size === 0
        || [...selectedNormalStyles].some(style => (STYLE_MATCHES[style] ?? [style]).includes(locationStyle));

      // State-Match (OR innerhalb der Kategorie)
      let stateMatch = true;
      if (selectedStateFilters.size > 0) {
        stateMatch = false;
        if (selectedStateFilters.has('open') && location.isOpen === true) stateMatch = true;
        if (selectedStateFilters.has('closed') && location.isOpen === false) stateMatch = true;
        if (selectedStateFilters.has(STATUS_ANY) && typeof location.isOpen === 'boolean') stateMatch = true;   // „mit Status“: offen ODER geschlossen
      }

      // Country-Match: _activeCountryFilter (routing) direkt lesen — nicht via preFilteredLocations.
      // applyFilters() kann direkt aufgerufen werden (z.B. bei Workshop-Auswahl), ohne dass
      // filterByText() vorher den Country-Filter in preFilteredLocations eingearbeitet hat.
      // Beide Country-Quellen werden kombiniert (AND): routing-Filter UND style-basierter Filter.
      const activeCountry = appContext.routingManager?._activeCountryFilter || null;
      const countryMatch =
        (!activeCountry || locationCountry === activeCountry) &&
        (selectedCountries.size === 0 || (locationCountry && selectedCountries.has(locationCountry)));

      // Weekly-Match
      let weeklyMatch = true;
      if (weeklyAnyActive) {
        weeklyMatch = !!location.weekly?.time && location.weekly.weekday <= 6;
      } else if (selectedWeekdays.size > 0) {
        weeklyMatch = location.weekly?.weekday != null && selectedWeekdays.has(location.weekly.weekday);
      }

      // Bookmark-Match
      const bookmarkMatch = !bookmarkFilterActive || (bookmarkedIds && bookmarkedIds.has(location.ID));

      // Workshop-Match (UND innerhalb der Kategorie: alle gewählten Werkstätten müssen vorhanden sein)
      const workshopMatch = matchesAllWorkshops(location, selectedWorkshops);

      // AND zwischen Kategorien
      return styleMatch && stateMatch && countryMatch && weeklyMatch && bookmarkMatch && workshopMatch;
    });

    // ═══════════════════════════════════════════════════════════════════════
    // TRENNUNG: Display vs. Zoom
    // ═══════════════════════════════════════════════════════════════════════

    // 1. Liste für Marker & Dropdown (Display) - ID-Match als Bonus
    let locationsForDisplay = finalFiltered;
    if (this._currentIdMatch && !isPhone()) {
      const idMatchId = this._currentIdMatch.ID;
      const alreadyIncluded = finalFiltered.some(loc => loc.ID === idMatchId);
      if (!alreadyIncluded) {
        locationsForDisplay = [this._currentIdMatch, ...finalFiltered];
      }
    }

    // 2. Liste und Zoom: nur der gewählte Kreis; passt darin nichts mehr zu den Filtern, gilt er nicht mehr
    const { circle } = this;
    const inCircle = circle ? finalFiltered.filter(location => circle.has(location.ID)) : [];
    if (!inCircle.length) this.circle = null;
    const listed = this.circle ? inCircle : finalFiltered;

    let locationsForZoom;
    if (listed.length > 0) {
      locationsForZoom = listed;
    } else if (this._currentIdMatch) {
      locationsForZoom = [this._currentIdMatch];
    } else {
      locationsForZoom = [];
    }

    // Marker aktualisieren
    this.updateMarkers(locationsForDisplay);


    appContext.routingManager?.onFiltersApplied();
    // Callback aufrufen
    this._notifyResultsChange(listed, locationsForZoom, finalFiltered);
  }

  /**
   * Benachrichtigt über Ergebnis-Änderungen
   * @param {MakerSpace[]} filteredLocations
   * @param {MakerSpace[]} locationsForZoom
   * @param {MakerSpace[]} [onMap] zum Filter passende Pins (mehr als die Liste, wenn ein Kreis gewählt ist)
   */
  _notifyResultsChange(filteredLocations, locationsForZoom, onMap = filteredLocations) {
    this.lastFilteredLocations = filteredLocations;
    this.lastLocationsForZoom = locationsForZoom;
    this.lastOnMap = onMap;
    this.lastFilteredIds = new Set(onMap.map(l => l.ID));
    document.dispatchEvent(new Event('filterResultsChanged'));
    if (this._onResultsChange) {
      this._onResultsChange(filteredLocations, locationsForZoom,
        !isPhone() ? this._currentIdMatch : null);
    }
  }

  /**
   * Registriert einen Callback für Ergebnis-Änderungen nach Filter/Suche.
   * @param {(filtered: MakerSpace[], forZoom: MakerSpace[], idMatch: MakerSpace|null) => void} callback
   */
  onResultsChange(callback) {
    this._onResultsChange = callback;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TEXT-SUCHE
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Führt eine Text-Suche durch
   * @param {string} query - Suchbegriff
   * @param {Pill[]} pills - Aktive Pills
   * @param {(plz: any, country?: string) => string} zfill - PLZ-Formatierung
   * @returns {MakerSpace[]} Gefilterte Locations
   */
  filterByText(query, pills = [], zfill = (plz) => plz) {
    const router = appContext.routingManager;
    const hasCityPill = pills.some(p => p.type === 'city');

    // City-Pill deaktiviert Country-Filter
    if (hasCityPill && router?._activeCountryFilter) {
      router._activeCountryFilter = null;
    }

    let filtered = this.json;

    // Country-Filter anwenden
    if (router?._activeCountryFilter && !hasCityPill) {
      filtered = filtered.filter(loc => loc.loc?.country === router._activeCountryFilter);
    }

    // Text-Suche
    if (query.length > 0) {
      const normalizedQuery = query.toLowerCase();

      // ID-Match prüfen
      if (/^\d+$/.test(normalizedQuery)) {
        const idNum = parseInt(normalizedQuery, 10);
        const idMatchLocation = appContext.locationById.get(idNum);
        this._currentIdMatch = idMatchLocation || null;
      } else {
        this._currentIdMatch = null;
      }

      // Geografische Suche
      filtered = filtered.filter(location => {
        if (!location || !location.loc) return false;

        // PLZ-Match
        const plz = location.loc.plz && zfill(location.loc.plz, location.loc.country);
        if (plz && plz.startsWith(normalizedQuery)) return true;

        // Name: ab 3 Zeichen auch mitten im Wort („box“ findet „Toolbox“); kürzer wäre fast alles ein Treffer
        if (normalizedQuery.length >= 3 && location.name?.toLowerCase().includes(normalizedQuery)) return true;

        // Wortanfang-Match (Ort, Land, Straße und kurze Eingaben)
        const fieldsToSearch = [
          location.name,
          location.loc.city,
          location.loc.country,
          location.loc.street?.name
        ].filter(Boolean).map(f => f.toLowerCase());

        const separators = /[\s,-]/;
        return fieldsToSearch.some(field =>
          field.startsWith(normalizedQuery) ||
          field.split(separators).some(word => word.startsWith(normalizedQuery))
        );
      });
    } else {
      this._currentIdMatch = null;
    }

    // Pill-Filter anwenden
    if (pills.length > 0) {
      pills.forEach(pill => {
        filtered = filtered.filter(loc => {
          if (pill.type === 'city' && router) {
            return router.cityToSlug(loc.loc.city) === router.cityToSlug(pill.text);
          }
          if (pill.type === 'zip') {
            return loc.loc.plz?.toString() === pill.text;
          }
          return true;
        });
      });
    }

    return filtered;
  }

  /**
   * Getter für aktuellen ID-Match
   */
  get currentIdMatch() {
    return this._currentIdMatch;
  }

  /**
   * Setter für ID-Match (für manuelle Resets)
   */
  set currentIdMatch(value) {
    this._currentIdMatch = value;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MARKER-UPDATE
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Invalidiert das Diff-Tracking von updateMarkers().
   * Nötig wenn Marker außerhalb der Filter-Kette von der Karte entfernt wurden
   * (z.B. toggleClustering: clusterGroup.clearLayers()) — sonst hält der Diff
   * sie für "bereits sichtbar" und fügt sie nie wieder hinzu.
   */
  resetMarkerDiff() {
    this._visibleMarkerIds = new Set();
  }

  /**
   * Aktualisiert die Marker auf der Karte
   * @param {MakerSpace[]} filteredLocations
   */
  updateMarkers(filteredLocations) {
    const clusterGroup = appContext.clusterGroup;
    const map = appContext.map;
    if (!clusterGroup || !map) return;

    const isClusteringActive = appContext.mapUtils?.isClusteringEnabled();
    if (appContext.mapUtils?.setClusterHits?.(filteredLocations.length)) this.resetMarkerDiff();   // anderer Bündel-Radius: alle neu einsetzen
    const newVisibleIds = new Set(filteredLocations.map(loc => loc.ID));

    const toAdd    = [];
    const toRemove = [];

    this.allMarkers.forEach(marker => {
      const id = marker.locationId;
      const wasVisible = this._visibleMarkerIds.has(id);
      const isVisible  = newVisibleIds.has(id);

      if (wasVisible && !isVisible) {
        toRemove.push(marker);
      } else if (!wasVisible && isVisible) {
        marker.setIcon(this._iconForLocation(appContext.locationById.get(id)));
        toAdd.push(marker);
      } else if (isVisible) {
        // Sichtbar geblieben — nur Icon aktualisieren wenn Status sich geändert hat
        const newIcon = this._iconForLocation(appContext.locationById.get(id));
        if (marker.options.icon !== newIcon) {
          marker.setIcon(newIcon);
        }
      }
    });

    if (isClusteringActive) {
      // Andere Menge: ganz neu aufbauen, sonst hingen die Kreise am Verlauf der Filter
      if (toRemove.length || toAdd.length) {
        toRemove.forEach(m => map.removeLayer(m));   // einzeln dazugelegte (Popup im Kreis)
        appContext.mapUtils.rebuildClusters(new Set(this.allMarkers.filter(marker => newVisibleIds.has(marker.locationId))));
      }
    } else {
      toRemove.forEach(m => map.removeLayer(m));
      toAdd.forEach(m => map.addLayer(m));
    }

    this._visibleMarkerIds = newVisibleIds;
  }

  /**
   * Gibt das passende Icon-Objekt für eine Location zurück.
   * @param {import('../shared/types.js').MakerSpace|undefined} location
   */
  _iconForLocation(location) {
    return this.icons[AppConfig.statusIconKey(location)];
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // UNIQUE COUNTRIES (für Filter-UI)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Gibt alle einzigartigen Länder zurück, sortiert nach Anzahl
   * @returns {string[]}
   */
  getUniqueCountries() {
    // Reuse the country data already in styleStats (built in initializeStyleStats)
    return Array.from(this._allCountries)
      .map(country => [country, this.styleStats.get(country) || 0])
      .sort((a, b) => b[1] - a[1])
      .map(([country]) => country);
  }
}


export { SearchFilter };
