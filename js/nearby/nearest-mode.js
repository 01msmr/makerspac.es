// @ts-check
// nearest-mode.js — Testentwurf „Entfernung in der Trefferliste“ (Schalter: „/lc“ im Suchfeld oder ?lc). Nur mit Maus; ohne Maus bleibt „In der Nähe“.
// Kein eigenes Listen-Fenster: die Liste rechts steht nach Entfernung. Die Grenzen verhalten sich wie die der Länder (Überschrift haftet oben,
// „[n von m]“, Sprungpfeile; erst ein Klick auf den Titel oder eine Zeile im Menü filtert Liste und Pins). Einziger Unterschied: eine größere
// Grenze umfasst die kleineren, und die bleiben in der Liste sichtbar. Ohne Filter folgt der Kreis dem obersten Abschnitt.
// Die Fadenkreuz-Pille in der Filterzeile öffnet: eigener Standort, PLZ/Ort, Grenzen. Start auch per Rechtsklick oder Vorschlag
// „Umkreis um PLZ“; die PLZ steht als gestrichelte Pille im Suchfeld, × beendet. Gezoomt wird einmal beim Start (65 km), danach nie.
// Nutzt nur Vorhandenes: Methoden des Such-Kopfs, der Filterleiste und der Vorschläge werden für diesen Entwurf ergänzt.

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { isPhone, isTouch } from '../shared/layout-mode.js';
import { showToast } from '../shared/toast.js';
import { coordsOf } from '../overlay/address-lookup.js';

const KEY = 'lc';                      // sessionStorage und ?lc: gilt für diesen Tab
const FRAME_KM = 65;                   // auf diesen Umkreis wird beim Start gezoomt
const WANTED = 5;                      // selbst gewählte Grenze: die kleinste mit so vielen Spaces
const STEPS = [5, ...AppConfig.settings.radiusOptions.filter(km => km <= FRAME_KM)];   // nie größer als der Ausschnitt: kein Nachzoomen
const PLACE_PILL = 'tool-place';
const DRAG_UPDATE_MS = 100;
const LOCATION_MAX_AGE_MS = 360 * 60 * 1000;   // so lange gilt ein einmal ermittelter Standort

/** Abschnitt einer Entfernung: kleinste Stufe, in der sie liegt; dahinter „weiter als …“ @param {number} km */
export const ringOf = (km) => STEPS.find(step => km <= step) ?? Infinity;

/** Test aus- oder einschalten. Aus = Seite neu laden, dann ist alles wie ohne Test @param {any} header NearbyHeader (null = noch nicht geladen) */
export function toggle(header) {
  if (sessionStorage.getItem(KEY)) {
    sessionStorage.removeItem(KEY);
    const url = new URL(location.href);
    url.searchParams.delete(KEY);
    history.replaceState(null, '', url);
    location.reload();
    return;
  }
  sessionStorage.setItem(KEY, '1');
  if (header) enable(header);
}

/** @param {any} header NearbyHeader nach init() */
export function enable(header) {
  if (!header.map || header.isNearestMode) return;   // ohne Karte: eingebettet
  header.isNearestMode = true;
  sessionStorage.setItem(KEY, '1');
  if (isTouch() || isPhone()) return;   // Handy und Tablet: noch „In der Nähe“ wie bisher
  header.hide();

  const { map, circle, hint, listingCore } = header;
  const { ensureCss, asButton } = header.listParts;   // aus main.js: eigene Importe zerlegten das Startpaket
  const styles = ensureCss('css/nearest-mode.css');
  const search = /** @type {any} */ (appContext.searchHeader), filter = /** @type {any} */ (appContext.searchFilter);
  const { filters, categoryBar: bar, list, autocompleteManager: suggest, pillsManager: pills } = search;
  const t = (/** @type {string} */ k) => appContext.i18n?.t(`nearbySpaces.${k}`) || k;
  const root = document.documentElement;
  (map.getPane('nearby') || map.createPane('nearby')).style.zIndex = '450';   // unter den Pins: sie bleiben bedienbar

  /** km = gezeichneter Kreis, limit = Filter („bis … km“), auto = selbst gewählt, folgt dem Ort @type {{ lat: number, lng: number, km: number, limit: number | null, auto: boolean, own: boolean, place: string } | null} */
  let at = null;
  let dragShown = 0, isRightClick = false;

  const kmFrom = (/** @type {number} */ lat, /** @type {number} */ lng, /** @type {any} */ space) => AppConfig.calculateDistance(lat, lng, space.loc.lat, space.loc.long);
  /** Was die Filter als Pins übrig lassen @returns {any[]} */
  const candidates = () => filter.lastOnMap ?? appContext.locations ?? [];
  /** Alle aktiven Spaces bis `km`, ohne Rücksicht auf Filter (das „von m“, wie bei den Ländern) */
  const totalWithin = (/** @type {number} */ km) => at ? filter.json.filter((/** @type {any} */ s) => kmFrom(at.lat, at.lng, s) <= km).length : 0;
  /** Kleinste Grenze mit genug Spaces; reicht keine, die größte mit überhaupt einem; sonst keine */
  const autoLimit = (/** @type {number} */ lat, /** @type {number} */ lng) => {
    const near = candidates().map(s => kmFrom(lat, lng, s)), within = (/** @type {number} */ km) => near.filter(d => d <= km).length;
    return STEPS.find(step => within(step) >= WANTED) ?? (within(FRAME_KM) ? FRAME_KM : null);
  };
  /** Grenzen, hinter denen etwas Neues liegt */
  const rings = () => STEPS.filter((step, i) => totalWithin(step) > (i ? totalWithin(STEPS[i - 1]) : 0));

  // ── Kreis, Liste, Ort ───────────────────────────────────────────────────

  const drawCircle = (/** @type {boolean} */ animate = false) => {
    if (!at) return;
    circle.draw(at.lat, at.lng, at.km, { draggable: true, animate });
    circle.layer.setStyle({ weight: 2, dashArray: '6 6' });
  };

  /** Grenze wie die der Länder; der Titel filtert („weiter als …“ ist keine Grenze) @param {number} ring @param {number} count @param {number} total */
  const section = (ring, count, total) => {
    const head = document.createElement('div');
    const active = at?.limit === ring;
    head.className = `country-group-header radius-header${active ? ' is-filtered' : ''}`;
    head.dataset.ring = String(ring);
    const { caretUp, caretDown, filter: funnel } = AppConfig.icons.ui;
    const title = ring === Infinity
      ? '<span class="radius-title radius-outside"></span>'
      : `<div class="country-filter-button${active ? ' country-filter-active' : ''}"><i class="${funnel} filter-icon-in-header"></i><span class="country-filter-name radius-title"></span></div>`;
    head.innerHTML = `<div class="country-title-content">${title}<span class="country-count">[${count} ${appContext.i18n?.t('searchResults.of') || 'of'} ${total}]</span></div>
      <div class="country-nav-carets"><i class="${caretUp} country-nav-caret" data-step="-1"></i><i class="${caretDown} country-nav-caret" data-step="1"></i></div>`;
    /** @type {HTMLElement} */ (head.querySelector('.radius-title')).textContent = ring === Infinity ? t('lcOutside').replace('{km}', String(STEPS[STEPS.length - 1])) : t('lcUpTo').replace('{km}', String(ring));
    const button = /** @type {HTMLElement | null} */ (head.querySelector('.country-filter-button'));
    if (button) {
      asButton(button, { pressed: active });
      button.addEventListener('click', (e) => { e.stopPropagation(); filters.toggle('radius', String(ring)); });
    }
    head.querySelectorAll('.country-nav-caret').forEach(caret => caret.addEventListener('click', (e) => {
      e.stopPropagation();
      list.scrollToNeighbour(head, Number(/** @type {HTMLElement} */ (caret).dataset.step));
    }));
    return head;
  };

  /** Gezeigte Liste nach Entfernung mit Sprungmarken. Stellt nur um: die Einträge und ihre Zuhörer bleiben */
  const split = () => {
    if (!at) return;
    const { lat, lng } = at;
    list.el.querySelectorAll('.country-group-header:not(.id-match-header)').forEach((/** @type {Element} */ h) => h.remove());
    const exact = list.el.querySelector('.id-match-header')?.nextElementSibling;   // Treffer über die ID bleibt ganz oben
    const rows = /** @type {HTMLElement[]} */ ([...list.items]).filter(item => item !== exact)
      .map(item => ({ item, km: kmFrom(lat, lng, listingCore.getLocationFromItem(item)) }))
      .sort((a, b) => a.km - b.km);
    let ring = 0, count = 0;
    for (const { item, km } of rows) {
      let badge = item.querySelector('.listing-km');
      if (!badge) {
        badge = Object.assign(document.createElement('span'), { className: 'listing-km' });
        item.querySelector('.listing-item-name')?.insertBefore(badge, item.querySelector('.listing-item-name > .listing-bookmark'));
      }
      badge.textContent = listingCore.formatDistance(km);
      if (ringOf(km) !== ring) {
        ring = ringOf(km);
        // „bis 25 km“ zählt alles bis 25 km, „weiter als …“ nur das, was dahinter liegt
        const outside = ring === Infinity;
        count = outside ? rows.length - count : rows.filter(row => row.km <= ring).length;
        list.el.append(section(ring, count, outside ? filter.json.length - totalWithin(STEPS[STEPS.length - 1]) : totalWithin(ring)));
      }
      list.el.append(item);
    }
    follow();
  };

  /** Der Kreis zeigt die gewählte Grenze, sonst wie weit der oberste Abschnitt reicht; „weiter als …“ beginnt hinter der größten Stufe */
  const follow = () => {
    if (!at) return;
    if (at.limit) return resize(at.limit);
    const heads = /** @type {HTMLElement[]} */ ([...list.el.querySelectorAll('.radius-header')]);
    let top = heads[0];
    for (const head of heads.slice(1)) {
      const first = /** @type {HTMLElement} */ (head.nextElementSibling);
      if (first.offsetTop - head.offsetHeight <= list.el.scrollTop + 1) top = head;
    }
    if (top) resize(Math.min(Number(top.dataset.ring), STEPS[STEPS.length - 1]));
  };
  const resize = (/** @type {number} */ km) => {
    if (!at || km === at.km) return;
    at.km = km;
    drawCircle(true);
  };
  let followFrame = 0;
  list.el.addEventListener('scroll', () => { followFrame ||= requestAnimationFrame(() => { followFrame = 0; follow(); }); }, { passive: true });

  const apply = () => {
    listingCore.clearConnection();
    split();
  };

  /** PLZ des Mittelpunkts in die Pille (ohne PLZ der Ort, ohne Netz die Koordinaten) */
  const showPlace = async () => {
    const mine = at;
    if (!mine) return;
    const put = (/** @type {string} */ text) => pills.setToolPill(PLACE_PILL, text, end);
    if (mine.place) return put(mine.place);
    put('…');
    const center = header.center = { lat: mine.lat, lon: mine.lng };
    await header.lookUpAddress(center);
    if (at !== mine || header.center !== center) return;
    const text = header.place();
    mine.place = /^\d{4,5}/.exec(text)?.[0] ?? text;
    put(mine.place);
    bar.render();   // der Ort steht auch in der Sprechblase
  };

  /** Einmal beim Start: auf den 65-km-Kreis, links neben der Liste */
  const frame = () => {
    if (!at) return;
    const zoom = appContext.zoomManager, rect = map.getContainer().getBoundingClientRect();
    const box = document.querySelector('.search-container')?.getBoundingClientRect();
    if (zoom) { zoom._isAutoZooming = true; zoom._userMoved = false; }
    map.once('moveend', () => { if (zoom) zoom._isAutoZooming = false; });
    map.fitBounds(L.latLng(at.lat, at.lng).toBounds(Math.max(FRAME_KM, at.km) * 2000),
      { paddingTopLeft: L.point(8, 8), paddingBottomRight: L.point((box ? rect.right - box.left : 0) + 8, 8), animate: true });
  };

  /** Neuer Ort (Rechtsklick, Fadenkreuz, PLZ) @param {number} lat @param {number} lng @param {{ own?: boolean, place?: string }} [o] */
  const start = async (lat, lng, { own = false, place = '' } = {}) => {
    await styles;
    const auto = at?.auto ?? true, chosen = at?.limit ?? null;   // eine selbst gewählte Grenze gilt auch am neuen Ort
    search.zoomManager?.cancelAutoZoom();
    search._skipAutoZoom = true;
    filter.circle = null;   // ein angeklickter Pin-Kreis gilt nicht für den neuen Ort
    if (!at) {   // der Umkreis ersetzt die Orts-Suche (Text, Orts-Pillen, Land); Kategorien wie Werkstätten bleiben
      search.searchBar.value = '';
      appContext.routingManager?.resetRouteState();
    }
    at = null;   // die alte Liste nicht noch einmal teilen
    search.refresh();
    search._skipAutoZoom = false;
    at = { lat, lng, own, place, km: 0, limit: null, auto };
    map.closePopup();
    map.fire('closepopups');
    listingCore.clearConnection();
    hint.hide();
    root.classList.add('nearest-on');
    apply();
    list.scrollToTop();
    const limit = auto ? autoLimit(lat, lng) : chosen;
    if (limit) setLimit(limit);
    if (!at.km) resize(limit ?? STEPS[0]);   // gar keine Treffer: kleinster Kreis, damit der Ort zu sehen ist
    bar.render();
    showPlace();
    frame();
  };

  const end = () => {
    if (!at) return;
    at = null;
    circle.remove();
    pills.removeToolPill(PLACE_PILL);
    root.classList.remove('nearest-on');
    hint.reset();
    search.refresh();   // Liste wieder nach Ländern; die Karte bleibt, wo sie ist
    bar.render();
  };

  /** Grenze wählen oder aufheben: filtert Liste und Pins, wie ein Land. Die Karte bleibt stehen */
  const setLimit = (/** @type {number | null} */ limit) => {
    if (!at) return;
    at.limit = limit;
    search._filterWithoutZoom();
    follow();
  };

  /** Grenze von Hand: sie bleibt, auch wenn der Ort wechselt */
  const choose = (/** @type {number | null} */ limit) => { if (at) at.auto = false; setLimit(limit); };

  /** Ortsvorschlag gewählt @param {string} query @param {string} place schon bekannte PLZ */
  const goTo = async (query, place) => {
    const hit = await coordsOf(query, at ?? map.getCenter());
    if (!hit) return showToast(t('lcNoPlace'), { quiet: true });
    search.searchBar.value = '';
    start(hit[0], hit[1], { place });
  };

  const locate = () => {
    const failed = () => showToast(t('lcNoLocation'), { quiet: true });
    if (!navigator.geolocation) return failed();
    // auf rund 1 km gerundet: genauer geht nichts an den Ortsdienst. Der Browser fragt beim ersten Mal
    navigator.geolocation.getCurrentPosition(({ coords }) => start(Math.round(coords.latitude * 100) / 100, Math.round(coords.longitude * 100) / 100, { own: true }),
      failed, { maximumAge: LOCATION_MAX_AGE_MS, timeout: 10000 });
  };

  // ── Vorhandenes ergänzen ────────────────────────────────────────────────

  /** Methode ersetzen; `own` bekommt die alte als erstes Argument @param {any} target @param {string} name @param {(old: (...args: any[]) => any, ...args: any[]) => any} own */
  const extend = (target, name, own) => {
    const old = target[name].bind(target);
    target[name] = (/** @type {any[]} */ ...args) => own(old, ...args);
  };

  // Filter „bis … km“: läuft als Vorauswahl durch den normalen Filterlauf, damit Liste, Pins und Zähler stimmen
  extend(filter, 'applyFilters', (old) => {
    if (!at?.limit) return old();
    const before = filter.preFilteredLocations, { lat, lng, limit } = at;
    filter.preFilteredLocations = (before ?? filter.json).filter((/** @type {any} */ s) => kmFrom(lat, lng, s) <= limit);
    try { old(); } finally { filter.preFilteredLocations = before; }
  });
  extend(filters, 'options', (old, key) => (key === 'radius' ? rings().map(String) : old(key)));
  extend(filters, 'active', (old, key) => (key === 'radius' ? (at ? [String(at.limit ?? 'here')] : []) : old(key)));   // schon der Ort zählt: Pille gefüllt
  extend(filters, 'toggle', (old, key, option) => (key === 'radius' ? choose(Number(option) === at?.limit ? null : Number(option)) : old(key, option)));
  extend(filters, 'clear', (old, key) => (key === 'radius' ? choose(null) : old(key)));   // „Alle“ und × der Pille: nur die Grenze, der Ort bleibt
  bar.moreKeys.push('radius');   // auch sie zeigt „alles löschen“
  extend(bar, 'activeHtml', (old, key, ...args) => (key !== 'radius' ? old(key, ...args) : at?.limit ? `<span>${at.limit}<span class="pill-unit"> km</span></span>` : `<i class="${AppConfig.icons.ui.crosshairs}"></i>`));
  extend(bar, 'optionHtml', (old, key, option) => (key === 'radius'
    ? `<span>${t('lcUpTo').replace('{km}', option)}</span> <span class="country-total-count">(${totalWithin(Number(option))})</span>` : old(key, option)));

  // Fadenkreuz-Pille vorn in der Filterzeile
  extend(bar, 'render', (old) => {
    old();
    const pill = bar.pill({ key: 'radius', icon: AppConfig.icons.ui.crosshairs, label: 'radius', fallback: 'radius' }, 'top-right');
    pill.classList.add('filter-pill-radius');
    if (at?.limit) pill.classList.add('has-limit');
    else pill.querySelector('.pill-clear-x')?.remove();   // nur Symbol: das × füllte die ganze Pille, ein Klick beendete statt zu öffnen; beenden: × an der PLZ
    const tip = !at ? t('lcTipNone') : (at.limit ? t('lcTipLimit').replace('{km}', String(at.limit)) : t('lcTipHere')).replace('{place}', at.place || '…');
    pill.setAttribute('aria-label', tip);
    document.querySelector('.search-container .active-filters-section')?.prepend(pill);
  });
  // Ihr Menü: über den Grenzen der eigene Standort und das Feld für PLZ oder Ort
  extend(bar, 'togglePopover', (old, pill, key) => {
    old(pill, key);
    const menu = key === 'radius' && document.querySelector('.filter-popover[data-pill-category="radius"]');
    if (!menu) return;
    const own = document.createElement('div');
    own.className = `filter-popover-item${at?.own ? ' active' : ''}`;
    own.innerHTML = `<i class="${AppConfig.icons.ui.crosshairs}"></i> <span></span>`;
    /** @type {HTMLElement} */ (own.lastElementChild).textContent = t('lcLocate');
    asButton(own, { pressed: !!at?.own });
    own.addEventListener('click', () => { menu.remove(); locate(); });
    const field = Object.assign(document.createElement('div'), { className: 'nearest-place' });
    const input = Object.assign(document.createElement('input'), { type: 'text', value: at?.place ?? '', placeholder: t('lcPlaceInput'), autocomplete: 'off', size: 12 });
    input.setAttribute('aria-label', t('lcPlaceInput'));
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();   // Pfeiltasten gehören dem Feld
      const query = input.value.trim();
      if (e.key === 'Escape') { menu.remove(); pill.focus(); }
      if (e.key !== 'Enter' || !query) return;
      menu.remove();
      goTo(query, /^\d{4,5}$/.test(query) ? query : '');
    });
    field.append(input);
    menu.firstElementChild?.after(own, field);
    bar.placeAt(menu, pill);
  });

  // Esc: erst ein offenes Aufklappmenü, dann (leeres Suchfeld, kein Popup, kein Pin-Kreis) der Umkreis
  document.addEventListener('keydown', (e) => {
    if (!at || e.key !== 'Escape' || document.querySelector('.filter-popover')) return;
    if (search.searchBar.value || filter.circle || document.querySelector('.leaflet-popup')) return;
    e.preventDefault();
    end();
  }, true);

  // Liste: jeder Aufbau wird geteilt. Die Karte bleibt beim Tippen, beim Filtern und bei neuen Türstatus stehen
  extend(list, 'render', (old, locations, idMatch) => { old(locations, idMatch); split(); });
  extend(search, 'handleFilterResults', (old, ...args) => {
    const before = search._skipAutoZoom;
    if (at) search._skipAutoZoom = true;
    old(...args);
    search._skipAutoZoom = before;
  });
  extend(search, 'clearAllFilters', (old, ...args) => { old(...args); end(); });

  // Vorschläge: eine PLZ bietet den Umkreis an; bei offenem Kreis verschiebt auch ein gewählter Ort ihn
  extend(suggest, 'generateSuggestions', (old, query) => {
    const digits = query.trim();
    if (!/^\d{4,5}$/.test(digits) || suggest.searchBar.value.endsWith(' ')) return old(query);
    suggest.suggestions = [{ text: t('lcAround').replace('{plz}', digits), type: 'around', query: digits }];
    suggest.render();
  });
  extend(suggest, 'onSelectCallback', (old, choice) => {
    if (choice.type === 'around') return goTo(choice.query, choice.query);
    if (at && (choice.type === 'city' || choice.type === 'zip')) return goTo(choice.text, '');
    old(choice);
  });

  // Auslöser: Rechtsklick wie bisher. Bei offenem Kreis verschiebt ein Klick daneben ihn nicht
  map.getContainer().addEventListener('contextmenu', () => { isRightClick = true; setTimeout(() => { isRightClick = false; }); }, true);
  extend(header, 'showAtCursor', (old, lat, lng) => { if (!at || isRightClick) start(lat, lng); });
  extend(header, 'hide', (old, options) => { if (!at) old(options); });

  // Hinweis am Mauszeiger: Vorschaukreis in wahrer Größe, so wie er nach dem Klick steht (erster Abschnitt mit Treffern)
  header.foundAt = (/** @type {MouseEvent} */ event) => {
    const here = map.mouseEventToLatLng(event), distances = candidates().map(s => kmFrom(here.lat, here.lng, s));
    const radius = Math.min(ringOf(Math.min(...distances)), STEPS[STEPS.length - 1]);
    const px = map.latLngToContainerPoint(here.toBounds(radius * 2000).getNorthEast()).x - map.latLngToContainerPoint(here).x;
    const r = Math.min(Math.max(px, 12), 2000);
    Object.assign(hint.ring.style, { width: `${2 * r}px`, height: `${2 * r}px`, left: `${-r}px`, top: `${-r}px` });
    return { count: distances.filter(d => d <= radius).length, radius };
  };
  hint.foundAt = header.foundAt;
  extend(hint, 'isSuppressed', (old) => !!at || old());

  // Kreis mit der Maus verschieben: gleiche Größe, kein Zoom
  const moveTo = (/** @type {{ lat: number, lng: number }} */ to, dropped = false) => {
    if (!at) return;
    at = { ...at, lat: to.lat, lng: to.lng, own: false, place: '' };
    if (dropped && at.auto) at.limit = autoLimit(to.lat, to.lng);   // beim Ziehen bleibt die Größe, erst beim Loslassen neu
    if (at.limit || dropped) setLimit(at.limit);
    else { apply(); list.scrollToTop(); }
  };
  circle.onGrab = () => { map.closePopup(); map.fire('closepopups'); listingCore.clearConnection(); };
  extend(circle, 'onMoved', (old, to) => {
    if (!at) return old(to);
    moveTo(to, true);
    showPlace();
  });
  circle.onDrag = (/** @type {{ lat: number, lng: number }} */ to) => {
    if (performance.now() - dragShown < DRAG_UPDATE_MS) return;
    dragShown = performance.now();
    moveTo(to);
  };

  styles.then(() => bar.render());
  showToast(t('lcOn'), { quiet: true });
}
