// @ts-check
// place-picker.js — Ortspfeil an der Suche: passt die Eingabe zu PLZ oder Ort, steht ▾ direkt dahinter; er öffnet die Auswahl „Umkreis um …“.
// Die Suche selbst filtert unverändert. Lazy aus search-header.js (ab dem 2. Zeichen).

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { load, parseQuery, plain, suggest } from '../nearby/place-table.js';

/** @typedef {import('../nearby/place-table.js').Hit} Hit */

const PAGE = 10;   // so viele Orte sind zu sehen; Rollen springt um so viele
const MIN_PAGE = 3;
const t = (/** @type {string} */ key) => appContext.i18n?.t(`nearbySpaces.${key}`) || key;

/** Länder, deren Orte zuerst kommen: das gefilterte, sonst das um die Kartenmitte */
function preferred() {
  const map = appContext.map, centre = map?.getCenter();
  const far = (/** @type {any} */ s) => AppConfig.calculateDistance(centre.lat, centre.lng, s.loc.lat, s.loc.long);
  const nearest = centre && (appContext.locations ?? []).reduce((/** @type {any} */ best, /** @type {any} */ s) => (!best || far(s) < far(best) ? s : best), null);
  return [appContext.routingManager?._activeCountryFilter, nearest?.loc.country].filter(Boolean)
    .map(name => String(AppConfig.getCountryCode(name)).toUpperCase());
}

/** Vollständige PLZ mit genau einem Ort: Enter genügt @param {string} query @param {Hit[]} hits */
export function isComplete(query, hits) {
  const { digits } = parseQuery(query);
  return hits.length === 1 && !!digits && plain(hits[0].plz) === digits;
}

/** @param {HTMLInputElement} input das Suchfeld; der Aufruf kommt beim Tippen, die erste Prüfung folgt sofort
    @param {(href: string) => Promise<unknown>} ensureCss vom Such-Kopf: eigene Importe zerlegten das Startpaket */
export async function attach(input, ensureCss) {
  await ensureCss('css/place-picker.css');
  const mirror = Object.assign(document.createElement('div'), { className: 'place-mirror' });
  const ghost = Object.assign(document.createElement('span'), { className: 'place-ghost' });
  const arrow = Object.assign(document.createElement('button'), { type: 'button', className: 'place-arrow', textContent: '▾', hidden: true });
  arrow.setAttribute('aria-haspopup', 'listbox');
  ghost.setAttribute('aria-hidden', 'true');
  mirror.append(ghost, arrow);
  input.after(mirror);

  /** @type {Hit[]} */
  let hits = [];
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
    const { box, screen, above } = place();
    menu = Object.assign(document.createElement('div'), { className: 'place-picker' });
    const head = Object.assign(document.createElement('div'), { className: 'place-picker-head', textContent: t('lcPick') });
    const list = Object.assign(document.createElement('div'), { className: 'place-picker-list' });
    list.setAttribute('role', 'listbox');
    const rows = hits.map(hit => {
      const row = Object.assign(document.createElement('button'), { type: 'button', className: 'place-picker-row' });
      row.setAttribute('role', 'option');
      const flag = Object.assign(document.createElement('span'), { className: `fi fi-${hit.country.toLowerCase()}` });
      const alias = hit.alias ? ` (${hit.alias})` : '';
      // Ortsname mit mehreren PLZ: nur der Name (eine PLZ plus „+13“ versteht niemand). Bei Ziffern heißt „+N“: weitere Orte dieser PLZ
      row.append(flag, !parseQuery(asked).digits && hit.more ? ` ${hit.place}${alias}` : ` ${hit.plz} ${hit.place}${alias}${hit.more ? ` +${hit.more}` : ''}`);
      row.addEventListener('click', () => pick(hit));
      return row;
    });
    list.append(...rows);
    menu.append(head, list);
    menu.addEventListener('mousedown', e => e.preventDefault());   // das Suchfeld behält den Fokus (am Handy bliebe es sonst nicht offen)
    menu.addEventListener('keydown', (e) => {
      const at = rows.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); input.focus(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); e.stopPropagation();
        rows[(at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus();
      }
      if (e.key === 'Enter') e.stopPropagation();   // der Knopf klickt selbst
    });
    // Am <body>, fest über bzw. unter der Leiste: so liegt sie auch über dem Filterbereich am Handy
    Object.assign(menu.style, { left: `${box.left}px`, maxWidth: `${box.width}px`, [above ? 'bottom' : 'top']: `${(above ? window.innerHeight - box.top : box.bottom) + 4}px` });
    document.body.append(menu);
    arrow.setAttribute('aria-expanded', 'true');

    // Seitenweise rollen: so viele Zeilen, wie über der Tastatur Platz haben; die letzte Seite wird mit Leerraum aufgefüllt
    const height = rows[0].offsetHeight, room = (above ? box.top : screen - box.bottom) - head.offsetHeight - 16;
    const page = Math.min(PAGE, Math.max(MIN_PAGE, Math.floor(room / height)));
    list.style.maxHeight = `${page * height}px`;
    if (rows.length > page) {
      rows.forEach((row, i) => row.classList.toggle('is-page', i % page === 0));
      const rest = (page - rows.length % page) % page;
      if (rest) list.append(Object.assign(document.createElement('div'), { className: 'place-picker-rest', style: `height:${rest * height}px` }));
    }
  };

  /** Wohin die Auswahl aufgeht: am Handy und Tablet steht die Suche unten, also nach oben; der Pfeil zeigt dieselbe Richtung */
  const place = () => {
    const box = input.getBoundingClientRect(), screen = window.visualViewport?.height ?? window.innerHeight;
    return { box, screen, above: box.top > screen - box.bottom };
  };
  const point = () => { arrow.textContent = place().above ? '▴' : '▾'; };
  // Eingeklappt (Handy, Stadt-Link) hat die Leiste noch keinen Platz: nachstellen, sobald sie sichtbar wird
  new ResizeObserver(point).observe(input);
  input.addEventListener('focus', () => requestAnimationFrame(point));

  const update = async () => {
    const query = asked = input.value.trim();
    ghost.textContent = input.value;
    const style = getComputedStyle(input);   // die Kopie steht genau über dem Text (Schrift und Innenabstand des Felds, auch neben Pillen)
    Object.assign(mirror.style, { font: style.font, paddingLeft: style.paddingLeft, paddingRight: style.paddingRight });
    const table = await load(query);
    if (asked !== query) return;
    hits = suggest(table, query, preferred());
    arrow.hidden = !hits.length;
    point();
    arrow.setAttribute('aria-label', t('lcAround').replace('{plz}', query));
    if (menu) { if (hits.length) open(); else close(); }
  };

  arrow.addEventListener('mousedown', e => e.preventDefault());
  arrow.addEventListener('click', () => (menu ? close() : open()));
  arrow.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); if (!menu) open(); /** @type {HTMLElement | null} */ (menu?.querySelector('.place-picker-row'))?.focus(); } });
  input.addEventListener('input', update);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu) { e.preventDefault(); close(); }
    if (e.key !== 'Enter' || asked !== input.value.trim()) return;
    if (isComplete(asked, hits)) { e.preventDefault(); return void pick(hits[0]); }
    // dieselbe PLZ in mehreren Ländern (oder mehrere Orte): Enter öffnet die Auswahl, das nächste Enter nimmt die erste Zeile
    const { digits } = parseQuery(asked);
    if (!digits || !hits.some(hit => plain(hit.plz) === digits)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    open();
    /** @type {HTMLElement | null} */ (menu?.querySelector('.place-picker-row'))?.focus();
  });
  document.addEventListener('pointerdown', (e) => { if (menu && !menu.contains(/** @type {Node} */ (e.target)) && e.target !== arrow) close(); });
  // Auch Löschen durch × oder „alle löschen“ (ohne input-Ereignis)
  document.addEventListener('filterResultsChanged', () => { if (input.value.trim() !== asked) update(); });
  update();
}
