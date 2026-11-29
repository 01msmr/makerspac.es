// i18n.js - Simple translation helper
//
// Ladeweg: pro Sprache EINE Datei (data/lang.<L>.json, erzeugt aus lang.json per `npm run split:lang`, ≈ 14 KB statt 55 KB; je Blatt nur der Text
// der Sprache). Weitere Sprachen werden beim Wechsel nachgeladen und in dasselbe translations-Objekt gemischt (window.translations bleibt dieselbe
// Referenz). Rückfall: die vollständige lang.json (alter Server-Stand ohne Sprachdateien). load('./lang.json') lädt wie früher alles (Embed).
import { fetchEarly } from './data-preload.js';

export const SUPPORTED_LANGS = ['de', 'en', 'fr', 'it', 'nl', 'da', 'uk'];

/** Sprachdatei einer Sprache (relativ zur Seite) */
export const langFileUrl = lang => `./data/lang.${lang}.json`;

/** Mischt `src` rekursiv in `dst` (gleiche Objekt-Referenz bleibt erhalten) */
function deepMerge(dst, src) {
  for (const key of Object.keys(src)) {
    const v = src[key];
    if (v && typeof v === 'object' && dst[key] && typeof dst[key] === 'object') deepMerge(dst[key], v);
    else dst[key] = v;
  }
  return dst;
}

/**
 * Wählt die UI-Sprache: gespeicherte Wahl → erste unterstützte Sprache der Browser-Liste → 'en'.
 * @param {string|null|undefined} saved - gespeicherte Sprache (preferred_language)
 * @param {readonly string[]} browserLangs - z.B. navigator.languages
 * @returns {string}
 */
export function resolveLanguage(saved, browserLangs) {
  if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
  for (const tag of browserLangs) {
    const base = tag.substring(0, 2).toLowerCase();
    if (SUPPORTED_LANGS.includes(base)) return base;
  }
  return 'en';
}

export class I18n {
  constructor() {
    this.translations = {};
    this.currentLang = 'en'; // Default
  }

  /**
   * @param {string} [fullUrl] gesetzt (z. B. './lang.json'): vollständige Datei mit allen Sprachen wie früher (Embed); sonst nur die Sprachdatei der gewählten Sprache
   */
  async load(fullUrl) {
    try {
      this.translations = {};
      this._loaded = new Set();
      window.translations = this.translations; // ✅ Global verfügbar machen (Referenz bleibt bei Nachladen/Mischen erhalten)

      // ✅ ZUERST: Prüfe gespeicherte Sprache
      const savedLang = window.consent ? window.consent.get('preferred_language') : localStorage.getItem('preferred_language');
      const browserLangs = navigator.languages?.length ? navigator.languages : [navigator.language || ''];
      this.currentLang = resolveLanguage(savedLang, browserLangs);
      window.currentLanguage = this.currentLang;
      document.documentElement.lang = this.currentLang;

      if (fullUrl) await this._loadFull(fullUrl);
      else await this._loadLang(this.currentLang);

      // ✅ Setze Search Placeholder direkt nach Laden
      const searchBar = document.getElementById('search-bar');
      if (searchBar && this.translations.searchPlaceholder) {
        searchBar.placeholder = this.translations.searchPlaceholder[this.currentLang] ||
          this.translations.searchPlaceholder['de'] ||
          'Search...';
      }

      // ✅ Übersetze UI-Elemente
      this.translateUI();

      // Update language switcher tooltips
      if (window.languageSwitcher) {
        // window.languageSwitcher.updateTooltips(); // <--- ALTE ZEILE ENTFERNEN
        window.languageSwitcher.updateSettingsLabels(); // ✨ KORREKTUR: Neue Methode aufrufen
      }


    } catch (error) {
      console.error('Failed to load translations:', error);
      window.translations = {}; // ✅ Fallback
    }
  }

  /** Lädt die vollständige Datei (alle Sprachen) und mischt sie ein */
  async _loadFull(url) {
    const response = await fetch(url);
    deepMerge(this.translations, await response.json());
    this._loaded = new Set(SUPPORTED_LANGS);
  }

  /** Stellt sicher, dass die Texte der Sprache geladen sind (Sprachdatei; Rückfall: vollständige lang.json) */
  async _loadLang(lang) {
    this._loaded ??= new Set();
    if (this._loaded.has(lang)) return;
    try {
      const response = await fetchEarly(langFileUrl(lang));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      deepMerge(this.translations, await response.json());
      this._loaded.add(lang);
    } catch (err) {
      console.warn(`Sprachdatei ${lang} nicht ladbar (${err.message}) — Rückfall auf lang.json`);
      await this._loadFull('./lang.json');
    }
  }

  /**
   * Wechselt die Sprache. Sind die Texte schon geladen, passiert alles SYNCHRON (wie früher); sonst werden sie erst nachgeladen —
   * das zurückgegebene Promise löst danach auf.
   * @returns {Promise<void>}
   */
  setLanguage(lang) {
    if (!SUPPORTED_LANGS.includes(lang)) return Promise.resolve();
    const apply = () => {
      this.currentLang = lang;
      document.documentElement.lang = lang;
      // ✅ Übersetze UI neu
      this.translateUI();
    };
    if (!this._loaded || this._loaded.has(lang)) { apply(); return Promise.resolve(); }   // ohne load() (Tests) oder schon geladen: synchron
    return this._loadLang(lang)
      .catch(err => console.error('Failed to load translations:', err))
      .then(apply);
  }

  // ✅ NEUE Methode: Übersetze UI-Elemente
  translateUI() {
    this.translateAddMakerspace();
    this.translateTitleTools();
  }

  translateAddMakerspace() {
    const addMakerspace = document.querySelector('.add-makerspace');
    if (!addMakerspace) return;

    // Nur Texte übersetzen, URLs bleiben im HTML
    const h2Title = addMakerspace.querySelector('h2');
    if (h2Title) h2Title.innerHTML = `+ ${this.t('addMakerspace.title')} 💛`;

    const btn1 = addMakerspace.querySelector('.btn-1');
    if (btn1) btn1.textContent = this.t('addMakerspace.byGoogleForms');

    const btn2 = addMakerspace.querySelector('.btn-2');
    if (btn2) btn2.textContent = this.t('addMakerspace.byGithub');

    const btn3 = addMakerspace.querySelector('.btn-3');
    if (btn3) btn3.textContent = this.t('addMakerspace.embed');
  }

  translateTitleTools() {
    const addLink = document.querySelector('.tool-add');
    if (addLink) {
      addLink.setAttribute('aria-label', this.t('addMakerspace.addEmbed'));
      addLink.setAttribute('role', 'tooltip');
      addLink.setAttribute('data-microtip-position', 'right');
    }
  }

  getLanguage() {
    return this.currentLang;
  }

  getSupportedLanguages() {
    return [...SUPPORTED_LANGS];
  }

  t(path) {
    // Navigate nested object: "filter.style" -> translations.filter.style
    const keys = path.split('.');
    let value = this.translations;

    for (const key of keys) {
      if (value && typeof value === 'object') {
        value = value[key];
      } else {
        return path; // Fallback to key if not found
      }
    }

    // Return translation for current language
    if (value && typeof value === 'object' && this.currentLang in value) {
      return value[this.currentLang];
    }

    return path; // Fallback
  }
}
