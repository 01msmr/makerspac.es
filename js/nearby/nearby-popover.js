// @ts-check
// nearby-popover.js - „In der Nähe“ auf Desktop + Tablet: schwebendes Fenster mit Umkreis-Regler und Liste (verschieben, Höhe ändern, Tastatur)

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { isTouch } from '../shared/layout-mode.js';
import { radiusSliderHtml, connectSlider } from './nearby-radius.js';
import { closeButtonHtml } from '../shared/close-button.js';

const { settings, icons } = AppConfig;
const EDGE = 8;             // Abstand zu Fensterrand und Suchspalte
const CURSOR_OFFSET = 15;   // Abstand zum Klickpunkt
const NOT_A_DRAG_HANDLE = '.close-btn, .nearby-radius-track, .nearby-radius-pill, .nearby-radius-clickarea, .listing-item, .nearby-resize-handle';

/** @typedef {import('../shared/types.js').MakerSpace & { distance: number }} NearbySpace */
/** @typedef {{ spaces: NearbySpace[], radius: number, addressHtml: string, nearest?: number }} NearbyView */

/** Untere Grenze des sichtbaren Bereichs: auf Tablets endet er über der fixierten Suche (--mobile-ui-height); auf dem Desktop
 *  gilt das volle Fenster — dort spiegelt die Variable nur die Höhe des aufgeklappten Dropdowns. */
function visibleBottom() {
  if (!isTouch()) return window.innerHeight;
  const uiHeight = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mobile-ui-height')) || 0;
  return window.innerHeight - uiHeight;
}

/**
 * Setzt das Popover so, dass es NIE (z-weise) unter/über der Suchspalte (.search-container: Eingabe, Filter, Dropdown) liegt:
 * links daneben (x) oder komplett darunter (y) ist erlaubt, eine Überlappung nie. Wünscht die Position einen Bereich über der
 * Suchspalte (x-Bereich überlappt, Oberkante oberhalb ihrer Unterkante), rückt das Popover nach links neben sie; passt es dort nicht
 * hin (schmales Fenster), nach unten unter sie. Touch: Dropdown unten fixiert → nur Fensterrand/sichtbarer Bereich.
 * @param {number} left @param {number} top @param {number} width @param {number} height
 */
export function placeClear(left, top, width, height) {
  const lowest = Math.max(EDGE, visibleBottom() - height - EDGE);
  const x = Math.max(EDGE, Math.min(left, window.innerWidth - width - EDGE));
  const y = Math.max(EDGE, Math.min(top, lowest));
  const search = isTouch() ? null : document.querySelector('.search-container')?.getBoundingClientRect();
  if (!search?.width) return { left: x, top: y };

  const overlapsX = x + width > search.left - EDGE && x < search.right + EDGE;
  const below = search.bottom + EDGE;
  if (!overlapsX || y >= below) return { left: x, top: y };
  const beside = search.left - EDGE - width;
  return beside >= EDGE ? { left: beside, top: y } : { left: x, top: Math.min(below, lowest) };
}

export class NearbyPopover {
  /**
   * @param {{ map: any, listingCore: import('../search/listing-core.js').ListingCore, radii: number[],
   *           onRadius: (radius: number) => void, onStep: (delta: number) => void, onClose: () => void, onGrab?: () => void }} o
   */
  constructor(o) {
    this.map = o.map;
    this.listingCore = o.listingCore;
    this.o = o;
    /** @type {HTMLElement | null} */
    this.el = null;
    this.isDragging = false;
    /** @type {number | null} Eintrag, der nach dem Wechsel des Umkreises wieder markiert wird */
    this.reselectId = null;
    this.onKeydown = this.onKeydown.bind(this);
    /** true = zuletzt ins Suchfeld geklickt: die Tasten gehören der Suche */
    this.keysToSearch = false;
    this.onPointerdown = (/** @type {Event} */ e) => {
      this.keysToSearch = !!/** @type {HTMLElement} */ (e.target).closest?.('.search-input-row');
    };
  }

  get isOpen() { return this.el !== null; }
  get list() { return /** @type {HTMLElement} */ (this.el?.querySelector('.nearby-popover-list')); }
  get items() { return /** @type {HTMLElement[]} */ ([...(this.el?.querySelectorAll('.listing-item') ?? [])]); }
  /** @param {number} id */
  indexOf(id) { return this.items.findIndex(item => Number(item.dataset.locationId) === id); }

  // ── Öffnen / Aktualisieren / Schließen ──────────────────────────────────

  /** @param {number} x @param {number} y Klickpunkt @param {NearbyView} view */
  open(x, y, view) {
    if (this.el) { this.update(view); return; }
    this.el = document.createElement('div');
    this.el.className = 'nearby-popover settings-popover';
    this.el.innerHTML = `
      <div class="nearby-popover-header">${this.headerHtml(view)}</div>
      ${closeButtonHtml(appContext.i18n?.t('close') || 'close', 'nearby-popover-close is-corner')}
      <div class="nearby-popover-list listing-container">${this.listHtml(view.spaces)}</div>
      <div class="nearby-resize-handle"><i class="${icons.ui.grip}"></i></div>
    `;
    L.DomEvent.disableClickPropagation(this.el);
    L.DomEvent.disableScrollPropagation(this.el);
    document.body.appendChild(this.el);
    document.addEventListener('keydown', this.onKeydown, true);
    document.addEventListener('pointerdown', this.onPointerdown, true);
    this.keysToSearch = false;
    this.map.keyboard.disable();
    this.listingCore.keyboardIndex = -1;

    this.el.querySelector('.close-btn')?.addEventListener('click', () => this.o.onClose());
    this.setupDrag();
    this.setupResize();
    this.setupMouseTracking();
    this.connectContent();
    this.moveTo(x + CURSOR_OFFSET, y + CURSOR_OFFSET);
  }

  /** Neue Treffer, Umkreis oder Sprache @param {NearbyView} view */
  update(view) {
    if (!this.el) return;
    /** @type {HTMLElement} */ (this.el.querySelector('.nearby-popover-header')).innerHTML = this.headerHtml(view);
    this.list.innerHTML = this.listHtml(view.spaces);
    this.connectContent();
    if (this.reselectId !== null) {
      const id = this.reselectId;
      this.reselectId = null;
      requestAnimationFrame(() => { if (this.el) this.reselect(id); });
    }
  }

  /** @param {string} html */
  setAddress(html) {
    const el = this.el?.querySelector('.nearby-click-address');
    if (el) el.innerHTML = html;
  }

  close() {
    document.removeEventListener('keydown', this.onKeydown, true);
    document.removeEventListener('pointerdown', this.onPointerdown, true);
    this.el?.remove();
    this.el = null;
    this.isDragging = false;
  }

  // ── Inhalt ──────────────────────────────────────────────────────────────

  /** @param {NearbyView} view */
  headerHtml({ spaces, radius, addressHtml, nearest }) {
    const grip = `<span class="nearby-grip-wrapper"><i class="${icons.ui.grip}"></i></span>`;
    return `
      <div class="nearby-header-row-top">
        ${grip}
        <span class="nearby-header-text"><b>${spaces.length} ${appContext.i18n?.spacesWord(spaces.length) || 'Makerspaces'}</b></span>
        ${grip}
      </div>
      <div class="nearby-header-row-address">
        <span class="nearby-click-address">${addressHtml}</span>
      </div>
      <div class="nearby-header-row-bottom">
        ${radiusSliderHtml(this.o.radii, radius, nearest)}
      </div>
    `;
  }

  /** @param {NearbySpace[]} spaces */
  listHtml(spaces) {
    if (!spaces.length) {
      return `<div class="nearby-empty">&nbsp;&nbsp;${appContext.i18n?.t('nearbySpaces.empty') || 'keine makerspaces … Umkreis erweitern'}</div>`;
    }
    return spaces.slice(0, settings.maxListItems).map((space, i) => {
      const item = this.listingCore.createItem(space, { showDistance: true, distance: space.distance, showBookmark: true, showStreet: true, showFlag: true });
      if (i % 2) item.classList.add('listing-item-alt');
      return item.outerHTML;
    }).join('');
  }

  /** Regler und Einträge bedienbar machen (nach jedem Neuaufbau) */
  connectContent() {
    connectSlider(/** @type {HTMLElement} */ (this.el), { radii: this.o.radii, onPick: this.o.onRadius, onStep: this.o.onStep, onGrab: this.o.onGrab });
    this.listingCore.setupItemListeners(this.list, {
      onItemClick: (/** @type {NearbySpace} */ location) => this.flyToSpace(location),
      connectionWeight: settings.connectionWeightNearby,
      keepHoverOnLeave: true
    });
  }

  /** @param {NearbySpace} location */
  flyToSpace(location) {
    const marker = appContext.markerById.get(location.ID);
    if (!marker) return;
    this.map.flyTo(marker.getLatLng(), settings.defaultZoomLevel);
    setTimeout(() => { appContext.mapUtils?.revealPin?.(marker); marker.openPopup(); this.o.onClose(); }, 500);
  }

  // ── Markierter Eintrag ──────────────────────────────────────────────────

  /** Vor dem Wechsel des Umkreises: markierten Eintrag merken, update() markiert ihn wieder */
  rememberSelection() {
    const item = this.listingCore.currentHoverItem;
    this.reselectId = item ? Number(item.dataset.locationId) : null;
    this.listingCore.currentHoverItem = null;
  }

  /** @param {number} id */
  reselect(id) {
    const { items, list, listingCore } = this;
    const index = this.indexOf(id);
    listingCore.keyboardIndex = index;
    if (index !== -1) { listingCore.updateKeyboardSelection(items); return; }

    // Der markierte Space liegt nach der Verkleinerung außerhalb des Umkreises: Markierung und Effekte weg — es wird KEIN anderer
    // Eintrag markiert (nichts Willkürliches). Stattdessen die Liste einrichten: passt alles hinein → von oben alles zeigen;
    // sonst zum letzten verbliebenen Eintrag scrollen (die Liste ist nach Entfernung sortiert: er ist der nächste Nachbar des entfernten).
    const gone = appContext.locationById.get(id);
    if (gone) listingCore.removeHoverEffects(gone);
    listingCore.clearConnection();
    const last = items.at(-1);
    if (!last) return;
    if (list.scrollHeight <= list.clientHeight + 1) list.scrollTop = 0;
    else listingCore.scrollItemIntoContainer(last);
  }

  // ── Tastatur ────────────────────────────────────────────────────────────

  /**
   * Capture-Phase: solange das Popover offen ist, bekommt es alle Tasten (nicht die Suche) — außer nach einem Klick ins Suchfeld:
   * dann schließt die erste Bedientaste „In der Nähe“ und wirkt gleich auf die Trefferliste (Escape schließt nur).
   * @param {KeyboardEvent} e
   */
  onKeydown(e) {
    /** @type {Record<string, () => void>} */
    const actions = {
      ArrowDown: () => this.listingCore.navigateDropdown('down', this.list),
      ArrowUp: () => this.listingCore.navigateDropdown('up', this.list),
      Tab: () => this.listingCore.navigateDropdown(e.shiftKey ? 'up' : 'down', this.list),
      ArrowRight: () => this.o.onStep(1),
      ArrowLeft: () => this.o.onStep(-1),
      Enter: () => this.items[this.listingCore.keyboardIndex]?.click(),
      Escape: () => this.o.onClose(),
    };
    const action = actions[e.key];
    if (this.keysToSearch && e.key !== 'Escape') {
      if (action) this.o.onClose();   // Buchstaben: das Tippen schließt ohnehin (nearby-header.js)
      return;
    }
    e.stopImmediatePropagation();
    if (!action) return;
    e.preventDefault();
    action();
  }

  // ── Maus: Hover, Verschieben, Höhe ──────────────────────────────────────

  setupMouseTracking() {
    const el = /** @type {HTMLElement} */ (this.el), { listingCore } = this;
    this.list.addEventListener('scroll', () => listingCore.updateConnection());

    el.addEventListener('mousemove', ({ clientX: x, clientY: y }) => {
      const last = listingCore._lastMousePos;
      if (this.isDragging || (x === last?.x && y === last?.y)) return;
      listingCore._lastMousePos = { x, y };
      listingCore._mouseHasMoved = true;
      this.items.forEach(item => { item.style.pointerEvents = ''; });
    });

    // Beim Verlassen bleibt der markierte Eintrag markiert
    el.addEventListener('mouseleave', () => {
      if (this.isDragging) return;
      const item = listingCore.currentHoverItem;
      if (item) {
        item.classList.add('active');
        const index = this.items.indexOf(item);
        if (index !== -1) listingCore.keyboardIndex = index;
      }
      listingCore.resetMouseTracking();   // nachfolgende Events ändern den Zustand nicht
    });
  }

  /** @param {number} left @param {number} top gewünschte Ecke */
  moveTo(left, top) {
    const el = /** @type {HTMLElement} */ (this.el);
    const pos = placeClear(left, top, el.offsetWidth, el.offsetHeight);
    el.style.left = pos.left + 'px';
    el.style.top = pos.top + 'px';
  }

  setupDrag() {
    const el = /** @type {HTMLElement} */ (this.el), { listingCore, map } = this;
    let grabX = 0, grabY = 0, active = false;
    /** @type {number | null} */
    let selectedId = null;

    el.addEventListener('pointerdown', (e) => {
      if (/** @type {HTMLElement} */ (e.target).closest(NOT_A_DRAG_HANDLE)) return;
      e.preventDefault();
      e.stopPropagation();
      active = this.isDragging = true;
      // Markierten Eintrag merken: Der Weg der Maus zum Kopf kann ihn verändert haben
      const selected = this.items[listingCore.keyboardIndex] ?? listingCore.currentHoverItem;
      selectedId = selected ? Number(selected.dataset.locationId) : null;
      grabX = e.clientX - el.offsetLeft;
      grabY = e.clientY - el.offsetTop;
      el.style.cursor = 'grabbing';
      el.setPointerCapture(e.pointerId);
      map.dragging.disable();
    });

    el.addEventListener('pointermove', (e) => {
      if (!active) return;
      this.moveTo(e.clientX - grabX, e.clientY - grabY);
      listingCore.updateConnection();
    });

    el.addEventListener('pointerup', () => {
      if (!active) return;
      active = false;
      el.style.cursor = '';
      setTimeout(() => {   // nach den Maus-Ereignissen, die das Loslassen auslöst
        if (selectedId !== null) this.restoreActive(selectedId);
        listingCore.resetMouseTracking();   // mouseenter soll nicht sofort feuern
        this.isDragging = false;
        map.dragging.enable();
      }, 1);
    });
  }

  /** @param {number} id */
  restoreActive(id) {
    const { items, listingCore } = this;
    items.forEach(item => item.classList.remove('active'));
    const index = this.indexOf(id), location = appContext.locationById.get(id);
    if (index === -1 || !location) return;
    listingCore.keyboardIndex = index;
    items[index].classList.add('active');
    listingCore.applyHoverEffects(items[index], location, settings.connectionWeightNearby);
  }

  setupResize() {
    const el = /** @type {HTMLElement} */ (this.el), { list, map } = this;
    const handle = /** @type {HTMLElement} */ (el.querySelector('.nearby-resize-handle'));
    const { itemHeight, minVisibleItems, maxVisibleItems } = settings;
    let resizing = false, startY = 0, startHeight = 0;

    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      resizing = true;
      startY = e.clientY;
      startHeight = list.offsetHeight;
      handle.setPointerCapture(e.pointerId);
      map.dragging.disable();
    });

    handle.addEventListener('pointermove', (e) => {
      if (!resizing) return;
      const wanted = Math.round((startHeight + e.clientY - startY) / itemHeight);
      const visible = Math.round(list.offsetHeight / itemHeight);
      const total = this.items.length;

      // Alles schon sichtbar: kurz anzeigen, dass es nicht weiter geht
      if (wanted > visible && total <= visible && !handle.classList.contains('limit-reached')) {
        handle.classList.add('limit-reached');
        setTimeout(() => handle.classList.remove('limit-reached'), 300);
      }

      const rows = Math.max(minVisibleItems, Math.min(maxVisibleItems, total, wanted));
      // Popover samt Griff bleibt sichtbar
      const room = visibleBottom() - el.offsetTop - (el.offsetHeight - list.offsetHeight) - EDGE;
      list.style.maxHeight = Math.min(rows * itemHeight, Math.max(minVisibleItems * itemHeight, room)) + 'px';
      this.listingCore.updateConnection();
    });

    handle.addEventListener('pointerup', (e) => {
      if (!resizing) return;
      resizing = false;
      handle.releasePointerCapture(e.pointerId);
      map.dragging.enable();
    });
  }
}
