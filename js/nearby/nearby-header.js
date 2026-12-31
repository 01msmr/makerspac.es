// @ts-check
// nearby-header.js - „Spaces in der Nähe“: Rechtsklick / Klick / langes Tippen auf die Karte zeigt die Treffer im Umkreis.
// Hier: Ablauf und Zustand (Mittelpunkt, Umkreis, Treffer, Adresse). Die Teile: nearby-panel.js (Handy/Tablet), nearest-mode.js (mit Maus),
// nearby-circle.js (Kreis), nearby-radius.js (Regler), nearby-hint.js (Hinweis am Mauszeiger), long-press.js

/** @typedef {import('./nearby-panel.js').NearbySpace} NearbySpace */

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { isPhone, isTouch, safeTop } from '../shared/layout-mode.js';
import { showToast } from '../shared/toast.js';
import { onLongPress } from './long-press.js';
import { SearchCircle } from './nearby-circle.js';
import { NearbyHint } from './nearby-hint.js';
import { NearbyPanel } from './nearby-panel.js';
import { RADII, circleScope, framing, keptRadius, moveSliderTo, paintBeyond, startRadius } from './nearby-radius.js';

const { defaultRadius } = AppConfig.settings;
const PHONE_CIRCLE_DELAY_MS = 500;  // Handy: erst Panel + Liste, dann Kreis und Kartenfahrt
const LOCATION_MAX_AGE_MS = 360 * 60 * 1000;   // so lange gilt ein einmal ermittelter Standort
const RADIUS_UPDATE_MS = 170;       // Liste erst neu bauen, wenn die Pille angekommen ist
const LONG_PRESS_GUARD_MS = 1200;   // so lange nach dem langen Tippen zählen contextmenu/click desselben Fingers nicht

/** Umkreis, mit dem die Ansicht öffnet @param {{ distance: number }[]} spaces */
const autoRadius = (spaces) => startRadius(r => spaces.filter(s => s.distance <= r).length);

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
    this.paintFrame = 0;
    /** @type {string | null} Land vor dem Umkreis */
    this.backCountry = null;
    /** was für die Pille eingegeben wurde; leer = die PLZ der Adresse */
    this.label = '';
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
      onClose: () => this.hide(),
      onGrab: () => this.map.fire('closepopups'),
    };
    this.panel = new NearbyPanel({ listingCore, ...callbacks });
    this.circle = new SearchCircle(map, ({ lat, lng }) => {
      this.setCenter(lat, lng);
      this.render();
    }, callbacks.onGrab);
    this.hint = new NearbyHint(() => this.panel.isOpen, (event) => this.foundAt(event));
    this.setupTriggers();
    if (isPhone() || window.matchMedia('(pointer: coarse)').matches) return;
    this.listParts = listParts;   // mit Maus: Trefferliste nach Entfernung statt eigenem Fenster
    (await import('./nearest-mode.js')).enable(this);
  }

  // ── Auslöser ────────────────────────────────────────────────────────────

  setupTriggers() {
    const { map } = this;
    const afterLongPress = () => Date.now() - this.lastLongPress < LONG_PRESS_GUARD_MS;
    const showAt = (/** @type {any} */ e) => this.showAtCursor(e.latlng.lat, e.latlng.lng);

    // Zeitfenster statt „nicht auf Touch“: Der Rechtsklick mit der Maus am Touch-Laptop funktioniert so weiter
    map.on('contextmenu', (/** @type {any} */ e) => { if (!afterLongPress()) showAt(e); });

    map.on('singletap', (/** @type {any} */ e) => {   // Klick bzw. einzelner Tipp: Doppeltippen zoomt nur (map-gestures.js)
      if (afterLongPress() || appContext.mapUtils?.groupJustOpened()) return;
      const { classList } = e.originalEvent.target;
      if (classList.contains('nearby-circle-draggable') || this.circle.contains(e.latlng)) {   // Tipp in den Umkreis holt ihn zurück
        if (!map._popup?.isOpen() && !classList.contains('leaflet-marker-icon')) this.reactivate();   // mit offenem Popup schließt der Tipp nur das
        return;
      }
      if (isPhone()) return;   // Handy: ein neuer Umkreis nur durch langes Tippen; die Karte bleibt für Popups und Verschieben frei
      if (classList.contains('leaflet-container') || classList.contains('maplibregl-canvas')) showAt(e);
      else this.hide();
    });

    if (isTouch()) {
      const container = map.getContainer();
      onLongPress(container, (x, y) => {
        this.lastLongPress = Date.now();
        const { left, top } = container.getBoundingClientRect();
        const { lat, lng } = map.containerPointToLatLng(L.point(x - left, y - top));
        this.showAtCursor(lat, lng);
      });
    }

    document.addEventListener('languageChanged', () => {
      this.hint.updateText();
      this.render();
    });
    // Kategorie-Filter oder neuer Türstatus: Liste und Pins nach dem neuen Stand
    document.addEventListener('filterResultsChanged', () => {
      if (!this.panel.isOpen || !this.center) return;
      if (appContext.routingManager?._activeCountryFilter) { this.backCountry = null; this.hide(); return; }   // ein Land gewählt: es gilt nur eine Ortsangabe
      const listed = () => this.view().spaces.map(space => space.ID).join(), before = this.shown;
      this.sortFrom(this.center.lat, this.center.lon);
      if (before !== listed()) this.render();   // auch ein angetippter Kreis (Gruppe) ändert die Liste
      else this.showPill();                     // die Filterzeile baut sich hier nicht selbst neu
      this.paintSoon();
    });
    map.on('moveend zoomend layeradd', () => { if (this.panel.isOpen) this.paintSoon(); });
  }

  // ── Zeigen / Schließen ──────────────────────────────────────────────────

  /** Ort aus der Auswahl an der Suche (place-picker.js); mit Maus übernimmt nearest-mode.js
      @param {number} lat @param {number} lon @param {string} plz @param {string} town @param {string} label was getippt wurde (PLZ oder Ort), für die Pille */
  startAt(lat, lon, plz, town, label) {
    this.showAtCursor(lat, lon);
    this.center = { lat, lon };   // neues Objekt: die laufende Anfrage beim Ortsdienst gilt nicht mehr, der Ort ist bekannt
    this.address = { street: '', city: `${plz} ${town}` };
    this.label = label;
    this.isOwn = false;
    this.showPill();
  }

  /** @param {number} lat @param {number} lon */
  showAtCursor(lat, lon, isOwn = false) {
    this.isOwn = isOwn;   // der eigene Standort braucht keinen Ortsnamen in der Pille
    this.label = '';
    this.resetSearch();
    const kept = this.panel.isOpen ? this.radius : 0;
    this.setCenter(lat, lon);
    this.radius = kept ? keptRadius(this.byDistance, kept) : autoRadius(this.byDistance);
    this.hint.hide();
    this.show();
    this.showPill();
    clearTimeout(this.phoneZoomTimer);
    this.phoneZoomTimer = setTimeout(() => {
      this.circle.draw(lat, lon, this.radius);   // nicht verschiebbar: ein Finger gehört dem Verschieben der Karte
      this.fitCircle();
      this.paintSoon();
    }, PHONE_CIRCLE_DELAY_MS);
  }

  /** „Mein Standort“: auf rund 1 km gerundet (genauer geht nichts an den Ortsdienst), nicht gespeichert. Der Browser fragt beim ersten Mal @param {() => void} [found] */
  locate(found = () => {}) {
    const failed = () => showToast(appContext.i18n?.t('nearbySpaces.lcNoLocation') || '', { quiet: true });
    if (!navigator.geolocation) return failed();
    navigator.geolocation.getCurrentPosition(({ coords }) => this.startOwn(Math.round(coords.latitude * 100) / 100, Math.round(coords.longitude * 100) / 100) ?? found(),
      failed, { maximumAge: LOCATION_MAX_AGE_MS, timeout: 10000 });
  }

  /** Umkreis um den eigenen Standort; mit Maus übernimmt nearest-mode.js @param {number} lat @param {number} lon */
  startOwn(lat, lon) { this.showAtCursor(lat, lon, true); }

  paintSoon() {
    cancelAnimationFrame(this.paintFrame);
    this.paintFrame = requestAnimationFrame(() => paintBeyond(this.panel.isOpen && this.center ? [this.center.lat, this.center.lon] : null, this.radius));
  }

  /** Text, Orte, Land und angeklickter Kreis weichen dem Umkreis; Kategorie-Filter wie „Laser“ bleiben (wie mit Maus, nearest-mode.js) */
  resetSearch() {
    const { searchHeader } = appContext;
    if (searchHeader) {
      searchHeader._nearbyMode = true;   // VOR dem Löschen: die Liste gehört jetzt „In der Nähe“ (handleFilterResults rendert nicht)
      searchHeader._manualSpaceClick = true;
      searchHeader._skipAutoZoom = true;   // die Karte gehört jetzt dem Umkreis (wie in nearest-mode.js)
      searchHeader.zoomManager?.cancelAutoZoom();
      // VOR clearSearch merken (das löscht ihn): Beim Schließen kommt der Länderfilter zurück, wie mit Maus
      if (!this.panel.isOpen) { this.backCountry = appContext.routingManager?._activeCountryFilter ?? null; this.panel.rememberChips(); }
      searchHeader.clearSearch(false, true);   // (shouldFocus=false, silent=true)
      if (searchHeader.searchFilter) searchHeader.searchFilter.circle = null;
      searchHeader.refresh();                  // Pins und `lastOnMap` zeigen jetzt genau die übrigen Filter
      appContext.mobileFilterUI?.updateChipBar?.();   // die Chip-Leiste baut sich im Nearby-Modus nicht selbst neu
      searchHeader._skipAutoZoom = false;
      searchHeader.closeDropdown?.();
      setTimeout(() => { searchHeader._manualSpaceClick = false; }, 500);
    }
    document.getElementById('search-bar')?.blur();
  }

  hide() {
    if (this.circle.isDragging) return;
    if (this.panel.isOpen) this.panel.leave(() => this.reset(), !!this.backCountry && !appContext.routingManager?._activeCountryFilter);   // erst rollt der Regler hinaus
    else this.reset();
  }

  reset() {
    clearTimeout(this.phoneZoomTimer);
    this.listingCore.clearAllHoverEffects();
    this.listingCore.keyboardIndex = -1;
    this.panel.close();
    appContext.mobileFilterUI?.updateChipBar?.();
    this.paintSoon();
    this.circle.remove();

    const { searchHeader } = appContext;
    if (searchHeader?._nearbyMode) {   // Handy: normale Liste wiederherstellen
      searchHeader._nearbyMode = false;
      if (this.backCountry && !appContext.routingManager?._activeCountryFilter) appContext.routingManager?.applyCountryFilter(this.backCountry);
      searchHeader.triggerFilterUpdate();
      searchHeader.list?.scrollToTop();
      searchHeader.zoomManager?.resetUserMoved();   // und die Karte zurück: auf das Land von vorher, sonst auf alles
      searchHeader.reZoom();
    }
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

  /** Alles, was das Panel anzeigt: Liste vollständig, der Umkreis hebt nur hervor. Ein angetippter Kreis (Gruppe) schränkt sie ein, wie überall */
  view() {
    const inner = appContext.searchHeader?.searchFilter?.circle;
    return { spaces: inner ? this.byDistance.filter(space => inner.has(space.ID)) : this.byDistance, radius: this.radius, nearest: this.byDistance[0]?.distance };
  }

  /** Läuft ein Umkreis? Mit Maus übernimmt nearest-mode.js */
  isActive() { return this.panel.isOpen; }

  show() {
    const view = this.view();
    this.shown = view.spaces.map(space => space.ID).join();   // was jetzt in der Liste steht
    this.panel.show(view);
  }

  /** Offene Ansicht neu aufbauen */
  render() {
    if (!this.panel.isOpen) return;
    this.show();
    this.showPill();   // die Pille trägt die Trefferzahl
  }

  /** @param {number} lat @param {number} lon */
  setCenter(lat, lon) {
    this.center = { lat, lon };
    this.sortFrom(lat, lon);
    this.lookUpAddress(this.center);
  }

  /** @param {number} lat @param {number} lon */
  sortFrom(lat, lon) {
    this.byDistance = candidates()
      .map((/** @type {any} */ l) => ({ ...l, distance: AppConfig.calculateDistance(lat, lon, l.loc.lat, l.loc.long) }))
      .sort((/** @type {NearbySpace} */ a, /** @type {NearbySpace} */ b) => a.distance - b.distance);
  }

  /** Noch einmal auf den Umkreis oder seine Größe getippt: Karte wieder auf ihn, Liste von oben (mit Maus: nearest-mode.js) */
  reactivate() {
    if (!this.panel.isOpen) return;
    appContext.searchHeader?.list?.scrollToTop();
    this.fitCircle();
  }

  /** @param {number} radius */
  changeRadius(radius) {
    if (!this.center) return;
    if (radius === this.radius) return this.reactivate();
    const from = this.radius;
    appContext.mapUtils?.recordStep(this.map, () => this.applyRadius(radius), () => this.applyRadius(from));   // „‹“ führt zur vorigen Größe
  }

  /** Zu welchem Mittelpunkt der Verlauf von „‹“ gehört */
  placeKey() { return this.panel?.isOpen && this.center ? this.coordinates() : ''; }

  /** @param {number} radius */
  applyRadius(radius) {
    if (!this.center) return;
    this.radius = radius;
    this.map.fire('closepopups');   // Popup am Pin, Namensschild, Namensliste: sie gälten dem alten Stand
    moveSliderTo(this.panel.el, RADII, radius);
    this.circle.draw(this.center.lat, this.center.lon, radius, { animate: true });
    setTimeout(() => {
      this.render();
      if (!this.panel.isOpen) return;
      this.fitCircle();
      this.paintSoon();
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
    this.showPill();
  }

  coordinates() { return this.center ? `${this.center.lat.toFixed(4)}, ${this.center.lon.toFixed(4)}` : ''; }

  /** „PLZ Ort“, ohne Netz die Koordinaten */
  place() { return this.address?.city || this.coordinates(); }

  /** Ort für die Orts-Pille unten (Handy, Tablet) */
  pillPlace() { return this.label || (/^\d{4,5}/.exec(this.place())?.[0] ?? this.place()); }

  showPill() { appContext.mobileFilterUI?.updateChipBar?.(); }

  // ── Karte (Handy) ───────────────────────────────────────────────────────

  /** Karte auf den Suchkreis fahren; der Kreis ist auch das Ziel des Rezoom-Knopfs */
  fitCircle() {
    const { zoomManager } = appContext;
    // Das Panel wurde gerade eingehängt → --mobile-ui-height stimmt erst nach dem ResizeObserver
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!this.circle.layer || !zoomManager) return;
      const center = { lat: this.center?.lat ?? 0, lng: this.center?.lon ?? 0 };
      const scope = circleScope(center, this.radius, this.spacesWithin(this.radius));
      zoomManager.previousZoomBounds = L.latLngBounds(scope).pad(0.2);   // Ziel des Rezoom-Knopfs
      const view = framing(this.map, scope, { top: safeTop() });   // #map endet bereits über der Bottom-UI
      if (!view) return;
      zoomManager._isAutoZooming = true;
      zoomManager._userMoved = false;
      this.map.once('moveend', () => { zoomManager._isAutoZooming = false; });
      this.map.flyTo(view.center, view.zoom, { duration: 0.7 });   // flyTo: der Kreis zeichnet unterwegs mit
    }));
  }
}
