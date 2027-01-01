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

/**
 * Länder — die eine Tabelle: Kürzel, Kartenmitte (Adresssuche ohne Pin), Postleitzahl (Muster, Beispiel, Länge für führende Nullen),
 * Sprache der Einbettung (ohne Angabe: Englisch). Schlüssel = Ländername wie in locations.json; Reihenfolge = Auswahlliste des Formulars.
 * @type {Record<string, { code: string, center: [number, number], postcode: [RegExp, string], pad?: number, lang?: string }>}
 */
export const COUNTRY = {
  Germany:     { code: 'de', center: [51.0, 10.0], postcode: [/^\d{5}$/, '10115'],         pad: 5, lang: 'de' },
  Austria:     { code: 'at', center: [47.5, 14.0], postcode: [/^\d{4}$/, '1010'],          pad: 4, lang: 'de' },
  Switzerland: { code: 'ch', center: [46.8,  8.2], postcode: [/^\d{4}$/, '8001'],          pad: 4, lang: 'de' },
  Belgium:     { code: 'be', center: [50.5,  4.5], postcode: [/^\d{4}$/, '9000'],          pad: 4, lang: 'nl' },
  Luxembourg:  { code: 'lu', center: [49.8,  6.1], postcode: [/^\d{4}$/, '1009'],          pad: 4 },
  Denmark:     { code: 'dk', center: [56.0, 10.0], postcode: [/^\d{4}$/, '2100'],          pad: 4, lang: 'da' },
  Netherlands: { code: 'nl', center: [52.3,  5.3], postcode: [/^\d{4} [A-Z]{2}$/, '2312 PG'],       pad: 4, lang: 'nl' },
  France:      { code: 'fr', center: [46.5,  2.0], postcode: [/^\d{5}$/, '75001'],         pad: 5, lang: 'fr' },
  Italy:       { code: 'it', center: [42.8, 12.6], postcode: [/^\d{5}$/, '39100'],         pad: 5, lang: 'it' },
  Spain:       { code: 'es', center: [40.2, -3.6], postcode: [/^\d{5}$/, '28001'],         pad: 5 },
  Poland:      { code: 'pl', center: [52.1, 19.4], postcode: [/^\d{2}-\d{3}$/, '80-268'],         pad: 5, lang: 'pl' },
  Ukraine:     { code: 'ua', center: [49.0, 32.0], postcode: [/^\d{5}$/, '02000'],         pad: 5, lang: 'uk' },
  Czechia:     { code: 'cz', center: [49.8, 15.5], postcode: [/^\d{3} \d{2}$/, '110 00'] },
};
const column = (/** @type {'code'|'postcode'} */ key) => Object.fromEntries(Object.entries(COUNTRY).map(([name, c]) => [name, c[key]]));
/** Ländername → Länderkürzel (klein) @type {Record<string, string>} */
export const COUNTRY_CODES = /** @type {any} */ (column('code'));
/** Postleitzahl je Land: Muster und Beispiel. Unbekannte Länder: alles zulässig @type {Record<string, [RegExp, string]>} */
export const POSTCODE_FORMATS = /** @type {any} */ (column('postcode'));

/** Land des Nutzers nach den Browser-Sprachen („de-AT“ → Austria, „de“ → Germany), nur eines aus `available` */
export function countryFromLanguages(/** @type {readonly string[]} */ languages, /** @type {string[]} */ available) {
  for (const lang of languages) {
    const [language, region] = lang.split('-');
    const code = (region || language || '').toLowerCase();
    const name = available.find(n => COUNTRY[n]?.code === code);
    if (name) return name;
  }
  return null;
}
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
  if (!plz) return '';   // unbekannt: nichts zeigen (nicht „00000“)
  const plzStr = String(plz);
  const expectedLength = COUNTRY[country]?.pad || plzStr.length;
  return plzStr.padStart(expectedLength, '0');
}

/** Entfernung in Metern */
export const distanceMeters = (/** @type {number} */ lat1, /** @type {number} */ lon1, /** @type {number} */ lat2, /** @type {number} */ lon2) => calculateDistance(lat1, lon1, lat2, lon2) * 1000;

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
 * Kopie eines Space für HTML-Vorlagen: alle eingesendeten Texte escaped (Popup, Liste, Embed bauen ihr HTML aus ihr — dort nie noch einmal
 * escapen). Rechnen, Suchen und `textContent` nehmen den Space selbst.
 * @template {Record<string, any>} T @param {T} space @returns {T}
 */
export function forHtml(space) {
  const esc = value => (typeof value === 'string' ? escapeHtml(value) : value);
  const all = object => object && Object.fromEntries(Object.entries(object).map(([key, value]) => [key, esc(value)]));
  const loc = all(space.loc);
  if (loc?.street) loc.street = all(space.loc.street);
  return /** @type {T} */ ({ ...space, name: esc(space.name), style: esc(space.style), events: esc(space.events), link: all(space.link), loc });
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
