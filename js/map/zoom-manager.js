import AppConfig, { POPUP_PIN_MARGIN, popupAnchorY } from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { isMobileUI, isTouch, safeTop } from '../shared/layout-mode.js';

/** „/zoom“ im Suchfeld schaltet die Zoom-Anzeige (pure) */
export const isZoomCommand = value => /^\/zoom$/i.test(String(value ?? '').trim());

/** Der Nutzer tippt „/zoom“ gerade (ab „/“): solange darf die Suche (und der Auto-Zoom) nicht anspringen */
export const isZoomCommandPrefix = value => /^\/(z(o(o(m)?)?)?)?$/i.test(String(value ?? '').trim());


/** Zoomstufe als Text: ganze Stufen ohne Nachkommastelle (Desktop), sonst eine Stelle (stufenloser Touch-Zoom) */
export const formatZoom = z => (Number.isInteger(z) ? String(z) : (Math.round(z * 10) / 10).toString());

// zoom-manager.js - Zentrale Zoom-Logik für die Karte
// Enthält: Auto-Zoom, Three-Frame-Zoom, Zoom-Preview-Frames, Overlap-Detection

// ═══════════════════════════════════════════════════════════════════════════════
// POLYGON-FIT
// Die sichtbare Kartenfläche ist EIN rechtwinkliges Polygon: Viewport minus
// Logo-Rechteck (oben links) minus Search-Container/Dropdown-Rechteck (oben
// rechts). Alle Pins der aktiven Auswahl müssen einzeln in dieser Form liegen —
// Pins dürfen sich also über die Arme der Form verteilen (Mittelspalte,
// unterhalb der UI), auch wenn ihre gemeinsame Bounding-Box in kein einzelnes
// Teilrechteck passt.
// ═══════════════════════════════════════════════════════════════════════════════

/** Luft zwischen Pin/Gruppe und Kartenrand, Logo, Zahnrad, Suche (px) */
const GAP = 8;
/** So weit ragt ein Pin mit offenem Popup über seinen Punkt */
const PIN_UP = -popupAnchorY();
/**
 * Rand der Karte, in dem kein Punkt liegen darf — für ALLE Geräte gleich; seitlich gilt derselbe Abstand auch zu Logo, Zahnrad und Suche.
 * Oben kommt die Statusleiste/Dynamic Island dazu (safeTop); unten: halber großer Gruppen-Kreis (48 px, map-clusters.js) + Quellenangabe-Zeile.
 */
const FIT_MARGINS = { top: GAP + PIN_UP, right: POPUP_PIN_MARGIN, bottom: 36, left: POPUP_PIN_MARGIN };
const ZOOM_OUT_MIN = 0.3;   // ab so vielen Zoomstufen ist es ein Herauszoomen, darunter nur ein Zurechtrücken
const ORIGIN_MS = 1500;     // so lange steht das Fenster um den alten Ausschnitt (Flug 0,6 s + gut 0,8 s)
const ORIGIN_MIN_PX = 44;   // weit draußen wäre es sonst ein unsichtbarer Punkt unter einem Kreis

/**
 * Sucht eine Verschiebung t, sodass alle (fest skalierten) Punkte im Polygon
 * liegen. Die Ausschluss-Rechtecke sind kantenverankert: Logo ab x=0, Search/
 * Dropdown bis x=mapW, beide ab y=0. Pro Punkt gilt disjunktiv „rechts vom
 * Logo ODER darunter" bzw. „links vom Dropdown ODER darunter" — bei fixem ty
 * kollabiert das zu einem x-Intervall für tx. Feasibility ist monoton in ty
 * (größeres ty = Punkte tiefer = weniger Konflikte), Wechsel nur an den
 * Breakpoints ty = rect.bottom − p.y → exakte Prüfung über die Kandidaten,
 * bevorzugt nahe der zentrierten Lage.
 *
 * @param {{x:number,y:number}[]} pts - Punkte in Container-Pixeln (skaliert)
 * @param {number} mapW @param {number} mapH
 * @param {{right:number,bottom:number}|null} leftUI - Logo (inkl. Icon-Puffer)
 * @param {{left:number,bottom:number}|null} rightUI - Search/Dropdown (inkl. Icon-Puffer)
 * @param {{top:number,right:number,bottom:number,left:number}} m - Randabstände
 * @returns {{tx:number,ty:number}|null} Verschiebung oder null (passt nicht)
 */
function findFitTranslation(pts, mapW, mapH, leftUI, rightUI, m) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const txLo0 = m.left - minX, txHi0 = mapW - m.right - maxX;
  const tyLo = m.top - minY, tyHi = mapH - m.bottom - maxY;
  if (txLo0 > txHi0 || tyLo > tyHi) return null;

  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const tyCentered = clamp((mapH - minY - maxY) / 2, tyLo, tyHi);

  // Kandidaten: zentrierte Lage, Extrema, alle Band-Wechsel-Breakpoints
  const cands = new Set([tyCentered, tyHi, tyLo]);
  for (const p of pts) {
    if (leftUI) cands.add(leftUI.bottom - p.y);
    if (rightUI) cands.add(rightUI.bottom - p.y);
  }
  const sorted = [...cands]
    .filter(ty => ty >= tyLo && ty <= tyHi)
    .sort((a, b) => Math.abs(a - tyCentered) - Math.abs(b - tyCentered));

  for (const ty of sorted) {
    let lo = txLo0, hi = txHi0;
    for (const p of pts) {
      const y = p.y + ty;
      if (leftUI && y < leftUI.bottom) lo = Math.max(lo, leftUI.right - p.x);
      if (rightUI && y < rightUI.bottom) hi = Math.min(hi, rightUI.left - p.x);
      if (lo > hi) break;
    }
    if (lo <= hi) {
      return { tx: clamp((mapW - minX - maxX) / 2, lo, hi), ty };
    }
  }
  return null;
}

/**
 * Maximiert per Binärsuche den Maßstab, bei dem alle Punkte ins Polygon passen,
 * und liefert Maßstab + Verschiebung. Referenz-Maßstab 1 = Punkte wie übergeben.
 *
 * @param {{x:number,y:number}[]} pts - Punkte in Container-Pixeln (Referenz-Zoom)
 * @param {number} mapW @param {number} mapH
 * @param {{right:number,bottom:number}|null} leftUI
 * @param {{left:number,bottom:number}|null} rightUI
 * @param {{top:number,right:number,bottom:number,left:number,maxScale?:number}} opts
 * @returns {{scale:number,tx:number,ty:number}}
 */
function computePolygonFit(pts, mapW, mapH, leftUI, rightUI, opts) {
  const m = { top: opts.top, right: opts.right, bottom: opts.bottom, left: opts.left };
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const bw = Math.max(maxX - minX, 1e-9), bh = Math.max(maxY - minY, 1e-9);
  const availW = mapW - m.left - m.right, availH = mapH - m.top - m.bottom;

  // Obere Schranke: Bounding-Box füllt den vollen Viewport (besser geht nie)
  const sMax = Math.min(availW / bw, availH / bh, opts.maxScale ?? Infinity);
  // Fallback: Bounding-Box zentriert, UI-Flächen ignoriert (altes Verhalten)
  const fallback = () => ({
    scale: sMax,
    tx: m.left + (availW - bw * sMax) / 2 - minX * sMax,
    ty: m.top + (availH - bh * sMax) / 2 - minY * sMax,
  });
  if (availW <= 0 || availH <= 0 || sMax <= 0) return { scale: Math.max(sMax, 1e-9), tx: 0, ty: 0 };

  const tryScale = (s) => findFitTranslation(
    pts.map(p => ({ x: p.x * s, y: p.y * s })), mapW, mapH, leftUI, rightUI, m
  );

  const tMax = tryScale(sMax);
  if (tMax) return { scale: sMax, ...tMax };

  let lo = 0, hi = sMax;
  let best = null;
  for (let i = 0; i < 25; i++) {
    const s = (lo + hi) / 2;
    const t = tryScale(s);
    if (t) { best = { scale: s, ...t }; lo = s; } else { hi = s; }
  }
  return best ?? fallback();
}

class ZoomManager {
  constructor() {
    this.map = null;
    this.suggestionsDropdown = null;

    // State
    this.previousZoomBounds = null;
    /** Handy/Tablet: letzter Auto-Zoom-Ausschnitt samt Pins (showLastArea) @type {{ bounds: import('leaflet').LatLngBounds, latlngs: import('leaflet').LatLng[] | null } | null} */
    this._area = null;
    /** Räumt das Fenster um den alten Ausschnitt weg (_showOrigin) */
    this._removeOrigin = () => {};
    this.zoomDebounceTimeout = null;
    this.ZOOM_THRESHOLD = AppConfig?.settings?.zoomThreshold || 2;

    // Mobile: Nutzer-Interaktion mit der Karte unterdrückt Auto-Zoom
    // bis Searchbar fokussiert oder Suchtext geändert wird.
    this._userMoved = false;
    this._isAutoZooming = false;
    /** Laufende Nummer des Auto-Zooms: Ein neuer löst den alten ab, dessen Rest (zweite Flughälfte, Aufräumen) dann nicht mehr zählt */
    this._run = 0;

    // Overlap Detection
    this.overlapCheckInterval = null;
    this.overlapCheckFunction = null;

    // Zoom Indicator
    this.zoomIndicator = null;
    this.zoomIndicatorActive = false;
    this._moveZoomIndicator = null;
    this._updateZoomIndicator = null;
  }

  /**
   * Initialisiert den ZoomManager
   */
  init(map) {
    this.map = map;
    this._zoomSnap = map.options.zoomSnap;   // Einrasten des Mausrads; Auto-Zoom hebt es kurz auf (nie den aktuellen Wert merken: der ist im Flug 0)
    this.suggestionsDropdown = document.getElementById('suggestions-dropdown');

    // Nutzer-Drag/-Zoom setzt _userMoved → Auto-Zoom pausiert bis Suchinteraktion
    map.on('dragstart', () => { this._userMoved = true; });
    map.on('zoomstart', () => { if (!this._isAutoZooming) this._userMoved = true; });
  }

  /** Einrasten dauerhaft ändern (stufenloser Zoom); @returns {number} der bisherige Wert */
  setZoomSnap(snap) {
    const before = this._zoomSnap;
    this._zoomSnap = this.map.options.zoomSnap = snap;
    return before;
  }

  /** Setzt _userMoved zurück – aufgerufen wenn der Suchtext geändert wird */
  resetUserMoved() {
    this._userMoved = false;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // AUTO-ZOOM
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Triggert Auto-Zoom mit Debounce
   * @param {Array} locations - Locations zum Zoomen
   * @param {Function} findMarker - Funktion zum Finden eines Markers
   */
  triggerAutoZoom(locations, findMarker) {
    this.cancelAutoZoom();

    const DEBOUNCE_DELAY = AppConfig?.settings?.zoomDebounceMs || 800;

    this.zoomDebounceTimeout = setTimeout(() => {
      this.zoomDebounceTimeout = null;
      if (locations.length > 0) {
        this.setupAutoZoom(locations, findMarker);
      }
    }, DEBOUNCE_DELAY);
  }

  /**
   * Setup Auto-Zoom basierend auf gefilterten Locations. Die Bewegung richtet sich nach dem Ziel, nicht nach dem Auslöser:
   * heraus = ein Flug, der alte Ausschnitt bleibt als Fenster stehen · hinein = Rahmen ums Ziel · weit woanders = drei Schritte
   */
  setupAutoZoom(filteredLocations, findMarker) {
    if (!this.map || filteredLocations.length === 0) return;

    const markersToZoom = filteredLocations
      .map(loc => findMarker(loc))
      .filter(Boolean);

    if (markersToZoom.length === 0) return;


    let newBounds;
    if (markersToZoom.length > 1) {
      newBounds = L.featureGroup(markersToZoom).getBounds().pad(0.05);
    } else {
      const center = markersToZoom[0].getLatLng();
      const radius = 0.01;
      newBounds = L.latLngBounds(
        [center.lat - radius, center.lng - radius],
        [center.lat + radius, center.lng + radius]
      );
    }

    if (newBounds) {
      // Map bereit?
      if (!this.map.getCenter()) {
        console.warn('⚠️ Map not initialized yet, skipping auto-zoom');
        return;
      }

      // Handy/Tablet: nur wenn die Karte nicht von Hand bewegt wurde (Eingabe bzw. Tipp ins Suchfeld setzt das zurück)
      const isMobile = isMobileUI();
      if (isMobile && (appContext.searchHeader?._manualSpaceClick || this._userMoved)) return;

      const latlngs = markersToZoom.length > 1 ? markersToZoom.map(mk => mk.getLatLng()) : null;
      if (this.previousZoomBounds && this._zoomOutIfWider(newBounds, latlngs)) return;   // beim Start gibt es noch nichts zu zeigen

      // Mobile/Tablet: schneller, direkter Zoom ohne Frame-Effekte
      if (isMobile) { this.showArea(newBounds, latlngs); return; }
      this.suggestionsDropdown?.classList.add('is-zooming');

      if (!this.previousZoomBounds) {
        this.previousZoomBounds = this.map.getBounds();
      }

      const prevZoom = this.map.getBoundsZoom(this.previousZoomBounds);
      const newZoom = this.map.getBoundsZoom(newBounds);
      const isBigZoomChange = Math.abs(prevZoom - newZoom) > this.ZOOM_THRESHOLD;

      const mapSize = this.map.getSize();
      const prevCenterPixels = this.map.latLngToContainerPoint(this.previousZoomBounds.getCenter());
      const newCenterPixels = this.map.latLngToContainerPoint(newBounds.getCenter());
      const dx = Math.abs(prevCenterPixels.x - newCenterPixels.x);
      const dy = Math.abs(prevCenterPixels.y - newCenterPixels.y);
      const isFarPan = (dx > mapSize.x) || (dy > mapSize.y);

      if (isBigZoomChange || isFarPan) {
        this.executeThreeFrameZoom(this.previousZoomBounds, newBounds, markersToZoom);
      } else {
        this.executeNormalZoom(newBounds, markersToZoom);
      }

      this.previousZoomBounds = newBounds;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // NORMAL ZOOM
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Handy/Tablet: Ausschnitt ohne Zwischenbilder anfahren und für den Knopf „zurück“ merken.
   * @param {import('leaflet').LatLngBounds} bounds
   * @param {import('leaflet').LatLng[]|null} [latlngs] - Pin-Positionen, sonst zählen die 4 Ecken
   */
  showArea(bounds, latlngs = null) {
    this.previousZoomBounds = bounds;
    this._area = { bounds, latlngs };
    const { center, zoom } = this.fitView(bounds, latlngs);
    this._run++;
    this._isAutoZooming = true;
    this.map.once('moveend', () => { this._isAutoZooming = false; });
    this.map.setView(center, zoom, { animate: true, duration: 0.35 });
  }

  /**
   * Angeklickter Kreis: hinfliegen und als Ausschnitt merken, zu dem der Knopf „zurück“ führt.
   * @param {import('leaflet').LatLngBounds} bounds @param {import('leaflet').LatLng[]} latlngs @param {import('leaflet').LatLng} center @param {number} zoom
   */
  flyToArea(bounds, latlngs, center, zoom) {
    this.previousZoomBounds = bounds;
    this._area = { bounds, latlngs };
    this._userMoved = false;
    this._run++;
    this._isAutoZooming = true;
    this.map.once('moveend', () => { this._isAutoZooming = false; });
    this.map.flyTo(center, zoom, { duration: 0.6 });
  }

  /**
   * Umfasst das Ziel die jetzige Kartenmitte und liegt weiter draußen? Dann dorthin herauszoomen.
   * @param {import('leaflet').LatLngBounds} bounds @param {import('leaflet').LatLng[]|null} latlngs @returns {boolean}
   */
  _zoomOutIfWider(bounds, latlngs) {
    const { center, zoom } = this.fitView(bounds, latlngs);
    if (zoom > this.map.getZoom() - ZOOM_OUT_MIN || !bounds.contains(this.map.getCenter())) return false;
    this._zoomOut(bounds, latlngs, center, zoom);
    return true;
  }

  /** Ein Flug hinaus; der bisherige Ausschnitt schrumpft als helles Fenster mit und bleibt am Ziel kurz stehen
   * @param {import('leaflet').LatLngBounds} bounds @param {import('leaflet').LatLng[]|null} latlngs @param {import('leaflet').LatLng} center @param {number} zoom */
  _zoomOut(bounds, latlngs, center, zoom) {
    this.cancelAutoZoom();
    this.removeAllZoomFrames();
    this.stopDropdownOverlapDetection();
    this.suggestionsDropdown?.classList.remove('is-zooming');
    document.getElementById('map')?.classList.remove('map-is-zooming');
    this._showOrigin(this.map.getBounds());
    this.flyToArea(bounds, latlngs, center, zoom);
  }

  /** Fenster um einen Ausschnitt, außen abgedunkelt wie die Zielrahmen. Ein <div>, weil SVG-Flächen im Flug beschnitten werden
   * @param {import('leaflet').LatLngBounds} view */
  _showOrigin(view) {
    const box = L.DomUtil.create('div', 'zoom-origin', this.map.getPane('overlayPane'));
    const colour = AppConfig.colours.default;
    box.style.boxShadow = `0 0 0 100vmax color-mix(in srgb, ${colour} 25%, transparent)`;   // schwächer als beim Ziel: die Übersicht bleibt lesbar
    box.style.borderColor = AppConfig?.isDarkMode?.() ? AppConfig.colours.zoomFrameBorder : colour;
    const place = () => {
      const from = this.map.latLngToLayerPoint(view.getNorthWest()), to = this.map.latLngToLayerPoint(view.getSouthEast());
      const size = L.point(Math.max(to.x - from.x, ORIGIN_MIN_PX), Math.max(to.y - from.y, ORIGIN_MIN_PX));
      L.DomUtil.setPosition(box, from.add(to).divideBy(2).subtract(size.divideBy(2)));
      box.style.width = `${size.x}px`;
      box.style.height = `${size.y}px`;
    };
    place();
    this.map.on('move zoom viewreset', place);
    const timers = [
      setTimeout(() => box.classList.add('is-leaving'), ORIGIN_MS),
      setTimeout(() => this._removeOrigin(), ORIGIN_MS + 300),
    ];
    this._removeOrigin = () => {
      timers.forEach(clearTimeout);
      this.map.off('move zoom viewreset', place);
      box.remove();
      this._removeOrigin = () => {};
    };
  }

  /** „‹“: zurück zu einem gemerkten Ausschnitt @param {{ center: any, zoom: number, bounds: any, area: any, moved: boolean }} step */
  flyBack({ center, zoom, bounds, area, moved }) {
    this.cancelAutoZoom();
    if (zoom <= this.map.getZoom() - ZOOM_OUT_MIN) this._zoomOut(bounds, area?.latlngs ?? null, center, zoom);
    else this.flyToArea(bounds, area?.latlngs ?? null, center, zoom);
    this._area = area;
    this._userMoved = moved;
  }

  /** Wartenden Auto-Zoom verwerfen */
  cancelAutoZoom() {
    clearTimeout(this.zoomDebounceTimeout);
    this.zoomDebounceTimeout = null;
  }

  /** Ein Auto-Zoom läuft oder steht unmittelbar bevor */
  get isBusy() { return !!this.zoomDebounceTimeout || this._isAutoZooming; }

  /** Handy/Tablet: zurück zum letzten Ausschnitt (Auto-Zoom oder „In der Nähe“-Kreis, der nur previousZoomBounds setzt) */
  showLastArea() {
    if (!this.previousZoomBounds) return;
    const latlngs = this._area?.bounds === this.previousZoomBounds ? this._area.latlngs : null;
    if (!this._zoomOutIfWider(this.previousZoomBounds, latlngs)) this.showArea(this.previousZoomBounds, latlngs);
  }

  /**
   * Zoomt auf die Bounds, sodass alle Pins im freien Polygon liegen
   * (Viewport minus Logo- und Search/Dropdown-Fläche).
   * @param {import('leaflet').LatLngBounds} bounds
   * @param {object} [options] - flyTo-Optionen
   * @param {import('leaflet').LatLng[]|null} [latlngs] - Pin-Positionen;
   *        ohne latlngs wird die Bounding-Box (4 Ecken) gefittet
   */
  flyToBoundsTight(bounds, options = {}, latlngs = null) {
    this.map.options.zoomSnap = 0;
    const { center, zoom } = this.fitView(bounds, latlngs);
    this.map.flyTo(center, zoom, options);
    this.map.once('moveend', () => { this.map.options.zoomSnap = this._zoomSnap; });
  }

  /**
   * Mitte + Zoom mit dem größten Maßstab, bei dem alle Pins in der freien Kartenfläche liegen (bewegt die Karte nicht) — EINE Regel für
   * Handy, Tablet und Desktop: Jeder Pin hat genug Abstand zum Rand, dass sein Popup passt, ohne dass die Karte verrutscht;
   * Statusleiste/Dynamic Island, Logo, Zahnrad und Suche liegen nie über Pins (die Karte selbst läuft bis zur Displaykante).
   * @param {import('leaflet').LatLngBounds} bounds @param {import('leaflet').LatLng[]|null} [latlngs] Pin-Positionen, sonst zählen die 4 Ecken
   */
  fitView(bounds, latlngs = null) {
    const mapSize = this.map.getSize();
    const zRef = this.map.getZoom();
    const lls = (latlngs && latlngs.length) ? latlngs : [
      bounds.getNorthWest(), bounds.getNorthEast(),
      bounds.getSouthWest(), bounds.getSouthEast(),
    ];
    const pts = lls.map(ll => this.map.project(ll, zRef));

    const { leftUI, rightUI } = this._getUIExclusionRects();
    const maxZoom = this.map.getMaxZoom();
    const fit = computePolygonFit(pts, mapSize.x, mapSize.y, leftUI, rightUI, {
      ...FIT_MARGINS,
      top: FIT_MARGINS.top + safeTop(),
      maxScale: Number.isFinite(maxZoom) ? 2 ** (maxZoom - zRef) : undefined,
    });

    const zoom = zRef + Math.log2(fit.scale);
    // Container-Punkt (W/2 − tx, H/2 − ty) ist die Projektion des Map-Centers
    const center = this.map.unproject(
      L.point(mapSize.x / 2 - fit.tx, mapSize.y / 2 - fit.ty), zoom
    );
    return { center, zoom };
  }

  /**
   * Flächen über der Karte, unter denen kein Pin liegen darf, in Karten-Koordinaten und um den nötigen Pin-Abstand vergrößert.
   * leftUI: Logo · rightUI: Suche ∪ offene Liste ∪ Zahnrad-Leiste. Was nicht in der oberen Kartenhälfte beginnt, zählt nicht
   * (Handy/Tablet: Suche und Liste liegen unter der Karte).
   * @returns {{leftUI: {right:number,bottom:number}|null, rightUI: {left:number,bottom:number}|null}}
   */
  _getUIExclusionRects() {
    const mapRect = document.getElementById('map')?.getBoundingClientRect();
    if (!mapRect) return { leftUI: null, rightUI: null };
    const rects = (/** @type {(Element | null | undefined)[]} */ ...elements) => elements
      .map(el => el?.getBoundingClientRect())
      .filter(r => r && r.width > 0 && r.height > 0 && r.top < mapRect.top + mapRect.height / 2);
    const bottom = found => Math.max(...found.map(r => r.bottom)) - mapRect.top + GAP + PIN_UP;

    const left = rects(document.querySelector('.title-bar'));
    const right = rects(
      document.querySelector('.search-container'),
      this.suggestionsDropdown?.classList.contains('is-active') ? this.suggestionsDropdown : null,
      document.querySelector('.settings-switcher'),
    );
    return {
      leftUI: left.length ? { right: Math.max(...left.map(r => r.right)) - mapRect.left + POPUP_PIN_MARGIN, bottom: bottom(left) } : null,
      rightUI: right.length ? { left: Math.min(...right.map(r => r.left)) - mapRect.left - POPUP_PIN_MARGIN, bottom: bottom(right) } : null,
    };
  }

  executeNormalZoom(bounds, markersToZoom) {
    this.removeAllZoomFrames();
    this.stopDropdownOverlapDetection();

    const frameInfo = this.createZoomPreviewFrame(bounds);

    if (this.shouldActivateTransparency(bounds)) {
      this.startDropdownOverlapDetection(frameInfo.extendedBounds);
    }

    this.executeZoom(markersToZoom, false, frameInfo.layer);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // THREE-FRAME ZOOM (Für große Distanzen)
  // ═══════════════════════════════════════════════════════════════════════════

  async executeThreeFrameZoom(firstBounds, secondBounds, markersToZoom) {
    const DURATION_PART_1 = 0.85;
    const DURATION_PART_2 = 1.0;

    const combinedBounds = L.latLngBounds([
      [Math.min(firstBounds.getSouth(), secondBounds.getSouth()),
      Math.min(firstBounds.getWest(), secondBounds.getWest())],
      [Math.max(firstBounds.getNorth(), secondBounds.getNorth()),
      Math.max(firstBounds.getEast(), secondBounds.getEast())]
    ]).pad(0.05);

    const mapContainer = document.getElementById('map');
    mapContainer?.classList.add('map-is-zooming');
    this._isAutoZooming = true;
    const run = ++this._run;
    this.stopDropdownOverlapDetection();

    const firstFrameInfo = this.createZoomPreviewFrame(firstBounds);
    /** @type {{ layer: any, extendedBounds: any } | undefined} */
    let secondFrameInfo;

    setTimeout(() => {
      if (run !== this._run) return;
      secondFrameInfo = this.createZoomPreviewFrame(secondBounds);
      if (this.shouldActivateTransparency(secondBounds)) {
        this.startDropdownOverlapDetection(secondFrameInfo.extendedBounds);
      }
    }, (DURATION_PART_1 * 1000) / 2);

    // Phase 1: Zoom Out
    await new Promise(resolve => {
      this.map.once('zoomend moveend', resolve);
      this.flyToBoundsTight(combinedBounds, { duration: DURATION_PART_1 });
    });

    this.removeZoomPreviewFrame(firstFrameInfo.layer);
    await new Promise(resolve => setTimeout(resolve, 500));
    if (run !== this._run) return this.removeZoomPreviewFrame(secondFrameInfo?.layer);   // inzwischen neu gesucht: nicht mehr zum alten Ziel fliegen

    this.stopDropdownOverlapDetection();

    // Phase 2: Zoom In
    await new Promise(resolve => {
      this.map.once('zoomend moveend', resolve);
      if (markersToZoom.length > 1) {
        this.flyToBoundsTight(
          L.featureGroup(markersToZoom).getBounds().pad(0.05),
          { duration: DURATION_PART_2 },
          markersToZoom.map(mk => mk.getLatLng())
        );
      } else {
        this.map.flyTo(markersToZoom[0].getLatLng(), 13, { duration: DURATION_PART_2 });
      }
    });

    if (run !== this._run) return this.removeZoomPreviewFrame(secondFrameInfo?.layer);
    this._isAutoZooming = false;
    this.suggestionsDropdown?.classList.remove('is-zooming');
    mapContainer?.classList.remove('map-is-zooming');

    setTimeout(() => {
      this.removeZoomPreviewFrame(secondFrameInfo?.layer);
    }, 800);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ZOOM EXECUTION
  // ═══════════════════════════════════════════════════════════════════════════

  executeZoom(markersToZoom, keepFrame = false, frameToRemove = null) {
    this.stopDropdownOverlapDetection();

    this._isAutoZooming = true;
    const run = ++this._run;
    const zoomOptions = { duration: 1.0 };
    const zoomPromise = new Promise(resolve => {
      this.map.once('zoomend moveend', resolve);
      if (markersToZoom.length > 1) {
        this.flyToBoundsTight(
          L.featureGroup(markersToZoom).getBounds().pad(0.05),
          zoomOptions,
          markersToZoom.map(mk => mk.getLatLng())
        );
      } else {
        this.map.flyTo(markersToZoom[0].getLatLng(), 13, zoomOptions);
      }
    });

    zoomPromise.then(() => {
      if (!keepFrame) this.removeZoomPreviewFrame(frameToRemove);
      if (run !== this._run) return;
      this._isAutoZooming = false;
      this.suggestionsDropdown?.classList.remove('is-zooming');
      document.getElementById('map')?.classList.remove('map-is-zooming');   // auch von einem abgelösten Flug
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ZOOM PREVIEW FRAMES
  // ═══════════════════════════════════════════════════════════════════════════

  createZoomPreviewFrame(bounds) {
    const mapContainer = document.getElementById('map');
    const viewportWidth = mapContainer.clientWidth;
    const viewportHeight = mapContainer.clientHeight;

    const centerLat = bounds.getCenter().lat;
    const centerLng = bounds.getCenter().lng;
    const targetZoom = this.map.getBoundsZoom(bounds);
    const mapCenter = L.latLng(centerLat, centerLng);
    const centerPoint = this.map.project(mapCenter, targetZoom);

    const topLeft = this.map.unproject(
      L.point(centerPoint.x - viewportWidth / 2, centerPoint.y - viewportHeight / 2),
      targetZoom
    );
    const bottomRight = this.map.unproject(
      L.point(centerPoint.x + viewportWidth / 2, centerPoint.y + viewportHeight / 2),
      targetZoom
    );

    const bufferFactor = 1.05;
    const frameWidth = (bottomRight.lng - topLeft.lng) * bufferFactor;
    const frameHeight = (topLeft.lat - bottomRight.lat) * bufferFactor;

    const extendedBounds = L.latLngBounds(
      [centerLat - frameHeight / 2, centerLng - frameWidth / 2],
      [centerLat + frameHeight / 2, centerLng + frameWidth / 2]
    );

    /** @type {[number, number][]} */
    const outerRing = [[-90, -180], [90, -180], [90, 180], [-90, 180]];
    /** @type {[number, number][]} */
    const innerRing = [
      [extendedBounds.getNorth(), extendedBounds.getWest()],
      [extendedBounds.getSouth(), extendedBounds.getWest()],
      [extendedBounds.getSouth(), extendedBounds.getEast()],
      [extendedBounds.getNorth(), extendedBounds.getEast()]
    ];

    const isDarkMode = AppConfig?.isDarkMode?.() || false;
    const borderWeight = isDarkMode ? 2 : 0;
    const borderColor = isDarkMode ? AppConfig.colours.zoomFrameBorder : AppConfig.colours.default;

    const zoomFrame = L.polygon([outerRing, innerRing], {
      color: borderColor,
      fillColor: AppConfig.colours.default,
      fillOpacity: 0,
      weight: borderWeight,
      opacity: 0.8,
      interactive: false,
      pane: 'overlayPane',
      className: 'zoom-preview-overlay'
    }).addTo(this.map);

    setTimeout(() => {
      if (zoomFrame?._path) {
        zoomFrame._path.style.transition = 'fill-opacity 0.4s ease-in-out';
        zoomFrame.setStyle({ fillOpacity: 0.4 });
      }
    }, 50);

    return { layer: zoomFrame, extendedBounds };
  }

  removeZoomPreviewFrame(frameLayer) {
    if (!frameLayer) return;

    if (frameLayer._path) {
      frameLayer._path.style.transition = 'fill-opacity 0.3s ease-in-out';
      frameLayer.setStyle({ fillOpacity: 0 });
    }

    setTimeout(() => {
      if (this.map.hasLayer(frameLayer)) {
        this.map.removeLayer(frameLayer);
      }
    }, 350);
  }

  removeAllZoomFrames() {
    this._removeOrigin();
    this.map.eachLayer(layer => {
      if (layer.options?.className === 'zoom-preview-overlay') {
        this.removeZoomPreviewFrame(layer);
      }
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TRANSPARENCY / OVERLAP DETECTION
  // ═══════════════════════════════════════════════════════════════════════════

  shouldActivateTransparency(bounds) {
    const mapSize = this.map.getSize();
    if (mapSize.x === 0 || mapSize.y === 0) return false;

    const mapArea = mapSize.x * mapSize.y;
    const frameTopLeft = this.map.latLngToContainerPoint(bounds.getNorthWest());
    const frameBottomRight = this.map.latLngToContainerPoint(bounds.getSouthEast());
    const frameWidth = Math.abs(frameBottomRight.x - frameTopLeft.x);
    const frameHeight = Math.abs(frameBottomRight.y - frameTopLeft.y);
    const frameArea = frameWidth * frameHeight;
    const AREA_THRESHOLD = 0.50;

    return (frameArea / mapArea) < AREA_THRESHOLD;
  }

  startDropdownOverlapDetection(zoomFrameBounds) {
    this.stopDropdownOverlapDetection();

    setTimeout(() => {
      this.overlapCheckFunction = () => this.checkDropdownZoomFrameOverlap(zoomFrameBounds);
      this.overlapCheckInterval = setInterval(this.overlapCheckFunction, 100);
      this.checkDropdownZoomFrameOverlap(zoomFrameBounds);
    }, 200);
  }

  checkDropdownZoomFrameOverlap(zoomFrameBounds) {
    const dropdown = this.suggestionsDropdown;
    if (!dropdown?.classList.contains('is-active')) {
      this.resetDropdownOpacity();
      return;
    }

    if (!zoomFrameBounds?.getNorthWest || !zoomFrameBounds?.getSouthEast) {
      this.resetDropdownOpacity();
      return;
    }

    const mapContainer = document.getElementById('map');
    const mapRect = mapContainer.getBoundingClientRect();
    const dropdownRect = dropdown.getBoundingClientRect();

    const dropdownLeft = dropdownRect.left - mapRect.left;
    const dropdownRight = dropdownRect.right - mapRect.left;

    const frameTopLeft = this.map.latLngToContainerPoint(zoomFrameBounds.getNorthWest());
    const frameBottomRight = this.map.latLngToContainerPoint(zoomFrameBounds.getSouthEast());

    if (!frameTopLeft || !frameBottomRight || isNaN(frameTopLeft.x) || isNaN(frameBottomRight.x)) {
      this.resetDropdownOpacity();
      return;
    }

    const frameLeft = frameTopLeft.x;
    const frameRight = frameBottomRight.x;
    const frameWidth = frameRight - frameLeft;

    if (frameWidth <= 0) {
      this.resetDropdownOpacity();
      return;
    }

    const overlapLeft = Math.max(dropdownLeft, frameLeft);
    const overlapRight = Math.min(dropdownRight, frameRight);
    const overlapWidth = Math.max(0, overlapRight - overlapLeft);
    const overlapPercentage = overlapWidth / frameWidth;

    const OVERLAP_THRESHOLD = 0.30;

    if (overlapPercentage >= OVERLAP_THRESHOLD) {
      this.reduceDropdownOpacity();
    } else {
      this.resetDropdownOpacity();
    }
  }

  reduceDropdownOpacity() {
    // Transparenz deaktiviert
  }

  resetDropdownOpacity() {
    // Transparenz deaktiviert
  }

  stopDropdownOverlapDetection() {
    if (this.overlapCheckInterval) {
      clearInterval(this.overlapCheckInterval);
      this.overlapCheckInterval = null;
    }
    this.resetDropdownOpacity();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ZOOM INDICATOR (Rechtsklick auf Settings-Icon)
  // ═══════════════════════════════════════════════════════════════════════════

  toggleZoomIndicator() {
    if (this.zoomIndicatorActive) {
      this.deactivateZoomIndicator();
    } else {
      this.activateZoomIndicator();
    }
  }

  activateZoomIndicator() {
    if (this.zoomIndicatorActive) return;
    this.zoomIndicatorActive = true;
    this._createZoomIndicator();
    // Start in der Kartenmitte, bis die Maus bewegt bzw. die Karte berührt wird
    const r = this.map.getContainer().getBoundingClientRect();
    this._placeZoomIndicator(r.left + r.width / 2, r.top + r.height / 2, 'mouse');
    this._updateZoomIndicator();
    this.zoomIndicator.style.display = 'flex';
    this.map.on('zoom zoomend', this._updateZoomIndicator, this);
    document.addEventListener('mousemove', this._moveZoomIndicator);
    const container = this.map.getContainer();
    container.addEventListener('touchstart', this._touchZoomIndicator, { passive: true, capture: true });
    container.addEventListener('touchmove', this._touchZoomIndicator, { passive: true, capture: true });
    const nearbyHint = appContext.nearbyHeader?.hintElement;
    if (nearbyHint) nearbyHint.style.display = 'none';
    this._announceZoomIndicator();
  }

  deactivateZoomIndicator() {
    if (!this.zoomIndicatorActive) return;
    this.zoomIndicatorActive = false;
    if (this.zoomIndicator) {
      this.zoomIndicator.style.display = 'none';
    }
    if (this._updateZoomIndicator) this.map.off('zoom zoomend', this._updateZoomIndicator, this);   // ohne Handler würde Leaflet ALLE Listener dieser Events entfernen
    if (this._moveZoomIndicator) document.removeEventListener('mousemove', this._moveZoomIndicator);
    if (this._touchZoomIndicator) {
      const container = this.map.getContainer();
      container.removeEventListener('touchstart', this._touchZoomIndicator, { capture: true });
      container.removeEventListener('touchmove', this._touchZoomIndicator, { capture: true });
    }
    const nearbyHint = appContext.nearbyHeader?.hintElement;
    if (nearbyHint) nearbyHint.style.display = '';
    this._announceZoomIndicator();
  }

  /** Meldet den Zustand (Chip „/zoom“ in der Suchleiste / Phone-Karte). Bewusst nicht gespeichert: gilt nur für die aktuelle Sitzung. */
  _announceZoomIndicator() {
    document.dispatchEvent(new CustomEvent('zoomIndicatorChange', { detail: { active: this.zoomIndicatorActive } }));
  }

  /**
   * Setzt die Anzeige an einen Punkt (Viewport-Koordinaten). Maus: rechts unten vom Zeiger; Touch: über dem Berührpunkt,
   * damit der Finger sie nicht verdeckt.
   * @param {number} x @param {number} y @param {'mouse'|'touch'} pointer
   */
  _placeZoomIndicator(x, y, pointer) {
    this.zoomIndicator.dataset.pointer = pointer;
    this.zoomIndicator.style.left = x + 'px';
    this.zoomIndicator.style.top = y + 'px';
  }

  _createZoomIndicator() {
    if (this.zoomIndicator) return;
    this.zoomIndicator = document.createElement('div');
    this.zoomIndicator.id = 'zoom-indicator';
    document.body.appendChild(this.zoomIndicator);

    // Desktop: dem Mauszeiger folgen. Nach einer Berührung feuern Browser Kompatibilitäts-Mausereignisse — kurz ignorieren
    this._lastTouchTime = 0;
    this._moveZoomIndicator = (e) => {
      if (Date.now() - this._lastTouchTime < 800) return;
      this._placeZoomIndicator(e.clientX - 3, e.clientY - 3, 'mouse');
    };

    // Touch: letzter Berührpunkt auf der Karte (bei zwei Fingern, z. B. Pinch-Zoom: deren Mitte)
    this._touchZoomIndicator = (e) => {
      const ts = e.touches;
      if (!ts || ts.length === 0) return;
      let x = 0, y = 0;
      for (const t of ts) { x += t.clientX; y += t.clientY; }
      this._lastTouchTime = Date.now();
      this._placeZoomIndicator(x / ts.length, y / ts.length, 'touch');
    };

    // Desktop: ganze Stufen; stufenloser Touch-Zoom: eine Nachkommastelle
    this._updateZoomIndicator = () => {
      this.zoomIndicator.textContent = formatZoom(this.map.getZoom());
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // RESET
  // ═══════════════════════════════════════════════════════════════════════════

  handleEmptySearch() {
    if (this.previousZoomBounds) {
      this.previousZoomBounds = null;
      this.map?.flyTo(new L.LatLng(51.0122995, 10.3995537), 7, { duration: 1.5 });
    }
  }

}


export { ZoomManager, computePolygonFit, findFitTranslation };
export const zoomManager = new ZoomManager();
