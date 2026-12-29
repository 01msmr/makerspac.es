// tools/lib/city-alt.js — andere Schreibweisen eines Orts für die Suche, aus der Ortstabelle data/plz.json (`alias`: „UA Київ“ → ['Kyiv', 'Kiew', …]).
import { foldText } from '../../js/shared/place.js';

/**
 * Gesucht wird unter jeder Schreibweise (der Space heißt „Kyiv“, die Tabelle „Київ“); ohne Treffer unter den Teilen eines Doppelnamens
 * („Bolzano-Bozen“, „Stuttgart-Wangen“). @param {Record<string, string[]>} alias @param {string} code Länderkürzel groß @param {string} city
 * @returns {string[]} ohne den Namen selbst; leer, wenn die Tabelle keine andere Schreibweise kennt
 */
export function cityAltOf(alias, code, city) {
  const entries = Object.entries(alias).filter(([key]) => key.startsWith(`${code} `)).map(([key, others]) => [key.slice(3), ...others]);
  for (const name of [city, ...city.split('-')].map(foldText)) {
    const found = entries.filter(all => foldText(all[0]) === name);
    const hits = found.length ? found : entries.filter(all => all.some(other => foldText(other) === name));
    if (hits.length) return [...new Set(hits.flat())].filter(other => other !== city);
  }
  return [];
}
