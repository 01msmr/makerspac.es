// @ts-check
// data-preload.js — Übernahme der früh gestarteten Fetches (Leaf-Modul ohne Abhängigkeiten).
// Die Fetches selbst startet ein Inline-Skript im <head> von index.html, damit sie beim Parsen laufen statt erst nach Auswertung von map.js.

/**
 * Früh gestarteter Fetch: Das Inline-Skript ganz oben im <head> von index.html startet die Daten (spaces-all.json)
 * und die Sprachdatei SOFORT beim Parsen mit hoher Priorität (vorher: dynamisch erzeugte <link rel=preload>, die erst nach ~1,3 s
 * losliefen, weil sie hinter ~40 Modul-Anfragen warteten) und legt die Promises in `window.__early[<url ohne './'>]` ab.
 * Hier wird so ein Fetch EINMAL übernommen — sonst (kein Inline-Skript, andere URL) normaler fetch().
 * @param {string} url z. B. './data/spaces-all.json'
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
 * Adresse einer Sprachdatei samt Prüfsumme der Texte (`<html data-texts>`, setzt tools/build-site.js; lokal keine): Neuer Code bekommt so nie eine
 * alte Kopie aus dem Gerätespeicher, der Texte fehlen (stand dann als „filter.circleAround“ in der Seite).
 * @param {string} url
 */
export function withTexts(url) {
  const texts = globalThis.document?.documentElement?.dataset?.texts;
  return texts ? `${url}?v=${texts}` : url;
}

/**
 * Die URLs, die das Inline-Skript in index.html früh startet — hier als Referenz für den Wächtertest (das Inline-Skript spiegelt die
 * Sprachwahl von i18n.js resolveLanguage; tests/data-preload.test.js hält beides gleich).
 * @param {string} [lang] bereits aufgelöste UI-Sprache
 * @returns {string[]}
 */
export function earlyUrls(lang = 'en') {
  return ['data/spaces-all.json', withTexts(`data/lang.${lang}.json`)];
}
