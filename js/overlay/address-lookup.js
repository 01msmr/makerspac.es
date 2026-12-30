// @ts-check
// address-lookup.js — Adressdaten nachschlagen (kein DOM): Orte, Postleitzahlen, Straßen, Koordinaten ↔ Adresse.
// Zwei freie Dienste ohne Schlüssel: OpenPLZ (DE/AT/CH, vollständige PLZ-Listen) und Photon (OpenStreetMap, alle Länder, Suche nach Wortanfang).
// `country` ist überall der Ländercode („de“) oder undefined (= nicht eingrenzen). Netzfehler → leeres Ergebnis, nie eine Ausnahme.

/** @typedef {[number, number]} LatLng */
import { appContext } from '../shared/app-context.js';

/** @typedef {{ geometry: { coordinates: [number, number] }, properties: Record<string, string> }} PhotonFeature */

/** @type {Record<string, { name: string, center: LatLng }>} Länder des Formulars; `center`: Suche von hier aus, solange kein Pin gesetzt ist */
const COUNTRIES = {
  de: { name: 'Germany',     center: [51.0, 10.0] },
  at: { name: 'Austria',     center: [47.5, 14.0] },
  ch: { name: 'Switzerland', center: [46.8,  8.2] },
  fr: { name: 'France',      center: [46.5,  2.0] },
  nl: { name: 'Netherlands', center: [52.3,  5.3] },
  be: { name: 'Belgium',     center: [50.5,  4.5] },
  dk: { name: 'Denmark',     center: [56.0, 10.0] },
  ua: { name: 'Ukraine',     center: [49.0, 32.0] },
  lu: { name: 'Luxembourg',  center: [49.8,  6.1] },
  it: { name: 'Italy',       center: [42.8, 12.6] },
  es: { name: 'Spain',       center: [40.2, -3.6] },
  pl: { name: 'Poland',      center: [52.1, 19.4] },
  cz: { name: 'Czechia',     center: [49.8, 15.5] },
};
const OPENPLZ_COUNTRIES = ['de', 'at', 'ch'];
const OPENPLZ_MAX_PAGES = 5;
const PHOTON_LANGS = ['de', 'en', 'fr', 'it'];
const PLACE_TYPES = ['city', 'town', 'village', 'municipality', 'borough', 'suburb'];

/** „Germany“ → „de“ */
export const countryCode = name => Object.keys(COUNTRIES).find(code => COUNTRIES[code].name === name);

const distinct = values => [...new Set(values.filter(Boolean))];
const distinctSorted = values => distinct(values).sort((a, b) => a.localeCompare(b));
const same = (a, b) => a?.toLowerCase() === b.toLowerCase();

// ─── Die beiden Dienste ───────────────────────────────────────────────────────

/** @returns {Promise<PhotonFeature[]>} Treffer, auf das Land eingegrenzt */
async function photon(params, country) {
  const lang = appContext.i18n?.getLanguage?.();
  try {
    const res = await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({ lang: PHOTON_LANGS.includes(lang) ? lang : 'en', ...params })}`);
    const features = res.ok ? (await res.json()).features || [] : [];
    return country ? features.filter(f => same(f.properties.countrycode, country)) : features;
  } catch { return []; }
}

/** Photon bevorzugt Treffer in der Nähe: Pin, sonst Landesmitte */
function near(pin, country) {
  const center = pin ?? COUNTRIES[country]?.center;
  return center ? { lat: String(center[0]), lon: String(center[1]) } : {};
}

/** @returns {Promise<{ name: string, postalCode: string }[] | null>} null = Land nicht dabei oder Dienst nicht erreichbar → Photon fragen */
async function openPlz(country, params, maxPages = 1) {
  if (!OPENPLZ_COUNTRIES.includes(country)) return null;
  const page = n => fetch(`https://openplzapi.org/${country}/Localities?${new URLSearchParams({ ...params, ...(n > 1 && { page: String(n) }) })}`);
  try {
    const first = await page(1);
    if (!first.ok) return null;
    const items = await first.json();
    if (!Array.isArray(items)) return [];
    const pages = Math.min(Number(first.headers.get('x-total-pages')) || 1, maxPages);
    for (let n = 2; n <= pages; n++) {
      const next = await page(n).catch(() => null);
      if (!next) break;
      if (next.ok) items.push(...await next.json());
    }
    return items;
  } catch { return null; }
}

// ─── Vorschläge und Ergänzungen fürs Formular ─────────────────────────────────

/** Orte, die mit `query` beginnen */
export async function citiesLike(query, { country, pin }) {
  // Ortsart hier statt per osm_tag in der Anfrage filtern (Photon kodiert den Parameter eigenwillig)
  const features = await photon({ q: query, limit: '50', ...near(pin, country) }, country);
  return distinctSorted(features.map(f => f.properties).filter(p => p.osm_key === 'place' && PLACE_TYPES.includes(p.osm_value)).map(p => p.name));
}

/** Alle Postleitzahlen eines Orts */
export async function postcodesOfCity(city, country) {
  const localities = await openPlz(country, { name: city, pageSize: '50' }, OPENPLZ_MAX_PAGES);
  if (localities) return distinctSorted(localities.filter(l => same(l.name, city)).map(l => l.postalCode));

  // Photon kennt keine Liste je Ort: erst den Ort suchen, dann in seiner Nähe alles mit den gleichen ersten drei Ziffern
  const inCity = ({ properties: p }) => [p.city, p.name, p.town, p.village].some(name => same(name, city));
  const hits = await photon({ q: city, limit: '150' }, country);
  const found = distinct(hits.filter(inCity).map(f => f.properties.postcode));
  const center = hits.find(({ properties: p }) => p.osm_key === 'place' && [p.name, p.town, p.village].some(name => same(name, city))) ?? hits[0];
  if (found.length && center?.geometry?.coordinates) {
    const [lon, lat] = center.geometry.coordinates;
    const prefix = found[0].slice(0, 3);
    const more = await photon({ q: prefix, limit: '50', lat: String(lat), lon: String(lon) }, country);
    found.push(...more.filter(inCity).map(f => f.properties.postcode).filter(code => code?.startsWith(prefix)));
  }
  return distinctSorted(found);
}

/** Postleitzahlen, die mit diesen Ziffern beginnen */
export async function postcodesLike(digits, country) {
  const codes = (await openPlz(country, { postalCode: digits, pageSize: '50' }))?.map(l => l.postalCode)
    ?? (await photon({ q: digits, limit: '20' }, country)).map(f => f.properties.postcode);
  return distinctSorted(codes.filter(code => code?.startsWith(digits)));
}

/** Orte zu einer Postleitzahl */
export async function citiesOfPostcode(postcode, country) {
  return distinct((await openPlz(country, { postalCode: postcode, pageSize: '5' }))?.map(l => l.name)
    ?? (await photon({ q: postcode, limit: '10' }, country)).map(f => f.properties.city || f.properties.name));
}

/** Straßen, die mit `query` beginnen; mit PLZ nur aus deren Gebiet, sonst nach Ort (der Ort zählt nicht, wenn ein Pin die Gegend vorgibt) */
export async function streetsLike(query, { city, postcode, country, pin }) {
  const features = await photon({ q: query, limit: '50', osm_tag: 'highway', ...near(pin, country) }, country);
  return distinctSorted(features.map(f => f.properties).filter(p =>
    (!postcode || p.postcode === postcode) && (pin || !city || !p.city || p.city.toLowerCase().includes(city.toLowerCase()))).map(p => p.name));
}

/** Mögliche Postleitzahlen einer Straße, wahrscheinlichste zuerst */
export async function postcodesOfStreet({ street, number, city, country }) {
  const features = await photon({ q: [number, street, city].filter(Boolean).join(' '), limit: '5' }, country);
  return distinct(features.map(f => f.properties.postcode));
}

// ─── Koordinaten ↔ Adresse ────────────────────────────────────────────────────

/** @param {string} address @param {{ lat: number, lng: number }} [near] @returns {Promise<LatLng | null>} */
export async function coordsOf(address, near) {
  // near: bei Mehrdeutigem gewinnt der Treffer in der Nähe (10115 gibt es auch in New York)
  const [hit] = await photon({ q: address, limit: '1', ...(near && { lat: String(near.lat), lon: String(near.lng) }) });
  if (!hit) return null;
  const [lon, lat] = hit.geometry.coordinates;
  return [lat, lon];
}

/** @returns {Promise<{ street?: string, number?: string, postcode?: string, city?: string, country: string } | null>} `country` = Name im Formular („Germany“, sonst „other“) */
export async function addressAt([lat, lon]) {
  try {
    const res = await fetch(`https://photon.komoot.io/reverse?lon=${lon}&lat=${lat}`);
    const p = res.ok ? (await res.json()).features?.[0]?.properties : null;
    if (!p) return null;
    return {
      street: p.street, number: p.housenumber, postcode: p.postcode,
      city: p.city || p.town || p.village || p.municipality,
      country: COUNTRIES[p.countrycode?.toLowerCase()]?.name ?? 'other',
    };
  } catch { return null; }
}
