// @ts-check
// place.js — reine Regeln rund um Orte: Adress-Kürzel, Postleitzahl, Entfernung, HTML-Schutz (kein DOM, keine Importe).
// Gemeinsam genutzt von der Karte (config.js, routing.js) und den erzeugten Seiten (tools/pages/): gleiche Regel = gleiche Adresse.

/** Städte, deren Adresse englisch ist (#/germany/munich) */
export const CITY_ENGLISH = {
  'München': 'Munich', 'Köln': 'Cologne', 'Nürnberg': 'Nuremberg', 'Wien': 'Vienna', 'Zürich': 'Zurich', 'Genf': 'Geneva',
};

/** Text → Teil einer Adresse: „Frankfurt am Main“ → frankfurt-am-main, „Köln“ → koeln */
export function slug(/** @type {string} */ str) {
  return str.trim().toLowerCase()
    // Deutsche Umlaute zuerst (ae/oe/ue, nicht nur a/o/u via NFD)
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    // Andere Akzente via Unicode-Normalisierung (é→e, à→a, ç→c, ...)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
}

/** Wie slug(), aber mit englischem Stadtnamen, wo es einen gibt: „Köln“ → cologne */
export const citySlug = (/** @type {string} */ city) => slug(/** @type {Record<string, string>} */ (CITY_ENGLISH)[city] || city);

/**
 * Formatiert eine PLZ auf die landesspezifische Länge (mit führenden Nullen).
 * @param {string|number} plz
 * @param {string} country - Vollständiger Ländername (z.B. 'Germany')
 * @returns {string}
 */
export function zfill(plz, country) {
  const expectedLengths = { Germany: 5, Austria: 4, Belgium: 4, Switzerland: 4, Poland: 5, USA: 5, Italy: 5, Spain: 5, France: 5, Luxemburg: 4, Netherlands: 4, Ukraine: 5 };
  if (!plz) return '';   // unbekannt: nichts zeigen (nicht „00000“)
  const plzStr = String(plz);
  const expectedLength = expectedLengths[country] || plzStr.length;
  return plzStr.padStart(expectedLength, '0');
}

/**
 * Berechnet die Entfernung zwischen zwei Koordinaten (Haversine)
 * @param {number} lat1
 * @param {number} lon1
 * @param {number} lat2
 * @param {number} lon2
 * @returns {number} Entfernung in km
 */
export function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Escaped HTML-Zeichen für sichere Ausgabe
 * @param {string} text
 * @returns {string}
 */
export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Kurzer Name für eine Gruppe von Spaces: „in Hamburg“, wenn alle dort liegen, sonst „um“ eine Stadt: Infrage kommen die mit
 * vielen eigenen Spaces (bekannt: München statt Kirchseeon), davon zählt die mit den meisten in der Umgebung (mittendrin: Köln statt Aachen).
 * Ohne Zusatz („Frankfurt am Main“ → „Frankfurt“), der Platz ist knapp.
 * @param {Pick<import('./types.js').MakerSpace, 'loc'>[]} spaces @returns {{ city: string, isWhole: boolean }}
 */
export function groupPlace(spaces) {
  const AROUND_KM = 40;
  /** @type {Map<string, { own: number, near: number }>} */
  const cities = new Map();
  for (const { loc } of spaces) {
    const near = spaces.filter(({ loc: other }) => calculateDistance(+loc.lat, +loc.long, +other.lat, +other.long) <= AROUND_KM).length;
    const known = cities.get(loc.city);
    cities.set(loc.city, { own: (known?.own ?? 0) + 1, near: Math.max(known?.near ?? 0, near) });
  }
  const most = Math.max(...[...cities.values()].map(({ own }) => own));
  const [[city]] = [...cities].filter(([, { own }]) => own > most / 2).sort(([, a], [, b]) => b.near - a.near || b.own - a.own);
  return { city: city.replace(/ (am|an der|im|ob der|bei|\().*/, ''), isWhole: cities.size === 1 };
}
