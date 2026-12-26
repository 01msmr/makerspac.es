// @ts-check
// nearest-mode.js — Testentwurf „die 5 nächsten“ als Liste am Klickpunkt, im Schild der Namensliste (Schalter: „/lc“ im Suchfeld oder ?lc). Nur mit Maus; ohne Maus bleibt „In der Nähe“.
// Eine Zeile je Space (Tür, Name, km), (−)/(+) im Titel ändern Listenlänge und damit den Umkreis, ↑↓ Eintrag, ←→ Länge, Enter Popup, Esc zu.

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { isPhone, isTouch } from '../shared/layout-mode.js';
import { showToast } from '../shared/toast.js';

const KEY = 'lc';                  // sessionStorage und ?lc: gilt für diesen Tab
const COUNTS = [5, 10, 15, 20];
const FAR_KM = 50;                 // ist schon der nächste weiter weg, sagt der Titel das
const DOT = 22;                    // Kegel beginnt am Kreuz des Kreises (nearby-circle.js)
const CONE_GAPS = [DOT + 40, DOT + 56];   // Abstand Klickpunkt ↔ Liste mit Kegel; weiter weg steht sie ohne
const EDGE = 8, SHIFT = 24, CORNER = 12, LEAFLET_GAP = 6;
const PIN = { x: 14, top: 40, bottom: 4 };   // so viel Platz braucht ein Pin um seine Spitze
const DRAG_UPDATE_MS = 100, ANIM_MS = 320;
const LINE_PANE = 'nearestLine', SVG = 'http://www.w3.org/2000/svg';

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {{ left: number, top: number, right: number, bottom: number }} Box */
/** @typedef {{ gap: number, side: number, shift: number }} Spot side: 1 = rechts vom Klickpunkt, -1 = links */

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

/**
 * Platz für die Liste: so nah am Klickpunkt wie möglich, ohne etwas zu verdecken — erst mit Kegel, sonst gleich außerhalb.
 * @param {Point} center Klickpunkt @param {{ width: number, height: number }} size der Liste @param {Box[]} blocked Pins, Kreise, Popup @param {Box} area erlaubte Fläche
 * @param {Spot | null} [previous] bleibt, solange er noch passt
 * @returns {Spot | null} null = nirgends frei
 */
export function findSpot(center, { width, height }, blocked, area, previous) {
  const reach = Math.max(0, height / 2 - DOT - CORNER);   // so weit verschoben läuft der Kegel noch in die Kante
  const shifts = [0];
  for (let s = SHIFT; s < reach; s += SHIFT) shifts.push(s, -s);
  if (reach) shifts.push(reach, -reach);
  const outside = (/** @type {number} */ side) => Math.max(CONE_GAPS[0], ...blocked.map(b => (side > 0 ? b.right - center.x : center.x - b.left) + EDGE));
  const spots = [
    ...(previous ? [previous] : []),
    ...CONE_GAPS.flatMap(gap => [1, -1].flatMap(side => shifts.map(shift => ({ gap, side, shift })))),
    ...[1, -1].map(side => ({ gap: outside(side), side, shift: 0 })).sort((a, b) => a.gap - b.gap),
  ];
  return spots.find(({ gap, side, shift }) => {
    const left = side > 0 ? center.x + gap : center.x - gap - width, top = center.y - height / 2 + shift;
    return left >= area.left && left + width <= area.right && top >= area.top && top + height <= area.bottom
      && !blocked.some(b => b.right > left && b.left < left + width && b.bottom > top && b.top < top + height);
  }) ?? null;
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
  let count = COUNTS[0], active = -1, dragShown = 0;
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

  // ── Liste am Klickpunkt ─────────────────────────────────────────────────

  /** Neben den Klickpunkt setzen, ohne Treffer (und Popup) zu verdecken @param {DOMRect} [popup] @param {boolean} [mayMove] */
  const place = (popup, mayMove = true) => {
    const element = /** @type {HTMLElement} */ (tooltip.getElement()), rect = map.getContainer().getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = element;
    const at = map.latLngToContainerPoint(center);
    const right = (document.querySelector('.search-container')?.getBoundingClientRect().left || window.innerWidth) - rect.left - EDGE;
    const area = { left: EDGE, top: EDGE, right, bottom: rect.height - EDGE };
    const hits = found.map((space) => {
      const { x, y } = map.latLngToContainerPoint([space.loc.lat, space.loc.long]);
      return { left: x - PIN.x, right: x + PIN.x, top: y - PIN.top, bottom: y + PIN.bottom };
    });
    const onMap = (/** @type {DOMRect} */ r) => ({ left: r.left - rect.left, right: r.right - rect.left, top: r.top - rect.top, bottom: r.bottom - rect.top });
    if (popup) hits.push(onMap(popup));
    const others = [...map.getPane('markerPane').children].map((/** @type {Element} */ icon) => onMap(icon.getBoundingClientRect()));   // fremde Pins und Kreise
    const next = findSpot(at, { width, height }, [...hits, ...others], area, spot) ?? findSpot(at, { width, height }, hits, area, spot);
    if (!next && mayMove && !popup) {   // nirgends frei: Treffer nach rechts rücken, links wird Platz
      const bounds = L.latLngBounds(found.map(s => [s.loc.lat, s.loc.long])).extend(center);
      const zoom = appContext.zoomManager;
      if (zoom) { zoom._isAutoZooming = true; zoom._userMoved = false; }
      map.once('moveend', () => { if (zoom) zoom._isAutoZooming = false; if (tooltip) place(undefined, false); });
      map.fitBounds(bounds, { paddingTopLeft: L.point(width + CONE_GAPS[0] + PIN.x + 2 * EDGE, PIN.top + EDGE), paddingBottomRight: L.point(rect.width - right + PIN.x, 24), animate: true });
      return;
    }
    spot = next ?? spot ?? { gap: CONE_GAPS[0], side: -1, shift: 0 };
    const { gap, side, shift } = spot, hasCone = CONE_GAPS.includes(gap);
    tooltip.options.direction = side > 0 ? 'right' : 'left';
    tooltip.options.offset = L.point((gap - LEAFLET_GAP) * side, 0);
    tooltip.update();
    element.style.translate = `0 ${shift}px`;
    element.classList.toggle('is-free', !hasCone);
    const x = side > 0 ? -gap : width + gap, y = height / 2 - shift;
    element.style.setProperty('--cone-direction', side > 0 ? 'to right' : 'to left');
    if (hasCone) element.style.setProperty('--cone', conePath({ x, y }, DOT, width, height, /** @type {HTMLElement} */ (element.querySelector('.cluster-names-title')).offsetHeight));
    element.style.transformOrigin = `${x}px ${y}px`;
    draw();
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
    body.append(...found.map((space, i) => {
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
    show();
  };

  map.on('move zoom', () => { if (tooltip && active >= 0) draw(); });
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
