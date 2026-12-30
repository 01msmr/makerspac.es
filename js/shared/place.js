// @ts-check
// place.js — reine Regeln rund um Orte: Adress-Kürzel, Postleitzahl, Entfernung, HTML-Schutz (kein DOM, keine Importe).
// Gemeinsam genutzt von der Karte (config.js, routing.js) und den erzeugten Seiten (tools/pages/): gleiche Regel = gleiche Adresse.

/**
 * Hausnummer mit Zusatz, für jede Anzeige: ein einzelner Buchstabe („3a“) und eine Folge mit Strich („15-17“, „12/1“) hängen direkt an,
 * Klammern und „/ …“ folgen nach einem Leerzeichen, eigene Begriffe nach Komma („3, Etage 1“). Komma oder Leerraum am Anfang der Daten zählt nicht.
 */
export function houseNumber(/** @type {string|number} */ number = '', /** @type {string} */ ext = '') {
  const base = String(number ?? '').trim(), add = String(ext ?? '').replace(/^[\s,]+/, '').trim();
  if (!base || !add) return base || add;
  if (/^\p{L}$|^[-–/]\S/u.test(add)) return base + add;
  return `${base}${/^[(/]/.test(add) ? ' ' : ', '}${add}`;
}

/** Städte, deren Adresse englisch ist (#/germany/munich) */
export const CITY_ENGLISH = {
  'München': 'Munich', 'Köln': 'Cologne', 'Nürnberg': 'Nuremberg', 'Wien': 'Vienna', 'Zürich': 'Zurich', 'Genf': 'Geneva',
};

/** Ländername wie in locations.json → Länderkürzel (klein); hier, weil auch tools/build-spaces.js es ohne Browser braucht @type {Record<string, string>} */
export const COUNTRY_CODES = {
  'Germany':     'de',
  'Austria':     'at',
  'Switzerland': 'ch',
  'France':      'fr',
  'Netherlands': 'nl',
  'Belgium':     'be',
  'Italy':       'it',
  'Spain':       'es',
  'Ukraine':     'ua',
  'Denmark':     'dk',
  'Poland':      'pl',
  'Czechia':     'cz',
  'Luxembourg':  'lu',
};

/** Postleitzahl je Land: Muster und Beispiel. Unbekannte Länder: alles zulässig @type {Record<string, [RegExp, string]>} */
export const POSTCODE_FORMATS = {
  Germany: [/^\d{5}$/, '10115'], Austria: [/^\d{4}$/, '1010'], Switzerland: [/^\d{4}$/, '8001'], Belgium: [/^\d{4}$/, '9000'],
  Luxembourg: [/^\d{4}$/, '1009'], Denmark: [/^\d{4}$/, '2100'], Netherlands: [/^\d{4} [A-Z]{2}$/, '2312 PG'], France: [/^\d{5}$/, '75001'],
  Italy: [/^\d{5}$/, '39100'], Spain: [/^\d{5}$/, '28001'], Poland: [/^\d{2}-\d{3}$/, '80-268'], Ukraine: [/^\d{5}$/, '02000'], Czechia: [/^\d{3} \d{2}$/, '110 00'],
};
/** Eingabe in die Schreibweise des Landes: „2312pg“ → „2312 PG“, „80268“ → „80-268“ */
export function normalizePostcode(/** @type {string} */ plz, /** @type {string} */ country) {
  const text = plz.trim();
  if (country === 'Netherlands') return text.toUpperCase().replace(/^(\d{4})\s*([A-Z]{2})$/, '$1 $2');
  if (country === 'Poland') return text.replace(/^(\d{2})\s*(\d{3})$/, '$1-$2');
  if (country === 'Czechia') return text.replace(/^(\d{3})\s*(\d{2})$/, '$1 $2');
  return text;
}
export const isPostcode = (/** @type {string} */ plz, /** @type {string} */ country) => POSTCODE_FORMATS[country]?.[0].test(plz) ?? true;
/** Hausnummer: nur Ziffern (leer erlaubt); Buchstaben und Bereiche gehören in den Adresszusatz */
export const isHouseNumber = (/** @type {string} */ number) => /^\d*$/.test(number);

/** Für den Vergleich in der Suche: klein und ohne Akzente („Gdansk“ findet „Gdańsk“, „lodz“ findet „Łódź“; ł zerlegt NFD nicht) */
export const foldText = (/** @type {string} */ text) => text.toLowerCase().replaceAll('ł', 'l').replaceAll('ß', 'ss').normalize('NFD').replace(/\p{M}/gu, '');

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
 * Größere Städte, etwa nach Einwohnern (ab rund 50.000): bekannt genug, um eine Gegend zu benennen. Neue Stadt mit einem Space → hier einreihen;
 * fehlt sie, heißt die Gruppe nur seltener nach ihr. Brandenburg fehlt mit Absicht (klingt nach dem Land). Kurzform wie `shortCity`.
 */
const LARGER_CITIES = ('Berlin,Kyiv,Wien,Hamburg,München,Köln,Frankfurt,Stuttgart,Düsseldorf,Leipzig,Dortmund,Essen,Bremen,Dresden,Hannover,Nürnberg,Zürich,Bochum,Wuppertal,'
  + 'Bielefeld,Bonn,Münster,Mannheim,Karlsruhe,Graz,Wiesbaden,Gent,Gelsenkirchen,Aachen,Braunschweig,Kiel,Chemnitz,Eindhoven,Halle,Magdeburg,Groningen,Freiburg,'
  + 'Krefeld,Mainz,Erfurt,Linz,Rostock,Kassel,Potsdam,Nijmegen,Saarbrücken,Hamm,Ludwigshafen,Oldenburg,Osnabrück,Arnhem,Leverkusen,Heidelberg,Darmstadt,Solingen,'
  + 'Salzburg,Regensburg,Paderborn,Neuss,Ingolstadt,Luxembourg,Bern,Fürth,Innsbruck,Heilbronn,Ulm,Würzburg,Leiden,Winterthur,Aalborg,Bottrop,Reutlingen,Erlangen,'
  + 'Koblenz,Recklinghausen,Trier,Jena,Bolzano-Bozen,Klagenfurt,Siegen,Gütersloh,Hildesheim,Hanau,Schwerin,Flensburg,Esslingen,Ludwigsburg,Gießen,Tübingen,Mechelen,'
  + 'Konstanz,Worms,Minden,St. Gallen,Rheine,Wilhelmshaven,Aschaffenburg,Bocholt,Kempten,Fulda,Dinslaken,Rosenheim,Nieuwegein,Neubrandenburg,'
  + 'Friedrichshafen,Offenburg,Neu-Ulm,Greifswald,Stralsund,St. Pölten,Lingen,Ibbenbüren,Böblingen,Ravensburg').split(',');

/** „Frankfurt am Main“ → „Frankfurt“, „Berlin-Moabit“ → „Berlin“, „JP Nijmegen“ (Rest der Postleitzahl) → „Nijmegen“ @param {string} city */
function shortCity(city) {
  const name = city.replace(/^[A-Z]{2} /, '').replace(/ (am|an der|im|ob der|bei|\().*/, ''), [main] = name.split('-');
  return !LARGER_CITIES.includes(name) && LARGER_CITIES.includes(main) ? main : name;
}

/**
 * Kurzer Name für eine Gruppe von Spaces: „in Hamburg“, wenn alle dort liegen, sonst „um“ die größte Stadt, die mindestens halb so viele
 * eigene Spaces hat wie der Ort mit den meisten (Köln statt Aachen, Nürnberg statt Fürth, Neubrandenburg statt Beggerow).
 * Ist keine bekannte dabei, der Ort mit den meisten; hat auch dort jeder nur einen, bleibt der Name leer.
 * @param {Pick<import('./types.js').MakerSpace, 'loc'>[]} spaces @returns {{ city: string, isWhole: boolean }}
 */
export function groupPlace(spaces) {
  /** @type {Map<string, number>} */
  const cities = new Map();
  for (const { loc } of spaces) {
    const name = shortCity(loc.city);
    cities.set(name, (cities.get(name) ?? 0) + 1);
  }
  const [[first, most]] = [...cities].sort(([, a], [, b]) => b - a);
  if (cities.size === 1) return { city: first, isWhole: true };
  const largest = LARGER_CITIES.find(name => (cities.get(name) ?? 0) >= most / 2);
  return { city: largest ?? (most > 1 ? first : ''), isWhole: false };
}

/**
 * „23 um München“, „9 in Hamburg“, liegen dort noch weitere „9 von 12 in Hamburg“, ohne bekannte Stadt „2 in dieser Gegend“ (Chip und Titel der Namensliste)
 * @param {Pick<import('./types.js').MakerSpace, 'loc'>[]} spaces @param {number} count
 * @param {(key: string) => string | undefined} t @param {(city: string) => string} [escape]
 * @param {Pick<import('./types.js').MakerSpace, 'loc'>[]} [onMap] alle Spaces mit Pin
 */
export function groupLabel(spaces, count, t, escape = city => city, onMap = []) {
  const { city, isWhole } = groupPlace(spaces);
  const total = isWhole ? onMap.filter(({ loc }) => shortCity(loc.city) === city).length : 0;
  const text = t(total > count ? 'filter.circleInOf' : isWhole ? 'filter.circleIn' : city ? 'filter.circleAround' : 'filter.circleArea') || city;
  return `${count} ${text.replace('{total}', String(total)).replace('{city}', escape(city))}`;
}

/** Die Marke im sichtbaren HTML hervorheben (.brand; nicht in Tags/Attributen und nicht in <pre>) */
export const brand = (html) => html.split(/(<pre[\s\S]*?<\/pre>)/)
  .map((part, i) => (i % 2 ? part : part.replace(/makerspac\.es(?![^<>]*>)/g, '<span class="brand">makerspac.es</span>'))).join('');
