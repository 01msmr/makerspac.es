// @ts-check
// nearest-mode.js — „In der Nähe“ mit Maus: die Trefferliste steht nach Entfernung, ein Kreis zeigt die Reichweite (lazy aus main.js). Ohne Maus: Fenster
// bzw. Panel (nearby-header.js). Kein eigenes Listen-Fenster. Der Kreis filtert nichts: Liste und Pins zeigen weiter alle Treffer. Seine Größe ist ein Wert,
// einmal beim Start gewählt; danach ändern ihn nur die Abschnittstitel und das Menü. Die Abschnitte verhalten sich wie die der Länder (Überschrift
// haftet oben, „[n von m]“, Sprungpfeile); „25 km“ zählt alles bis 25 km. × der Pille und Esc beenden.
// Die Fadenkreuz-Pille in der Filterzeile öffnet: eigener Standort, PLZ/Ort, Größen. Start auch per Rechtsklick oder Vorschlag
// „Umkreis um PLZ“; die PLZ steht als gestrichelte Pille im Suchfeld. Gezoomt wird beim Start (65 km), beim Beenden (zurück) und bei
// einer Größenwahl nur, wenn der Kreis nicht gut zu sehen ist.
// Nutzt nur Vorhandenes: Methoden des Such-Kopfs, der Filterleiste und der Vorschläge werden hier ergänzt.

import AppConfig from '../shared/config.js';
import { appContext } from '../shared/app-context.js';
import { showToast } from '../shared/toast.js';
import { coordsOf } from '../overlay/address-lookup.js';
import { nearbyRenderer } from './nearby-circle.js';

const FRAME_KM = 65;                   // größte Größe; dahinter „> 65 km“
const WANTED = 5;                      // Größe beim Start: die kleinste mit so vielen Spaces
const STEPS = [5, ...AppConfig.settings.radiusOptions.filter(km => km <= FRAME_KM)];   // bis zur größten
const PLACE_PILL = 'tool-place';
// Anteil des Kreises an der Kartenhöhe. Zwischen MIN und MAX bleibt die Karte stehen; 65 km darf sie füllen, alle kleineren behalten Luft
const MIN_SHARE = 0.2, MAX_SHARE = 0.75;
// Wird gezoomt, dann mit Vorrat in Richtung des Weges, damit die nächste Größe meist ohne Zoom passt
const SHOW = 0.5, AFTER_GROWING = 0.35, LARGEST = 0.7;
const MARGIN = 0.08;                   // so viel der Kartenhöhe bleibt rundum frei (außer bei 65 km)
const LOCATION_MAX_AGE_MS = 360 * 60 * 1000;   // so lange gilt ein einmal ermittelter Standort

/** Abschnitt einer Entfernung: kleinste Stufe, in der sie liegt; dahinter „weiter als …“ @param {number} km */
export const ringOf = (km) => STEPS.find(step => km <= step) ?? Infinity;
/** Zoomen erst ab zwei Stufen Abstand zur Größe, bei der zuletzt gezoomt wurde: 15 → 25 km nie, 15 → 40 oder 25 → 65 km schon @param {number} from @param {number} to */
export const mayZoom = (from, to) => Math.abs(STEPS.indexOf(ringOf(to)) - STEPS.indexOf(ringOf(from))) >= 2;

/** @param {any} header NearbyHeader nach init() */
export function enable(header) {
  /** Größe, auf die der Ausschnitt zuletzt gestellt wurde */ let framedKm = 0;
  if (!header.map) return;   // ohne Karte: eingebettet

  const { map, circle, hint, listingCore } = header;
  const { ensureCss, asButton } = header.listParts;   // aus main.js: eigene Importe zerlegten das Startpaket
  const styles = ensureCss('css/nearest-mode.css');
  const search = /** @type {any} */ (appContext.searchHeader), filter = /** @type {any} */ (appContext.searchFilter);
  const { filters, categoryBar: bar, list, autocompleteManager: suggest, pillsManager: pills } = search;
  const t = (/** @type {string} */ k) => appContext.i18n?.t(`nearbySpaces.${k}`) || k;
  const root = document.documentElement;
  (map.getPane('nearby') || map.createPane('nearby')).style.zIndex = '450';   // unter den Pins: sie bleiben bedienbar

  /** km = Größe des Kreises @type {{ lat: number, lng: number, km: number, own: boolean, place: string } | null} */
  let at = null;
  let isRightClick = false;
  /** Mittelpunkt und Vorschau beim Überfahren einer Größe @type {any} */
  let dot = null, preview = null;
  /** Land vor dem Umkreis: dorthin geht es beim Beenden zurück @type {string | null} */
  let back = null;

  const kmFrom = (/** @type {number} */ lat, /** @type {number} */ lng, /** @type {any} */ space) => AppConfig.calculateDistance(lat, lng, space.loc.lat, space.loc.long);
  /** Was die Filter als Pins übrig lassen @returns {any[]} */
  const candidates = () => filter.lastOnMap ?? appContext.locations ?? [];
  /** Alle aktiven Spaces bis `km`, ohne Rücksicht auf Filter (das „von m“, wie bei den Ländern) */
  const totalWithin = (/** @type {number} */ km) => at ? filter.json.filter((/** @type {any} */ s) => kmFrom(at.lat, at.lng, s) <= km).length : 0;
  /** Kleinste Größe mit genug Spaces, sonst die größte (auch ohne Treffer) */
  const autoLimit = (/** @type {number} */ lat, /** @type {number} */ lng) => {
    const near = candidates().map(s => kmFrom(lat, lng, s)), within = (/** @type {number} */ km) => near.filter(d => d <= km).length;
    return STEPS.find(step => within(step) >= WANTED) ?? FRAME_KM;
  };
  /** Grenzen, hinter denen etwas Neues liegt */
  const rings = () => STEPS.filter((step, i) => totalWithin(step) > (i ? totalWithin(STEPS[i - 1]) : 0));

  // ── Kreis, Liste, Ort ───────────────────────────────────────────────────

  const drawCircle = (/** @type {boolean} */ animate = false) => {
    if (!at) return;
    circle.draw(at.lat, at.lng, at.km, { draggable: true, animate });
    circle.layer.setStyle({ weight: 2, dashArray: '6 6' });
    moveDot(at);
  };
  /** Punkt in der Mitte, in Randfarbe; in der Ebene des Umkreises, also unter Pins und Popups @param {{ lat: number, lng: number }} to */
  const moveDot = (to) => {
    dot ??= L.circleMarker([to.lat, to.lng], { radius: 4, stroke: false, fillOpacity: 1, fillColor: AppConfig.getHoverColor(), interactive: false, pane: 'nearby', renderer: nearbyRenderer(map), className: 'nearest-dot' }).addTo(map);
    dot.setLatLng([to.lat, to.lng]);
  };
  const showPreview = (/** @type {number} */ km) => {
    hidePreview();
    if (at && km !== at.km) preview = L.circle([at.lat, at.lng], { radius: km * 1000, fill: false, weight: 1, dashArray: '3 5', color: AppConfig.getHoverColor(), interactive: false, pane: 'nearby', renderer: nearbyRenderer(map) }).addTo(map);   // in der Ebene „overlay“ stand die Seite beim Zeichnen über 0,5 s
  };
  const hidePreview = () => { preview?.remove(); preview = null; };
  /** Überfahren oder Fokus zeigt, wie weit die Größe reicht @param {Element} el @param {number} km */
  const previewOn = (el, km) => {
    for (const on of ['mouseenter', 'focus']) el.addEventListener(on, () => showPreview(km));
    for (const off of ['mouseleave', 'blur']) el.addEventListener(off, hidePreview);
  };

  /** Abschnittstitel wie bei den Ländern; ein Klick stellt den Kreis auf diese Größe. Hinter der größten steht nur „> 65 km“
      @param {number} ring @param {number} count @param {number} total */
  const section = (ring, count, total) => {
    const head = document.createElement('div');
    const far = ring === Infinity, active = at?.km === ring;
    head.className = `country-group-header radius-header${active ? ' is-current' : ''}`;
    head.dataset.ring = String(ring);
    const { caretUp, caretDown, crosshairs } = AppConfig.icons.ui;
    head.innerHTML = `<div class="country-title-content"><div class="country-filter-button${active ? ' country-filter-active' : ''}">${far ? '' : `<i class="${crosshairs} filter-icon-in-header"></i>`}<span class="country-filter-name radius-title"></span></div>
      <span class="country-count">[${count} ${appContext.i18n?.t('searchResults.of') || 'of'} ${total}]</span></div>
      <div class="country-nav-carets"><i class="${caretUp} country-nav-caret" data-step="-1"></i><i class="${caretDown} country-nav-caret" data-step="1"></i></div>`;
    /** @type {HTMLElement} */ (head.querySelector('.radius-title')).textContent = far ? `> ${FRAME_KM} km` : t('lcUpTo').replace('{km}', String(ring));
    if (!far) {
      const button = /** @type {HTMLElement} */ (head.querySelector('.country-filter-button'));
      asButton(button, { pressed: active });
      button.addEventListener('click', (e) => { e.stopPropagation(); choose(ring); });
      previewOn(button, ring);
    }
    head.querySelectorAll('.country-nav-caret').forEach(caret => caret.addEventListener('click', (e) => {
      e.stopPropagation();
      list.scrollToNeighbour(head, Number(/** @type {HTMLElement} */ (caret).dataset.step));
    }));
    return head;
  };

  /** Kennzeichnet, was im Umkreis liegt (CSS füllt dort die Entfernung) */
  const mark = () => list.el.querySelectorAll('.listing-item').forEach((/** @type {HTMLElement} */ el) =>
    el.classList.toggle('is-inside', !!at && Number(el.dataset.km) <= at.km));

  /** Gezeigte Liste nach Entfernung mit Sprungmarken. Stellt nur um: die Einträge und ihre Zuhörer bleiben */
  const split = () => {
    if (!at) return;
    const { lat, lng } = at;
    list.el.querySelectorAll('.country-group-header:not(.id-match-header)').forEach((/** @type {Element} */ h) => h.remove());
    const exact = list.el.querySelector('.id-match-header')?.nextElementSibling;   // Treffer über die ID bleibt ganz oben
    const rows = /** @type {HTMLElement[]} */ ([...list.items]).filter(item => item !== exact)
      .map(item => ({ item, km: kmFrom(lat, lng, listingCore.getLocationFromItem(item)) }))
      .sort((a, b) => a.km - b.km);
    let ring = 0;
    for (const { item, km } of rows) {
      let badge = item.querySelector('.listing-km');
      if (!badge) {
        badge = Object.assign(document.createElement('span'), { className: 'listing-km' });
        item.querySelector('.listing-item-name')?.insertBefore(badge, item.querySelector('.listing-item-name > .listing-bookmark'));
      }
      badge.textContent = listingCore.formatDistance(km);
      if (ringOf(km) !== ring) {
        ring = ringOf(km);
        const far = ring === Infinity, inside = rows.filter(row => (far ? row.km > FRAME_KM : row.km <= ring)).length;   // „25 km“ zählt alles bis 25 km
        list.el.append(section(ring, inside, far ? filter.json.length - totalWithin(FRAME_KM) : totalWithin(ring)));
      }
      item.dataset.km = String(km);
      list.el.append(item);
    }
    mark();
  };

  /** PLZ des Mittelpunkts in die Pille (ohne PLZ der Ort, ohne Netz die Koordinaten) */
  const showPlace = async () => {
    const mine = at;
    if (!mine) return;
    const put = (/** @type {string} */ text) => pills.setToolPill(PLACE_PILL, text, end);
    if (mine.place) return put(mine.place);
    put('…');
    const center = header.center = { lat: mine.lat, lon: mine.lng };
    await header.lookUpAddress(center);
    if (at !== mine || header.center !== center) return;
    const text = header.place();
    mine.place = /^\d{4,5}/.exec(text)?.[0] ?? text;
    put(mine.place);
    bar.render();   // der Ort steht auch in der Sprechblase
  };

  /** Breite, die die Liste rechts von der Karte verdeckt */
  const listWidth = () => {
    const box = document.querySelector('.search-container')?.getBoundingClientRect();
    return box ? map.getContainer().getBoundingClientRect().right - box.left : 0;
  };
  /** Höhe und Breite des Kreises von `km` in Pixeln, jetzt */
  const boxOf = (/** @type {number} */ km) => {
    const box = L.latLng(at?.lat, at?.lng).toBounds(km * 2000);
    return [map.latLngToContainerPoint(box.getNorthWest()), map.latLngToContainerPoint(box.getSouthEast())];
  };
  /** Ist der Kreis neben der Liste zu sehen, mit Luft, und weder verloren noch zu groß? */
  const wellSeen = (/** @type {number} */ km) => {
    const size = map.getSize(), [a, b] = boxOf(km), share = (b.y - a.y) / size.y, largest = km === FRAME_KM;
    const air = largest ? 0 : size.y * MARGIN;
    return share >= MIN_SHARE && share <= (largest ? 1 : MAX_SHARE) && a.x >= air && a.y >= air && b.x <= size.x - listWidth() - air && b.y <= size.y - air;
  };
  /** Zoomen, bis der Kreis von `km` den Anteil `share` der Kartenhöhe füllt. Mit `point` (Rechtsklick) bleibt die Mitte dort auf dem Bildschirm,
      nur so weit eingerückt, dass Luft bleibt; sonst Mitte neben der Liste @param {number} km @param {number} share @param {any} [point] */
  const frame = (km, share, point) => {
    if (!at) return;
    framedKm = km;
    const zoom = appContext.zoomManager;
    if (zoom) { zoom._isAutoZooming = true; zoom._userMoved = false; }
    map.once('moveend', () => { if (zoom) zoom._isAutoZooming = false; });
    const size = map.getSize(), free = size.x - listWidth(), across = Math.min(size.y * share, free * 0.8), edge = across / 2 + size.y * MARGIN;
    const level = map.getBoundsZoom(L.latLng(at.lat, at.lng).toBounds(km * 2000), false, L.point(size.x - across, size.y - across));
    const within = (/** @type {number} */ v, /** @type {number} */ room) => (room < 2 * edge ? room / 2 : Math.min(Math.max(v, edge), room - edge));
    const spot = point ? L.point(within(point.x, free), within(point.y, size.y)) : L.point(free / 2, size.y / 2);
    const center = map.unproject(map.project(L.latLng(at.lat, at.lng), level).subtract(spot.subtract(size.divideBy(2))), level);
    map.flyTo(center, level, { duration: 0.8 });   // flyTo, nicht setView: nur so zeichnet der Kreis unterwegs mit (nearbyRenderer)
  };
  const centerOnScreen = () => map.latLngToContainerPoint(L.latLng(at?.lat, at?.lng));

  /** Neuer Ort (Rechtsklick, Fadenkreuz, PLZ) @param {number} lat @param {number} lng @param {{ own?: boolean, place?: string, pointed?: boolean }} [o] pointed = auf der Karte gezeigt */
  const start = async (lat, lng, { own = false, place = '', pointed = false } = {}) => {
    await styles;
    const kept = at?.km;   // die Größe gilt auch am neuen Ort
    search.zoomManager?.cancelAutoZoom();
    search._skipAutoZoom = true;
    filter.circle = null;   // ein angeklickter Pin-Kreis gilt nicht für den neuen Ort
    if (!at) {   // der Umkreis ersetzt die Orts-Suche (Text, Orts-Pillen, Land); Kategorien wie Werkstätten bleiben
      back = appContext.routingManager?._activeCountryFilter ?? null;
      search.searchBar.value = '';
      appContext.routingManager?.resetRouteState();
    }
    at = null;   // die alte Liste nicht noch einmal teilen
    search.refresh();
    search._skipAutoZoom = false;
    at = { lat, lng, own, place, km: kept ?? autoLimit(lat, lng) };
    map.closePopup();
    map.fire('closepopups');
    listingCore.clearConnection();
    hint.hide();
    root.classList.add('nearest-on');
    drawCircle(!!kept);
    search._filterWithoutZoom();   // Liste neu, nach Entfernung, von oben
    bar.render();
    showPlace();
    // Auf eine sichtbare Stelle gezeigt: sie läuft nicht weg; gezoomt wird nur, wenn der Kreis nicht gut zu sehen ist
    framedKm = at.km;   // auch ohne Zoom: ab hier zählen die Stufen
    const share = at.km === FRAME_KM ? LARGEST : SHOW;
    if (!pointed) frame(at.km, share);
    else if (!wellSeen(at.km)) frame(at.km, share, centerOnScreen());
  };

  /** `stay` = nur aufräumen: der Aufrufer bestimmt Liste und Ausschnitt selbst @param {unknown} [stay] */
  const end = (stay) => {
    if (!at) return;
    at = null;
    hidePreview();
    dot?.remove();
    dot = null;
    circle.remove();
    pills.removeToolPill(PLACE_PILL);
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

  /** Größe wählen: nur Kreis, Titel und Pille ändern sich; die Liste bleibt, wo sie ist. Gezoomt wird so selten wie möglich */
  const choose = (/** @type {number} */ km) => {
    hidePreview();
    if (!at || km === at.km) return;
    at.km = km;
    drawCircle(true);
    list.el.querySelectorAll('.radius-header').forEach((/** @type {HTMLElement} */ head) => {
      const on = Number(head.dataset.ring) === km, button = head.querySelector('.country-filter-button');
      head.classList.toggle('is-current', on);
      button?.classList.toggle('country-filter-active', on);
      button?.setAttribute('aria-pressed', String(on));
    });
    mark();
    bar.render();
    if (!mayZoom(framedKm, km) || wellSeen(km)) return;
    const [top, bottom] = boxOf(km), share = (bottom.y - top.y) / map.getSize().y;
    frame(km, km === FRAME_KM ? LARGEST : share > MAX_SHARE ? AFTER_GROWING : SHOW);   // neben der Liste zentriert: so passt die nächste Größe am ehesten
  };

  /** Ortsvorschlag gewählt @param {string} query @param {string} place schon bekannte PLZ */
  const goTo = async (query, place) => {
    const hit = await coordsOf(query, at ?? map.getCenter());
    if (!hit) return showToast(t('lcNoPlace'), { quiet: true });
    search.searchBar.value = '';
    start(hit[0], hit[1], { place });
  };

  const locate = () => {
    const failed = () => showToast(t('lcNoLocation'), { quiet: true });
    if (!navigator.geolocation) return failed();
    // auf rund 1 km gerundet: genauer geht nichts an den Ortsdienst. Der Browser fragt beim ersten Mal
    navigator.geolocation.getCurrentPosition(({ coords }) => start(Math.round(coords.latitude * 100) / 100, Math.round(coords.longitude * 100) / 100, { own: true }),
      failed, { maximumAge: LOCATION_MAX_AGE_MS, timeout: 10000 });
  };

  // ── Vorhandenes ergänzen ────────────────────────────────────────────────

  /** Methode ersetzen; `own` bekommt die alte als erstes Argument @param {any} target @param {string} name @param {(old: (...args: any[]) => any, ...args: any[]) => any} own */
  const extend = (target, name, own) => {
    const old = target[name].bind(target);
    target[name] = (/** @type {any[]} */ ...args) => own(old, ...args);
  };

  // Die Größe in der Filterzeile: sieht aus wie ein Filter, filtert aber nichts
  extend(filters, 'options', (old, key) => (key === 'radius' ? rings().map(String) : old(key)));
  extend(filters, 'active', (old, key) => (key === 'radius' ? (at ? [String(at.km)] : []) : old(key)));
  extend(filters, 'toggle', (old, key, option) => (key !== 'radius' ? old(key, option) : choose(Number(option))));
  extend(filters, 'clear', (old, key) => (key === 'radius' ? end() : old(key)));   // × der Pille: Kreis und Ort
  extend(bar, 'activeHtml', (old, key, ...args) => (key !== 'radius' ? old(key, ...args) : `<i class="${AppConfig.icons.ui.crosshairs}"></i>${at ? ` ${at.km} km` : ''}`));   // wie die anderen: beim Überfahren sitzt das × über dem Symbol
  extend(bar, 'optionHtml', (old, key, option) => (key === 'radius'
    ? `<span>${t('lcUpTo').replace('{km}', option)}</span> <span class="country-total-count">(${totalWithin(Number(option))})</span>` : old(key, option)));

  // Fadenkreuz-Pille vorn in der Filterzeile
  bar.extra.push({ key: 'radius', icon: AppConfig.icons.ui.crosshairs, label: 'radius', fallback: 'radius' });
  extend(bar, 'pill', (old, category) => {
    const pill = old(category);
    if (category.key !== 'radius') return pill;
    pill.classList.add('filter-pill-radius');
    const tip = !at ? t('lcTipNone') : t('lcTipLimit').replace('{km}', String(at.km)).replace('{place}', at.place || '…');
    pill.setAttribute('aria-label', tip);
    return pill;
  });
  // Ihr Menü: über den Grenzen der eigene Standort und das Feld für PLZ oder Ort
  extend(bar, 'togglePopover', (old, pill, key) => {
    old(pill, key);
    const menu = key === 'radius' && document.querySelector('.filter-popover[data-pill-category="radius"]');
    if (!menu) return;
    const own = document.createElement('div');
    own.className = `filter-popover-item${at?.own ? ' active' : ''}`;
    own.innerHTML = `<i class="${AppConfig.icons.ui.crosshairs}"></i> <span></span>`;
    /** @type {HTMLElement} */ (own.lastElementChild).textContent = t('lcLocate');
    asButton(own, { pressed: !!at?.own });
    own.addEventListener('click', () => { menu.remove(); locate(); });
    const field = Object.assign(document.createElement('div'), { className: 'nearest-place' });
    const input = Object.assign(document.createElement('input'), { type: 'text', value: at?.place ?? '', placeholder: t('lcPlaceInput'), autocomplete: 'off', size: 12 });
    input.setAttribute('aria-label', t('lcPlaceInput'));
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();   // Pfeiltasten gehören dem Feld
      const query = input.value.trim();
      if (e.key === 'Escape') { menu.remove(); pill.focus(); }
      if (e.key !== 'Enter' || !query) return;
      menu.remove();
      goTo(query, /^\d{4,5}$/.test(query) ? query : '');
    });
    field.append(input);
    menu.querySelectorAll('.filter-popover-item').forEach(row => previewOn(row, parseInt(row.textContent ?? '', 10)));
    menu.addEventListener('click', hidePreview);
    menu.prepend(own, field);
    bar.placeAt(menu, pill);
  });

  // Esc: erst ein offenes Aufklappmenü, dann (leeres Suchfeld, kein Popup, kein Pin-Kreis) der Umkreis
  document.addEventListener('keydown', (e) => {
    if (!at || e.key !== 'Escape' || document.querySelector('.filter-popover')) return;
    if (search.searchBar.value || filter.circle || document.querySelector('.leaflet-popup')) return;
    e.preventDefault();
    end();
  }, true);

  // Liste: jeder Aufbau wird geteilt. Die Karte bleibt beim Tippen, beim Filtern und bei neuen Türstatus stehen
  extend(list, 'render', (old, locations, idMatch) => { old(locations, idMatch); split(); });
  extend(search, 'handleFilterResults', (old, ...args) => {
    const before = search._skipAutoZoom;
    if (at) search._skipAutoZoom = true;
    old(...args);
    search._skipAutoZoom = before;
  });
  extend(search, 'clearAllFilters', (old, silent) => { back = null; old(silent); end(silent === true); });   // „× alle“: auf alles

  // Vorschläge: eine PLZ bietet den Umkreis an; bei offenem Kreis verschiebt auch ein gewählter Ort ihn
  extend(suggest, 'generateSuggestions', (old, query) => {
    const digits = query.trim();
    if (!/^\d{4,5}$/.test(digits) || suggest.searchBar.value.endsWith(' ')) return old(query);
    suggest.suggestions = [{ text: t('lcAround').replace('{plz}', digits), type: 'around', query: digits }];
    suggest.render();
  });
  extend(suggest, 'onSelectCallback', (old, choice) => {
    if (choice.type === 'around') return goTo(choice.query, choice.query);
    if (at && (choice.type === 'city' || choice.type === 'zip')) return goTo(choice.text, '');
    old(choice);
  });

  // Auslöser: Rechtsklick wie bisher. Bei offenem Kreis verschiebt ein Klick daneben ihn nicht
  map.getContainer().addEventListener('contextmenu', () => { isRightClick = true; setTimeout(() => { isRightClick = false; }); }, true);
  extend(header, 'showAtCursor', (old, lat, lng) => { if (!at || isRightClick) start(lat, lng, { pointed: true }); });
  extend(header, 'hide', (old, options) => { if (!at) old(options); });

  // Hinweis am Mauszeiger: Vorschaukreis in wahrer Größe, so wie er nach dem Klick steht
  header.foundAt = (/** @type {MouseEvent} */ event) => {
    const here = map.mouseEventToLatLng(event), distances = candidates().map(s => kmFrom(here.lat, here.lng, s));
    const radius = autoLimit(here.lat, here.lng);
    const px = map.latLngToContainerPoint(here.toBounds(radius * 2000).getNorthEast()).x - map.latLngToContainerPoint(here).x;
    const r = Math.min(Math.max(px, 12), 2000);
    Object.assign(hint.ring.style, { width: `${2 * r}px`, height: `${2 * r}px`, left: `${-r}px`, top: `${-r}px` });
    return { count: distances.filter(d => d <= radius).length, radius };
  };
  hint.foundAt = header.foundAt;
  extend(hint, 'isSuppressed', (old) => !!at || old());

  // Kreis mit der Maus verschieben: gleiche Größe, kein Zoom; die Liste sortiert erst beim Loslassen
  circle.onGrab = () => { map.closePopup(); map.fire('closepopups'); listingCore.clearConnection(); };
  extend(circle, 'onMoved', (old, to) => {
    if (!at) return old(to);
    at = { ...at, lat: to.lat, lng: to.lng, own: false, place: '' };
    moveDot(to);
    search._filterWithoutZoom();
    showPlace();
  });
  circle.onDrag = moveDot;

  styles.then(() => bar.render());
}
