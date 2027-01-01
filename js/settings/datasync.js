import { STORE } from '../shared/app-context.js';
// ConsentManager - Alle Daten sind funktional notwendig (Sprache, Theme, Favoriten,
// Kartendienst) — kein Tracking. Daher immer direkt in localStorage speichern.
class ConsentManager {
  get(key) { return localStorage.getItem(key); }
  set(key, value) { localStorage.setItem(key, value); }
  remove(key) { localStorage.removeItem(key); }
}

// Globale Instanz
export const consent = new ConsentManager();

/** Länder und Regionen auf Karte und Filterzeile: an, bis jemand sie abschaltet (Einstellungen, „/regio“) */
export const regions = {
  on: () => consent.get(STORE.regions) !== 'off',
  set(on) {
    if (on) consent.remove(STORE.regions); else consent.set(STORE.regions, 'off');
    document.dispatchEvent(new Event('regionsToggled'));
  },
};

export const REMOVED_KEY = 'makerspace_bookmarks_removed';

// Umzugslink (#s=<Farbe><Sprache>-<Favoriten>, QR-Code/Sicherung) übernehmen, bevor BookmarkManager und i18n lesen; danach verschwindet er
// aus der Adresse. Farbe + Sprache gelten, Favoriten werden ERGÄNZT — außer denen, die auf diesem Gerät gelöscht wurden.
// Alte Links ?bookmarks=12,234 (2025) enthalten nur Favoriten.
(function applySettingsLink() {
  const old = new URLSearchParams(location.search).get('bookmarks');
  if (!location.hash.startsWith('#s=') && !old) return;
  const [settings, favorites] = old ? ['', old] : location.hash.slice(3).split('-');
  if (settings.length >= 3) {
    const cs = ['auto', 'light', 'dark'][parseInt(settings[0])];
    if (cs) localStorage.setItem(STORE.scheme, cs);
    localStorage.setItem(STORE.language, settings.slice(1, 3));
  }
  const stored = key => { try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v.map(Number) : []; } catch { return []; } };
  const removed = stored(REMOVED_KEY);
  const ids = (favorites || '').split(/[.,]/).map(Number).filter(n => n > 0 && !removed.includes(n));
  if (ids.length) localStorage.setItem(STORE.bookmarks, JSON.stringify([...new Set([...stored(STORE.bookmarks), ...ids])]));
  history.replaceState(null, '', location.pathname + (old ? '' : location.search) + (old ? location.hash : ''));
})();

