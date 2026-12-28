// @ts-check
// nearby-header.js - „Spaces in der Nähe“: Rechtsklick / Klick / langes Tippen auf die Karte zeigt die Treffer im Umkreis.
// Hier: Ablauf und Zustand (Mittelpunkt, Umkreis, Treffer, Adresse). Die Teile: nearby-popover.js (Desktop/Tablet), nearby-panel.js (Handy),
// nearby-circle.js (Kreis), nearby-radius.js (Regler), nearby-hint.js (Hinweis am Mauszeiger), long-press.js

/** @typedef {import('./nearby-popover.js').NearbySpace} NearbySpace */

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { isMobileUI, isPhone, isTouch, safeTop } from '../shared/layout-mode.js';
import { onLongPress } from './long-press.js';
import { SearchCircle } from './nearby-circle.js';
import { NearbyHint } from './nearby-hint.js';
import { NearbyPanel } from './nearby-panel.js';
import { NearbyPopover } from './nearby-popover.js';
import { MIN_SPACES, RADII, knotted, mayZoom, moveSliderTo, steppedRadius, wellSeen } from './nearby-radius.js';

const { defaultRadius } = AppConfig.settings;
const PHONE_CIRCLE_DELAY_MS = 500;  // Handy: erst Panel + Liste, dann Kreis und Kartenfahrt
const RADIUS_UPDATE_MS = 320;       // Liste erst neu bauen, wenn die Pille angekommen ist
const LONG_PRESS_GUARD_MS = 1200;   // so lange nach dem langen Tippen zählen contextmenu/click desselben Fingers nicht

/** Umkreis, mit dem die Ansicht öffnet @param {{ distance: number }[]} spaces */
const autoRadius = (spaces) => RADII.find(r => spaces.filter(s => s.distance <= r).length >= MIN_SPACES) ?? RADII[RADII.length - 1];

/** Was die Filter übrig lassen; vor dem ersten Filtern alle @returns {any[]} */
const candidates = () => appContext.searchFilter?.lastOnMap?.length ? appContext.searchFilter.lastOnMap : appContext.searchFilter?.hasActiveFilters() ? [] : appContext.locations ?? [];

export class NearbyHeader {
  constructor() {
    /** @type {{ lat: number, lon: number } | null} Mittelpunkt des Umkreises */
    this.center = null;
    this.radius = defaultRadius;
    /** @type {NearbySpace[]} alle Spaces, nächster zuerst */
    this.byDistance = [];
    /** @type {{ street: string, city: string } | null} Adresse des Mittelpunkts (null = noch unbekannt) */
    this.address = null;
    this.lastLongPress = 0;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.phoneZoomTimer = undefined;
    /** @type {any} Bausteine für nearest-mode.js (mit Maus) */
    this.listParts = null;
  }

  /**
   * @param {any} map Leaflet-Karte
   * @param {import('../search/listing-core.js').ListingCore} listingCore
   * @param {any} listParts für nearest-mode.js aus main.js gereicht: eigene Importe zerlegten das Startpaket
   */
  async init(map, listingCore, listParts) {
    if (window !== window.top) return;   // in eingebetteten Karten nicht
    this.map = map;
    this.listingCore = listingCore;

    const callbacks = {
      radii: RADII,
      onRadius: (/** @type {number} */ radius) => this.changeRadius(radius),
      onStep: (/** @type {number} */ delta) => this.changeRadius(steppedRadius(RADII, this.radius, delta)),
      onClose: () => this.hide(),
      onGrab: () => this.map.fire('closepopups'),
    };
    this.popover = new NearbyPopover({ map, listingCore, ...callbacks });
    this.panel = new NearbyPanel({ listingCore, ...callbacks });
    this.circle = new SearchCircle(map, ({ lat, lng }) => {
      this.setCenter(lat, lng);
      this.render();
    }, callbacks.onGrab);
    this.hint = new NearbyHint(() => this.popover.isOpen, (event) => this.foundAt(event));
    this.setupTriggers();
    if (isTouch() || isPhone()) return;
    this.listParts = listParts;   // mit Maus: Trefferliste nach Entfernung statt eigenem Fenster
    (await import('./nearest-mode.js')).enable(this);
  }

  // ── Auslöser ────────────────────────────────────────────────────────────

  setupTriggers() {
    const { map } = this;
    // Suchen beendet die Ansicht. Am Desktop steht der Cursor ohnehin im Suchfeld (search-cursor.js): dort zählt erst das Tippen
    const searchBar = document.getElementById('search-bar');
    searchBar?.addEventListener('focus', () => { if (isMobileUI()) this.hide(); });
    searchBar?.addEventListener('input', () => { if (this.popover.isOpen) this.hide({ refreshList: false }); });   // die Eingabe filtert selbst

    const afterLongPress = () => Date.now() - this.lastLongPress < LONG_PRESS_GUARD_MS;
    const showAt = (/** @type {any} */ e) => this.showAtCursor(e.latlng.lat, e.latlng.lng, e.originalEvent.clientX, e.originalEvent.clientY);

    // Zeitfenster statt „nicht auf Touch“: Der Rechtsklick mit der Maus am Touch-Laptop funktioniert so weiter
    map.on('contextmenu', (/** @type {any} */ e) => { if (!afterLongPress()) showAt(e); });

    map.on('singletap', (/** @type {any} */ e) => {   // Klick bzw. einzelner Tipp: Doppeltippen zoomt nur (map-gestures.js)
      if (isPhone() || afterLongPress()) return;   // Handy: nur lange tippen; die Karte bleibt für Popups und Verschieben frei
      const { classList } = e.originalEvent.target;
      if (classList.contains('nearby-circle-draggable') || this.circle.contains(e.latlng)) return;   // Tipp in den Umkreis ändert nichts
      if (classList.contains('leaflet-container') || classList.contains('maplibregl-canvas')) showAt(e);
      else this.hide();
    });

    if (isTouch()) {
      const container = map.getContainer();
      onLongPress(container, (x, y) => {
        this.lastLongPress = Date.now();
        const { left, top } = container.getBoundingClientRect();
        const { lat, lng } = map.containerPointToLatLng(L.point(x - left, y - top));
        this.showAtCursor(lat, lng, x, y);
      });
    }

    document.addEventListener('languageChanged', () => {
      this.hint.updateText();
      this.popover.update(this.view());
    });
  }

  // ── Zeigen / Schließen ──────────────────────────────────────────────────

  /** @param {number} lat @param {number} lon @param {number} x @param {number} y Klickpunkt am Bildschirm */
  showAtCursor(lat, lon, x, y) {
    this.resetSearch();
    this.setCenter(lat, lon);
    this.radius = autoRadius(this.byDistance);
    this.hint.hide();

    if (!isPhone()) {
      this.circle.draw(lat, lon, this.radius, { draggable: true });
      this.popover.open(x, y, this.view());
      return;
    }
    this.panel.show(this.view());
    clearTimeout(this.phoneZoomTimer);
    this.phoneZoomTimer = setTimeout(() => {
      this.circle.draw(lat, lon, this.radius);   // nicht verschiebbar: ein Finger gehört dem Verschieben der Karte
      this.fitCircle();
    }, PHONE_CIRCLE_DELAY_MS);
  }

  /** Text, Orte, Land und angeklickter Kreis weichen dem Umkreis; Kategorie-Filter wie „Laser“ bleiben (wie mit Maus, nearest-mode.js) */
  resetSearch() {
    const { searchHeader } = appContext;
    if (searchHeader) {
      if (isPhone()) searchHeader._nearbyMode = true;   // VOR dem Löschen: die Liste gehört jetzt „In der Nähe“ (handleFilterResults rendert nicht)
      searchHeader._manualSpaceClick = true;
      searchHeader.clearSearch(false, true);   // (shouldFocus=false, silent=true)
      if (searchHeader.searchFilter) searchHeader.searchFilter.circle = null;
      searchHeader.refresh();                  // Pins und `lastOnMap` zeigen jetzt genau die übrigen Filter
      searchHeader.closeDropdown?.();
      setTimeout(() => { searchHeader._manualSpaceClick = false; }, 500);
    }
    document.getElementById('search-bar')?.blur();
  }

  /** @param {{ refreshList?: boolean }} [o] */
  hide({ refreshList = this.popover.isOpen } = {}) {
    if (this.circle.isDragging) return;
    clearTimeout(this.phoneZoomTimer);
    this.listingCore.clearAllHoverEffects();
    this.listingCore.keyboardIndex = -1;
    this.popover.close();
    this.panel.close();
    this.circle.remove();

    const { searchHeader } = appContext;
    if (searchHeader?._nearbyMode) {   // Handy: normale Liste wiederherstellen
      searchHeader._nearbyMode = false;
      searchHeader.triggerFilterUpdate();
    } else if (refreshList) searchHeader?.refresh();   // resetSearch() hat Suche und Filter still gelöscht: Liste nachziehen
    this.map.keyboard.enable();
    this.map.dragging.enable();
    this.hint.reset();
  }

  // ── Zustand ─────────────────────────────────────────────────────────────

  /** Was ein Rechtsklick an dieser Stelle fände (Hinweis am Mauszeiger) @param {MouseEvent} event */
  foundAt(event) {
    const { lat, lng } = this.map.mouseEventToLatLng(event);
    const spaces = candidates().map((/** @type {any} */ l) => ({ distance: AppConfig.calculateDistance(lat, lng, l.loc.lat, l.loc.long) }));
    const radius = autoRadius(spaces);
    return { count: spaces.filter(s => s.distance <= radius).length, radius };
  }

  /** @param {number} km */
  spacesWithin(km) { return this.byDistance.filter(s => s.distance <= km); }

  /** Alles, was Popover und Panel anzeigen */
  view() {
    return { spaces: this.spacesWithin(this.radius), radius: this.radius, addressHtml: this.addressHtml(), place: this.place(), nearest: this.byDistance[0]?.distance };
  }

  /** Offene Ansicht neu aufbauen */
  render() {
    if (this.popover.isOpen) this.popover.update(this.view());
    else if (this.panel.isOpen) this.panel.show(this.view());
  }

  /** @param {number} lat @param {number} lon */
  setCenter(lat, lon) {
    this.center = { lat, lon };
    this.byDistance = candidates()
      .map((/** @type {any} */ l) => ({ ...l, distance: AppConfig.calculateDistance(lat, lon, l.loc.lat, l.loc.long) }))
      .sort((/** @type {NearbySpace} */ a, /** @type {NearbySpace} */ b) => a.distance - b.distance);
    this.lookUpAddress(this.center);
  }

  /** @param {number} radius */
  changeRadius(radius) {
    if (radius === this.radius || !this.center) return;
    this.radius = radius;
    this.map.fire('closepopups');   // Popup am Pin, Namensschild, Namensliste: sie gälten dem alten Stand
    if (this.popover.isOpen) this.popover.rememberSelection();
    moveSliderTo(this.popover.el ?? this.panel.el, RADII, radius);
    this.circle.draw(this.center.lat, this.center.lon, radius, { draggable: !isPhone(), animate: true });
    setTimeout(() => {
      this.render();
      if (!this.panel.isOpen) return;
      if (this.needsZoom()) this.fitCircle();
      else if (appContext.zoomManager) appContext.zoomManager.previousZoomBounds = this.circle.layer.getBounds().pad(0.2);   // Rezoom-Knopf zielt auf den neuen Kreis
    }, RADIUS_UPDATE_MS);
  }

  // ── Adresse des Mittelpunkts ────────────────────────────────────────────

  /** Bis die Antwort da ist (oder wenn keine kommt), stehen die Koordinaten da @param {{ lat: number, lon: number }} center */
  async lookUpAddress(center) {
    this.address = null;
    let p;
    try {
      const response = await fetch(`https://photon.komoot.io/reverse?lon=${center.lon}&lat=${center.lat}`);
      p = response.ok ? (await response.json())?.features?.[0]?.properties : null;
    } catch { /* offline */ }
    if (!p || center !== this.center) return;   // inzwischen woanders geklickt
    this.address = {
      street: [p.street, p.housenumber].filter(Boolean).join(' '),
      city: [p.postcode, p.city || p.town || p.village].filter(Boolean).join(' '),
    };
    this.popover.setAddress(this.addressHtml());
    this.panel.setPlace(this.place());
  }

  coordinates() { return this.center ? `${this.center.lat.toFixed(4)}, ${this.center.lon.toFixed(4)}` : ''; }

  /** Handy: nur „PLZ Ort“ */
  place() { return this.address?.city || this.coordinates(); }

  addressHtml() {
    const near = appContext.i18n?.t('nearbySpaces.nearLocation') || 'nahe';
    const { street = '', city = '' } = this.address ?? {};
    if (!street && !city) return `${near} &ensp;${this.coordinates()}`;
    const { escapeHtml } = AppConfig;
    return `${near} &ensp;<b>${street ? `${escapeHtml(street)}, ` : ''}</b><b style="color:var(--text-color)">${escapeHtml(city)}</b>`;
  }

  // ── Karte (Handy) ───────────────────────────────────────────────────────

  /** Geknäulte Pins, oder ab zwei Stufen ein schlecht sichtbarer Kreis (#map endet über der Bottom-UI; oben geht die Statusleiste ab) */
  needsZoom() {
    const bounds = this.circle.layer.getBounds(), top = safeTop(), size = this.map.getSize(), free = { x: size.x, y: size.y - top };
    const at = (/** @type {any} */ point) => { const p = this.map.latLngToContainerPoint(point); return { x: p.x, y: p.y - top }; };
    const a = at(bounds.getNorthWest()), b = at(bounds.getSouthEast());
    return knotted(a, b, free, this.spacesWithin(this.radius).map((/** @type {any} */ s) => at([s.loc.lat, s.loc.long])))
      || (mayZoom(this.framedRadius, this.radius) && !wellSeen(a, b, free));
  }

  /** Karte auf den Suchkreis fahren; der Kreis ist auch das Ziel des Rezoom-Knopfs */
  fitCircle() {
    const { zoomManager } = appContext;
    // Das Panel wurde gerade eingehängt → --mobile-ui-height stimmt erst nach dem ResizeObserver
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!this.circle.layer || !zoomManager) return;
      this.framedRadius = this.radius;
      const bounds = this.circle.layer.getBounds().pad(0.2);
      zoomManager.previousZoomBounds = bounds;
      zoomManager._isAutoZooming = true;
      zoomManager._userMoved = false;
      this.map.once('moveend', () => { zoomManager._isAutoZooming = false; });
      // #map endet bereits über der Bottom-UI → gleicher Abstand rundum (oben zusätzlich Statusleiste/Dynamic Island), Kreis in der Mitte
      this.map.flyToBounds(bounds, { duration: 0.7,   /* flyTo: der Kreis zeichnet unterwegs mit */ paddingTopLeft: L.point(8, 8 + safeTop()), paddingBottomRight: L.point(8, 8) });
    }));
  }
}
