// @ts-check
// nearest-mode.js — Testentwurf „die 5 nächsten“ als Liste neben dem Umkreis, im Schild der Namensliste (Schalter: „/lc“ im Suchfeld oder ?lc). Nur mit Maus; ohne Maus bleibt „In der Nähe“.
// Darüber PLZ/Ort (editierbar), eine Zeile je Space (Tür, Name, km), (−)/(+) im Titel ändern Listenlänge und damit den Umkreis, ↑↓ Eintrag, ←→ Länge, Enter Popup, Esc zu.

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { isPhone, isTouch } from '../shared/layout-mode.js';
import { showToast } from '../shared/toast.js';
import { coordsOf } from '../overlay/address-lookup.js';

const KEY = 'lc';                  // sessionStorage und ?lc: gilt für diesen Tab
const COUNTS = [5, 10, 15, 20];
const FAR_KM = 50;                 // ist schon der nächste weiter weg, sagt der Titel das
const TIP = 3, BASE = TIP + 12;    // Kegel setzt am Kreisrand an, fast spitz (Radius TIP); näher als BASE an Ober-/Unterkante läuft er nicht in die Liste
const CONE = TIP + 40;             // Kreisrand ↔ Liste, wie bei der Namensliste
const FURTHER = [0, 60, 140];      // so viel weiter weg (dann ohne Kegel), wenn dort fremde Pins oder das Popup liegen
const EDGE = 8, TOP = 40, LEAFLET_GAP = 6;
const PIN = { x: 14, top: 40, bottom: 4 };   // so viel Platz braucht ein Pin um seine Spitze
const DRAG_UPDATE_MS = 100, ANIM_MS = 320;
const LINE_PANE = 'nearestLine', SVG = 'http://www.w3.org/2000/svg';

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {{ left: number, top: number, right: number, bottom: number }} Box */
/** @typedef {{ side: number, tilt: number, further: number }} Choice side: 1 = rechts, -1 = links; tilt: Grad über (+) oder unter (−) der Mitte */
/** @typedef {Choice & { left: number, top: number, origin: Point }} Spot Lage der Liste; origin: Ansatz des Kegels auf dem Kreisrand */

/** Die `n` nächsten, nächster zuerst, mit Entfernung in km (Luftlinie)
 *  @param {any[]} spaces @param {number} lat @param {number} lon @param {number} n @returns {any[]} */
export const nearestSpaces = (spaces, lat, lon, n) => spaces
  .map(s => ({ ...s, distance: AppConfig.calculateDistance(lat, lon, s.loc.lat, s.loc.long) }))
  .sort((a, b) => a.distance - b.distance)
  .slice(0, n);

/** Umkreis um die Treffer: knapp hinter dem fernsten @param {{ distance: number }[]} found */
export const circleKm = (found) => Math.max(1, (found.at(-1)?.distance ?? 10) * 1.03);

/** Entfernung wie in Zeile und Titel, ohne Einheit @param {number} km */
const short = (km) => (km < 10 ? km.toFixed(1).replace('.', appContext.i18n?.t('nearbySpaces.lcDecimal') || ',') : String(Math.round(km)));

// Rechts vor links, schräg oben oder unten vor mittig: so ist der Kegel am schlanksten
const CHOICES = [...[1, -1].flatMap(side => [35, -35, 55, -55].map(tilt => ({ side, tilt }))), { side: 1, tilt: 0 }, { side: -1, tilt: 0 }];

/**
 * Platz für die Liste: außerhalb des Umkreises, der Kegel kurz vom Kreisrand aus.
 * @param {Point} center Klickpunkt @param {number} radius Umkreis in px @param {{ width: number, height: number }} size der Liste
 * @param {Box[]} blocked fremde Pins, Popup @param {Box} area erlaubte Fläche @param {Choice | null} [previous] bleibt, solange er noch passt
 * @returns {Spot | null} null = neben dem Kreis ist nicht genug Platz
 */
export function findSpot(center, radius, { width, height }, blocked, area, previous) {
  const choices = FURTHER.flatMap(further => CHOICES.map(choice => ({ ...choice, further })));
  for (const { side, tilt, further } of previous ? [previous, ...choices] : choices) {
    const angle = tilt * Math.PI / 180;
    const origin = { x: center.x + side * radius * Math.cos(angle), y: center.y - radius * Math.sin(angle) };
    const left = side > 0 ? origin.x + CONE + further : origin.x - CONE - further - width;
    const lowest = Math.max(area.top, origin.y - height + BASE), highest = Math.min(area.bottom - height, origin.y - BASE);
    if (left < area.left || left + width > area.right || lowest > highest) continue;
    // oben: der Ansatz sitzt unten an der Liste, sie ragt nach oben — unten umgekehrt
    const top = Math.max(lowest, Math.min(origin.y - (tilt > 0 ? height - BASE : tilt < 0 ? BASE : height / 2), highest));
    const nearX = Math.max(left, Math.min(center.x, left + width)), nearY = Math.max(top, Math.min(center.y, top + height));
    if (Math.hypot(nearX - center.x, nearY - center.y) < radius
      || blocked.some(b => b.right > left && b.left < left + width && b.bottom > top && b.top < top + height)) continue;
    return { side, tilt, further, left, top, origin };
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

/** @param {any} header NearbyHeader nach init() */
export function enable(header) {
  if (!header.map || header.isNearestMode) return;   // ohne Karte: eingebettet
  header.isNearestMode = true;
  sessionStorage.setItem(KEY, '1');
  header.hide();
  const { nameRow, conePath, ensureCss } = header.listParts;   // aus main.js: ein eigener Import zerlegte das Startpaket in mehr Dateien
  const styles = ensureCss('css/nearest-mode.css');

  const { map, circle, listingCore, hint } = header;
  const t = (/** @type {string} */ k) => appContext.i18n?.t(`nearbySpaces.${k}`) || k;
  const inner = { showAtCursor: header.showAtCursor.bind(header), hide: header.hide.bind(header), foundAt: header.foundAt.bind(header) };
  const usesMouse = () => !isTouch() && !isPhone();
  let count = COUNTS[0], active = -1, dragShown = 0, placeText = '';
  /** @type {{ lat: number, lng: number }} */ let center = { lat: 0, lng: 0 };
  /** @type {any[]} */ let found = [];
  /** @type {any} */ let tooltip = null;
  /** @type {HTMLElement | null} */ let line = null;
  /** @type {Spot | null} */ let spot = null;
  /** @type {number | null} Space, dessen Popup aus der Liste geöffnet wurde */ let openId = null;

  /** Gesucht wird in dem, was die Filter als Pins übrig lassen */
  const candidates = () => {
    const shown = appContext.searchFilter?.lastFilteredIds;
    return (appContext.locations ?? []).filter((/** @type {any} */ l) => !shown || shown.has(l.ID));
  };
  const recompute = () => { found = nearestSpaces(candidates(), center.lat, center.lng, count); };

  // ── Linie vom Eintrag zum Pin ───────────────────────────────────────────

  const rows = () => /** @type {HTMLElement[]} */ ([...(tooltip?.getElement()?.querySelectorAll('.cluster-name') ?? [])]);
  const draw = () => {
    const row = rows()[active], space = found[active];
    if (!row || !space) { line?.remove(); line = null; return; }
    if (!line) {
      if (!map.getPane(LINE_PANE)) map.createPane(LINE_PANE).style.zIndex = '645';
      line = /** @type {any} */ (document.createElementNS(SVG, 'svg'));
      line?.setAttribute('class', 'nearest-line');
      line?.append(document.createElementNS(SVG, 'path'));
      map.getPane(LINE_PANE).append(line);
    }
    const area = map.getContainer().getBoundingClientRect(), own = row.getBoundingClientRect(), box = tooltip.getElement().getBoundingClientRect();
    const pin = map.latLngToContainerPoint([space.loc.lat, space.loc.long]);
    const way = pin.x > box.left - area.left + box.width / 2 ? 1 : -1;
    const x = (way > 0 ? box.right : box.left) - area.left, y = own.top + own.height / 2 - area.top;
    const origin = map.containerPointToLayerPoint([0, 0]), bend = Math.max(24, Math.abs(pin.x - x) / 2);
    const element = /** @type {HTMLElement} */ (line);
    element.style.left = `${origin.x}px`;
    element.style.top = `${origin.y}px`;
    element.style.color = row.style.getPropertyValue('--status-color');
    element.firstElementChild?.setAttribute('d', `M${x} ${y}C${x + way * bend} ${y} ${pin.x} ${pin.y} ${pin.x} ${pin.y}`);
  };

  /** @param {number} next Index in der Liste, -1 = keiner */
  const select = (next) => {
    if (next === active) return;
    if (openId !== null) { openId = null; map.closePopup(); }
    const before = found[active];
    if (before) listingCore.removeHoverEffects(before);
    active = next;
    rows().forEach((row, i) => row.classList.toggle('is-active', i === active));
    if (found[active]) listingCore.applyHoverEffects(rows()[active], found[active]);
    draw();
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
      if (popup && tooltip && openId === space.ID) place(popup);
    }, ANIM_MS);
  };

  // ── Liste neben dem Umkreis ─────────────────────────────────────────────────

  /** Neben den Umkreis setzen; im Kreis bleibt alles frei, die Linie führt hinein @param {DOMRect} [popup] @param {boolean} [mayMove] */
  const place = (popup, mayMove = true) => {
    const element = /** @type {HTMLElement} */ (tooltip.getElement()), rect = map.getContainer().getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = element;
    const at = map.latLngToContainerPoint(center);
    const radius = map.latLngToContainerPoint(circle.layer.getBounds().getNorthEast()).x - at.x;
    const right = (document.querySelector('.search-container')?.getBoundingClientRect().left || window.innerWidth) - rect.left - EDGE;
    const area = { left: EDGE, top: EDGE, right, bottom: rect.height - EDGE };
    const onMap = (/** @type {DOMRect} */ r) => ({ left: r.left - rect.left, right: r.right - rect.left, top: r.top - rect.top, bottom: r.bottom - rect.top });
    const needed = popup ? [onMap(popup)] : [];
    const others = [...map.getPane('markerPane').children].map((/** @type {Element} */ icon) => onMap(icon.getBoundingClientRect()));   // Pins und Kreise
    const size = { width, height };
    const next = findSpot(at, radius, size, [...needed, ...others], area, spot) ?? findSpot(at, radius, size, needed, area, spot);
    const side = spot?.side ?? (at.x > (area.left + area.right) / 2 ? -1 : 1);
    if (!next && mayMove && !popup) {   // kein Platz neben dem Kreis: die Karte rückt ihn zur Seite
      const zoom = appContext.zoomManager, room = width + CONE + EDGE, searchSide = rect.width - right;
      if (zoom) { zoom._isAutoZooming = true; zoom._userMoved = false; }
      spot = null;
      map.once('moveend', () => { if (zoom) zoom._isAutoZooming = false; if (tooltip) place(undefined, false); });
      map.fitBounds(circle.layer.getBounds(), {
        paddingTopLeft: L.point(EDGE + (side < 0 ? room : 0), TOP), paddingBottomRight: L.point(searchSide + (side > 0 ? room : 0), 24), animate: true,
      });
      return;
    }
    // von Hand so weit hineingezoomt, dass daneben kein Platz ist: an den Rand, ohne Kegel
    spot = next;
    const left = next?.left ?? (side > 0 ? area.right - width : area.left);
    const top = next?.top ?? Math.max(area.top, Math.min(at.y - height / 2, area.bottom - height));
    const way = next?.side ?? side, gap = way > 0 ? left - at.x : at.x - left - width;
    tooltip.options.direction = way > 0 ? 'right' : 'left';
    tooltip.options.offset = L.point((gap - LEAFLET_GAP) * way, 0);
    tooltip.update();
    element.style.translate = `0 ${top + height / 2 - at.y}px`;
    const hasCone = next?.further === 0, from = next?.origin ?? at;
    element.classList.toggle('is-free', !hasCone);
    if (hasCone) {
      const title = /** @type {HTMLElement} */ (element.querySelector('.cluster-names-title'));
      element.style.setProperty('--cone-direction', way > 0 ? 'to right' : 'to left');
      element.style.setProperty('--cone', conePath({ x: from.x - left, y: from.y - top }, TIP, width, height, title.offsetHeight));
    }
    element.style.transformOrigin = `${from.x - left}px ${from.y - top}px`;   // wächst aus dem Ansatz
    draw();
  };

  /** PLZ/Ort des Kreismittelpunkts; eine Eingabe mit Enter verlegt den Kreis dorthin */
  const placeField = () => {
    const form = document.createElement('form'), icon = document.createElement('i'), input = document.createElement('input');
    form.className = 'nearest-place';
    icon.className = AppConfig.icons.ui.crosshairs;
    input.type = 'text';
    input.value = placeText;
    input.placeholder = t('lcPlace');
    input.setAttribute('aria-label', t('lcPlace'));
    input.addEventListener('focus', () => input.select());
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();   // sonst leerte Esc die Suche
      input.value = placeText;
      input.blur();
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const hit = input.value.trim() ? await coordsOf(input.value.trim()) : null;
      if (!tooltip) return;
      if (!hit) { showToast(t('lcNoPlace'), { quiet: true }); input.value = placeText; return; }
      input.blur();
      jumpTo(hit[0], hit[1]);
    });
    form.append(icon, input);
    return form;
  };

  /** Adresse des Mittelpunkts erfragen (bis dahin und ohne Netz: Koordinaten) */
  const lookUpPlace = async () => {
    const own = header.center = { lat: center.lat, lon: center.lng };
    placeText = header.coordinates();
    await header.lookUpAddress(own);
    if (header.center !== own) return;
    placeText = header.place();
    const input = /** @type {HTMLInputElement | null} */ (tooltip?.getElement()?.querySelector('.nearest-place input'));
    if (input && document.activeElement !== input) input.value = placeText;
  };

  /** Der Kreis springt an einen eingegebenen Ort @param {number} lat @param {number} lng */
  const jumpTo = (lat, lng) => {
    select(-1);
    map.closePopup();
    center = { lat, lng };
    recompute();
    circle.draw(lat, lng, circleKm(found));
    lookUpPlace();
    spot = null;
    if (!map.getBounds().contains(circle.layer.getBounds())) {
      map.once('moveend', () => { if (tooltip) show(); });
      map.fitBounds(circle.layer.getBounds().pad(0.6), { animate: true });
    } else show();
  };

  const content = () => {
    const list = document.createElement('div');
    list.className = 'cluster-names-list';
    const title = document.createElement('div'), label = document.createElement('span');
    title.className = 'cluster-names-title';
    const isFar = (found[0]?.distance ?? 0) > FAR_KM, km = short((isFar ? found[0]?.distance : found.at(-1)?.distance) ?? 0);
    label.textContent = t(isFar ? 'lcFar' : 'lcTitle').replace('{n}', String(found.length)).replace('{km}', km);
    const [less, more] = [-1, 1].map((way) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'nearest-step';
      button.textContent = way < 0 ? '−' : '+';
      button.setAttribute('aria-label', t(way < 0 ? 'lcLess' : 'lcMore'));
      button.disabled = !COUNTS[COUNTS.indexOf(count) + way];
      button.addEventListener('click', () => step(way));
      return button;
    });
    title.append(less, label, more);
    const body = document.createElement('div');
    body.className = 'cluster-names-body';
    body.append(placeField(), ...found.map((space, i) => {
      const row = nameRow(space, () => open(i)), distance = document.createElement('small');
      distance.textContent = `${short(space.distance)} km`;
      row.append(distance);
      row.addEventListener('mouseenter', () => select(i));
      return row;
    }));
    list.append(title, body);
    return list;
  };

  /** Liste (neu) füllen und setzen */
  const show = () => {
    const isNew = !tooltip;
    active = -1;
    line?.remove();
    line = null;
    if (isNew) {
      tooltip = L.tooltip({ pane: 'popupPane', opacity: 1, direction: 'right', className: 'cluster-names nearest-list' }).setLatLng(center).setContent(content()).addTo(map);
      const element = tooltip.getElement();
      L.DomEvent.disableClickPropagation(element);
      L.DomEvent.disableScrollPropagation(element);
    } else tooltip.setLatLng(center).setContent(content());
    place();
    const element = tooltip?.getElement();
    if (isNew && element) {
      element.classList.add('is-growing');
      element.addEventListener('animationend', () => element.classList.remove('is-growing'), { once: true });
    }
  };

  const close = () => {
    if (!tooltip) return;
    select(-1);
    const element = tooltip.getElement();
    tooltip.remove();
    element?.remove();   // Leaflet selbst ließe es noch 0,2 s stehen
    tooltip = null;
    spot = null;
    line?.remove();
    line = null;
    listingCore.hoverOpensPopup = true;
  };

  /** @param {number} way -1 oder 1 */
  const step = (way) => {
    const next = COUNTS[COUNTS.indexOf(count) + way];
    if (!next || circle.isDragging) return;
    select(-1);
    map.closePopup();
    count = next;
    recompute();
    circle.draw(center.lat, center.lng, circleKm(found), { animate: true });
    setTimeout(() => { if (tooltip) show(); }, ANIM_MS);
  };

  // ── Ablauf ──────────────────────────────────────────────────────────────

  header.showAtCursor = (/** @type {number} */ lat, /** @type {number} */ lng, /** @type {number} */ x, /** @type {number} */ y) => {
    if (!usesMouse()) return inner.showAtCursor(lat, lng, x, y);
    const search = appContext.searchHeader;
    if (/** @type {HTMLInputElement | null} */ (document.getElementById('search-bar'))?.value) { search?.clearSearch(false, true); search?.refresh(); }
    document.getElementById('search-bar')?.blur();
    close();
    if (circle.layer) circle.remove();
    center = { lat, lng };
    count = COUNTS[0];
    recompute();
    if (!found.length) return;
    map.closePopup();
    map.fire('closepopups');
    map.keyboard.disable();
    listingCore.hoverOpensPopup = false;
    hint.hide();
    circle.draw(lat, lng, circleKm(found), { draggable: true });
    lookUpPlace();
    styles.then(() => { if (circle.layer && center.lat === lat && center.lng === lng) show(); });
  };

  header.hide = (/** @type {any} */ options) => {
    if (circle.isDragging) return;
    if (tooltip) { map.closePopup(); close(); }
    inner.hide(options);
  };

  header.foundAt = (/** @type {MouseEvent} */ event) => {
    if (!usesMouse()) return inner.foundAt(event);
    const { lat, lng } = map.mouseEventToLatLng(event);
    const hits = nearestSpaces(candidates(), lat, lng, COUNTS[0]);
    return { count: hits.length, radius: Math.max(1, Math.ceil(hits.at(-1)?.distance ?? 0)) };
  };
  hint.foundAt = header.foundAt;
  const isSuppressed = hint.isSuppressed;
  hint.isSuppressed = () => !!tooltip || isSuppressed();

  circle.onGrab = () => { select(-1); map.closePopup(); map.fire('closepopups'); };
  const moveTo = (/** @type {{ lat: number, lng: number }} */ to) => {
    center = to;
    recompute();
    circle.layer.setRadius(circleKm(found) * 1000);
  };
  const moved = circle.onMoved, dragged = circle.onDrag;
  circle.onDrag = (/** @type {{ lat: number, lng: number }} */ to) => {
    if (!tooltip) return dragged?.(to);
    if (performance.now() - dragShown < DRAG_UPDATE_MS) return;
    dragShown = performance.now();
    moveTo(to);
    tooltip.setLatLng(center).setContent(content());   // die Liste läuft am Kreis mit; neu gesetzt wird sie beim Loslassen
  };
  circle.onMoved = (/** @type {{ lat: number, lng: number }} */ to) => {
    if (!tooltip) return moved(to);
    moveTo(to);
    spot = null;
    lookUpPlace();
    show();
  };

  map.on('move zoom', () => { if (tooltip && active >= 0) draw(); });
  map.on('zoomend', () => { if (tooltip && !circle.isDragging) place(undefined, false); });   // der Kreis ist jetzt größer oder kleiner
  document.addEventListener('filterResultsChanged', () => {
    if (!tooltip || circle.isDragging) return;
    const before = found.map(s => s.ID).join();
    recompute();
    if (found.map(s => s.ID).join() === before) return;
    if (!found.length) { header.hide(); return; }
    circle.draw(center.lat, center.lng, circleKm(found), { animate: true });
    show();
  });
  document.getElementById('search-bar')?.addEventListener('input', () => { if (tooltip) header.hide(); });

  // Der Cursor blinkt auch jetzt im leeren Suchfeld (search-cursor.js): Pfeile, Enter und Esc gehören trotzdem der Liste, bis man tippt
  document.addEventListener('keydown', (event) => {
    const target = /** @type {HTMLElement} */ (event.target);
    if (!tooltip || (target.matches('input, textarea') && target.id !== 'search-bar') || event.ctrlKey || event.metaKey || event.altKey) return;
    const length = found.length;
    const actions = /** @type {Record<string, () => void>} */ ({
      ArrowDown: () => select((active + 1) % length),
      ArrowUp: () => select((active <= 0 ? length : active) - 1),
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
