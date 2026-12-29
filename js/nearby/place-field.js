// @ts-check
// place-field.js — Feld „PLZ oder Ort“ im Umkreis-Menü (nearest-mode.js): Vorschläge von vorn aus data/plz.json (DE, AT, CH, NL; tools/build-plz.js),
// geladen beim ersten Tippen. Ohne Tabelle oder ohne Treffer sucht Enter wie bisher über den Ortsdienst.

/** Zeile der Tabelle @typedef {[string, string, number, number]} Row PLZ, Ort, Breite, Länge */
/** @typedef {Record<string, any>} Table Länderkürzel (groß) → Row[]; dazu `alias`: „DE München“ → andere Schreibweisen („Munich“, „Мюнхен“) */
/** @typedef {{ country: string, plz: string, place: string, alias: string, more: number, lat: number, lng: number }} Hit `alias` = getroffene andere Schreibweise, sonst leer */

const LIMIT = 5;   // Zeilen im Menü-Feld; die Auswahl an der Suche zeigt alle
const SAME_TOWN_KM = 20;   // gleichnamige Zeilen näher beieinander sind ein Ort, sonst zwei („Buch“ gibt es mehrfach)
const PREFIX = { D: 'DE', DE: 'DE', A: 'AT', AT: 'AT', CH: 'CH', NL: 'NL' };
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
  const prefix = /^\s*(DE|D|AT|A|CH|NL)(?:\s*-\s*|\s+|(?=\d))/i.exec(query);
  const rest = query.slice(prefix?.[0].length ?? 0).trim();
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
      if (digits && !row[0].startsWith(digits)) continue;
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
  const exact = (/** @type {Hit} */ h) => Number(digits ? h.plz === digits : formsOf(h.alias || h.place).includes(name));
  return hits
    .sort((a, b) => exact(b) - exact(a) || rank(a) - rank(b) || (digits ? 0 : b.more - a.more) || a.key.localeCompare(b.key))
    .slice(0, limit)
    .map(({ key, ...hit }) => hit);
}

/** Quellenangabe der Tabelle (CC BY 4.0) */
const credit = () => {
  const link = Object.assign(document.createElement('a'), { className: 'nearest-place-credit', href: 'https://www.geonames.org/', target: '_blank', rel: 'noopener', textContent: '© GeoNames' });
  link.addEventListener('mousedown', e => e.preventDefault());
  return link;
};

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

/**
 * @param {{ value: string, label: string, preferred: () => string[], pick: (hit: Hit) => void, search: (query: string) => void, close: () => void }} o
 * @returns {HTMLElement}
 */
export function placeField({ value, label, preferred, pick, search, close }) {
  const field = Object.assign(document.createElement('div'), { className: 'nearest-place' });
  const input = Object.assign(document.createElement('input'), { type: 'text', value, placeholder: label, autocomplete: 'off', size: 12 });
  input.setAttribute('aria-label', label);
  const options = Object.assign(document.createElement('div'), { className: 'nearest-place-hits' });
  options.setAttribute('role', 'listbox');
  /** @type {Hit[]} */
  let hits = [];
  let marked = -1, asked = '';

  const mark = (/** @type {number} */ i) => {
    marked = i;
    [...options.children].forEach((row, n) => {
      row.classList.toggle('active', n === i);
      row.setAttribute('aria-selected', String(n === i));
    });
  };
  const show = (/** @type {Hit[]} */ next) => {
    hits = next;
    options.replaceChildren(...hits.map((hit, i) => {
      const row = Object.assign(document.createElement('div'), { className: 'filter-popover-item' });
      row.setAttribute('role', 'option');
      const flag = Object.assign(document.createElement('span'), { className: `fi fi-${hit.country.toLowerCase()}` });
      const text = document.createElement('span');
      text.textContent = `${hit.plz} ${hit.place}${hit.alias ? ` (${hit.alias})` : ''}${hit.more ? ` +${hit.more}` : ''}`;
      row.append(flag, ' ', text);
      row.addEventListener('mousedown', e => e.preventDefault());   // das Feld behält den Fokus
      row.addEventListener('click', e => { e.stopPropagation(); pick(hits[i]); });
      return row;
    }), ...(hits.length ? [credit()] : []));
    field.parentElement?.classList.toggle('is-suggesting', !!hits.length);   // solange weichen die Größen
    mark(-1);
  };
  const update = async () => {
    const query = asked = input.value.trim();
    const table = await load(query);
    if (asked === query) show(suggest(table, query, preferred(), LIMIT));
  };

  input.addEventListener('input', update);
  input.addEventListener('focus', () => input.select());
  input.addEventListener('keydown', async (e) => {
    e.stopPropagation();   // Pfeiltasten gehören dem Feld
    const query = input.value.trim();
    if (e.key === 'Escape') { if (hits.length) { input.value = asked = ''; show([]); } else close(); }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) {
      e.preventDefault();
      mark((marked + (e.key === 'ArrowDown' ? 1 : marked < 0 ? 0 : -1) + hits.length) % hits.length);
    }
    if (e.key !== 'Enter' || !query) return;
    const table = await load(query);
    const hit = (asked === query && hits[marked]) || suggest(table, query, preferred())[0];   // ohne Markierung der erste
    if (hit) pick(hit); else search(query);
  });
  field.append(input, options);
  return field;
}
