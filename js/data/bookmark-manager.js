import { appContext } from '../shared/app-context.js';
import { consent, REMOVED_KEY } from '../settings/datasync.js';
import AppConfig from '../shared/config.js';

// bookmark-manager.js - Favoriten-Verwaltung mit LocalStorage

export class BookmarkManager {
  constructor() {
    this.storageKey = 'makerspace_bookmarks';
    this.bookmarks = new Set();
    /** Hier gelöschte Favoriten: ein Umzugslink (#s=…) bringt sie nicht zurück (datasync.js), nur ein Klick auf das Lesezeichen-Symbol */
    this.removed = new Set();
    this._saveTimer = null;
    this.loadBookmarks();
    // Flush any pending debounced save before page unload
    window.addEventListener('beforeunload', () => {
      if (this._saveTimer !== null) {
        clearTimeout(this._saveTimer);
        this._saveTimer = null;
        this._flushSave();
      }
    });
  }

  // Lade Bookmarks aus LocalStorage
  loadBookmarks() {
    try { this.removed = new Set(JSON.parse(consent.get(REMOVED_KEY) || '[]')); } catch { /* unlesbar → leer; die Favoriten selbst sind davon unberührt */ }
    try {
      const stored = consent.get(this.storageKey);
      if (stored) {
        const bookmarksArray = JSON.parse(stored);
        this.bookmarks = new Set(bookmarksArray);
      }
    } catch (error) {
      console.error('❌ Error loading bookmarks:', error);
      this.bookmarks = new Set();
    }
  }

  // Sofortiges Schreiben in localStorage
  _flushSave() {
    try {
      consent.set(this.storageKey, JSON.stringify(Array.from(this.bookmarks)));
      if (this.removed.size) consent.set(REMOVED_KEY, JSON.stringify(Array.from(this.removed)));
      else consent.remove(REMOVED_KEY);
    } catch (error) {
      console.error('❌ Error saving bookmarks:', error);
    }
  }

  // Speichere Bookmarks in LocalStorage (debounced, max 300ms Verzögerung)
  saveBookmarks(immediate = false) {
    if (immediate) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
      this._flushSave();
      return;
    }
    if (this._saveTimer !== null) return; // bereits geplant
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this._flushSave();
    }, 300);
  }

  // Prüfe ob ein Makerspace gebookmarkt ist
  // ✅ OPTIMIERT: Verwendet location.ID (Zahl)
  isBookmarked(locationId) {
    return this.bookmarks.has(locationId);
  }

  // Toggle Bookmark für einen Makerspace
  // ✅ OPTIMIERT: Verwendet location.ID (Zahl)
  toggleBookmark(locationId) {
    if (this.bookmarks.has(locationId)) {
      this.bookmarks.delete(locationId);
      this.removed.add(locationId);
    } else {
      this.bookmarks.add(locationId);
      this.removed.delete(locationId);
    }
    this.saveBookmarks();
    return this.isBookmarked(locationId);
  }

  // Hole alle gebookmarten Makerspace-IDs
  getBookmarkedIds() {
    return Array.from(this.bookmarks);
  }

  // Anzahl der Bookmarks
  getCount() {
    return this.bookmarks.size;
  }

  // Erstelle HTML für Bookmark-Icon
  // ✅ OPTIMIERT: Verwendet location.ID (Zahl)
  createBookmarkIcon(locationId, className = '') {
    const isBookmarked = this.isBookmarked(locationId);

    // ✅ REFACTORED: Nutze MapIcons.uiMap für Icon-Klassen
    const iconClass = isBookmarked
      ? AppConfig.icons.ui.bookmarkFilled
      : AppConfig.icons.ui.bookmarkOutline;

    const title = isBookmarked ?
      (appContext.i18n ? appContext.i18n.t('tooltips.removeBookmark') : 'Remove bookmark') :
      (appContext.i18n ? appContext.i18n.t('tooltips.addBookmark') : 'Add bookmark');

    return `<i class="${iconClass} bookmark-icon ${className}" 
               data-location-id="${locationId}" 
               title="${title}"></i>`;
  }

  // Aktualisiere ein Bookmark-Icon im DOM
  // ✅ OPTIMIERT: Verwendet location.ID (Zahl)
  updateBookmarkIcon(iconElement, locationId) {
    if (!iconElement) return;

    const isBookmarked = this.isBookmarked(locationId);
    const title = isBookmarked ?
      (appContext.i18n ? appContext.i18n.t('tooltips.removeBookmark') : 'Remove bookmark') :
      (appContext.i18n ? appContext.i18n.t('tooltips.addBookmark') : 'Add bookmark');

    // ✅ REFACTORED: Nutze MapIcons.uiMap
    // Aktualisiere Icon-Klasse
    if (isBookmarked) {
      iconElement.classList.remove('far');
      iconElement.classList.add('fas');
    } else {
      iconElement.classList.remove('fas');
      iconElement.classList.add('far');
    }

    // Aktualisiere Tooltip
    iconElement.setAttribute('title', title);
  }

  // Event-Handler für Bookmark-Click
  // ✅ OPTIMIERT: Verwendet location.ID (Zahl)
  handleBookmarkClick(event, locationId) {
    event.preventDefault();
    event.stopPropagation();

    const iconElement = event.target;
    this.toggleBookmark(locationId);
    this.updateBookmarkIcon(iconElement, locationId);

    appContext.dataStore?.copySettingsLink();

    // Trigger Event für andere Komponenten (z.B. Filter-Update)
    window.dispatchEvent(new CustomEvent('bookmarksChanged', {
      detail: {
        locationId: locationId,
        isBookmarked: this.isBookmarked(locationId),
        totalCount: this.getCount()
      }
    }));
  }

  // Löscht alle Bookmarks („Einstellungen löschen“ = Gerät wie neu: auch das Gedächtnis der gelöschten, ein Umzugslink stellt danach alles wieder her)
  clearAllBookmarks() {
    this.bookmarks.clear();
    this.removed.clear();
    this.saveBookmarks(true); // sofort schreiben

    // Aktualisiere alle Bookmark-Icons im DOM
    // ✅ OPTIMIERT: Verwendet data-location-id statt data-unique-id
    document.querySelectorAll('.bookmark-icon').forEach(icon => {
      const locationId = icon.getAttribute('data-location-id');
      if (locationId) {
        this.updateBookmarkIcon(icon, parseInt(locationId, 10));
      }
    });

    // Trigger Event für Filter-Update
    window.dispatchEvent(new CustomEvent('bookmarksChanged', {
      detail: {
        locationId: null,
        isBookmarked: false,
        totalCount: 0
      }
    }));

    appContext.dataStore?.copySettingsLink();

  }

  // Initialisiere Event-Listener für Bookmark-Icons im DOM
  // ✅ OPTIMIERT: Verwendet data-location-id statt data-unique-id
  initializeBookmarkListeners(container) {
    if (!container) return;

    const bookmarkIcons = container.querySelectorAll('.bookmark-icon');
    bookmarkIcons.forEach(icon => {
      icon.addEventListener('click', (e) => {
        const locationId = icon.getAttribute('data-location-id');
        if (locationId) {
          this.handleBookmarkClick(e, parseInt(locationId, 10));
        }
      });
    });
  }
}

// Globale Instanz erstellen
export const bookmarkManager = new BookmarkManager();
