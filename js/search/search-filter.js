// @ts-check
import { idsOf, statusSpace } from '../data/same-spot.js';
import AppConfig from '../shared/config.js';
import { bookmarkManager } from '../data/bookmark-manager.js';
import { appContext } from '../shared/app-context.js';
import { isPhone } from '../shared/layout-mode.js';
import { WEEKLY_ANY, STATUS_ANY, STYLE_MATCHES } from './filter-config.js';
import { foldText } from '../shared/place.js';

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
    /** Angeklickter Kreis der Karte: Die Liste zeigt nur seine Spaces, auf der Karte bleiben auch die übrigen Pins @type {(Set<number> & { mark?: { html: string, name: string, code?: string } }) | null} */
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
    /** @type {Set<number>} Treffer der Textsuche am Ort (Ort, PLZ): gibt es welche, fährt die Karte nur dorthin */
    this._atPlace = new Set();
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

  /** Gewählte Werte nach Kategorie sortiert (die Sets werden wiederverwendet) */
  _sortSelection() {
    const styles = this._selectedNormalStyles, states = this._selectedStateFilters, countries = this._selectedCountries,
      weekdays = this._selectedWeekdays, workshops = this._selectedWorkshops;
    for (const set of [styles, states, countries, weekdays, workshops]) set.clear();
    let bookmarked = false, weeklyAny = false;

    this.selectedStyles.forEach(value => {
      if (value === 'bookmarked') bookmarked = true;
      else if (value === WEEKLY_ANY) weeklyAny = true;
      else if (value === 'open' || value === 'closed' || value === STATUS_ANY) states.add(value);
      else if (WEEKLY_OPTIONS.has(value)) weekdays.add(parseInt(value));
      else if (this._allCountries.has(value)) countries.add(value);
      else if (WORKSHOP_OPTIONS.has(value)) workshops.add(value);
      else styles.add(value);
    });
    return { styles, states, countries, weekdays, workshops, bookmarked, weeklyAny };
  }

  /**
   * Passt ein Space zur Auswahl? ODER innerhalb einer Kategorie (Werkstätten: UND), UND zwischen den Kategorien.
   * @param {any} location
   * @param {ReturnType<SearchFilter['_sortSelection']>} selection
   * @param {Set<number> | null} bookmarkedIds
   */
  _matches(location, selection, bookmarkedIds) {
    const { styles, states, countries, weekdays, workshops, bookmarked, weeklyAny } = selection;
    const style = location.style || 'unknown';
    if (styles.size && ![...styles].some(s => (STYLE_MATCHES[s] ?? [s]).includes(style))) return false;

    if (states.size && !(
      (states.has('open') && location.isOpen === true)
      || (states.has('closed') && location.isOpen === false)
      || (states.has(STATUS_ANY) && typeof location.isOpen === 'boolean'))) return false;   // „mit Status“: offen ODER geschlossen

    // _activeCountryFilter (Adresse) direkt lesen, nicht über preFilteredLocations: applyFilters() läuft auch ohne filterByText()
    const country = location.loc?.country || null;
    const fromAddress = appContext.routingManager?._activeCountryFilter || null;
    if (fromAddress && country !== fromAddress) return false;
    if (countries.size && !(country && countries.has(country))) return false;

    if (weeklyAny) {
      if (!(location.weekly?.time && location.weekly.weekday <= 6)) return false;
    } else if (weekdays.size && !(location.weekly?.weekday != null && weekdays.has(location.weekly.weekday))) return false;

    if (bookmarked && !bookmarkedIds?.has(location.ID)) return false;
    return matchesAllWorkshops(location, workshops);
  }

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

    const selection = this._sortSelection();
    const bookmarkedIds = selection.bookmarked && bookmarkManager ? new Set(bookmarkManager.getBookmarkedIds()) : null;
    const finalFiltered = baseLocations.filter(location => this._matches(location, selection, bookmarkedIds));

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
      // „Berlin“: ein Treffer über Name oder Straße anderswo zieht den Ausschnitt nicht auseinander
      const there = listed.filter(location => this._atPlace.has(location.ID));
      locationsForZoom = there.length ? there : listed;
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
   * @param {(plz: any, country?: string) => string} zfill - PLZ-Formatierung
   * @returns {MakerSpace[]} Gefilterte Locations
   */
  filterByText(query, zfill = (plz) => plz) {
    const router = appContext.routingManager;

    let filtered = this.json;
    this._atPlace.clear();

    // Country-Filter anwenden
    if (router?._activeCountryFilter) {
      filtered = filtered.filter(loc => loc.loc?.country === router._activeCountryFilter);
    }

    // Text-Suche
    if (query.length > 0) {
      const normalizedQuery = foldText(query);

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
        const separators = /[\s,-]/;
        const starts = (/** @type {string} */ field) => field.startsWith(normalizedQuery) || field.split(separators).some(word => word.startsWith(normalizedQuery));
        const inPlz = !!plz && plz.startsWith(normalizedQuery);
        // Ab 3 Zeichen: kürzer wäre der Ort geraten
        if (normalizedQuery.length >= 3 && (inPlz || [location.loc.city, ...location.cityAlt ?? []].filter(Boolean).map(foldText).some(starts))) this._atPlace.add(location.ID);
        if (inPlz) return true;

        // Name: ab 3 Zeichen auch mitten im Wort („box“ findet „Toolbox“); kürzer wäre fast alles ein Treffer
        if (normalizedQuery.length >= 3 && foldText(location.name ?? '').includes(normalizedQuery)) return true;

        // Wortanfang-Match (Ort, Land, Straße und kurze Eingaben)
        const fieldsToSearch = [
          location.name,
          location.loc.city,
          location.loc.country,
          location.loc.street?.name,
          ...location.cityAlt ?? []   // andere Schreibweisen des Orts („Danzig“, „Munich“), tools/build-spaces.js
        ].filter(Boolean).map(foldText);

        return fieldsToSearch.some(starts);
      });
    } else {
      this._currentIdMatch = null;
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
      const ids = idsOf(marker);   // ein Pin kann für mehrere Einträge stehen: sichtbar, sobald einer passt
      const wasVisible = ids.some(i => this._visibleMarkerIds.has(i));
      const isVisible  = ids.some(i => newVisibleIds.has(i));
      const space = statusSpace(ids.map(i => appContext.locationById.get(i)).filter(Boolean));

      if (wasVisible && !isVisible) {
        toRemove.push(marker);
      } else if (!wasVisible && isVisible) {
        marker.setIcon(this._iconForLocation(space));
        toAdd.push(marker);
      } else if (isVisible) {
        // Sichtbar geblieben — nur Icon aktualisieren wenn Status sich geändert hat
        const newIcon = this._iconForLocation(space);
        if (marker.options.icon !== newIcon) {
          marker.setIcon(newIcon);
        }
      }
    });

    if (isClusteringActive) {
      // Andere Menge: ganz neu aufbauen, sonst hingen die Kreise am Verlauf der Filter
      if (toRemove.length || toAdd.length) {
        toRemove.forEach(m => map.removeLayer(m));   // einzeln dazugelegte (Popup im Kreis)
        appContext.mapUtils.rebuildClusters(new Set(this.allMarkers.filter(marker => idsOf(marker).some(i => newVisibleIds.has(i)))));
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
