// @ts-check
// nearest-mode.js — Testentwurf „Umkreis in der Trefferliste“ (Schalter: „/lc“ im Suchfeld oder ?lc). Nur mit Maus; ohne Maus bleibt „In der Nähe“.
// Kein eigenes Listen-Fenster: Der Kreis schränkt die Liste rechts ein (searchFilter.circle), nächster zuerst, mit Entfernung. Start per
// Rechtsklick, Fadenkreuz (eigener Standort) oder Vorschlag „Umkreis um PLZ“; die PLZ steht als gestrichelte Pille im Suchfeld, getippter Text
// filtert innerhalb des Kreises. Die Pille „25 km“ in der Filterleiste öffnet die Stufen mit Anzahl; solange liegen alle Kreise auf der Karte,
// hervorgehoben nur der unter der Maus, sonst der aktuelle. Gezoomt wird einmal beim Start (65 km), danach nie.
// Nutzt nur Vorhandenes: Methoden des Such-Kopfs, der Filterleiste und der Vorschläge werden für diesen Entwurf ergänzt.

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { isPhone, isTouch } from '../shared/layout-mode.js';
import { showToast } from '../shared/toast.js';
import { coordsOf } from '../overlay/address-lookup.js';

const KEY = 'lc';                      // sessionStorage und ?lc: gilt für diesen Tab
const STEPS = [5, ...AppConfig.settings.radiusOptions];
const FRAME_KM = 65;                   // auf diesen Umkreis wird beim Start gezoomt: jede Stufe bis hierhin passt ins Bild
const WANTED = 5;                      // Startstufe: so viele Treffer füllen die Liste ohne Scrollen
const PLACE_PILL = 'tool-place';
const RING_PANE = 'rings';             // Vergleichskreise: unter den Pins, über der Kreisfläche
const DRAG_UPDATE_MS = 100;
const LOCATION_MAX_AGE_MS = 360 * 60 * 1000;   // so lange gilt ein einmal ermittelter Standort

/** Kleinste Stufe bis 65 km mit mindestens 5 Treffern; weniger → 65 km; gar nichts darin → die größte @param {number[]} distances */
export const startRadius = (distances) => STEPS.find(r => r <= FRAME_KM && distances.filter(d => d <= r).length >= WANTED)
  ?? (distances.some(d => d <= FRAME_KM) ? FRAME_KM : STEPS[STEPS.length - 1]);

/** Wählbare Stufen; die größte nur, wenn schon der Start sie brauchte @param {number} km aktueller Umkreis */
export const menuSteps = (km) => (km > FRAME_KM ? STEPS : STEPS.filter(r => r <= FRAME_KM));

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

  const styles = header.listParts.ensureCss('css/nearest-mode.css');   // aus main.js: ein eigener Import zerlegte das Startpaket
  const { map, circle, hint, listingCore } = header;
  const search = /** @type {any} */ (appContext.searchHeader), filter = /** @type {any} */ (appContext.searchFilter);
  const { filters, categoryBar: bar, list, autocompleteManager: suggest, pillsManager: pills } = search;
  const t = (/** @type {string} */ k) => appContext.i18n?.t(`nearbySpaces.${k}`) || k;
  const root = document.documentElement;
  for (const [name, z] of [['nearby', '450'], [RING_PANE, '455']]) (map.getPane(name) || map.createPane(name)).style.zIndex = z;   // Pins bleiben bedienbar

  /** @type {{ lat: number, lng: number, km: number, own: boolean, place: string, ids: Set<number> } | null} */
  let at = null;
  let dragShown = 0, isRightClick = false;

  const kmFrom = (/** @type {number} */ lat, /** @type {number} */ lng, /** @type {any} */ space) => AppConfig.calculateDistance(lat, lng, space.loc.lat, space.loc.long);
  /** Was die Filter als Pins übrig lassen @returns {any[]} */
  const candidates = () => filter.lastOnMap ?? appContext.locations ?? [];
  const countWithin = (/** @type {number} */ km) => candidates().filter(s => at && kmFrom(at.lat, at.lng, s) <= km).length;

  // ── Fadenkreuz im Suchfeld ──────────────────────────────────────────────

  const crosshair = document.createElement('button');
  crosshair.type = 'button';
  crosshair.className = 'nearest-locate';
  crosshair.title = t('lcLocate');
  crosshair.setAttribute('aria-label', t('lcLocate'));
  crosshair.innerHTML = `<i class="${AppConfig.icons.ui.crosshairs}"></i>`;
  search.searchBar.parentElement?.append(crosshair);
  /** Gefüllt, solange der Kreis am eigenen Standort liegt */
  const markOwn = () => crosshair.classList.toggle('is-on', !!at?.own);

  // ── Kreis, Liste, Ort ───────────────────────────────────────────────────

  const drawCircle = (/** @type {boolean} */ animate = false) => {
    if (!at) return;
    circle.draw(at.lat, at.lng, at.km, { draggable: true, animate });
    circle.layer.setStyle({ weight: 2, dashArray: '6 6' });
  };

  /** Liste auf den Umkreis stellen (alle Spaces darin: die Filter schneiden selbst) */
  const apply = () => {
    if (!at) return;
    const { lat, lng, km } = at;
    at.ids = new Set((appContext.locations ?? []).filter((/** @type {any} */ s) => kmFrom(lat, lng, s) <= km).map((/** @type {any} */ s) => s.ID));
    filter.circle = at.ids;
    search.refresh();
    list.scrollToTop();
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
    search.zoomManager?.cancelAutoZoom();
    search._skipAutoZoom = true;
    if (!at) {   // der Kreis ersetzt die Orts-Suche (Text, Orts-Pillen, Land); Kategorien wie Werkstätten bleiben
      search.searchBar.value = '';
      filter.circle = null;
      appContext.routingManager?.resetRouteState();
    }
    search.refresh();   // damit candidates() ohne den alten Suchtext zählt
    search._skipAutoZoom = false;
    at = { lat, lng, own, place, km: startRadius(candidates().map(s => kmFrom(lat, lng, s))), ids: new Set() };
    closeMenu();
    map.closePopup();
    map.fire('closepopups');
    listingCore.clearConnection();
    hint.hide();
    root.classList.add('nearest-on');
    drawCircle();
    markOwn();
    showPlace();
    apply();
    frame();
  };

  const end = () => {
    if (!at) return;
    const { ids } = at;
    at = null;
    closeMenu();
    closeRings();
    circle.remove();
    pills.removeToolPill(PLACE_PILL);
    root.classList.remove('nearest-on');
    markOwn();
    hint.reset();
    if (filter.circle === ids) search.restoreCircle(null);   // ohne Zoom: die Karte bleibt, wo sie ist
  };

  /** Andere Stufe: nur der Kreis ändert sich @param {number} km */
  const setRadius = (km) => {
    if (!at) return;
    at.km = km;
    map.closePopup();
    drawCircle(true);
    apply();
  };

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
  crosshair.addEventListener('click', locate);

  // ── Alle Stufen auf der Karte, solange das Menü offen ist ───────────────

  const rings = L.layerGroup();
  /** @type {{ km: number, circle: any, label: any }[]} */ let ringList = [];
  /** @type {MutationObserver | null} */ let watcher = null;
  const menu = () => document.querySelector('.filter-popover[data-pill-category="circle"]');
  const closeMenu = () => menu()?.remove();
  const closeRings = () => {
    watcher?.disconnect();
    watcher = null;
    rings.clearLayers();
    ringList = [];
    root.classList.remove('nearest-menu');
  };

  /** Genau ein Kreis ist hervorgehoben; nur Aussehen ändern (neu bauen nähme dem Zeiger die Beschriftung weg) @param {number} hot */
  const highlight = (hot) => {
    for (const { km, circle: ring, label } of ringList) {
      const on = km === hot;
      ring.setStyle({ weight: on ? 2 : 1, opacity: on ? 1 : 0.32, dashArray: on ? '6 6' : null, fillOpacity: on ? 0.09 : 0 });
      const el = label.getElement();
      if (!el) continue;
      el.classList.toggle('is-on', on);
      const pane = map.getPane(on ? 'tooltipPane' : RING_PANE);   // nur die hervorgehobene liegt über den Pins
      if (el.parentElement !== pane) pane.append(el);
    }
  };

  const openRings = () => {
    closeRings();
    const box = menu();
    if (!box || !at) return;
    const { lat, lng, km: current } = at, steps = menuSteps(current), color = AppConfig.getHoverColor();
    root.classList.add('nearest-menu');
    rings.addTo(map);
    ringList = steps.map((km) => {
      const ring = L.circle([lat, lng], { radius: km * 1000, pane: RING_PANE, interactive: false, color, fillColor: color });
      const icon = L.divIcon({ className: 'nearest-ring', html: `<span>${km} km · ${countWithin(km)}</span>`, iconSize: [0, 0] });
      const label = L.marker([L.latLng(lat, lng).toBounds(km * 2000).getNorth(), lng], { icon, pane: RING_PANE, keyboard: false });
      label.on('mouseover', () => highlight(km));
      label.on('click', () => { closeMenu(); setRadius(km); });
      rings.addLayer(ring).addLayer(label);
      return { km, circle: ring, label };
    });
    highlight(current);
    box.querySelectorAll('.filter-popover-item:not(.filter-clear-option)').forEach((item, i) => {
      for (const type of ['mouseenter', 'focus']) item.addEventListener(type, () => highlight(steps[i]));
    });
    box.addEventListener('mouseleave', () => highlight(current));
    watcher = new MutationObserver(() => { if (!box.isConnected) closeRings(); });
    watcher.observe(document.body, { childList: true });
  };

  /** „25 km“ in der Filterleiste */
  const radiusPill = () => {
    const pill = document.createElement('div');
    pill.className = 'filter-pill filter-pill-active filter-pill-radius';
    pill.dataset.category = 'circle';
    pill.setAttribute('role', 'button');
    pill.tabIndex = 0;
    pill.setAttribute('aria-label', `${t('lcRadius')}: ${at?.km} km`);
    pill.textContent = `${at?.km} km`;
    pill.addEventListener('click', (e) => { e.stopPropagation(); bar.togglePopover(pill, 'circle'); openRings(); });
    return pill;
  };

  // ── Vorhandenes ergänzen ────────────────────────────────────────────────

  /** Methode ersetzen; `own` bekommt die alte als erstes Argument @param {any} target @param {string} name @param {(old: (...args: any[]) => any, ...args: any[]) => any} own */
  const extend = (target, name, own) => {
    const old = target[name].bind(target);
    target[name] = (/** @type {any[]} */ ...args) => own(old, ...args);
  };

  // Filterleiste und ihr Aufklappmenü: die Kategorie „circle“ hat jetzt Stufen
  extend(bar, 'circlePill', (old) => (at ? radiusPill() : old()));
  extend(bar, 'render', (old) => {   // nur der Umkreis aktiv: das × an der PLZ genügt, kein zweites „alles löschen“
    old();
    if (!at) return;
    const section = bar.o.before.parentElement?.querySelector('.active-filters-section');
    if (section && !section.querySelector('.filter-pill-active:not(.filter-pill-radius)')) section.querySelector('.filter-pill-clear-all')?.remove();
  });
  // Esc bei offenem Aufklappmenü schließt nur das Menü, nicht die ganze Umkreis-Suche
  document.addEventListener('keydown', (e) => {
    const open = at && e.key === 'Escape' && document.querySelector('.filter-popover');
    if (!open) return;
    e.preventDefault();
    open.remove();
  }, true);
  extend(bar, 'optionHtml', (old, key, option) => (key === 'circle' ? `${option} km <span class="country-total-count">${countWithin(Number(option))}</span>` : old(key, option)));
  extend(filters, 'options', (old, key) => (key === 'circle' && at ? menuSteps(at.km).map(String) : old(key)));
  extend(filters, 'active', (old, key) => (key === 'circle' && at ? [String(at.km)] : old(key)));
  extend(filters, 'toggle', (old, key, option) => (key === 'circle' && at ? setRadius(Number(option)) : old(key, option)));

  // Liste: nächster zuerst, ohne Länder-Überschriften, mit Entfernung
  extend(list, 'render', (old, locations, idMatch) => {
    old(locations, idMatch);
    if (!at) return;
    const { lat, lng } = at;
    list.el.querySelectorAll('.country-group-header:not(.id-match-header)').forEach((/** @type {Element} */ h) => h.remove());
    [...list.items].slice(idMatch ? 1 : 0)
      .map((item) => ({ item, km: kmFrom(lat, lng, listingCore.getLocationFromItem(item)) }))
      .sort((a, b) => a.km - b.km)
      .forEach(({ item, km }) => {
        const name = item.querySelector('.listing-item-name'), badge = document.createElement('span');
        badge.className = 'listing-km';
        badge.textContent = listingCore.formatDistance(km);
        name?.insertBefore(badge, name.querySelector(':scope > .listing-bookmark'));
        list.el.append(item);
      });
  });

  // Der Kreis bleibt beim Tippen, beim Filtern (auch ohne Treffer darin) und bei neuen Türstatus; die Karte bleibt stehen
  let isMine = false;
  extend(filter, 'applyFilters', (old) => { isMine = !!at && filter.circle === at.ids; old(); });
  extend(filter, '_notifyResultsChange', (old, listed, forZoom, onMap) => {
    if (isMine && at && !filter.circle) { filter.circle = at.ids; listed = []; forZoom = []; }
    isMine = false;
    old(listed, forZoom, onMap);
  });
  document.addEventListener('filterResultsChanged', () => { if (at && filter.circle !== at.ids) end(); });   // „alle Filter löschen“, Klick auf einen Pin-Kreis
  extend(search, 'handleSearchInput', (old) => {
    if (!at) return old();
    search._leaveLocationRoute();
    search.zoomManager?.resetUserMoved();
    search.refresh();
  });
  extend(search, 'handleFilterResults', (old, ...args) => {
    const before = search._skipAutoZoom;
    if (at) search._skipAutoZoom = true;
    old(...args);
    search._skipAutoZoom = before;
  });
  extend(search, 'leaveCircle', (old) => (at ? end() : old()));   // Esc, „—“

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

  // Hinweis am Mauszeiger: Vorschaukreis in wahrer Größe
  header.foundAt = (/** @type {MouseEvent} */ event) => {
    const here = map.mouseEventToLatLng(event), distances = candidates().map(s => kmFrom(here.lat, here.lng, s)), radius = startRadius(distances);
    const px = map.latLngToContainerPoint(here.toBounds(radius * 2000).getNorthEast()).x - map.latLngToContainerPoint(here).x;
    const r = Math.min(Math.max(px, 12), 2000);
    Object.assign(hint.ring.style, { width: `${2 * r}px`, height: `${2 * r}px`, left: `${-r}px`, top: `${-r}px` });
    return { count: distances.filter(d => d <= radius).length, radius };
  };
  hint.foundAt = header.foundAt;
  extend(hint, 'isSuppressed', (old) => !!at || old());

  // Kreis mit der Maus verschieben: gleiche Größe, kein Zoom
  const moveTo = (/** @type {{ lat: number, lng: number }} */ to) => {
    if (!at) return;
    at = { ...at, lat: to.lat, lng: to.lng, own: false, place: '' };
    apply();
  };
  circle.onGrab = () => { closeMenu(); map.closePopup(); map.fire('closepopups'); listingCore.clearConnection(); };
  extend(circle, 'onMoved', (old, to) => {
    if (!at) return old(to);
    moveTo(to);
    markOwn();
    showPlace();
  });
  circle.onDrag = (/** @type {{ lat: number, lng: number }} */ to) => {
    if (performance.now() - dragShown < DRAG_UPDATE_MS) return;
    dragShown = performance.now();
    moveTo(to);
  };

  showToast(t('lcOn'), { quiet: true });
}
