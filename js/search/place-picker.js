// @ts-check
// place-picker.js — Ortsknopf an der Suche: passt die Eingabe zu PLZ oder Ort, steht er direkt dahinter (ein Treffer: Fadenkreuz, startet sofort; mehrere: ▾ öffnet „Umkreis um …“).
// Die Suche selbst filtert unverändert. Lazy aus search-header.js (ab dem 2. Zeichen).
// Beginnt die Eingabe mit „/“, steht an derselben Stelle die Auswahl der Befehle (commands.js), gleich offen.

import AppConfig from '../shared/config.js';
import { appContext, tr } from '../shared/app-context.js';
import { load, parseQuery, plain, suggest } from '../nearby/place-table.js';

/** @typedef {import('../nearby/place-table.js').Hit} Hit */
/** Befehle im Suchfeld @typedef {{ title: () => string, match: (value: string) => readonly string[], describe: (name: string) => string, run: (name: string) => void }} Commands */

const PAGE = 10;   // so viele Orte sind zu sehen; Rollen springt um so viele
const MIN_PAGE = 3;
const t = (/** @type {string} */ key) => tr(`nearbySpaces.${key}`);

/** Länder, deren Orte zuerst kommen: das gefilterte, sonst das um die Kartenmitte */
function preferred() {
  const map = appContext.map, centre = map?.getCenter();
  const far = (/** @type {any} */ s) => AppConfig.calculateDistance(centre.lat, centre.lng, s.loc.lat, s.loc.long);
  const nearest = centre && (appContext.locations ?? []).reduce((/** @type {any} */ best, /** @type {any} */ s) => (!best || far(s) < far(best) ? s : best), null);
  return [appContext.routingManager?._activeCountryFilter, nearest?.loc.country].filter(Boolean)
    .map(name => String(AppConfig.getCountryCode(name)).toUpperCase());
}

/** Vollständige PLZ mit genau einem Ort: Enter genügt @param {string} query @param {Hit[]} hits */
function isComplete(query, hits) {
  const { digits } = parseQuery(query);
  return hits.length === 1 && !!digits && plain(hits[0].plz) === digits;
}

/** Wohin die Auswahl aufgeht: am Handy und Tablet steht die Suche unten, also nach oben; der Pfeil zeigt dieselbe Richtung @param {Element} anchor */
function placeAt(anchor) {
  const box = anchor.getBoundingClientRect(), screen = window.visualViewport?.height ?? window.innerHeight;
  return { box, screen, above: box.top > screen - box.bottom };
}

/**
 * Zeichen am Knopf, für Suchfeld und Pille gleich: ein Treffer = Fadenkreuz (Tippen startet den Umkreis), mehrere = Pfeil zur Auswahl
 * @param {HTMLElement} arrow @param {Hit[]} hits @param {boolean} above Auswahl geht nach oben auf
 */
function mark(arrow, hits, above) {
  const one = hits.length === 1;
  if (one) arrow.replaceChildren(Object.assign(document.createElement('i'), { className: AppConfig.icons.ui.locationArrow }));
  else arrow.textContent = above ? '▴' : '▾';
  if (one) arrow.removeAttribute('aria-haspopup'); else arrow.setAttribute('aria-haspopup', 'listbox');
}

/** Eine Zeile der Auswahl @param {(string | Node)[]} content @param {() => void} onClick */
function menuRow(content, onClick) {
  const row = Object.assign(document.createElement('button'), { type: 'button', className: 'place-picker-row' });
  row.setAttribute('role', 'option');
  row.append(...content);
  row.addEventListener('click', onClick);
  return row;
}

/** @param {string} asked Eingabe @param {Hit[]} hits @param {(hit: Hit) => void} onPick */
const placeRows = (asked, hits, onPick) => hits.map(hit => {
  const flag = Object.assign(document.createElement('span'), { className: `fi fi-${hit.country.toLowerCase()}` });
  const alias = hit.alias ? ` (${hit.alias})` : '';
  // Ortsname mit mehreren PLZ: nur der Name (eine PLZ plus „+13“ versteht niemand). Bei Ziffern heißt „+N“: weitere Orte dieser PLZ
  return menuRow([flag, !parseQuery(asked).digits && hit.more ? ` ${hit.place}${alias}` : ` ${hit.plz} ${hit.place}${alias}${hit.more ? ` +${hit.more}` : ''}`], () => onPick(hit));
});

/**
 * Die Auswahl („Umkreis um …“ bzw. Befehle), am <body> fest über bzw. unter `box`: so liegt sie auch über dem Filterbereich am Handy.
 * @param {ReturnType<typeof placeAt>} at @param {string} title @param {HTMLButtonElement[]} rows
 * @param {() => void} onEscape @returns {HTMLElement}
 */
function showMenu({ box, screen, above }, title, rows, onEscape) {
  const menu = Object.assign(document.createElement('div'), { className: 'place-picker' });
  const head = Object.assign(document.createElement('div'), { className: 'place-picker-head', textContent: title });
  const list = Object.assign(document.createElement('div'), { className: 'place-picker-list' });
  list.setAttribute('role', 'listbox');
  list.append(...rows);
  menu.append(head, list);
  menu.addEventListener('mousedown', e => e.preventDefault());   // das Suchfeld behält den Fokus (am Handy bliebe es sonst nicht offen)
  menu.addEventListener('keydown', (e) => {
    const at = rows.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onEscape(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation();
      rows[(at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus();
    }
    if (e.key === 'Enter') e.stopPropagation();   // der Knopf klickt selbst
  });
  const at = (/** @type {string} */ name, /** @type {number} */ px) => menu.style.setProperty(`--at-${name}`, `${px}px`);
  at('x', box.left);
  at('w', box.width);
  at(above ? 'bottom' : 'y', (above ? window.innerHeight - box.top : box.bottom) + 4);
  document.body.append(menu);
  at('x', Math.max(4, Math.min(box.left, window.innerWidth - menu.offsetWidth - 4)));   // nie über den rechten Rand

  // Seitenweise rollen: so viele Zeilen, wie über der Tastatur Platz haben; die letzte Seite wird mit Leerraum aufgefüllt
  const height = rows[0].offsetHeight, room = (above ? box.top : screen - box.bottom) - head.offsetHeight - 16;
  const page = Math.min(PAGE, Math.max(MIN_PAGE, Math.floor(room / height)));
  list.style.setProperty('--list-h', `${page * height}px`);
  if (rows.length > page) {
    rows.forEach((row, i) => row.classList.toggle('is-page', i % page === 0));
    const rest = (page - rows.length % page) % page;
    if (rest) list.append(Object.assign(document.createElement('div'), { className: 'place-picker-rest', style: `height:${rest * height}px` }));
  }
  return menu;
}

/**
 * Pille mit dem Suchbegriff (Handy): derselbe Pfeil wie im Suchfeld, wenn der Begriff zu PLZ oder Ort passt.
 * @param {HTMLElement} chip die Pille; der Pfeil steht hinter dem Begriff @param {string} term
 * @param {(href: string) => Promise<unknown>} ensureCss @param {() => void} clear Suchbegriff löschen
 */
export async function pillArrow(chip, term, ensureCss, clear) {
  await ensureCss('css/place-picker.css');
  const hits = suggest(await load(term), term, preferred());
  if (!hits.length || !chip.isConnected) return;
  const arrow = Object.assign(document.createElement('button'), { type: 'button', className: 'place-arrow' });
  arrow.setAttribute('aria-label', t('lcAround').replace('{plz}', term));
  chip.append(arrow);
  mark(arrow, hits, placeAt(arrow).above);
  const start = (/** @type {Hit} */ hit) => { clear(); appContext.nearbyHeader?.startAt(hit.lat, hit.lng, hit.plz, hit.place, parseQuery(term).digits ? hit.plz : hit.place); };
  arrow.addEventListener('click', (e) => {
    e.stopPropagation();
    if (hits.length === 1) return start(hits[0]);
    if (document.querySelector('.place-picker')) return;   // der Tipp daneben (unten) hat sie gerade geschlossen oder sie ist offen
    const menu = showMenu(placeAt(chip), t('lcPick'), placeRows(term, hits, hit => { done(); start(hit); }), () => done());
    menu.style.removeProperty('--at-w');
    const outside = (/** @type {Event} */ ev) => { if (!menu.contains(/** @type {Node} */ (ev.target))) done(); };
    const done = () => { menu.remove(); document.removeEventListener('pointerdown', outside); };
    document.addEventListener('pointerdown', outside);
  });
}

/** @param {HTMLInputElement} input das Suchfeld; der Aufruf kommt beim Tippen, die erste Prüfung folgt sofort
    @param {(href: string) => Promise<unknown>} ensureCss vom Such-Kopf: eigene Importe zerlegten das Startpaket
    @param {Commands} commands */
export async function attach(input, ensureCss, commands) {
  await ensureCss('css/place-picker.css');
  const mirror = Object.assign(document.createElement('div'), { className: 'place-mirror' });
  const ghost = Object.assign(document.createElement('span'), { className: 'place-ghost' });
  const arrow = Object.assign(document.createElement('button'), { type: 'button', className: 'place-arrow', hidden: true });
  ghost.setAttribute('aria-hidden', 'true');
  mirror.append(ghost, arrow);
  input.after(mirror);

  /** @type {Hit[]} */
  let hits = [];
  /** @type {readonly string[]} */
  let names = [];
  let asked = '';
  /** @type {HTMLElement | null} */
  let menu = null;

  const close = () => { menu?.remove(); menu = null; arrow.setAttribute('aria-expanded', 'false'); };

  const pick = (/** @type {Hit} */ hit) => {
    close();
    const typed = parseQuery(asked).digits ? hit.plz : hit.place;   // die Pille zeigt, was getippt wurde
    input.value = '';
    update();
    input.blur();
    appContext.mobileFilterUI?.close?.();   // am Handy verdeckte der Filterbereich das Ergebnis
    appContext.nearbyHeader?.startAt(hit.lat, hit.lng, hit.plz, hit.place, typed);
  };

  const open = () => {
    close();
    const rows = names.length
      ? names.map(name => menuRow([Object.assign(document.createElement('strong'), { textContent: name }), ` ${commands.describe(name)}`], () => { close(); commands.run(name); }))
      : placeRows(asked, hits, pick);
    menu = showMenu(place(), names.length ? commands.title() : t('lcPick'), rows, () => { close(); input.focus(); });
    arrow.setAttribute('aria-expanded', 'true');
  };

  const place = () => placeAt(input);
  const point = () => {
    if (!names.length) return mark(arrow, hits, place().above);
    arrow.textContent = place().above ? '▴' : '▾';
    arrow.setAttribute('aria-haspopup', 'listbox');
  };
  // Eingeklappt (Handy, Stadt-Link) hat die Leiste noch keinen Platz: nachstellen, sobald sie sichtbar wird
  new ResizeObserver(point).observe(input);
  input.addEventListener('focus', () => requestAnimationFrame(point));

  const update = async () => {
    const query = asked = input.value.trim();
    ghost.textContent = input.value;
    const style = getComputedStyle(input);   // die Kopie steht genau über dem Text (Schrift und Innenabstand des Felds, auch neben Pillen)
    Object.assign(mirror.style, { font: style.font, paddingLeft: style.paddingLeft, paddingRight: style.paddingRight });
    names = commands.match(query);
    const table = names.length ? null : await load(query);
    if (asked !== query) return;
    hits = table ? suggest(table, query, preferred()) : [];
    arrow.hidden = !hits.length && !names.length;
    point();
    arrow.setAttribute('aria-label', names.length ? commands.title() : t('lcAround').replace('{plz}', query));
    if (names.length) open(); else if (menu) { if (hits.length) open(); else close(); }
  };

  arrow.addEventListener('mousedown', e => e.preventDefault());
  arrow.addEventListener('click', () => { if (!names.length && hits.length === 1) pick(hits[0]); else if (menu) close(); else open(); });
  arrow.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); if (!menu) open(); /** @type {HTMLElement | null} */ (menu?.querySelector('.place-picker-row'))?.focus(); } });
  input.addEventListener('input', update);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu) { e.preventDefault(); close(); }
    if (e.key !== 'Enter' || asked !== input.value.trim()) return;
    if (names.length === 1) { e.preventDefault(); close(); return void commands.run(names[0]); }
    if (isComplete(asked, hits)) { e.preventDefault(); return void pick(hits[0]); }
    // dieselbe PLZ in mehreren Ländern (oder mehrere Orte): Enter öffnet die Auswahl, das nächste Enter nimmt die erste Zeile
    const { digits } = parseQuery(asked);
    if (!digits || !hits.some(hit => plain(hit.plz) === digits)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    open();
    /** @type {HTMLElement | null} */ (menu?.querySelector('.place-picker-row'))?.focus();
  });
  document.addEventListener('pointerdown', (e) => { if (menu && !menu.contains(/** @type {Node} */ (e.target)) && !arrow.contains(/** @type {Node} */ (e.target))) close(); });
  // Auch Löschen durch × oder „alle löschen“ (ohne input-Ereignis)
  document.addEventListener('filterResultsChanged', () => { if (input.value.trim() !== asked) update(); });
  update();
}
