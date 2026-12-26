// @ts-check
// nearest-mode.js — Testentwurf „In der Nähe“ als Liste neben dem Umkreis (Schalter: „/lc“ im Suchfeld oder ?lc). Nur mit Maus; ohne Maus bleibt „In der Nähe“.
// Kopf: PLZ | Ort (editierbar), Pille (−) „3 Spaces bis 25 km“ (+). Zeile: km, Space-ID, Name, Tür; die gewählte dazu mit Adresse und Lesezeichen,
// Schweif und Linie zum Pin (connection-line.js). Der Umkreis hat feste Stufen (STEPS), was darin liegt, steht in der Liste, und die Karte zoomt
// auf den Kreis. Die Treffer tragen ihre ID im Pin, das Dropdown ist solange hochgerollt. ↑↓ Eintrag, ←→ Umkreis, Enter Popup, Esc zu.
// Fadenkreuz im Suchfeld: eigener Standort.

import AppConfig, { createLeafletIcon } from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { isPhone, isTouch } from '../shared/layout-mode.js';
import { showToast } from '../shared/toast.js';
import { closeButtonHtml } from '../shared/close-button.js';
import { coordsOf } from '../overlay/address-lookup.js';

const KEY = 'lc';                      // sessionStorage und ?lc: gilt für diesen Tab
const STEPS = [5, ...AppConfig.settings.radiusOptions];   // wie „In der Nähe“, dazu 5 km für Großstädte
const LIST_WIDTH = 340;                // wie css/nearest-mode.css
const GAP = 130;                       // Umkreis ↔ Liste: so viel Platz brauchen Schweif und Linie
const FURTHER = [0, 60, 140];          // weiter weg, wenn dort fremde Pins oder das Popup liegen
const EDGE = 8, CHIPS = 48;            // CHIPS: Filterleiste unter dem Suchfeld
const DRAG_UPDATE_MS = 100, ANIM_MS = 320, GROW_MS = 300;
const LOCATION_MAX_AGE_MS = 360 * 60 * 1000;   // so lange gilt ein einmal ermittelter Standort

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {{ left: number, top: number, right: number, bottom: number }} Box */

/** Die `n` nächsten, nächster zuerst, mit Entfernung in km (Luftlinie)
 *  @param {any[]} spaces @param {number} lat @param {number} lon @param {number} n @returns {any[]} */
export const nearestSpaces = (spaces, lat, lon, n) => spaces
  .map(s => ({ ...s, distance: AppConfig.calculateDistance(lat, lon, s.loc.lat, s.loc.long) }))
  .sort((a, b) => a.distance - b.distance)
  .slice(0, n);

/**
 * Platz für die Liste: rechts neben dem Umkreis (der Schweif zeigt nach links), auf Höhe seiner Mitte, sonst nach oben oder unten versetzt.
 * @param {Point} center @param {number} radius Umkreis in px @param {{ width: number, height: number }} size der Liste
 * @param {Box[]} blocked Suchfeld, fremde Pins, Popup @param {Box} area erlaubte Fläche
 * @returns {{ left: number, top: number } | null} null = rechts ist nicht genug Platz
 */
export function findSpot(center, radius, { width, height }, blocked, area) {
  const middle = center.y - height / 2;
  for (const further of FURTHER) {
    const left = center.x + radius + GAP + further;
    if (left + width > area.right) break;
    for (const shift of [0, -height / 4, height / 4, -height / 2 + 30, height / 2 - 30]) {
      const top = Math.max(area.top, Math.min(middle + shift, area.bottom - height));
      if (!blocked.some(b => b.right > left && b.left < left + width && b.bottom > top && b.top < top + height)) return { left, top };
    }
  }
  return null;
}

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

/** Entfernung in der Zeile, ohne Einheit @param {number} km */
const short = (km) => (km < 10 ? km.toFixed(1).replace('.', appContext.i18n?.t('nearbySpaces.lcDecimal') || ',') : String(Math.round(km)));

/** „Straße 6, 10997 Berlin“ @param {any} loc */
const addressLine = (loc) => [[loc.street?.name, loc.street?.number, loc.street?.ext].filter(Boolean).join(' '), [loc.plz, loc.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');

/** @param {string} tag @param {string} className @param {string} [text] */
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** @param {string} className @param {string} text @param {string} label @param {() => void} onClick */
const button = (className, text, label, onClick) => {
  const node = /** @type {HTMLButtonElement} */ (el('button', className, text));
  node.type = 'button';
  node.setAttribute('aria-label', label);
  node.title = label;
  node.addEventListener('click', onClick);
  return node;
};

/** @param {any} header NearbyHeader nach init() */
export function enable(header) {
  if (!header.map || header.isNearestMode) return;   // ohne Karte: eingebettet
  header.isNearestMode = true;
  sessionStorage.setItem(KEY, '1');
  header.hide();
  const { doorIcon, connect, disconnect, bookmarks, statusColor, statusFill, ensureCss } = header.listParts;   // aus main.js: eigene Importe zerlegten das Startpaket
  const styles = ensureCss('css/nearest-mode.css');

  const { map, circle, listingCore, hint } = header;
  const t = (/** @type {string} */ k) => appContext.i18n?.t(`nearbySpaces.${k}`) || k;
  const inner = { showAtCursor: header.showAtCursor.bind(header), hide: header.hide.bind(header), foundAt: header.foundAt.bind(header) };
  const usesMouse = () => !isTouch() && !isPhone();
  const root = document.documentElement;
  const pins = L.layerGroup();
  let km = STEPS[0], active = -1, dragShown = 0;
  /** @type {number | undefined} Entfernung zum nächsten überhaupt */ let nearest;
  /** @type {(() => void) | undefined} */ let framed;
  let place = { plz: '', town: '' };
  /** @type {{ lat: number, lng: number }} */ let center = { lat: 0, lng: 0 };
  /** @type {any[]} */ let found = [];
  /** @type {any[]} */ let markers = [];
  /** @type {any} */ let tooltip = null;
  /** @type {number | null} Space, dessen Popup aus der Liste geöffnet wurde */ let openId = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */ let lineTimer;

  /** Gesucht wird in dem, was die Filter als Pins übrig lassen */
  const candidates = () => {
    const shown = appContext.searchFilter?.lastFilteredIds;
    return (appContext.locations ?? []).filter((/** @type {any} */ l) => !shown || shown.has(l.ID));
  };
  const sortedFrom = (/** @type {number} */ lat, /** @type {number} */ lng) => nearestSpaces(candidates(), lat, lng, Infinity);
  /** @param {boolean} [auto] mit passender Startstufe (neuer Ort) */
  const recompute = (auto) => {
    const sorted = sortedFrom(center.lat, center.lng);
    if (auto) km = header.autoRadius(sorted, STEPS);
    found = sorted.filter(s => s.distance <= km);
    nearest = sorted[0]?.distance;
  };
  /** Gebiet des Umkreises (unabhängig davon, ob der gezeichnete Kreis gerade noch wächst) */
  const area = () => L.latLng(center).toBounds(km * 2000);

  // ── Pins der Treffer: mit Space-ID, über den ausgeblassten übrigen ──────

  const drawPins = () => {
    pins.clearLayers();
    markers = found.map((space, i) => {
      const icon = createLeafletIcon(statusFill(space));
      icon.options.className = 'ms-marker-icon nearest-pin';
      icon.options.html = String(icon.options.html)
        .replace(`fill="${statusFill(space)}"`, `style="fill:${statusFill(space)}"`)
        .replace('r="3"/>', `r="9.3"/><text x="12.5" y="15.6" text-anchor="middle">${Number(space.ID)}</text>`);
      const marker = L.marker([space.loc.lat, space.loc.long], { icon, keyboard: false, zIndexOffset: 1000 });
      marker.on('click', () => open(i));
      marker.on('mouseover', () => select(i));
      pins.addLayer(marker);
      return marker;
    });
    pins.addTo(map);
  };

  // ── Auswahl ─────────────────────────────────────────────────────────────

  const rows = () => /** @type {HTMLElement[]} */ ([...(tooltip?.getElement()?.querySelectorAll('.nearest-item') ?? [])]);
  const link = () => {
    const row = rows()[active], marker = markers[active];
    if (row && marker) connect(row, marker, statusFill(found[active]), AppConfig.settings.connectionWeightSearch);
    else disconnect();
  };

  /** @param {number} next Index in der Liste, -1 = keiner */
  const select = (next) => {
    if (next === active) return;
    clearTimeout(lineTimer);
    if (openId !== null) { openId = null; map.closePopup(); }
    markers[active]?._icon?.classList.remove('pin-big');
    markers[active]?.setZIndexOffset(1000);
    active = next;
    rows().forEach((row, i) => row.classList.toggle('is-active', i === active));
    markers[active]?._icon?.classList.add('pin-big');
    markers[active]?.setZIndexOffset(2000);
    link();
  };

  const open = (/** @type {number} */ index) => {
    select(index);
    const space = found[index], marker = space && appContext.markerById.get(space.ID);
    if (!marker) return;
    openId = space.ID;
    appContext.mapUtils?.revealPin?.(marker);
    marker.openPopup();
    setTimeout(() => {
      const popup = marker.getPopup()?.getElement()?.querySelector('.leaflet-popup-content-wrapper')?.getBoundingClientRect();
      if (popup && tooltip && openId === space.ID) position(popup);
    }, ANIM_MS);
  };

  // ── Liste neben dem Umkreis ─────────────────────────────────────────────

  /** Rechts neben den Umkreis setzen @param {DOMRect} [popup] */
  const position = (popup) => {
    const element = /** @type {HTMLElement} */ (tooltip.getElement()), rect = map.getContainer().getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = element;
    const at = map.latLngToContainerPoint(center);
    const radius = map.latLngToContainerPoint(area().getNorthEast()).x - at.x;
    const space = { left: EDGE, top: EDGE, right: rect.width - EDGE, bottom: rect.height - EDGE };
    const onMap = (/** @type {DOMRect} */ r, below = 0) => ({ left: r.left - rect.left, right: r.right - rect.left, top: r.top - rect.top, bottom: r.bottom - rect.top + below });
    const search = document.querySelector('.search-input-row')?.getBoundingClientRect();
    const fixed = [...(search ? [onMap(search, CHIPS)] : []), ...(popup ? [onMap(popup)] : [])];
    const others = [...map.getPane('markerPane').children].filter((/** @type {Element} */ icon) => !icon.classList.contains('nearest-pin'))
      .map((/** @type {Element} */ icon) => onMap(icon.getBoundingClientRect()));
    const size = { width, height };
    let spot = findSpot(at, radius, size, [...fixed, ...others], space) ?? findSpot(at, radius, size, fixed, space);
    // von Hand so weit hineingezoomt, dass rechts kein Platz ist: an den rechten Rand, unter das Suchfeld
    spot ??= { left: space.right - width, top: Math.max(space.top, Math.min((fixed[0]?.bottom ?? 0) + EDGE, space.bottom - height)) };
    tooltip.options.offset = L.point(spot.left - at.x, 0);
    tooltip.update();
    element.style.translate = `0 ${spot.top + height / 2 - at.y}px`;
    link();
  };

  /** Auf den Umkreis zoomen, links neben dem Platz für die Liste; auch zwischen den Zoomstufen, damit jeder Kreis gleich groß erscheint
   *  @param {() => void} after */
  const frame = (after) => {
    const zoom = appContext.zoomManager;
    if (framed) map.off('moveend', framed);
    framed = () => {
      framed = undefined;
      if (zoom) { zoom._isAutoZooming = false; map.options.zoomSnap = zoom._zoomSnap; }
      after();
    };
    if (zoom) { zoom._isAutoZooming = true; zoom._userMoved = false; map.options.zoomSnap = 0; }
    map.once('moveend', framed);
    map.fitBounds(area(), { paddingTopLeft: L.point(3 * EDGE, 3 * EDGE), paddingBottomRight: L.point(LIST_WIDTH + GAP + EDGE, 3 * EDGE), animate: true });
  };

  /** Liste neu füllen, wenn die Karte steht, und den nächsten wählen */
  const showFirst = () => { if (tooltip && circle.layer) { show(); select(found.length ? 0 : -1); } };

  /** Der Kreis springt an einen anderen Ort @param {number} lat @param {number} lng */
  const jumpTo = (lat, lng) => {
    select(-1);
    map.closePopup();
    center = { lat, lng };
    recompute(true);
    circle.draw(lat, lng, km);
    lookUpPlace();
    frame(showFirst);
  };

  /** Adresse des Mittelpunkts erfragen (bis dahin und ohne Netz: Koordinaten) */
  const lookUpPlace = async () => {
    const own = header.center = { lat: center.lat, lon: center.lng };
    place = { plz: '', town: header.coordinates() };
    await header.lookUpAddress(own);
    if (header.center !== own) return;
    const [, plz = '', town = ''] = /^(\d{4,5}\s+)?(.*)$/.exec(header.place()) ?? [];
    place = { plz: plz.trim(), town };
    for (const key of /** @type {const} */ (['plz', 'town'])) {
      const input = /** @type {HTMLInputElement | null} */ (tooltip?.getElement()?.querySelector(`.nearest-${key}`));
      if (input && document.activeElement !== input) input.value = place[key];
    }
  };

  /** Eigener Standort, auf rund 1 km gerundet (genauer geht nichts an den Ortsdienst). Der Browser fragt beim ersten Mal */
  const locate = () => {
    const failed = () => showToast(t('lcNoLocation'), { quiet: true });
    if (!navigator.geolocation) return failed();
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const lat = Math.round(coords.latitude * 100) / 100, lng = Math.round(coords.longitude * 100) / 100;
      if (!tooltip) openAt(lat, lng); else jumpTo(lat, lng);
    }, failed, { maximumAge: LOCATION_MAX_AGE_MS, timeout: 10000 });
  };

  /** Erste Zeile: Standort, PLZ | Ort, Schließen. Enter sucht; gesucht wird nur, was geändert wurde */
  const head = () => {
    const line = el('div', 'nearest-head');
    const own = button('nearest-own', '', t('lcLocate'), locate);
    own.append(el('i', AppConfig.icons.ui.crosshairs));
    const fields = el('span', 'nearest-place');
    const [plz, town] = /** @type {const} */ (['plz', 'town']).map((key) => {
      const input = /** @type {HTMLInputElement} */ (el('input', `nearest-${key}`));
      input.type = 'text';
      input.value = place[key];
      input.placeholder = t(key === 'plz' ? 'lcPlz' : 'lcTown');
      input.setAttribute('aria-label', input.placeholder);
      input.addEventListener('focus', () => input.select());
      return input;
    });
    fields.append(plz, town);
    fields.addEventListener('keydown', async (event) => {
      if (event.key === 'Escape') { event.stopPropagation(); plz.value = place.plz; town.value = place.town; /** @type {HTMLElement} */ (event.target).blur(); }
      if (event.key !== 'Enter') return;
      event.preventDefault();
      // eine neue PLZ zieht den alten Ort nicht mit (und umgekehrt)
      const changed = [[plz, place.plz], [town, place.town]].filter(([input, before]) => /** @type {HTMLInputElement} */ (input).value !== before);
      const query = (changed.length ? changed.map(([input]) => /** @type {HTMLInputElement} */ (input).value) : [plz.value, town.value]).join(' ').trim();
      const hit = query ? await coordsOf(query, center) : null;
      if (!tooltip) return;
      if (!hit) { showToast(t('lcNoPlace'), { quiet: true }); return; }
      /** @type {HTMLElement} */ (event.target).blur();
      jumpTo(hit[0], hit[1]);
    });
    const close = el('span', '');
    close.innerHTML = closeButtonHtml(t('lcClose'), 'nearest-close is-corner');
    close.firstElementChild?.addEventListener('click', () => header.hide());
    line.append(own, fields, close.firstElementChild ?? '');
    return line;
  };

  /** (−) „3 Spaces bis 25 km“ (+) */
  const pill = () => {
    const line = el('div', 'nearest-pill');
    const text = t('lcTitle').replace('{n}', String(found.length)).replace('{spaces}', appContext.i18n?.spacesWord(found.length) || 'Spaces').replace('{km}', String(km));
    const [less, more] = [-1, 1].map(way => button('nearest-step', way < 0 ? '−' : '+', t(way < 0 ? 'radiusPrev' : 'radiusNext'), () => step(way)));
    less.disabled = km === STEPS[0];
    more.disabled = km === STEPS.at(-1) || found.length >= candidates().length;
    line.append(less, el('span', 'nearest-title', text), more);
    return line;
  };

  const item = (/** @type {any} */ space, /** @type {number} */ i) => {
    const row = el('div', 'nearest-item');
    row.style.setProperty('--status-color', statusColor(space));
    const details = el('span', 'nearest-more');
    details.append(el('span', '', addressLine(space.loc)));
    details.insertAdjacentHTML('beforeend', bookmarks.createBookmarkIcon(space.ID, 'nearest-bookmark'));
    row.append(el('span', 'nearest-km', `${short(space.distance)} km`), el('span', 'nearest-id', String(space.ID)), el('span', 'nearest-name', space.name), el('span', 'nearest-door'), details);
    row.querySelector('.nearest-door')?.append(doorIcon(space));
    row.addEventListener('click', () => open(i));
    row.addEventListener('mouseenter', () => select(i));
    bookmarks.initializeBookmarkListeners(row);
    return row;
  };

  const content = () => {
    const list = el('div', 'nearest-list');
    const body = el('div', 'nearest-body');
    if (found.length) body.append(...found.map(item));
    else body.append(el('div', 'nearest-none', t('lcFar').replace('{km}', short(nearest ?? 0))));
    body.addEventListener('scroll', link, { passive: true });
    list.append(head(), pill(), body);
    return list;
  };

  /** Liste und Pins (neu) füllen und setzen; danach wählt der Aufrufer */
  const show = () => {
    const isNew = !tooltip;
    disconnect();
    active = -1;
    drawPins();
    if (isNew) {
      tooltip = L.tooltip({ pane: 'popupPane', opacity: 1, direction: 'right', className: 'nearest-tip' }).setLatLng(center).setContent(content()).addTo(map);
      const element = tooltip.getElement();
      L.DomEvent.disableClickPropagation(element);
      L.DomEvent.disableScrollPropagation(element);
      root.classList.add('nearest-on');
    } else tooltip.setLatLng(center).setContent(content());
    position();
    if (isNew) tooltip?.getElement()?.querySelector('.nearest-list')?.classList.add('is-growing');
  };

  const close = () => {
    clearTimeout(lineTimer);
    pins.clearLayers();
    root.classList.remove('nearest-on');
    if (!tooltip) return;
    select(-1);
    const element = tooltip.getElement();
    tooltip.remove();
    element?.remove();   // Leaflet selbst ließe es noch 0,2 s stehen
    tooltip = null;
    listingCore.hoverOpensPopup = true;
  };

  /** @param {number} way -1 oder 1 */
  const step = (way) => {
    const next = STEPS[STEPS.indexOf(km) + way];
    if (!next || circle.isDragging || (way > 0 && found.length >= candidates().length)) return;
    select(-1);
    map.closePopup();
    km = next;
    recompute();
    circle.draw(center.lat, center.lng, km, { animate: true });
    frame(showFirst);
  };

  /** Nächsten Eintrag wählen und in den sichtbaren Teil der Liste holen @param {number} way -1 oder 1 */
  const move = (way) => {
    const length = found.length;
    if (!length) return;
    select(active < 0 ? (way > 0 ? 0 : length - 1) : (active + way + length) % length);
    const row = rows()[active], list = row?.parentElement;
    if (list) list.scrollTop = Math.min(row.offsetTop - EDGE, Math.max(list.scrollTop, row.offsetTop + row.offsetHeight + EDGE - list.clientHeight));
  };

  // ── Ablauf ──────────────────────────────────────────────────────────────

  /** Kreis und Liste um einen Punkt öffnen @param {number} lat @param {number} lng */
  function openAt(lat, lng) {
    const search = appContext.searchHeader;
    if (/** @type {HTMLInputElement | null} */ (document.getElementById('search-bar'))?.value) { search?.clearSearch(false, true); search?.refresh(); }
    document.getElementById('search-bar')?.blur();
    close();
    if (circle.layer) circle.remove();
    if (!candidates().length) return;
    center = { lat, lng };
    recompute(true);
    map.closePopup();
    map.fire('closepopups');
    map.keyboard.disable();
    listingCore.hoverOpensPopup = false;
    listingCore.clearConnection();
    hint.hide();
    circle.draw(lat, lng, km, { draggable: true });
    lookUpPlace();
    styles.then(() => {
      if (!circle.layer || center.lat !== lat || center.lng !== lng) return;
      frame(() => {
        if (!circle.layer || center.lat !== lat || center.lng !== lng) return;
        show();
        // die Linie kommt zuletzt, wenn die Liste steht
        lineTimer = setTimeout(() => select(found.length ? 0 : -1), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : GROW_MS);
      });
    });
  }

  header.showAtCursor = (/** @type {number} */ lat, /** @type {number} */ lng, /** @type {number} */ x, /** @type {number} */ y) => {
    if (!usesMouse()) return inner.showAtCursor(lat, lng, x, y);
    openAt(lat, lng);
  };

  header.hide = (/** @type {any} */ options) => {
    if (circle.isDragging) return;
    if (tooltip) { map.closePopup(); close(); }
    inner.hide(options);
  };

  header.foundAt = (/** @type {MouseEvent} */ event) => {
    if (!usesMouse()) return inner.foundAt(event);
    const { lat, lng } = map.mouseEventToLatLng(event);
    const sorted = sortedFrom(lat, lng), radius = header.autoRadius(sorted, STEPS);
    return { count: sorted.filter(s => s.distance <= radius).length, radius };
  };
  hint.foundAt = header.foundAt;
  const isSuppressed = hint.isSuppressed;
  hint.isSuppressed = () => !!tooltip || isSuppressed();

  circle.onGrab = () => { select(-1); map.closePopup(); map.fire('closepopups'); };
  const moveTo = (/** @type {{ lat: number, lng: number }} */ to) => {
    center = to;
    recompute();
  };
  const moved = circle.onMoved, dragged = circle.onDrag;
  circle.onDrag = (/** @type {{ lat: number, lng: number }} */ to) => {
    if (!tooltip) return dragged?.(to);
    if (performance.now() - dragShown < DRAG_UPDATE_MS) return;
    dragShown = performance.now();
    moveTo(to);
    drawPins();
    tooltip.setLatLng(center).setContent(content());   // die Liste läuft am Kreis mit; neu gesetzt wird sie beim Loslassen
  };
  circle.onMoved = (/** @type {{ lat: number, lng: number }} */ to) => {
    if (!tooltip) return moved(to);
    moveTo(to);
    lookUpPlace();
    showFirst();
  };

  map.on('zoomend', () => { if (tooltip && !circle.isDragging && !framed) position(); });   // von Hand gezoomt: der Kreis ist größer oder kleiner
  document.addEventListener('filterResultsChanged', () => {
    if (!tooltip || circle.isDragging) return;
    const before = found.map(s => s.ID).join();
    recompute();
    if (found.map(s => s.ID).join() === before) return;
    if (!candidates().length) { header.hide(); return; }
    showFirst();
  });
  const searchBar = document.getElementById('search-bar');
  searchBar?.addEventListener('input', () => { if (tooltip) header.hide(); });

  // Fadenkreuz im Suchfeld: „In meiner Nähe“
  if (usesMouse()) {
    const own = button('nearest-locate', '', t('lcLocate'), locate);
    own.append(el('i', AppConfig.icons.ui.crosshairs));
    searchBar?.parentElement?.append(own);
    root.classList.add('nearest-mode');
  }

  // Der Cursor blinkt auch jetzt im leeren Suchfeld (search-cursor.js): Pfeile, Enter und Esc gehören trotzdem der Liste, bis man tippt
  document.addEventListener('keydown', (event) => {
    const target = /** @type {HTMLElement} */ (event.target);
    if (!tooltip || (target.matches('input, textarea') && target.id !== 'search-bar') || event.ctrlKey || event.metaKey || event.altKey) return;
    const actions = /** @type {Record<string, () => void>} */ ({
      ArrowDown: () => move(1),
      ArrowUp: () => move(-1),
      ArrowRight: () => step(1),
      ArrowLeft: () => step(-1),
      Escape: () => header.hide(),
    });
    if (event.key === 'Enter' && active >= 0) actions.Enter = () => open(active);
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  }, { capture: true });

  showToast(t('lcOn'), { quiet: true });
}
