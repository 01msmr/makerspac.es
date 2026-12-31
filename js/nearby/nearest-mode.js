// @ts-check
// nearest-mode.js — „In der Nähe“ mit Maus: die Trefferliste steht nach Entfernung, ein Kreis zeigt die Reichweite (lazy aus main.js). Ohne Maus: Fenster
// bzw. Panel (nearby-header.js). Kein eigenes Listen-Fenster. Der Kreis filtert nichts: Liste und Pins zeigen weiter alle Treffer. Seine Größe ist ein Wert,
// einmal beim Start gewählt; danach ändern ihn nur die Abschnittstitel und das Menü. Die Abschnitte verhalten sich wie die der Länder (Überschrift
// haftet oben, „[n von m]“, Sprungpfeile); „25 km“ zählt alles bis 25 km. × der Pille und Esc beenden.
// Die Fadenkreuz-Pille in der Filterzeile öffnet: eigener Standort, Größen. Start auch per Rechtsklick oder Ort aus der Suche
// (place-picker.js). Gezoomt wird beim Start (65 km), beim Beenden (zurück) und bei
// einer Größenwahl nur, wenn der Kreis nicht gut zu sehen ist.
// Nutzt nur Vorhandenes: Methoden des Such-Kopfs und der Filterleiste werden hier ergänzt.
// Teile: nearest-map.js (Kreis und Ausschnitt), nearest-list.js (Zählen, Liste), nearest-bar.js (Filterzeile); hier Zustand, Ablauf, Auslöser.

import { appContext } from '../shared/app-context.js';
import { BEYOND, fitView, isVisible, keptRadius } from './nearby-radius.js';
import { radiusView } from './nearest-map.js';
import { radiusCounts, radiusList } from './nearest-list.js';
import { extendFilterBar } from './nearest-bar.js';
const NEARBY_PANE_Z = 450;   // Leaflet-Ebene des Umkreises

/** km = Größe des Kreises @typedef {{ lat: number, lng: number, km: number, own: boolean, place: string }} Circle */
/**
 * Was die Teile gemeinsam haben; `at` = laufender Umkreis (null = keiner)
 * @typedef {{ at: Circle | null, header: any, map: any, circle: any, listingCore: any, filter: any, filters: any, bar: any, list: any,
 *   asButton: (el: HTMLElement, o?: any) => void, t: (key: string) => string, extend: typeof extend,
 *   kmFrom: (lat: number, lng: number, space: any) => number, candidates: () => any[], totalWithin: (km: number) => number,
 *   autoLimit: (lat: number, lng: number) => number, rings: () => number[] }} NearestContext
 */

/** Methode ersetzen; `own` bekommt die alte als erstes Argument @param {any} target @param {string} name @param {(old: (...args: any[]) => any, ...args: any[]) => any} own */
const extend = (target, name, own) => {
  const old = target[name].bind(target);
  target[name] = (/** @type {any[]} */ ...args) => own(old, ...args);
};

/** @param {any} header NearbyHeader nach init() */
export function enable(header) {
  if (!header.map) return;   // ohne Karte: eingebettet

  const { map, circle, hint, listingCore } = header;
  const { ensureCss, asButton } = header.listParts;   // aus main.js: eigene Importe zerlegten das Startpaket
  const styles = ensureCss('css/nearest-mode.css');
  const search = /** @type {any} */ (appContext.searchHeader), filter = /** @type {any} */ (appContext.searchFilter);
  const { filters, categoryBar: bar, list } = search;
  const t = (/** @type {string} */ k) => appContext.i18n?.t(`nearbySpaces.${k}`) || k;
  const root = document.documentElement;
  (map.getPane('nearby') || map.createPane('nearby')).style.zIndex = String(NEARBY_PANE_Z);   // unter den Pins: sie bleiben bedienbar

  let isRightClick = false;
  /** Land vor dem Umkreis: dorthin geht es beim Beenden zurück @type {string | null} */
  let back = null;

  const ctx = /** @type {NearestContext} */ ({ at: null, header, map, circle, listingCore, filter, filters, bar, list, asButton, t, extend });
  Object.assign(ctx, radiusCounts(filter, ctx));
  const { kmFrom, candidates, autoLimit } = ctx;
  const view = radiusView(ctx);
  const listing = radiusList(ctx, { choose: km => choose(km), previewOn: view.previewOn });

  /** Ort des Mittelpunkts für die Pille: was eingegeben wurde, sonst die PLZ (ohne PLZ der Ort, ohne Netz die Koordinaten) */
  const showPlace = async () => {
    const mine = ctx.at;
    if (!mine || mine.place) return;
    const center = header.center = { lat: mine.lat, lon: mine.lng };
    await header.lookUpAddress(center);
    if (ctx.at !== mine || header.center !== center) return;
    const text = header.place();
    mine.place = /^\d{4,5}/.exec(text)?.[0] ?? text;
    bar.render();
  };

  /** Neuer Ort (Rechtsklick, Fadenkreuz, Suche) @param {number} lat @param {number} lng @param {{ own?: boolean, place?: string, pointed?: boolean }} [o] */
  const start = async (lat, lng, { own = false, place = '' } = {}) => {
    await styles;
    const kept = ctx.at?.km;   // die Größe gilt auch am neuen Ort (liegt darin nichts: die nächste mit Spaces)
    search.zoomManager?.cancelAutoZoom();
    search._skipAutoZoom = true;
    filter.circle = null;   // ein angeklickter Pin-Kreis gilt nicht für den neuen Ort
    if (!ctx.at) {   // der Umkreis ersetzt die Orts-Suche (Text, Orts-Pillen, Land); Kategorien wie Werkstätten bleiben
      back = appContext.routingManager?._activeCountryFilter ?? null;
      search.searchBar.value = '';
      appContext.routingManager?.resetRouteState();
    }
    ctx.at = null;   // die alte Liste nicht noch einmal teilen
    search.refresh();
    search._skipAutoZoom = false;
    ctx.at = { lat, lng, own, place, km: kept ? keptRadius(candidates().map(space => ({ distance: kmFrom(lat, lng, space) })), kept) : autoLimit(lat, lng) };
    map.closePopup();
    map.fire('closepopups');
    listingCore.clearConnection();
    hint.hide();
    root.classList.add('nearest-on');
    view.drawCircle(!!kept);
    search._filterWithoutZoom();   // Liste neu, nach Entfernung, von oben
    bar.render();
    showPlace();
    listingCore.popupPans = false;   // die Karte bewegt nur reframe() und das Durchschalten
    view.reframe();
    view.paintSoon();
  };

  /** `stay` = nur aufräumen: der Aufrufer bestimmt Liste und Ausschnitt selbst @param {unknown} [stay] */
  const end = (stay) => {
    if (!ctx.at) return;
    ctx.at = null;
    view.remove();
    listingCore.popupPans = true;
    root.classList.remove('nearest-on');
    hint.reset();
    search.refresh();   // Liste wieder nach Ländern
    if (stay !== true) {   // und die Karte zurück: auf das Land von vorher, sonst auf alles
      if (back && !appContext.routingManager?._activeCountryFilter) appContext.routingManager?.applyCountryFilter(back);
      search.zoomManager?.resetUserMoved();
      search.reZoom();
    }
    bar.render();
  };

  /** Größe wählen: nur Kreis, Titel und Pille ändern sich; die Liste bleibt, wo sie ist */
  const choose = (/** @type {number} */ km) => {
    view.hidePreview();
    if (!ctx.at) return;
    if (km === ctx.at.km) return header.reactivate();
    const from = ctx.at.km;
    appContext.mapUtils?.recordStep(map, () => applyRadius(km), () => applyRadius(from));   // „‹“ führt zur vorigen Größe
  };

  const applyRadius = (/** @type {number} */ km) => {
    if (!ctx.at) return;
    ctx.at.km = km;
    view.drawCircle(true);
    listing.select(km);
    bar.render();
    view.reframe();
    view.paintSoon();
  };

  // ── Vorhandenes ergänzen ────────────────────────────────────────────────

  extendFilterBar(ctx, { choose, end, previewOn: view.previewOn, hidePreview: view.hidePreview });

  // Esc: erst ein offenes Aufklappmenü, dann (leeres Suchfeld, kein Popup, kein Pin-Kreis) der Umkreis
  document.addEventListener('keydown', (e) => {
    if (!ctx.at || e.key !== 'Escape' || document.querySelector('.filter-popover')) return;
    if (search.searchBar.value || filter.circle || document.querySelector('.leaflet-popup')) return;
    e.preventDefault();
    end();
  }, true);

  // Liste: jeder Aufbau wird geteilt. Die Karte bleibt beim Tippen, beim Filtern und bei neuen Türstatus stehen
  extend(list, 'render', (old, locations, idMatch) => { old(locations, idMatch); listing.split(); });
  extend(search, 'handleFilterResults', (old, ...args) => {
    const before = search._skipAutoZoom;
    if (ctx.at) search._skipAutoZoom = true;
    old(...args);
    search._skipAutoZoom = before;
  });
  extend(search, 'clearAllFilters', (old, silent) => { back = null; old(silent); end(silent === true); });   // „× alle“: auf alles

  // Auslöser: Rechtsklick wie bisher. Bei offenem Kreis verschiebt ein Klick daneben ihn nicht
  map.getContainer().addEventListener('contextmenu', () => { isRightClick = true; setTimeout(() => { isRightClick = false; }); }, true);
  extend(header, 'showAtCursor', (old, lat, lng) => { if (!ctx.at || isRightClick) start(lat, lng); });
  extend(header, 'hide', (old, options) => { if (!ctx.at) old(options); });
  extend(header, 'startAt', (old, lat, lng, plz, town, label) => start(lat, lng, { place: label }));
  extend(header, 'startOwn', (old, lat, lng) => start(lat, lng, { own: true }));
  extend(header, 'isActive', () => !!ctx.at);
  extend(header, 'placeKey', () => (ctx.at ? `${ctx.at.lat},${ctx.at.lng}` : ''));

  // Hinweis am Mauszeiger: Vorschaukreis in wahrer Größe, so wie er nach dem Klick steht
  extend(header, 'reactivate', () => { search.list?.scrollToTop(); view.reframe(); });
  header.foundAt = (/** @type {MouseEvent} */ event) => {
    const here = map.mouseEventToLatLng(event), distances = candidates().map(s => kmFrom(here.lat, here.lng, s));
    const radius = autoLimit(here.lat, here.lng);
    const px = map.latLngToContainerPoint(here.toBounds(radius * 2000).getNorthEast()).x - map.latLngToContainerPoint(here).x;
    const r = Math.min(Math.max(px, 12), 2000);
    hint.ring.style.width = hint.ring.style.height = `${2 * r}px`;   // je Mausbewegung; mittig hält ihn nearby.css
    return { count: distances.filter(d => d <= radius).length, radius };
  };
  hint.foundAt = header.foundAt;
  extend(hint, 'isSuppressed', (old) => !!ctx.at || old());

  // Kreis mit der Maus verschieben: gleiche Größe, kein Zoom; die Liste sortiert erst beim Loslassen
  circle.onGrab = () => { map.closePopup(); map.fire('closepopups'); listingCore.clearConnection(); };
  extend(circle, 'onMoved', (old, to) => {
    if (!ctx.at) return old(to);
    ctx.at = { ...ctx.at, lat: to.lat, lng: to.lng, own: false, place: '' };
    view.moveDot(to);
    search._filterWithoutZoom();
    view.reframe();
    view.paintSoon();
    showPlace();
  });
  circle.onDrag = view.moveDot;
  // Durchschalten mit ↑/↓: Ist der Pin nicht im Bild, herauszoomen (mit Vorrat), der Ursprung bleibt Mitte. Die Maus bewegt die Karte nie
  // Zurück beim ersten Eintrag (auch über den Umbruch): wieder der Ausschnitt des Umkreises
  let wandered = false;
  extend(listingCore, 'applyHoverEffects', (old, item, location, weight) => {
    old(item, location, weight);
    if (!ctx.at || listingCore.lastInputMethod !== 'keyboard') return;
    if (wandered && listingCore.keyboardIndex === 0) { wandered = false; return view.reframe(); }
    if (isVisible(map, [location.loc.lat, location.loc.long], view.inset())) return;
    wandered = true;
    view.fly(fitView(map, L.latLng(ctx.at.lat, ctx.at.lng).toBounds(kmFrom(ctx.at.lat, ctx.at.lng, location) * BEYOND * 2000), view.inset(), 1));
  });

  styles.then(() => bar.render());
}
