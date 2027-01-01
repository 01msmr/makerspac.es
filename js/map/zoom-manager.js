import AppConfig, { popupPinMargin, popupAnchorY } from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { isMobileUI, safeTop, isPhone, afterPaint } from '../shared/layout-mode.js';
import { START } from './map-view.js';

/** „/zoom“ im Suchfeld schaltet die Zoom-Anzeige (pure) */
export const isZoomCommand = value => /^\/zoom$/i.test(String(value ?? '').trim());

/** Der Nutzer tippt „/zoom“ gerade (ab „/“): solange darf die Suche (und der Auto-Zoom) nicht anspringen */
export const isZoomCommandPrefix = value => /^\/(z(o(o(m)?)?)?)?$/i.test(String(value ?? '').trim());


/** Zoomstufe als Text: ganze Stufen ohne Nachkommastelle (Desktop), sonst eine Stelle (stufenloser Touch-Zoom) */
export const formatZoom = z => (Number.isInteger(z) ? String(z) : (Math.round(z * 10) / 10).toString());

// zoom-manager.js - Zentrale Zoom-Logik für die Karte
// Enthält: Auto-Zoom, Three-Frame-Zoom, Zoom-Preview-Frames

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
const FIT_MARGINS = { top: GAP + PIN_UP, get right() { return popupPinMargin(); }, bottom: 36, get left() { return popupPinMargin(); } };
/** Nah heran wachsen die Ränder, damit um die äußeren Pins Stadt zu sehen bleibt: bis Stufe 11 wie oben, ab 14 AppConfig.settings.fitContextShare
 * der kürzeren Seite, mindestens CONTEXT_MIN_PX (sonst bliebe am Handy kaum mehr als bisher) */
/** Handy: oben doppelter Mindestabstand (GAP ist schon in den Rändern), sonst klebt ein Pin an der Dynamic Island; unten GAP über „‹“ und Trefferzahl (48 px) */
const PHONE_AIR = GAP, PHONE_BOTTOM = 48 + GAP;
/** Handy, Übersicht (ab so weit draußen stehen dort Kreise, keine offenen Popups): Rand nur ein kleiner Kreis (Radius 14) + GAP statt Pin-Höhe */
const OVERVIEW_BELOW = 7, OVERVIEW_EDGE = 14 + GAP;
const CONTEXT_FROM = 11, CONTEXT_FULL = 14, CONTEXT_MIN_PX = 80;
/** @param {number} zoom @param {number} shorter kürzere Kartenseite (px) @param {{top:number,right:number,bottom:number,left:number}} base (pure) */
function contextMargins(zoom, shorter, base) {
  const share = Math.min(Math.max((zoom - CONTEXT_FROM) / (CONTEXT_FULL - CONTEXT_FROM), 0), 1);
  const wide = Math.max(shorter * AppConfig.settings.fitContextShare, CONTEXT_MIN_PX);
  const grow = (/** @type {number} */ margin) => margin + share * Math.max(wide - margin, 0);
  return { top: grow(base.top), right: grow(base.right), bottom: grow(base.bottom), left: grow(base.left) };
}
const SINGLE_PIN_ZOOM = 13;   // Suche mit nur einem Treffer: so nah heran
const ZOOM_OUT_MIN = 0.3;     // ab so vielen Zoomstufen ist es ein Herauszoomen, darunter nur ein Zurechtrücken
const FRAME_PANE = 'zoomframe';   // über der Grundkarte, unter Linien, Umkreis und Pins (main-layout.css)

/** Umschließendes Rechteck @param {{x:number,y:number}[]} pts */
function boundsOf(pts) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY };
}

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
 * @param {{top:number,right:number,bottom:number,left:number,balance?:number}} m - Randabstände; balance: auf diese Höhe mittig statt auf die Kartenmitte
 * @returns {{tx:number,ty:number}|null} Verschiebung oder null (passt nicht)
 */
function findFitTranslation(pts, mapW, mapH, leftUI, rightUI, m) {
  const { minX, maxX, minY, maxY } = boundsOf(pts);
  const txLo0 = m.left - minX, txHi0 = mapW - m.right - maxX;
  const tyLo = m.top - minY, tyHi = mapH - m.bottom - maxY;
  if (txLo0 > txHi0 || tyLo > tyHi) return null;

  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const tyCentered = clamp((m.balance ?? mapH / 2) - (minY + maxY) / 2, tyLo, tyHi);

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
 * @param {{top:number,right:number,bottom:number,left:number,maxScale?:number,balance?:number}} opts
 * @returns {{scale:number,tx:number,ty:number}}
 */
function computePolygonFit(pts, mapW, mapH, leftUI, rightUI, opts) {
  const m = { top: opts.top, right: opts.right, bottom: opts.bottom, left: opts.left, balance: opts.balance };
  const { minX, maxX, minY, maxY } = boundsOf(pts);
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

/**
 * Steht der äußerste Punkt links oder rechts allein (kein Nachbar näher als `reach`)? Dann ist er ein Pin mit Popup, kein Teil eines Kreises. (pure)
 * @param {{x:number,y:number}[]} pts @param {number} reach
 */
function loneAtSide(pts, reach) {
  const by = [...pts].sort((a, b) => a.x - b.x);
  return [by[0], by[by.length - 1]].some(end => !pts.some(p => p !== end && Math.hypot(p.x - end.x, p.y - end.y) < reach));
}

/**
 * Wie weit den Ausschnitt nach unten schieben, damit oben kein Pin halb unter der Statusleiste bzw. am Rand steckt (auch keiner, der gar nicht zum Ziel
 * gehört): kleinste Verschiebung, nach der keine Spitze zwischen 0 und `limit` liegt. Reicht die Luft unten (`slack`) nicht: 0. (pure)
 * @param {number[]} tips y der Pin-Spitzen im Ausschnitt @param {number} limit ab hier ist ein Pin ganz zu sehen @param {number} slack
 */
function clearTopShift(tips, limit, slack) {
  for (let shift = 0, cut; shift <= slack; shift += limit - Math.min(...cut)) {
    cut = tips.map(y => y + shift).filter(y => y > 0 && y < limit);
    if (!cut.length) return shift;
  }
  return 0;
}

class ZoomManager {
  constructor() {
    this.map = null;
    this.suggestionsDropdown = null;

    // State
    this.previousZoomBounds = null;
    /** Handy/Tablet: letzter Auto-Zoom-Ausschnitt samt Pins (showLastArea) @type {{ bounds: import('leaflet').LatLngBounds, latlngs: import('leaflet').LatLng[] | null } | null} */
    this._area = null;
    this.zoomDebounceTimeout = null;

    // Mobile: Nutzer-Interaktion mit der Karte unterdrückt Auto-Zoom
    // bis Searchbar fokussiert oder Suchtext geändert wird.
    this._userMoved = false;
    this._isAutoZooming = false;
    /** Laufende Nummer des Auto-Zooms: Ein neuer löst den alten ab, dessen Rest (zweite Flughälfte, Aufräumen) dann nicht mehr zählt */
    this._run = 0;
    /** Fahrt, die auf das Zeichnen wartet (_whenPainted) @type {(() => void) | null} */
    this._waiting = null;
    /** Sichtbare Rahmen (createZoomPreviewFrame) @type {Set<{ remove: () => void }>} */
    this._frames = new Set();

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
   * heraus = ein Flug · hinein = Rahmen ums Ziel · weit woanders = drei Schritte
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
      this._whenPainted(() => {
        this.suggestionsDropdown?.classList.add('is-zooming');

        if (!this.previousZoomBounds) {
          this.previousZoomBounds = this.map.getBounds();
        }

        // Nur wenn das Ziel gerade gar nicht zu sehen ist, erst hinaus (Orientierung); sonst führt der Weg direkt hinein
        const view = this.map.getBounds();
        if (view.contains(newBounds.getCenter())) this.executeNormalZoom(markersToZoom);
        else this.executeThreeFrameZoom(markersToZoom);

        this.previousZoomBounds = newBounds;
        this._area = { bounds: newBounds, latlngs };   // Ziel von „‹“
      });
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // NORMAL ZOOM
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Handy/Tablet: Ausschnitt anfahren und für den Knopf „zurück“ merken; hinein wie hinaus im selben Flug, nur der erste (Start) ohne Zwischenbilder.
   * @param {import('leaflet').LatLngBounds} bounds
   * @param {import('leaflet').LatLng[]|null} [latlngs] - Pin-Positionen, sonst zählen die 4 Ecken
   */
  showArea(bounds, latlngs = null) {
    const start = !this.previousZoomBounds;
    this.previousZoomBounds = bounds;
    this._area = { bounds, latlngs };
    const { center, zoom } = this.fitView(bounds, latlngs);
    if (!start) { this.flyToArea(bounds, latlngs, center, zoom); return; }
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
    this.fly(() => ({ center, zoom }), 0.6);
  }

  /**
   * Ein Flug nach der Zeitregel (_whenPainted). Das Ziel wird erst nach dem Zeichnen erfragt, dann stimmen auch die Maße.
   * @param {() => ({ center: any, zoom: number } | null)} target @param {number} duration
   */
  fly(target, duration) {
    this._userMoved = false;
    this._whenPainted(() => {
      const view = target();
      if (!view) { this._isAutoZooming = false; return; }
      this.map.flyTo(view.center, view.zoom, { duration });
      // erst danach horchen: flyTo beendet ein laufendes Ausrollen, dessen „moveend“ sonst als Ende DIESES Flugs zählte
      this.map.once('moveend', () => { this._isAutoZooming = false; });
    });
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

  /** Ein Flug hinaus
   * @param {import('leaflet').LatLngBounds} bounds @param {import('leaflet').LatLng[]|null} latlngs @param {import('leaflet').LatLng} center @param {number} zoom */
  _zoomOut(bounds, latlngs, center, zoom) {
    this.cancelAutoZoom();
    this.removeAllZoomFrames();
    this.suggestionsDropdown?.classList.remove('is-zooming');
    document.getElementById('map')?.classList.remove('map-is-zooming');
    this.flyToArea(bounds, latlngs, center, zoom);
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
    if (this._waiting) { this._waiting = null; this._isAutoZooming = false; }
  }

  /**
   * Die EINE Zeitregel für Kartenfahrten (CLAUDE.md): erst die neue Liste und Pins zeichnen, dann fahren. Fahrten laufen nach der Uhr;
   * mitten in den Aufbau gestartet, fehlt ihnen der Anfang. Eine neue Fahrt oder cancelAutoZoom() verwirft die wartende.
   * @param {() => void} move
   */
  _whenPainted(move) {
    this._waiting = move;
    this._isAutoZooming = true;
    afterPaint(() => { if (this._waiting !== move) return; this._waiting = null; move(); });
  }

  /** Ein Auto-Zoom läuft oder steht unmittelbar bevor */
  get isBusy() { return !!this.zoomDebounceTimeout || this._isAutoZooming; }

  /** „‹“: zurück zum letzten Ausschnitt (Auto-Zoom oder „In der Nähe“-Kreis, der nur previousZoomBounds setzt) */
  showLastArea() {
    if (!this.previousZoomBounds) return;
    const latlngs = this._area?.bounds === this.previousZoomBounds ? this._area.latlngs : null;
    if (this._zoomOutIfWider(this.previousZoomBounds, latlngs)) return;
    const { center, zoom } = this.fitView(this.previousZoomBounds, latlngs);
    this.flyToArea(this.previousZoomBounds, latlngs, center, zoom);   // „‹“ fliegt immer gleich schnell, wie beim Kreis
  }

  /**
   * Ziel eines Auto-Zooms: ein Pin = SINGLE_PIN_ZOOM, sonst alle in der freien Kartenfläche. Rahmen und Flug nehmen dieses EINE Ziel
   * @param {any[]} markers @returns {{center: import('leaflet').LatLng, zoom: number}}
   */
  destination(markers) {
    if (markers.length === 1) return { center: markers[0].getLatLng(), zoom: SINGLE_PIN_ZOOM };
    return this.fitView(L.featureGroup(markers).getBounds().pad(0.05), markers.map(mk => mk.getLatLng()));
  }

  /** Was die Karte bei diesem Ziel zeigt @param {{center: any, zoom: number}} target */
  viewportAt({ center, zoom }) {
    const half = this.map.getSize().divideBy(2), point = this.map.project(center, zoom);
    return L.latLngBounds(this.map.unproject(point.subtract(half), zoom), this.map.unproject(point.add(half), zoom));
  }

  /** Flug genau dorthin, auch auf Zwischenstufen @param {{center: any, zoom: number}} target @param {number} duration */
  flyExact({ center, zoom }, duration) {
    this.map.options.zoomSnap = 0;
    this.map.flyTo(center, zoom, { duration });
    this.map.once('moveend', () => { this.map.options.zoomSnap = this._zoomSnap; });
  }

  /**
   * Mitte + Zoom mit dem größten Maßstab, bei dem alle Pins in der freien Kartenfläche liegen (bewegt die Karte nicht) — EINE Regel für
   * Handy, Tablet und Desktop: Jeder Pin hat genug Abstand zum Rand, dass sein Popup passt, ohne dass die Karte verrutscht;
   * Statusleiste/Dynamic Island, Logo, Zahnrad und Suche liegen nie über Pins (die Karte selbst läuft bis zur Displaykante).
   * @param {import('leaflet').LatLngBounds} bounds @param {import('leaflet').LatLng[]|null} [latlngs] Pin-Positionen, sonst zählen die 4 Ecken
   * @param {number} [closest] näher nie (Umkreis: Stadtteil)
   */
  fitView(bounds, latlngs = null, closest = Infinity) {
    const mapSize = this.map.getSize();
    const zRef = this.map.getZoom();
    const lls = (latlngs && latlngs.length) ? latlngs : [
      bounds.getNorthWest(), bounds.getNorthEast(),
      bounds.getSouthWest(), bounds.getSouthEast(),
    ];
    const pts = lls.map(ll => this.map.project(ll, zRef));

    let { leftUI, rightUI } = this._getUIExclusionRects();
    const maxZoom = Math.min(this.map.getMaxZoom(), closest);
    const phone = isPhone(), top = safeTop() + (phone ? PHONE_AIR : 0);
    let floor = phone ? PHONE_BOTTOM : 0;
    const bottom = (/** @type {number} */ margin) => Math.max(margin, floor);
    let balance;   // Höhe, auf die die Punkte mittig kommen (sonst Kartenmitte)
    const fitWith = (/** @type {typeof FIT_MARGINS} */ margins) => computePolygonFit(pts, mapSize.x, mapSize.y, leftUI, rightUI, {
      ...margins,
      balance,
      top: margins.top + top,
      bottom: bottom(margins.bottom),
      maxScale: Number.isFinite(maxZoom) ? 2 ** (maxZoom - zRef) : undefined,
    });
    let margins = FIT_MARGINS, fit = fitWith(margins);
    const zoomTight = zRef + Math.log2(fit.scale), overview = phone && zoomTight < OVERVIEW_BELOW;
    if (overview) {
      ({ leftUI, rightUI } = this._getUIExclusionRects(OVERVIEW_EDGE - GAP));
      floor = 0;   // unten ebenso eng, gemessen ab der Oberkante des Quellenhinweises
      const credit = /** @type {HTMLElement|null} */ (this.map.getContainer().querySelector('.leaflet-control-attribution'))?.offsetHeight ?? 0;
      // sichtbar gleich viel Rest: mittig zwischen Unterkante Logo/Zahnrad und Oberkante Hinweis
      balance = (Math.max(top, ...[leftUI, rightUI].map(ui => (ui ? ui.bottom - OVERVIEW_EDGE : 0))) + mapSize.y - credit) / 2;
      margins = { top: OVERVIEW_EDGE, right: OVERVIEW_EDGE, bottom: credit + OVERVIEW_EDGE, left: OVERVIEW_EDGE };
      fit = fitWith(margins);   // Kreise öffnen kein Popup; 25 = halber Cluster-Radius: so nah liegende Pins stecken sicher in einem Kreis
      if (loneAtSide(pts, 25 / fit.scale)) fit = fitWith(margins = { ...margins, left: FIT_MARGINS.left, right: FIT_MARGINS.right });
    }
    if (zoomTight > CONTEXT_FROM) fit = fitWith(margins = contextMargins(zoomTight, Math.min(mapSize.x, mapSize.y), FIT_MARGINS));
    if (phone) {   // auch Nachbarn des Ziels nicht halb unter der Statusleiste stehen lassen
      const at = (/** @type {any} */ p) => ({ x: p.x * fit.scale + fit.tx, y: p.y * fit.scale + fit.ty });
      const tips = (appContext.clusterGroup?.getLayers() ?? []).map((/** @type {any} */ m) => at(this.map.project(m.getLatLng(), zRef)))
        .filter((/** @type {any} */ p) => p.x > 0 && p.x < mapSize.x).map((/** @type {any} */ p) => p.y);
      fit.ty += clearTopShift(tips, top + (overview ? OVERVIEW_EDGE - GAP : PIN_UP), mapSize.y - bottom(margins.bottom) - Math.max(...pts.map(p => at(p).y)));
    }

    const zoom = zRef + Math.log2(fit.scale);
    // Container-Punkt (W/2 − tx, H/2 − ty) ist die Projektion des Map-Centers
    const center = this.map.unproject(
      L.point(mapSize.x / 2 - fit.tx, mapSize.y / 2 - fit.ty), zoom
    );
    return { center, zoom };
  }

  /** Hält der Punkt an seiner jetzigen Stelle die Rand-Regeln von fitView ein (Ränder, Statusleiste, Logo, Zahnrad, Suche)? @param {any} latlng */
  keepsMargins(latlng) {
    const p = this.map.latLngToContainerPoint(latlng), size = this.map.getSize(), phone = isPhone(), slack = 1;   // Rundung der Karte
    const top = safeTop() + (phone ? PHONE_AIR : 0) + FIT_MARGINS.top, bottom = Math.max(FIT_MARGINS.bottom, phone ? PHONE_BOTTOM : 0);
    if (p.x < FIT_MARGINS.left - slack || p.x > size.x - FIT_MARGINS.right + slack || p.y < top - slack || p.y > size.y - bottom + slack) return false;
    const { leftUI, rightUI } = this._getUIExclusionRects();
    if (leftUI && p.x < leftUI.right - slack && p.y < leftUI.bottom - slack) return false;
    return !(rightUI && p.x > rightUI.left + slack && p.y < rightUI.bottom - slack);
  }

  /**
   * Flächen über der Karte, unter denen kein Pin liegen darf, in Karten-Koordinaten und um den nötigen Pin-Abstand vergrößert.
   * leftUI: Logo · rightUI: Suche ∪ offene Liste ∪ Zahnrad-Leiste. Was nicht in der oberen Kartenhälfte beginnt, zählt nicht
   * (Handy/Tablet: Suche und Liste liegen unter der Karte).
   * @returns {{leftUI: {right:number,bottom:number}|null, rightUI: {left:number,bottom:number}|null}}
   */
  _getUIExclusionRects(up = PIN_UP) {
    const mapRect = document.getElementById('map')?.getBoundingClientRect();
    if (!mapRect) return { leftUI: null, rightUI: null };
    const rects = (/** @type {(Element | null | undefined)[]} */ ...elements) => elements
      .map(el => el?.getBoundingClientRect())
      .filter(r => r && r.width > 0 && r.height > 0 && r.top < mapRect.top + mapRect.height / 2);
    const bottom = found => Math.max(...found.map(r => r.bottom)) - mapRect.top + GAP + up;

    const left = rects(document.querySelector('.title-bar'));
    const right = rects(
      document.querySelector('.search-container'),
      this.suggestionsDropdown?.classList.contains('is-active') ? this.suggestionsDropdown : null,
      document.querySelector('.settings-switcher'),
    );
    return {
      leftUI: left.length ? { right: Math.max(...left.map(r => r.right)) - mapRect.left + popupPinMargin(), bottom: bottom(left) } : null,
      rightUI: right.length ? { left: Math.min(...right.map(r => r.left)) - mapRect.left - popupPinMargin(), bottom: bottom(right) } : null,
    };
  }

  executeNormalZoom(markersToZoom) {
    this.removeAllZoomFrames();
    const target = this.destination(markersToZoom);
    this.executeZoom(target, this.createZoomPreviewFrame(this.viewportAt(target)));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // THREE-FRAME ZOOM (Für große Distanzen)
  // ═══════════════════════════════════════════════════════════════════════════

  async executeThreeFrameZoom(markersToZoom) {
    const firstBounds = this.map.getBounds();
    const target = this.destination(markersToZoom), secondBounds = this.viewportAt(target);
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

    const firstFrame = this.createZoomPreviewFrame(firstBounds);
    /** @type {any} */ let secondFrame;

    setTimeout(() => {
      if (run !== this._run) return;
      secondFrame = this.createZoomPreviewFrame(secondBounds);
    }, (DURATION_PART_1 * 1000) / 2);

    // Phase 1: Zoom Out
    await new Promise(resolve => {
      this.map.once('zoomend moveend', resolve);
      this.flyExact(this.fitView(combinedBounds), DURATION_PART_1);
    });

    this.removeZoomPreviewFrame(firstFrame);
    await new Promise(resolve => setTimeout(resolve, 500));
    if (run !== this._run) return this.removeZoomPreviewFrame(secondFrame);   // inzwischen neu gesucht: nicht mehr zum alten Ziel fliegen

    // Phase 2: Zoom In
    await new Promise(resolve => {
      this.map.once('zoomend moveend', resolve);
      this.flyExact(target, DURATION_PART_2);
    });

    if (run !== this._run) return this.removeZoomPreviewFrame(secondFrame);
    this._isAutoZooming = false;
    this.suggestionsDropdown?.classList.remove('is-zooming');
    mapContainer?.classList.remove('map-is-zooming');

    setTimeout(() => {
      this.removeZoomPreviewFrame(secondFrame);
    }, 800);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ZOOM EXECUTION
  // ═══════════════════════════════════════════════════════════════════════════

  executeZoom(target, frame) {
    this._isAutoZooming = true;
    const run = ++this._run;
    const zoomPromise = new Promise(resolve => {
      this.map.once('zoomend moveend', resolve);
      this.flyExact(target, 1.0);
    });

    zoomPromise.then(() => {
      this.removeZoomPreviewFrame(frame);
      if (run !== this._run) return;
      this._isAutoZooming = false;
      this.suggestionsDropdown?.classList.remove('is-zooming');
      document.getElementById('map')?.classList.remove('map-is-zooming');   // auch von einem abgelösten Flug
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ZOOM PREVIEW FRAMES
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Grauer Schleier mit hellem Loch: das Loch ist genau das, was die Karte am Ziel zeigt. Vier Flächen um das Loch (plus vier Randstriche),
   * je Flugschritt nur per transform verschoben und gestreckt: nichts wird neu gemalt. Eine Leaflet-Fläche würde im Flug als Bild vom
   * Start skaliert (Loch unscharf oder ganz zugelaufen)
   * @param {import('leaflet').LatLngBounds} hole @returns {{ remove: () => void }}
   */
  createZoomPreviewFrame(hole) {
    const map = this.map;
    const pane = map.getPane(FRAME_PANE) || map.createPane(FRAME_PANE);
    const box = document.createElement('div');
    box.className = 'zoom-frame';
    const parts = Array.from({ length: 8 }, () => box.appendChild(document.createElement('i')));
    pane.append(box);
    const place = () => {
      // Kanten auf Bildschirmpixel: bei 125 % oder 150 % bliebe sonst zwischen zwei Flächen eine Haarlinie
      const q = window.devicePixelRatio, pane0 = map.containerPointToLayerPoint([0, 0]);
      const snap = (/** @type {import('leaflet').Point} */ pt) => L.point(Math.round((pt.x - pane0.x) * q) / q + pane0.x, Math.round((pt.y - pane0.y) * q) / q + pane0.y);
      const from = snap(map.containerPointToLayerPoint([-4, -4])), to = snap(map.containerPointToLayerPoint(map.getSize().add([4, 4])));
      const a = snap(map.latLngToLayerPoint(hole.getNorthWest())), b = snap(map.latLngToLayerPoint(hole.getSouthEast()));
      const within = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.min(Math.max(v, lo), hi);
      const left = within(a.x, from.x, to.x), right = within(b.x, from.x, to.x), top = within(a.y, from.y, to.y), bottom = within(b.y, from.y, to.y);
      const width = to.x - from.x, inner = right - left, high = bottom - top;
      [[from.x, from.y, width, top - from.y], [from.x, bottom, width, to.y - bottom], [from.x, top, left - from.x, high], [right, top, to.x - right, high],
        [left, top - 2, inner, 2], [left, bottom, inner, 2], [left - 2, top, 2, high], [right, top, 2, high]]
        .forEach(([x, y, w, h], i) => { parts[i].style.transform = `translate3d(${x}px, ${y}px, 0) scale(${w / 100}, ${h / 100})`; });
    };
    map.on('move', place);
    place();
    requestAnimationFrame(() => box.classList.add('is-on'));
    const frame = {
      remove: () => {
        if (!this._frames.delete(frame)) return;
        box.classList.remove('is-on');
        setTimeout(() => { map.off('move', place); box.remove(); }, 350);
      },
    };
    this._frames.add(frame);
    return frame;
  }

  removeZoomPreviewFrame(frame) {
    frame?.remove();
  }

  removeAllZoomFrames() {
    for (const frame of [...this._frames]) frame.remove();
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
    this.zoomIndicator.classList.add('is-on');
    this.map.on('zoom zoomend', this._updateZoomIndicator, this);
    document.addEventListener('mousemove', this._moveZoomIndicator);
    const container = this.map.getContainer();
    container.addEventListener('touchstart', this._touchZoomIndicator, { passive: true, capture: true });
    container.addEventListener('touchmove', this._touchZoomIndicator, { passive: true, capture: true });
    appContext.nearbyHeader?.hint?.suspend(true);
    this._announceZoomIndicator();
  }

  deactivateZoomIndicator() {
    if (!this.zoomIndicatorActive) return;
    this.zoomIndicatorActive = false;
    if (this.zoomIndicator) {
      this.zoomIndicator.classList.remove('is-on');
    }
    if (this._updateZoomIndicator) this.map.off('zoom zoomend', this._updateZoomIndicator, this);   // ohne Handler würde Leaflet ALLE Listener dieser Events entfernen
    if (this._moveZoomIndicator) document.removeEventListener('mousemove', this._moveZoomIndicator);
    if (this._touchZoomIndicator) {
      const container = this.map.getContainer();
      container.removeEventListener('touchstart', this._touchZoomIndicator, { capture: true });
      container.removeEventListener('touchmove', this._touchZoomIndicator, { capture: true });
    }
    appContext.nearbyHeader?.hint?.suspend(false);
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
    this.zoomIndicator.style.translate = `${x}px ${y}px`;   // nur verschieben: kein neues Layout je Bewegung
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
      this.fly(() => ({ center: new L.LatLng(START.lat, START.lng), zoom: START.zoom }), 1.5);
    }
  }

}


export { ZoomManager, computePolygonFit, findFitTranslation, clearTopShift, loneAtSide };
export const zoomManager = new ZoomManager();
