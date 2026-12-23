// @ts-check
// data-preload.js — Länder-Erkennung aus dem URL-Hash + frühes Preload der Startdaten
// Leaf-Modul ohne Abhängigkeiten: Länder-Erkennung (map.js, Tests) und Übernahme der früh gestarteten Fetches (fetchEarly).
// Die Fetches selbst startet ein Inline-Skript im <head> von index.html, damit sie beim Parsen laufen statt erst nach Auswertung von map.js.

// URL-Slug → ISO-Code (stimmt mit routing.js normalizeSlug + config.js COUNTRY_CODES überein)
export const SLUG_TO_CODE = /** @type {Record<string, string>} */ ({
  'germany': 'de', 'austria': 'at', 'switzerland': 'ch',
  'france': 'fr', 'netherlands': 'nl', 'belgium': 'be',
  'italy': 'it', 'spain': 'es', 'ukraine': 'ua',
  'denmark': 'dk', 'luxembourg': 'lu',
});

/**
 * Erkennt den ISO-Länder-Code aus dem URL-Hash.
 * '#/germany' → 'de', '#/germany/berlin/1,2' → 'de', '#/for-all' → null
 * @param {string} [hash]
 * @returns {string|null}
 */
export function detectCountryCodeFromURL(hash = window.location.hash) {
  if (!hash?.startsWith('#/')) return null;
  const firstSegment = hash.slice(2).split('/')[0].split('+')[0];
  return SLUG_TO_CODE[firstSegment] ?? null;
}

/**
 * Früh gestarteter Fetch: Das Inline-Skript ganz oben im <head> von index.html startet die Startdaten (markers.json bzw. spaces-{cc}.json)
 * und die Sprachdatei SOFORT beim Parsen mit hoher Priorität (vorher: dynamisch erzeugte <link rel=preload>, die erst nach ~1,3 s
 * losliefen, weil sie hinter ~40 Modul-Anfragen warteten) und legt die Promises in `window.__early[<url ohne './'>]` ab.
 * Hier wird so ein Fetch EINMAL übernommen — sonst (kein Inline-Skript, andere URL) normaler fetch().
 * @param {string} url z. B. './data/markers.json'
 * @param {RequestInit} [init]
 * @returns {Promise<Response>}
 */
export function fetchEarly(url, init) {
  const key = url.replace(/^\.\//, '');
  const early = /** @type {any} */ (globalThis).__early;
  const pending = early && early[key];
  if (pending) {
    delete early[key];
    return pending.catch(() => fetch(url, init));
  }
  return fetch(url, init);
}

/**
 * Die URLs, die das Inline-Skript in index.html früh startet — hier als Referenz für den Wächtertest (das Inline-Skript spiegelt SLUG_TO_CODE
 * und die Sprachwahl von i18n.js resolveLanguage; tests/data-preload.test.js hält beides gleich).
 * @param {string} [hash]
 * @param {string} [lang] bereits aufgelöste UI-Sprache
 * @returns {string[]}
 */
export function earlyUrls(hash = window.location.hash, lang = 'en') {
  const code = detectCountryCodeFromURL(hash);
  return [code ? `data/spaces-${code}.json` : 'data/markers.json', `data/lang.${lang}.json`];
}
