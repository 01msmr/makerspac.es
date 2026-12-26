// @ts-check
// nearest-mode.js — Testentwurf „die nächsten 5“ statt Umkreis (Schalter: „/lc“ im Suchfeld oder ?lc). Nur bei eingeschaltetem Test geladen.
// Er ersetzt Methoden EINER NearbyHeader-Instanz (samt Popover, Panel, Kreis); ohne Schalter bleibt „In der Nähe“ unverändert.

/** @typedef {import('./nearby-popover.js').NearbySpace} NearbySpace */

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { isPhone, isTouch } from '../shared/layout-mode.js';
import { showToast } from '../shared/toast.js';
import { moveSliderTo } from './nearby-radius.js';

const KEY = 'lc';                  // sessionStorage und ?lc: gilt für diesen Tab
const COUNTS = [5, 10, 15, 20];    // mehr zeigt das Fenster nicht (settings.maxListItems)
const STEP = COUNTS[0];
const FAR_KM = 50;                 // ist schon der nächste weiter weg, sagt die Ansicht das
const GAP = 12, EDGE = 8, TOP = 40;
const DRAG_UPDATE_MS = 100;
const ANIM_MS = 320;

/** Die `n` nächsten, nächster zuerst, mit Entfernung in km (Luftlinie)
 *  @param {any[]} spaces @param {number} lat @param {number} lon @param {number} n @returns {any[]} */
export const nearestSpaces = (spaces, lat, lon, n) => spaces
  .map(s => ({ ...s, distance: AppConfig.calculateDistance(lat, lon, s.loc.lat, s.loc.long) }))
  .sort((a, b) => a.distance - b.distance)
  .slice(0, n);

/** Umkreis um die Treffer: knapp hinter dem fernsten @param {{ distance: number }[]} found */
export const circleKm = (found) => Math.max(1, (found.at(-1)?.distance ?? 10) * 1.03);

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

  const { map, popover, panel, circle, listingCore } = header;
  const t = (/** @type {string} */ k) => appContext.i18n?.t(`nearbySpaces.${k}`) || k;
  const inner = { setCenter: header.setCenter.bind(header), hide: header.hide.bind(header) };
  let count = STEP, dragShown = 0;
  /** @type {number | null} Space, dessen Popup aus der Liste geöffnet wurde */ let openId = null;

  // ── Treffer ─────────────────────────────────────────────────────────────

  /** Gesucht wird in dem, was die Filter als Pins übrig lassen */
  const candidates = () => {
    const shown = appContext.searchFilter?.lastFilteredIds;
    return (appContext.locations ?? []).filter((/** @type {any} */ l) => !shown || shown.has(l.ID));
  };
  const found = () => header.byDistance.slice(0, count);
  const ids = () => found().map((/** @type {NearbySpace} */ s) => s.ID).join();
  /** @param {number} lat @param {number} lon */
  const recompute = (lat, lon) => {
    header.byDistance = nearestSpaces(candidates(), lat, lon, COUNTS[COUNTS.length - 1]);
    header.radius = circleKm(found());
  };

  header.setCenter = (/** @type {number} */ lat, /** @type {number} */ lon) => { inner.setCenter(lat, lon); recompute(lat, lon); };
  header.view = () => ({ spaces: found(), radius: count, addressHtml: header.addressHtml(), place: header.place(), nearest: 0 });   // Regler: Anzahl statt km
  header.foundAt = (/** @type {MouseEvent} */ event) => {
    const { lat, lng } = map.mouseEventToLatLng(event);
    const hits = nearestSpaces(candidates(), lat, lng, STEP);
    return { count: hits.length, radius: Math.max(1, Math.ceil(hits.at(-1)?.distance ?? 0)) };
  };

  // ── Platz: Liste und Treffer nebeneinander, nichts verdeckt (nur Maus; Touch hat die Liste unten) ──

  const searchLeft = () => document.querySelector('.search-container')?.getBoundingClientRect().left || window.innerWidth;
  const circleBox = () => {
    const bounds = circle.layer.getBounds(), rect = map.getContainer().getBoundingClientRect();
    const a = map.latLngToContainerPoint(bounds.getNorthWest()), b = map.latLngToContainerPoint(bounds.getSouthEast());
    return { left: rect.left + a.x, right: rect.left + b.x, top: rect.top + a.y, bottom: rect.top + b.y };
  };
  /** Karte so stellen, dass der Kreis zwischen den Bildschirm-Spalten `left` und `right` steht @param {number} left @param {number} right @param {() => void} [then] */
  const fit = (left, right, then) => {
    const zoom = appContext.zoomManager, rect = map.getContainer().getBoundingClientRect();
    if (zoom) { zoom._isAutoZooming = true; zoom._userMoved = false; }
    map.once('moveend', () => { if (zoom) zoom._isAutoZooming = false; then?.(); });
    map.fitBounds(circle.layer.getBounds(), { paddingTopLeft: L.point(left - rect.left, TOP), paddingBottomRight: L.point(rect.right - right, 24), animate: true });
  };
  /** Beim Öffnen: Liste neben den Kreis; passt sie dort nicht, rückt die Karte @param {number} y Klickhöhe */
  const besideCircle = (y) => {
    const el = popover.el, width = el.offsetWidth, limit = searchLeft() - EDGE, box = circleBox();
    const top = () => y - el.offsetHeight / 2;
    const spot = box.top >= 0 && box.bottom <= window.innerHeight
      && [box.right + GAP, box.left - GAP - width].find(left => left >= EDGE && left + width <= limit && (left > box.left ? box.left >= EDGE : box.right <= limit));
    if (spot) { popover.moveTo(spot, top()); return; }
    fit(EDGE + width + 2 * GAP, limit, () => { if (popover.el === el) popover.moveTo(circleBox().left - GAP - width, window.innerHeight / 2 - el.offsetHeight / 2); });
  };
  /** Später (mehr Treffer, neuer Mittelpunkt): Die Liste bleibt, wo sie ist; die Karte rückt nur, wenn ein Treffer verdeckt wäre */
  const keepClear = () => {
    if (isTouch() || !popover.el || !circle.layer) return;
    const list = popover.el.getBoundingClientRect(), limit = searchLeft() - EDGE, rect = map.getContainer().getBoundingClientRect();
    const isHidden = found().some((/** @type {NearbySpace} */ s) => {
      const q = map.latLngToContainerPoint([s.loc.lat, s.loc.long]), x = rect.left + q.x, y = rect.top + q.y;
      return x < EDGE || x > limit || y < TOP || y > window.innerHeight - EDGE || (x > list.left - GAP && x < list.right + GAP && y > list.top && y < list.bottom + TOP);
    });
    if (!isHidden) return;
    if (limit - list.right >= list.left) fit(list.right + GAP, limit); else fit(EDGE, list.left - GAP);
  };
  /** Das geöffnete Popup darf die Liste nicht verdecken @param {any} marker */
  const keepPopupClear = (marker) => {
    const popup = marker.getPopup()?.getElement()?.querySelector('.leaflet-popup-content-wrapper')?.getBoundingClientRect();
    const list = popover.el?.getBoundingClientRect();
    if (!popup || !list || popup.right < list.left || popup.left > list.right || popup.bottom < list.top || popup.top > list.bottom) return;
    const toRight = list.right + GAP - popup.left, toLeft = popup.right - (list.left - GAP);
    map.panBy([toRight < toLeft ? -toRight : toLeft, 0]);
  };

  // ── Ablauf ──────────────────────────────────────────────────────────────

  /** Suchtext und Ort weg, die Filter bleiben. Liste und Ausschnitt gehören bis zum Schließen „In der Nähe“ */
  const takeOver = () => {
    const search = appContext.searchHeader;
    if (!search) return;
    search._nearbyMode = true;
    search._manualSpaceClick = true;
    search.clearSearch(false, true);
    search.refresh();
    search.closeDropdown?.();
    setTimeout(() => { search._manualSpaceClick = false; }, 500);
    document.getElementById('search-bar')?.blur();
  };

  header.showAtCursor = (/** @type {number} */ lat, /** @type {number} */ lon, /** @type {number} */ x, /** @type {number} */ y) => {
    count = STEP;
    takeOver();
    map.closePopup();
    header.setCenter(lat, lon);
    header.hint.hide();
    if (isPhone()) {
      panel.show(header.view());
      clearTimeout(header.phoneZoomTimer);
      header.phoneZoomTimer = setTimeout(() => { circle.draw(lat, lon, header.radius); header.fitCircle(); }, 500);
      return;
    }
    circle.draw(lat, lon, header.radius, { draggable: true });
    popover.open(x, y, header.view());
    if (!isTouch()) besideCircle(y);
  };

  header.hide = (/** @type {any} */ options) => {
    if (circle.isDragging) return;
    const search = appContext.searchHeader, wasMine = search?._nearbyMode && (popover.isOpen || panel.isOpen);
    if (wasMine) search._nearbyMode = false;
    if (popover.isOpen) map.closePopup();
    inner.hide(options);
    if (wasMine) search.refresh();
  };

  /** Gleiche Mitte, neue Treffer oder neue Anzahl: Kreis und Ansicht nachziehen */
  const redraw = () => {
    map.closePopup();
    map.fire('closepopups');
    if (popover.isOpen) popover.rememberSelection();
    circle.draw(header.center.lat, header.center.lon, header.radius, { animate: true });
    setTimeout(() => {
      header.render();
      if (panel.isOpen) header.fitCircle(); else keepClear();
    }, ANIM_MS);
  };
  /** @param {number} next */
  const setCount = (next) => {
    if (next === count || !header.center) return;
    count = next;
    moveSliderTo(popover.el ?? panel.el, COUNTS, count);
    header.radius = circleKm(found());
    redraw();
  };
  const step = (/** @type {number} */ delta) => setCount(COUNTS[Math.max(0, Math.min(COUNTS.indexOf(count) + delta, COUNTS.length - 1))]);
  for (const view of [popover, panel]) view.o = { ...view.o, radii: COUNTS, onRadius: setCount, onStep: step };

  circle.onGrab = () => { listingCore.clearAllHoverEffects(); map.closePopup(); map.fire('closepopups'); };
  circle.onDrag = (/** @type {{ lat: number, lng: number }} */ { lat, lng }) => {
    if (performance.now() - dragShown < DRAG_UPDATE_MS) return;
    dragShown = performance.now();
    header.center = { lat, lon: lng };
    header.address = null;   // die Adresse erst beim Loslassen erfragen
    recompute(lat, lng);
    circle.layer.setRadius(header.radius * 1000);
    header.render();
  };
  circle.onMoved = (/** @type {{ lat: number, lng: number }} */ { lat, lng }) => {
    header.setCenter(lat, lng);
    circle.layer.setRadius(header.radius * 1000);
    header.render();
    keepClear();
  };

  // Filter oder Türstatus geändert: dieselbe Stelle neu auswerten
  document.addEventListener('filterResultsChanged', () => {
    if (!(popover.isOpen || panel.isOpen) || !header.center || circle.isDragging) return;
    const before = ids();
    recompute(header.center.lat, header.center.lon);
    if (ids() !== before) redraw();
  });

  // ── Liste ───────────────────────────────────────────────────────────────

  /** Anzahl statt Umkreis beschriften, darunter wie weit die Treffer reichen @param {HTMLElement | null} root */
  const label = (root) => {
    if (!root) return;
    const prefix = root.querySelector('.nearby-radius-label-prefix');
    if (prefix) prefix.textContent = t('lcCount');
    const hits = found(), isFar = (hits[0]?.distance ?? 0) > FAR_KM;
    const km = Math.max(1, Math.ceil((isFar ? hits[0]?.distance : hits.at(-1)?.distance) ?? 0));
    const line = document.createElement('div');
    line.className = 'nearby-lc-info';
    line.textContent = t(isFar ? 'lcFar' : 'lcWithin').replace('{km}', String(km));
    root.querySelector('.nearby-lc-info')?.remove();
    (root.querySelector('.nearby-header-row-bottom') ?? root.querySelector('.nearby-radius-slider-container'))?.before(line);   // eigene Zeile über dem Regler
  };
  for (const [view, method] of /** @type {[any, string][]} */ ([[popover, 'open'], [popover, 'update'], [panel, 'show']])) {
    const original = view[method].bind(view);
    view[method] = (/** @type {any[]} */ ...args) => { original(...args); label(view.el); };
  }

  // Überfahren zeigt nur Linie und großen Pin; das Popup kommt erst mit Klick oder Enter, die Liste bleibt
  const openPopover = popover.open, closePopover = popover.close.bind(popover);
  popover.open = (/** @type {any[]} */ ...args) => {
    const isNew = !popover.el;
    listingCore.hoverOpensPopup = false;
    openId = null;
    openPopover(...args);
    if (isNew && !isTouch()) popover.list.style.maxHeight = `${STEP * AppConfig.settings.itemHeight}px`;   // alle 5 ohne Rollen
  };
  popover.close = () => { listingCore.hoverOpensPopup = true; openId = null; closePopover(); };
  const hover = listingCore.applyHoverEffects.bind(listingCore);
  listingCore.applyHoverEffects = (/** @type {any} */ item, /** @type {any} */ location, /** @type {number | undefined} */ weight) => {
    if (popover.isOpen && openId !== null && location.ID !== openId) { openId = null; map.closePopup(); }
    hover(item, location, weight);
  };
  popover.flyToSpace = (/** @type {NearbySpace} */ location) => {
    const marker = appContext.markerById.get(location.ID);
    if (!marker) return;
    openId = location.ID;
    appContext.mapUtils?.revealPin?.(marker);
    marker.openPopup();
    listingCore.clearConnection();
    setTimeout(() => keepPopupClear(marker), ANIM_MS);
  };

  showToast(t('lcOn'), { quiet: true });
}
