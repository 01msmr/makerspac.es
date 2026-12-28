// @ts-check
// config.js - Zentrale Konfiguration für makerspac.es
// Assembliert AppConfig aus den Sub-Modulen:
//   colours.js        → Farben & Dark-Mode-Helpers
//   workshop-types.js → Workshop-Definitionen
//   filter-config.js  → Filter-Kategorien & Style-Icons
//
// Alle bestehenden Imports (import AppConfig from './config.js') bleiben unverändert.

import { isPhone } from './layout-mode.js';
import { calculateDistance, escapeHtml, zfill } from './place.js';
import {
  COLOURS,
  isDarkMode,
  getDefaultIconColor,
  getHoverColor,
  getDynamicSpaceColor,
  statusIconKey,
  applyCssColours,
} from './colours.js';

import {
  WORKSHOP_TYPES,
  getWorkshopIcon,
  getWorkshopsTooltip,
  getSortedWorkshops,
} from '../data/workshop-types.js';

import {
  FILTER_CATEGORIES,
  IGNORED_STYLES,
  IGNORED_STYLES_SET,
  FILTER_ORDER,
  FILTER_ORDER_SET,
  getStyleIcon,
} from '../search/filter-config.js';

// ═══════════════════════════════════════════════════════════════════════════
// ICON-KLASSEN (FontAwesome) — UI-Icons + abgeleitete Workshop-Icons
// ═══════════════════════════════════════════════════════════════════════════

const ICONS = {
  styles: {
    'for all':              'fas fa-people-group',
    'for students':         'fas fa-graduation-cap',
    'for youth':            'fas fa-child',
    'for students & youth': 'fas fa-graduation-cap',
    'commercial':           'fas fa-money-bill-wave',
  },
  status: {
    open:    'fas fa-door-open',
    closed:  'fas fa-lock',
    unknown: 'fas fa-question-circle',
  },
  ui: {
    bookmarkFilled:  'fas fa-bookmark',
    bookmarkOutline: 'far fa-bookmark',
    crosshairs:      'fas fa-crosshairs',
    close:           'fas fa-times',
    settings:        'fas fa-cog',
    search:          'fas fa-search',
    filter:          'fas fa-filter',
    marker:          'fas fa-map-marker-alt',
    grip:            'fas fa-grip-lines',
    caretUp:         'fas fa-caret-up',
    caretDown:       'fas fa-caret-down',
    flag:            'fas fa-flag',
    peopleGroup:     'fas fa-people-group',
    doorOpen:        'fas fa-door-open',
    calendarDay:     'fas fa-calendar-day',
    workshops:       'fas fa-wrench',
  },
  // Workshop-Icons — abgeleitet aus WORKSHOP_TYPES (nicht manuell pflegen)
  workshops: Object.fromEntries(Object.entries(WORKSHOP_TYPES).map(([id, def]) => [id, def.icon])),
};

// ═══════════════════════════════════════════════════════════════════════════
// LÄNDER-CODES (für Flag-Icons)
// ═══════════════════════════════════════════════════════════════════════════

const COUNTRY_CODES = {
  'Germany':     'de',
  'Austria':     'at',
  'Switzerland': 'ch',
  'France':      'fr',
  'Netherlands': 'nl',
  'Belgium':     'be',
  'Italy':       'it',
  'Spain':       'es',
  'Ukraine':     'ua',
  'Denmark':     'dk',
  'Poland':      'pl',
  'Czechia':     'cz',
  'Luxembourg':  'lu',
};

// ═══════════════════════════════════════════════════════════════════════════
// UI-EINSTELLUNGEN
// ═══════════════════════════════════════════════════════════════════════════

const SETTINGS = {
  radiusOptions:          [5, 10, 15, 25, 40, 65],   // Umkreis-Stufen (km) für alle Geräte, ab 10 je rund 1,6-mal weiter
  radiusMinSpaces:        5,                          // Start: die kleinste Stufe mit so vielen Spaces
  defaultRadius:          25,
  maxListItems:           20, // used only by nearby-popover.js (Nearby-Popover cap); dropdown renders all filtered locations without cap
  itemHeight:             70,
  debounceMs:             150,
  zoomDebounceMs:         800,
  fitContextShare:       0.12,   // nah heran (ab Stufe 14) bleibt rundum so viel der kürzeren Kartenseite frei, mind. 80 px (zoom-manager.js)
  peekHideMs:            170,    // so lange bleibt das Namensschild nach dem Verlassen stehen
  peekSwapMs:             80,    // Lücke zwischen zwei Namensschildern beim Wechsel von Pin zu Pin
  popupMorphMs:          150,    // flaches Popup ↔ ganzes Popup
  popupScaleMs:          120,    // Popup wächst aus der Pfeilspitze bzw. schrumpft hinein
  namesShowMs:           225,    // Maus so lange auf einem Kreis → Namensliste (beim Darüberstreichen öffnet sich nichts)
  namesHideMs:           340,    // 1,5× so lang bleibt sie, nachdem die Maus auf ihr war: kurz daneben geraten schließt nicht
  namesDropMs:           150,    // Kreis verlassen, ohne die Liste zu betreten: sie stört nur, also früher weg
  namesFullMs:           600,    // Maus so lange auf einem gekürzten Namen → er erscheint ganz
  listEnterMs:           120,    // Maus von außen auf einen Listeneintrag: Pin erst nach kurzem Verweilen (Darüberwischen löst nichts aus)
  popupDelayMs:           0,      // Popup öffnet sofort (Maus auf einem Listeneintrag; am Pin erst per Klick)
  popupGraceFromListMs: 1500,    // Karenz nach Verlassen eines LISTENEINTRAGS (Weg Dropdown → Pin/Popup ist länger als Pin → Popup); Betreten des Popups macht es sticky
  pinOpacity:            0.8,    // leichte Transparenz der Pins (alle Geräte; war 0,66); im SVG, nicht am Marker-Element (sonst träfe sie auch den Schein, pin-halo.js)
  haloMinZoom:           14,     // Pin-Halo erst ab diesem Zoom (dichte Stadtkarte; nur einzelne Pins, Cluster haben keinen Halo), 0,8 s Einblenden (CSS)
  hintShrinkMs:           1350,
  hintFadeMs:             1200,
  inactivityMs:           3500,
  defaultZoomLevel:       15,
  connectionWeightSearch: 6,
  connectionWeightNearby: 5,
  stickyOffset:           85,
  filterSectionHeight:    119,
  minVisibleItems:        3,
  maxVisibleItems:        8,
};

// ═══════════════════════════════════════════════════════════════════════════
// HELPER-FUNKTIONEN
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Holt Status-Icon-Klasse basierend auf isOpen
 * @param {boolean|null} isOpen - Space Status
 * @returns {string} FontAwesome-Klasse
 */
function getStatusIcon(isOpen) {
  if (isOpen === true)  return ICONS.status.open;
  if (isOpen === false) return ICONS.status.closed;
  return ICONS.status.unknown;
}

/**
 * Holt Country-Code für Flag-Icons
 * @param {string} country - Ländername
 * @returns {string} 2-stelliger Country Code (lowercase)
 */
function getCountryCode(country) {
  return COUNTRY_CODES[country] || 'un';
}

// ═══════════════════════════════════════════════════════════════════════════
// LEAFLET MARKER ICON
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Erstellt ein Leaflet DivIcon (SVG-Pin) in der gewünschten Farbe und Größe.
 * Benötigt Leaflet (L) zur Laufzeit.
 * @param {string} color - Fill-Farbe (CSS-Farbwert)
 * @param {number} [scale=1.0] - Skalierungsfaktor
 * @param {number} [pinOpacity=1] - Deckkraft des Pins; App-Pins: AppConfig.settings.pinOpacity
 * @returns {L.DivIcon}
 */
// ─── Geometrie des Popup-Pfeils: im Stamm festgelegt, aus dem Aufbau hergeleitet (nicht gemessen) ───────────────────────
// Prinzip: Die Pfeilspitze liegt von Haus aus EXAKT auf dem Anker des Popups (Leaflets eigenes `offset`, hier hergeleitet).
// Der Anker (popupAnchor) ist dann nur noch Pin-Geometrie: Pin-Oberkante (Popup über dem Pin) bzw. Pin-Spitze (gespiegelt).
// Quellen: Leaflet 1.9.4 (Popup._updatePosition: container.style.bottom = −offset.y; translate auf Marker + popupAnchor),
//          leaflet.css (Popup-/Pfeil-Maße), popup.css (.popup-flipped). Alle Maße in px.
export const POPUP_GEOMETRY = Object.freeze({
  MARGIN_BOTTOM: 20,               // .leaflet-popup { margin-bottom: 20px }
  TIP_CONTAINER_H: 20,             // .leaflet-popup-tip-container { height: 20px }
  TIP_CONTAINER_MARGIN_TOP: -1,    // … { margin-top: -1px } (position: absolute, hängt direkt unter dem Inhalt)
  TIP_MARGIN_TOP: -10,             // .leaflet-popup-tip { margin: -10px auto 0 }
  TIP_BOX: 19,                     // … { width/height: 17px; padding: 1px } → 19 × 19, um 45° gedreht
  FLIPPED_WRAPPER_MARGIN_TOP: 20,  // .popup-flipped .leaflet-popup-content-wrapper { margin-top: 20px } (Platz für den Pfeil oben)
});
const G = POPUP_GEOMETRY;
// Spitze des gedrehten Quadrats unter der Oberkante des Pfeil-Containers: Quadrat-Oberkante + halbe Kante (= Mitte) + halbe Diagonale
const TIP_VERTEX_BELOW_TOP = G.TIP_MARGIN_TOP + G.TIP_BOX / 2 + (G.TIP_BOX / 2) * Math.SQRT2;   // 12,935
/** Pin im 25 × 41-Raster (createLeafletIcon): Pfad y = 1 … 39 (Spitze bei 39), Außenkontur 1,5 (3-px-Weiß-Unterlage). */
export const PIN_GEOMETRY = Object.freeze({ VIEW_H: 41, TOP_Y: 1, TIP_Y: 39, OUTLINE: 1.5, TIP_X: 12.5 });
/** Pinbreite auf dem Bildschirm: näher berühren sich zwei Pins (Bündeln, geknäulter Umkreis) */
export const PIN_WIDTH = 2 * PIN_GEOMETRY.TIP_X;
/** Zwei Pin-Größen: normal und groß — Maus auf dem Pin oder dem Listeneintrag, Popup offen (CSS `.pin-big .pin-body`, um die Pin-Spitze); der Popup-Anker folgt daraus */
export const PIN_BIG_SCALE = 1.4;
const P = PIN_GEOMETRY;
/** Sichtbare Oberkante des GROSSEN Pins, in Raster-Einheiten ab SVG-Oberkante (Skalierung um die Spitze: Spitze bleibt, Kopf wächst nach oben) */
const bigTopEdge = P.TIP_Y - (P.TIP_Y - P.TOP_Y) * PIN_BIG_SCALE - P.OUTLINE * PIN_BIG_SCALE;      // −16,3
/** Sichtbare Spitze des GROSSEN Pins (Kontur mitskaliert), ab SVG-Oberkante */
const bigTipEdge = P.TIP_Y + P.OUTLINE * PIN_BIG_SCALE;                                              // 41,1

/**
 * Leaflet-`offset` des Popups (an JEDEM bindPopup mit diesen Pins mitgeben): Die Spitze des Pfeils (Popup über dem Pin) liegt bei
 * Anker + offset.y − MARGIN_BOTTOM + TIP_CONTAINER_MARGIN_TOP + TIP_VERTEX_BELOW_TOP; = 0 gesetzt, fällt sie auf den Anker.
 * Auf ganze Pixel gerundet (halbe Pixel würden die Popup-Schrift verwischen): Rest 0,065 px.
 */
export const POPUP_OFFSET = /** @type {[number, number]} */ (/** @type {unknown} */ (Object.freeze([0, Math.round(G.MARGIN_BOTTOM - G.TIP_CONTAINER_MARGIN_TOP - TIP_VERTEX_BELOW_TOP)])));   // [0, 8]

/**
 * Popup immer gerade breit machen (einmal je Seite aufrufen, vor dem ersten Popup): Leaflet setzt die linke Kante auf −round(Breite / 2);
 * bei ungerader Breite läge die Popup-Mitte (und mit ihr die Spitze) einen halben Pixel links vom Pin.
 */
export function useEvenPopupWidth() {
  const layout = /** @type {any} */ (L.Popup.prototype)._updateLayout;
  L.Popup.include({
    _updateLayout() {
      this._container.style.width = '';   // erst frei messen
      layout.call(this);
      this._containerWidth += this._containerWidth % 2;
      this._container.style.width = `${this._containerWidth}px`;
    },
  });
}

/**
 * popupAnchor.y: der Anker liegt an der sichtbaren Oberkante des GROSSEN Pins (bei offenem Popup ist der Pin immer groß, auch
 * während der Animation) → die Pfeilspitze (Popup über dem Pin) berührt den vergrößerten Pin, ohne hineinzuragen.
 * @param {number} scale Icon-Skalierung (Standard 1, Embed-Ziel 1,2)
 */
export function popupAnchorY(scale = 1) {
  return Math.round(-(P.VIEW_H - bigTopEdge) * scale);                  // −57 bei scale 1
}

/**
 * Abstand Popup-Oberkante ↔ Marker-Punkt beim gespiegelten Popup (UNTER dem Pin), bei dem die Pfeilspitze genau die Spitze des
 * großen Pins berührt. Container oben (top: 0, 180° gedreht): Spitze liegt TIP_CONTAINER_MARGIN_TOP + (TIP_CONTAINER_H − 12,935) unter
 * der Popup-Oberkante; der zusätzliche margin-top des Inhalts schiebt die Oberkante um FLIPPED_WRAPPER_MARGIN_TOP nach oben.
 * Der große Pin ragt (um die Spitze skaliert) 0,1 × scale unter den Marker-Punkt. Unabhängig vom Popup-`offset`.
 * @param {number} scale Icon-Skalierung
 */
export function popupFlipGap(scale = 1) {
  const tipBelowPopupTop = G.TIP_CONTAINER_MARGIN_TOP + (G.TIP_CONTAINER_H - TIP_VERTEX_BELOW_TOP);   // 6,065
  return G.FLIPPED_WRAPPER_MARGIN_TOP - tipBelowPopupTop + (bigTipEdge - P.VIEW_H) * scale;              // 14,035 bei scale 1
}

/** Popup am Kartenrand: Abstand zum Rand und halbe Basis des Pfeils (px) — der Pfeil muss mit seiner ganzen Basis auf der geraden Popup-Kante bleiben */
export const POPUP_EDGE_GAP = 10;
/** Seitlich darf das Popup am Handy fast an den Rand (die Pins nicht) */
export const popupSideGap = () => (isPhone() ? 2 : POPUP_EDGE_GAP);
export const POPUP_TIP_HALF = 13;
/**
 * So weit muss ein Pin vom linken/rechten Kartenrand weg sein, damit sein Popup OHNE Verschieben der Karte passt (marker-manager.js `adjustPopupPosition`;
 * unabhängig von der Popup-Breite). 20 = Popup-Rundung `--radius-panel`, +1 gegen Rundungsfehler. Der Auto-Zoom hält diesen Abstand ein.
 */
export const popupPinMargin = () => popupSideGap() + 20 + POPUP_TIP_HALF + 1;

export function createLeafletIcon(color, scale = 1.0, pinOpacity = 1) {
  const w = 2 * Math.round((25 * scale - 1) / 2) + 1;   // ungerade (25, 31 …): Pin-Mitte auf einer Pixelmitte, s. iconAnchor
  const h = Math.round(41 * scale);
  const PIN = 'M12.5,1 C6.16,1 1,6.16 1,12.5 C1,20.88 12.5,39 12.5,39 C12.5,39 24,20.88 24,12.5 C24,6.16 18.84,1 12.5,1 Z';
  // Pin: 1 px weißer Rand (direkt im Symbol, außerhalb des schwarzen 1-px-Rands) → löst den Pin von dunklen/bunten Kartenflächen
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 25 41" width="${w}" height="${h}" style="overflow:visible;display:block">` +
    // Gruppe `pin-body`: Weiß-Unterlage, Füllung, Rand und Punkt blenden gemeinsam durch und werden bei Hover/offenem Popup um die Spitze
    // vergrößert (CSS .pin-big, main-layout.css). Der Schein um den Pin ist ein eigenes Element (map/pin-halo.js)
    `<g class="pin-body"${pinOpacity < 1 ? ` opacity="${pinOpacity}"` : ''}>` +
    `<path fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round" d="${PIN}"/>` +
    `<path class="pin-fill" fill="${color}" stroke="#000" stroke-width="1" d="${PIN}"/>` +
    `<circle fill="#fff" cx="12.5" cy="12.5" r="3"/>` +
    `</g></svg>`;
  return L.divIcon({
    html: svg,
    className: 'ms-marker-icon',
    iconSize: [w, h],
    iconAnchor: [(w - 1) / 2, h],   // ganze Pixel: mit w / 2 rundet der Browser Pin und Popup-Spitze verschieden (1 px Versatz). Popup-Spitze: ebenfalls + 0,5 (popup.css)
    // Popup-Anker = Oberkante des GROSSEN Pins, waagerecht Pin-Mitte (mit POPUP_OFFSET fällt die Pfeilspitze darauf; s. POPUP_GEOMETRY)
    popupAnchor: [0, popupAnchorY(scale)],
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// CSS-VARIABLEN SOFORT SETZEN
// ═══════════════════════════════════════════════════════════════════════════

applyCssColours();
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyCssColours);

// ═══════════════════════════════════════════════════════════════════════════
// GLOBALER EXPORT (backward-compatible)
// ═══════════════════════════════════════════════════════════════════════════

const AppConfig = {
  // Konstanten
  colours:          COLOURS,
  icons:            ICONS,
  workshopTypes:    WORKSHOP_TYPES,
  countryCodes:     COUNTRY_CODES,
  settings:         SETTINGS,
  filterCategories: FILTER_CATEGORIES,
  ignoredStyles:    IGNORED_STYLES,
  ignoredStylesSet: IGNORED_STYLES_SET,
  filterOrder:      FILTER_ORDER,
  filterOrderSet:   FILTER_ORDER_SET,

  // Helper-Funktionen
  getStyleIcon,
  getWorkshopIcon,
  getWorkshopsTooltip,
  getSortedWorkshops,
  getStatusIcon,
  getCountryCode,
  zfill,
  isDarkMode,
  getDefaultIconColor,
  getHoverColor,
  getDynamicSpaceColor,
  statusIconKey,
  calculateDistance,
  escapeHtml,

  // Leaflet Icon Factory
  createLeafletIcon,
};

export default AppConfig;
