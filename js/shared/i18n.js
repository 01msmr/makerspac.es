// i18n.js - Simple translation helper
//
// Ladeweg: pro Sprache EINE Kern-Datei (data/lang.<L>.json, erzeugt aus lang.json per `npm run split:lang`, ≈ 10 KB statt 65 KB; je Blatt nur der Wert
// der Sprache) plus Bundles bei Bedarf (loadBundle('overlay') → data/lang.<L>.overlay.json: Texte des „+“-Overlays). Weitere Sprachen werden beim
// Wechsel nachgeladen und in dasselbe translations-Objekt gemischt (this.translations bleibt dieselbe Referenz). Rückfall: die vollständige
// lang.json (alter Server-Stand ohne Sprachdateien). load('./lang.json') lädt wie früher alles (Embed).
// EIN Mechanismus für alle Texte: t(pfad) für Texte, get(pfad[, sprache]) für strukturierte Werte (Listen/Objekte: about, changes, greeting, updateNotice …).
import { appContext, STORE } from './app-context.js';
import { fetchEarly, withTexts } from '../data/data-preload.js';

/** Sprachen in der Reihenfolge der Flaggen (Einstellungen, Einbettung) */
export const LANGUAGES = [
  { code: 'de', flag: 'de', name: 'Deutsch' },
  { code: 'en', flag: 'gb', name: 'English' },
  { code: 'fr', flag: 'fr', name: 'Français' },
  { code: 'nl', flag: 'nl', name: 'Nederlands' },
  { code: 'it', flag: 'it', name: 'Italiano' },
  { code: 'da', flag: 'dk', name: 'Dansk' },
  { code: 'uk', flag: 'ua', name: 'Українська' },
  { code: 'pl', flag: 'pl', name: 'Polski' }
];
/** dieselben Sprachen in der Reihenfolge der Spalten-Tabellen (Tests, lang-split); Gleichheit prüft tests/settings-more.test.js */
export const SUPPORTED_LANGS = ['de', 'en', 'fr', 'it', 'nl', 'da', 'uk', 'pl'];

/** Sprachdatei einer Sprache (relativ zur Seite) */
export const langFileUrl = (lang, bundle) => withTexts(`./data/lang.${lang}${bundle ? `.${bundle}` : ''}.json`);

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
    /** @type {Set<string>} */
    this._loadedBundles = new Set();
  }

  /**
   * @param {string} [fullUrl] gesetzt (z. B. './lang.json'): vollständige Datei mit allen Sprachen wie früher (Embed); sonst nur die Sprachdatei der gewählten Sprache
   */
  async load(fullUrl) {
    try {
      this.translations = {};
      this._loaded = new Set();
      this._bundles = new Set();

      // ✅ ZUERST: Prüfe gespeicherte Sprache
      const savedLang = localStorage.getItem(STORE.language);
      const browserLangs = navigator.languages?.length ? navigator.languages : [navigator.language || ''];
      this.currentLang = resolveLanguage(savedLang, browserLangs);
      document.documentElement.lang = this.currentLang;

      if (fullUrl) await this._loadFull(fullUrl);
      else await this._loadLang(this.currentLang);

      // ✅ Setze Search Placeholder direkt nach Laden
      const searchBar = /** @type {HTMLInputElement} */ (document.getElementById('search-bar'));
      if (searchBar && this.translations.searchPlaceholder) {
        searchBar.placeholder = this.translations.searchPlaceholder[this.currentLang] ||
          this.translations.searchPlaceholder['de'] ||
          'Search...';
      }

      // ✅ Übersetze UI-Elemente
      this.translateUI();

      appContext.dataStore?.refreshUI();   // Zahnrad-Tooltip und offenes Einstellungs-Menü (data-store.js)

    } catch (error) {
      console.error('Failed to load translations:', error);
    }
  }

  /** Lädt die vollständige Datei (alle Sprachen) und mischt sie ein */
  async _loadFull(url) {
    const response = await fetch(withTexts(url));
    deepMerge(this.translations, await response.json());
    this._loaded = new Set(SUPPORTED_LANGS);
    this._full = true;   // alle Sprachen und Bundles sind da
  }

  /** Stellt sicher, dass die Texte der Sprache geladen sind (Kern-Datei + schon angeforderte Bundles; Rückfall: vollständige lang.json) */
  async _loadLang(lang) {
    this._loaded ??= new Set();
    this._bundles ??= new Set();
    if (this._full) return;
    try {
      if (!this._loaded.has(lang)) {
        const response = await fetchEarly(langFileUrl(lang));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        deepMerge(this.translations, await response.json());
        this._loaded.add(lang);
      }
      await Promise.all([...this._bundles].map(name => this._loadBundleFile(name, lang)));
    } catch (err) {
      console.warn(`Sprachdatei ${lang} nicht ladbar (${err.message}) — Rückfall auf lang.json`);
      await this._loadFull('./lang.json');
    }
  }

  async _loadBundleFile(name, lang) {
    this._loadedBundles ??= new Set();
    const key = `${name}:${lang}`;
    if (this._full || this._loadedBundles.has(key)) return;
    const response = await fetch(langFileUrl(lang, name));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    deepMerge(this.translations, await response.json());
    this._loadedBundles.add(key);
  }

  /** Bundle (z. B. 'overlay') für die aktuelle und künftig gewählte Sprachen laden; löst auf, wenn die Texte da sind */
  async loadBundle(name) {
    this._bundles ??= new Set();
    this._bundles.add(name);
    try { await this._loadBundleFile(name, this.currentLang); }
    catch (err) { console.warn(`Bundle ${name} nicht ladbar (${err.message}) — Rückfall auf lang.json`); await this._loadFull('./lang.json'); }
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
    const bundlesReady = !this._bundles || [...this._bundles].every(b => this._full || this._loadedBundles?.has(`${b}:${lang}`));
    if (!this._loaded || (this._loaded.has(lang) && bundlesReady)) { apply(); return Promise.resolve(); }   // ohne load() (Tests) oder schon geladen: synchron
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

  /** „Makerspace(s)“ passend zur Zahl (Ukrainisch kennt drei Formen) @param {number} count */
  spacesWord(count) {
    const form = new Intl.PluralRules(this.currentLang).select(count);
    return this.t(`nearbySpaces.${form === 'one' ? 'makerspace' : form === 'many' ? 'makerspacesMany' : 'makerspaces'}`);
  }

  getSupportedLanguages() {
    return [...SUPPORTED_LANGS];
  }

  /**
   * Strukturierter Wert (Liste/Objekt/Text) einer Sprache — `undefined`, wenn (noch) nicht geladen. Für about/changes/greeting/updateNotice u. a.
   * @param {string} path z. B. 'changes'
   * @param {string} [lang] Standard: aktuelle Sprache
   */
  get(path, lang = this.currentLang) {
    let value = this.translations;
    for (const key of path.split('.')) {
      if (value && typeof value === 'object') value = value[key]; else return undefined;
    }
    return value && typeof value === 'object' ? value[lang] : undefined;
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
