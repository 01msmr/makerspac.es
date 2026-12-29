// @ts-check
// place-table.js — Orte zur Eingabe (place-picker.js): Vorschläge von vorn aus der Ortstabelle (alle Länder mit Spaces; tools/build-plz.js → data/plz.json,
// tools/split-plz.js → data/plz/), in Teilen geladen. Ohne DOM; die Werkzeuge nutzen `fold`, `shardOf`, `spellingsOf`. Quelle: © GeoNames (CC BY 4.0).

/** Zeile der Tabelle @typedef {[string, string, number, number]} Row PLZ, Ort, Breite, Länge */
/** @typedef {Record<string, any>} Table Länderkürzel (groß) → Row[]; dazu `alias`: „DE München“ → andere Schreibweisen („Munich“, „Мюнхен“) */
/** @typedef {{ country: string, plz: string, place: string, alias: string, more: number, lat: number, lng: number }} Hit `alias` = getroffene andere Schreibweise, sonst leer */

const SAME_TOWN_KM = 20;   // gleichnamige Zeilen näher beieinander sind ein Ort, sonst zwei („Buch“ gibt es mehrfach)
const PREFIX = { D: 'DE', DE: 'DE', A: 'AT', AT: 'AT', CH: 'CH', NL: 'NL', B: 'BE', BE: 'BE', L: 'LU', LU: 'LU', DK: 'DK', I: 'IT', IT: 'IT', PL: 'PL', UA: 'UA' };
/** Polnische PLZ ohne Strich vergleichen: „59-700“ = „59700“ */
export const plain = (/** @type {string} */ plz) => plz.replace('-', '');
export const fold = (/** @type {string} */ text) => text.toLowerCase().replaceAll('ß', 'ss').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\bsankt\b/g, 'st');
/** Schreibweisen eines Ortsnamens: „munchen“ und „muenchen“ @type {Map<string, string[]>} */
const spellings = new Map();
const formsOf = (/** @type {string} */ place) => {
  let forms = spellings.get(place);
  if (!forms) spellings.set(place, forms = [fold(place), fold(place.toLowerCase().replace(/[äöü]/g, c => ({ ä: 'ae', ö: 'oe', ü: 'ue' })[/** @type {'ä'} */ (c)]))]);
  return forms;
};

const km = (/** @type {Row} */ a, /** @type {Row} */ b) => 111 * Math.hypot(a[2] - b[2], (a[3] - b[3]) * Math.cos(a[2] * Math.PI / 180));   // auf kurze Strecken genau genug

/** Teilt Zeilen eines Namens in Orte @param {Row[]} rows @returns {Row[][]} */
function towns(rows) {
  /** @type {Row[][]} */
  let groups = [];
  for (const row of rows) {
    const near = groups.filter(group => group.some(other => km(row, other) <= SAME_TOWN_KM));
    groups = [...groups.filter(group => !near.includes(group)), [...near.flat(), row]];
  }
  return groups;
}

/** Zentralste PLZ eines Ortes: die dem Mittelpunkt aller seiner PLZ am nächsten liegt @param {Row[]} rows @returns {Row} */
function central(rows) {
  const mean = (/** @type {2 | 3} */ i) => rows.reduce((sum, row) => sum + row[i], 0) / rows.length;
  const middle = /** @type {Row} */ (['', '', mean(2), mean(3)]);
  return rows.reduce((best, row) => (km(row, middle) < km(best, middle) ? row : best));
}

/** `D-89290`, `CH 80`, `89290 Buch`, `1234 AB`, `Ulm` @param {string} query */
export function parseQuery(query) {
  const prefix = /^\s*(DE|D|AT|A|CH|NL|BE|B|LU|L|DK|IT|I|PL|UA)(?:\s*-\s*|\s+|(?=\d))/i.exec(query);
  const rest = query.slice(prefix?.[0].length ?? 0).trim().replace(/^(\d{2})-(\d{0,3})(?!\d)/, '$1$2');
  const [, digits = '', tail = ''] = /^(\d{1,5})(?!\d)(.*)$/.exec(rest) ?? [];
  const name = fold(digits ? tail.replace(/^\s*[A-Z]{2}\s*$/i, '') : rest);
  return { country: prefix ? PREFIX[/** @type {keyof typeof PREFIX} */ (prefix[1].toUpperCase())] : '', digits, name };
}

/**
 * Vorschläge ab 3 Ziffern oder Buchstaben (ein Ort mit zwei Buchstaben zählt vollständig). Vollständige PLZ und genaue Ortsnamen zuerst, dann die
 * bevorzugten Länder.
 * @param {Table} table @param {string} query @param {string[]} [preferred] Länderkürzel in Rangfolge @param {number} [limit] @returns {Hit[]}
 */
export function suggest(table, query, preferred = [], limit = Infinity) {
  const { country, digits, name } = parseQuery(query);
  if (digits ? digits.length < 3 : name.length < 2 || /\d/.test(name)) return [];
  const short = !digits && name.length < 3;
  const { alias: aliases = {}, ...countries } = table;
  const starts = (/** @type {string} */ place) => formsOf(place).some(form => form.startsWith(name));
  /** Treffer je PLZ (bei Ziffern) bzw. je Ortsname (ohne Ziffern) @type {Map<string, { country: string, alias: string, rows: Row[] }>} */
  const found = new Map();
  for (const [code, rows] of /** @type {[string, Row[]][]} */ (Object.entries(countries))) {
    if (country && code !== country) continue;
    for (const row of rows) {
      if (digits && !plain(row[0]).startsWith(digits)) continue;
      let alias = '';
      if (short && !formsOf(row[1]).includes(name)) continue;
      if (name && !starts(row[1])) {
        const others = /** @type {string[]} */ (aliases[`${code} ${row[1]}`] ?? []).filter(starts);
        alias = others.find(other => formsOf(other).includes(name)) ?? others[0] ?? '';
        if (!alias) continue;
      }
      const key = `${code} ${digits ? row[0] : row[1]}`;
      if (!found.has(key)) found.set(key, { country: code, alias, rows: [] });
      found.get(key)?.rows.push(row);
    }
  }
  const hits = [...found.values()].flatMap(({ country: code, alias, rows }) => (digits ? [rows] : towns(rows)).map(same => {
    const [plz, place, lat, lng] = digits ? same[0] : central(same);
    return { key: `${code} ${digits ? plz : place} ${plz}`, country: code, plz, place, alias, more: same.length - 1, lat, lng };
  }));
  const rank = (/** @type {Hit} */ h) => { const i = preferred.indexOf(h.country); return i < 0 ? preferred.length : i; };
  const exact = (/** @type {Hit} */ h) => Number(digits ? plain(h.plz) === digits : formsOf(h.alias || h.place).includes(name));
  return hits
    .sort((a, b) => exact(b) - exact(a) || rank(a) - rank(b) || (digits ? 0 : b.more - a.more) || a.key.localeCompare(b.key))
    .slice(0, limit)
    .map(({ key, ...hit }) => hit);
}

/** Teil der Tabelle: die ersten 2 Zeichen (tools/split-plz.js teilt genauso) */
export const shardOf = (/** @type {string} */ text) => [...text.slice(0, 2)].map(c => c.codePointAt(0)?.toString(16)).join('-');

/** Alle Schreibweisen eines Orts der Tabelle, gefaltet */
export const spellingsOf = (/** @type {string} */ place, /** @type {string[]} */ aliases = []) => [place, ...aliases].flatMap(formsOf);

/** @type {Map<string, Promise<any>>} */
const files = new Map();
const json = (/** @type {string} */ url) => {
  let file = files.get(url);
  if (!file) files.set(url, file = fetch(url).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).catch(() => { files.delete(url); return null; }));
  return file;
};

/** Der Teil der Tabelle zur Eingabe; leer, wenn es dazu nichts gibt oder das Netz fehlt @returns {Promise<Table>} */
export async function load(/** @type {string} */ query) {
  const { digits, name } = parseQuery(query), key = digits || name;
  if (key.length < 2) return {};
  const shard = shardOf(key), known = /** @type {string[] | null} */ (await json('data/plz/index.json'));
  return known?.includes(shard) ? await json(`data/plz/${shard}.json`) ?? {} : {};
}
