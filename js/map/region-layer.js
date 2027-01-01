// region-layer.js — Länder (Flagge) und Regionen (Kürzel, ISO 3166-2) mit ihrer Anzahl über den Kreisen und Pins; ab CLUSTERS_FROM stehen nur noch diese.
// Wie Cluster und Sub-Cluster: Tipp auf Marke oder Fläche ist ein Filter und fährt in die Grenzen, dort stehen die Marken der Ebene darunter
// (Europa → Länder → Regionen); die Brotkrumen in der Filterzeile, Zurück oder Herauszoomen führen wieder hinauf. Abschaltbar (Einstellungen, „/regio“).
// Keine Importe: alles kommt als `deps`, sonst zerschnitte der Bau das Startpaket.

export const CLUSTERS_FROM = 8;   // ab dieser Zoomstufe keine Marken mehr, nur Kreise und Pins
/** Kürzel auf Marke und Chip: der Teil nach dem Land („BY“); besteht er aus Ziffern, der ganze ISO-Code („AT-9“), damit er nicht wie eine Anzahl aussieht @param {string} code */
export const shortCode = code => { const part = code.split('-')[1]; return /^\d+$/.test(part) ? code : part; };
const HEIGHT = 22, BADGE = 32, DIGIT = 8, PILL = 10, MAX_OVERLAPS = 1, GAP = 2, RINGS = 4, CLOSEST = 11, LINE_ZOOM = 7, FLASH_MS = 1200, LABEL_MIN = 16, LABEL_MAX = 72, CLUSTER_ROOM = .75, TAIL_SCALE = .45, LINE_MIN = 42, LINE_MAX = 100, TAIL_BOW = 8, TAIL_TUCK = 1, SHARED_BORDER = .7;

/** Spaces → je Land und je Region ein Eintrag (Mitte = Mittel der Orte) @param {any[]} spaces @param {Record<string, { code: string }>} countryCodes */
export function groupsOf(spaces, countryCodes) {
  const countries = new Map();
  const add = (map, code, extra, space) => (map.get(code) ?? map.set(code, { code, spaces: [], ...extra }).get(code)).spaces.push(space);
  for (const space of spaces) {
    const code = countryCodes[space.loc?.country]?.code.toUpperCase();
    if (!code || typeof space.loc.lat !== 'number' || typeof space.loc.long !== 'number') continue;
    add(countries, code, { country: space.loc.country, states: new Map() }, space);
    if (space.region) add(countries.get(code).states, space.region, {}, space);
  }
  const mean = (list, key) => list.reduce((sum, s) => sum + s.loc[key], 0) / list.length;
  const placed = g => ({ ...g, latlng: [mean(g.spaces, 'lat'), mean(g.spaces, 'long')] });
  return [...countries.values()].map(c => ({ ...placed(c), states: [...c.states.values()].map(placed) }));
}

/** Oberste Ebene: alle Länder zusammen, auch Nicht-EU (die Sternenflagge ist zugleich die europäische) @param {ReturnType<typeof groupsOf>} countries */
function europeOf(countries) {
  const spaces = countries.flatMap(c => c.spaces), mean = i => countries.reduce((sum, c) => sum + c.latlng[i] * c.spaces.length, 0) / spaces.length;
  return { code: 'EU', europe: true, codes: countries.map(c => c.code), spaces, latlng: [mean(0), mean(1)], states: [] };
}

const width = group => BADGE + (group.code.includes('-') ? Math.max(0, shortCode(group.code).length - 3) * DIGIT : 0) + PILL + String(group.spaces.length).length * DIGIT;

/** Freier Abstand zweier Rechtecke (Mitte, Breite, Höhe); negativ = sie überdecken sich */
const gap = (a, b) => Math.max(Math.abs(a.x - b.x) - (a.w + b.w) / 2, Math.abs(a.y - b.y) - (a.h + b.h) / 2);
const DIRECTIONS = [[0, -1], [-1, 0], [0, 1], [1, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]];

/** Liegt der Ort in der Fläche? Gerade-ungerade über alle Ringe, Löcher (Berlin in Brandenburg) zählen damit nicht
 *  @param {{ type: string, coordinates: any[] }} geometry @param {{ lat: number, lng: number }} at */
export function contains(geometry, { lat, lng }) {
  const rings = (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates).flat();
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x, y] = ring[i], [px, py] = ring[j];
      if ((y > lat) !== (py > lat) && lng < (px - x) * (lat - y) / (py - y) + x) inside = !inside;
    }
  }
  return inside;
}

/** Nächste freie erlaubte Stelle um den eigenen Ort; gibt es in einem Ring mehrere, die mit dem meisten Platz. null = nirgends erlaubt
 *  @param {any} box @param {any[]} taken @param {(at: any) => boolean} allowed @param {number} rings */
function freeSpot(box, taken, allowed, rings) {
  const clearance = at => taken.reduce((least, other) => Math.min(least, gap(at, other)), Infinity);
  let best = allowed(box) ? { ...box, room: clearance(box) } : null;
  for (let ring = 1; ring <= rings && !(best && best.room >= GAP); ring++) {
    for (const [dx, dy] of DIRECTIONS) {
      const at = { ...box, x: box.x + dx * ring * (box.w / 2), y: box.y + dy * ring * (box.h / 2 + 4) };
      if (!allowed(at)) continue;
      const room = clearance(at);
      if (!best || room > best.room) best = { ...at, room };
    }
  }
  return best;
}

/** Kreise neben den Marken: kleiner gezeichnet, weit draußen noch etwas mehr (darunter wären die Zahlen schlecht lesbar) @param {number} zoom */
export const clusterScale = zoom => Math.min(.67, Math.max(.55, .67 + (zoom - 6.5) * .08));

/** Größte Schrift, mit der ein Name ganz in eine Fläche passt, und seine Mitte (so nah an der Flächenmitte wie möglich). Passt nichts, die kleinste in der Mitte
 *  @param {{ x: number, y: number, w: number, h: number }} box Rechteck der Fläche auf dem Bild @param {number} ratio Breite des Namens je Punkt Schriftgröße
 *  @param {(x: number, y: number, w: number, h: number) => boolean} fits liegt ein solches Rechteck frei darin? */
export function fitLabel(box, ratio, fits) {
  for (let size = Math.min(LABEL_MAX, box.w / ratio, box.h); size >= LABEL_MIN; size *= .85) {
    const w = size * ratio, h = size * 1.1, step = Math.max(6, size / 2), spots = [];
    for (let dx = 0; dx <= (box.w - w) / 2; dx += step) for (let dy = 0; dy <= (box.h - h) / 2; dy += step)
      for (const sx of dx ? [-1, 1] : [1]) for (const sy of dy ? [-1, 1] : [1]) spots.push([box.x + sx * dx, box.y + sy * dy, dx * dx + dy * dy]);
    const spot = spots.sort((a, b) => a[2] - b[2]).find(([x, y]) => fits(x, y, w, h));
    if (spot) return { x: spot[0], y: spot[1], size };
  }
  return { x: box.x, y: box.y, size: LABEL_MIN };
}

/** Nur das europäische Stammland zählt zu den Grenzen (sonst reichte Frankreich bis Übersee, Spanien bis zu den Kanaren) */
const inEurope = ([long, lat]) => lat > 34 && lat < 72 && long > -11 && long < 41;

/** Alle Grenzpunkte als [Breite, Länge] @param {{ type: string, coordinates: any[] }[]} geometries */
export function borderPoints(geometries) {
  const rings = geometries.flatMap(g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)).map(polygon => polygon[0]);
  return rings.filter(ring => inEurope(ring[0])).flatMap(ring => ring.map(([long, lat]) => [lat, long]));
}

/**
 * Was bei diesem Maßstab steht: das gewählte Land mit seinen Regionen, sonst die Länder; haben auch die Länder keinen Platz, Europa.
 * Keine Marke verdeckt einen Kreis, einen Pin oder eine andere Marke, solange in der Nähe Platz ist. Sie steht in ihrem Gebiet; ist das kleiner als sie
 * oder innen nichts frei, steht sie außen und zeigt mit einem kleinen Schweif darauf (`anchor`), wie in Kartenwerken.
 * @param {ReturnType<typeof groupsOf>} countries @param {(latlng: number[]) => { x: number, y: number }} project
 * @param {{ x: number, y: number, w: number, h: number }[]} [obstacles] Kreise und Pins (Mitte, Breite, Höhe)
 * @param {string | null} [open] gerade betretene Ebene: 'EU' zeigt die Länder, ein Länderkürzel seine Regionen, auch wenn es eng ist
 * @param {{ area?: (group: any) => ({ x: number, y: number, w: number, h: number } | null), inside?: (group: any, box: any) => boolean, outside?: (group: any, box: any) => boolean, where?: (group: any) => ({ x: number, y: number } | null) }} [shape]
 *   Fläche auf dem Bild (Rechteck) und ob ein Rechteck darin bzw. ganz daneben liegt; `where`: Ort der Marke, null = Fläche nicht im Bild
 */
export function layoutOf(countries, project, obstacles = [], open = null, { area = () => null, inside = () => true, outside = () => true, where = group => project(group.latlng) } = {}) {
  const at = group => { const { x, y } = where(group) ?? project(group.latlng); return { group, x, y, w: width(group), h: HEIGHT }; };
  const crowded = marks => marks.reduce((n, a, i) => n + marks.slice(i + 1).filter(b => gap(a, b) < 0).length, 0) > MAX_OVERLAPS;
  const entered = open === 'EU' || countries.some(c => c.code === open);
  const items = !entered && crowded(countries.map(at)) ? [at(europeOf(countries))] : countries.flatMap(country => {
    const states = country.states.map(at);
    // Regionen erst, wenn das Land betreten bzw. als einziges gewählt ist; eine einzige Region sagt dann nicht mehr als die Flagge
    const split = states.length && open !== 'EU' && (open === country.code || (countries.length === 1 && states.length > 1 && !crowded(states)));
    return split ? states : [at(country)];
  });
  const seen = items.filter(item => where(item.group));   // nur was im Bild ist, bekommt eine Marke und belegt Platz
  const small = new Map(seen.flatMap(item => {
    const box = area(item.group);
    return box && (box.w < item.w * 1.3 || box.h < item.h * 2) ? [[item.group, box]] : [];
  }));
  const taken = [...obstacles, ...small.values()];   // kleine Flächen bleiben frei
  const placed = [];
  /** Stützpunkte der Linie zwischen Marke und Ziel: sie belegen Platz, damit keine Marke darauf liegt und keine Linie unter einer Marke durchläuft */
  const along = (a, b) => [.25, .5, .75].map(t => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: 4, h: 4 }));
  return seen.sort((a, b) => b.group.spaces.length - a.group.spaces.length).map(item => {
    let spot = small.has(item.group) ? null : freeSpot(item, taken, box => inside(item.group, box), RINGS);
    if (!spot || spot.room < 0) {
      // Außen nur kurz und deutlich seitlich vom Ziel: lange oder zurücklaufende Linien verwirren mehr, als sie helfen
      const out = box => { const dx = Math.abs(item.x - box.x) - box.w / 2; return dx >= LINE_MIN && Math.hypot(dx, item.y - box.y) <= LINE_MAX && outside(item.group, box)
        && along(box, item).every(point => placed.every(other => gap(point, other) >= 0)); };
      const left = freeSpot(item, taken, box => box.x < item.x && out(box), 2 * RINGS);   // links vom Ziel: ungespiegelt
      const beside = left && left.room >= 0 ? left : freeSpot(item, taken, out, 2 * RINGS);
      if (beside && beside.room >= 0) spot = { ...beside, anchor: { x: item.x, y: item.y } };
    }
    // Kreise darf eine Marke notfalls überdecken, eine andere Marke nie: dann bleibt sie weg (die Fläche ist weiter antippbar)
    const hidden = (!spot && small.has(item.group)) || placed.some(other => gap(spot ?? item, other) < 0);
    spot = hidden ? { ...item, hidden } : spot ?? item;
    if (!hidden) { taken.push(spot, ...(spot.anchor ? along(spot, spot.anchor) : [])); placed.push(spot); }
    return spot;
  });
}

/**
 * @param {any} app appContext, Phase „app“
 * @param {{ countries: Record<string, { code: string }>, css: Promise<unknown>, tail: { path: (h: number, w: number) => string, width: number }, touch: boolean, delay: number, enabled: () => boolean, toggle: () => void, recordStep: (map: any, enter: () => void, undo?: () => void) => void,
 *   openGroup: (group: { latlngs: any[], ids: number[], mark: { html: string, name: string, code: string, up: () => void }, leave: () => void, undo?: () => void, bounds: any }) => void }} deps
 */
export async function initRegions(app, deps) {
  const map = app.map, searchFilter = app.searchHeader.searchFilter;
  const json = url => fetch(url).then(r => r.json());
  /** Namen und Grenzen erst, wenn die Regionen an sind */
  let names, shapes, data;
  const load = () => (data ??= Promise.all([json('data/region-names.json'), json('data/region-shapes.json'), deps.css]).then(([n, s]) => { names = n; shapes = s; }));
  const ready = () => deps.enabled() && !!shapes;
  map.createPane('regions').style.zIndex = '650';   // über den Pins (600)
  map.createPane('regionName').style.zIndex = '660';   // großer Name über den Marken
  map.createPane('regionDim').style.zIndex = '420';   // Umgebung der Auswahl abgedunkelt: über der Karte, unter Grenzen und Pins
  map.createPane('regionShape').style.zIndex = '450';   // Grenze: über der Karte, unter Schein und Pins
  const layer = L.layerGroup().addTo(map);
  // Während die Karte sich bewegt, wird keine Fläche neu eingezeichnet: Leaflet führte sie mit dem Stand von vor der Fahrt mit, sie flöge daneben mit.
  // Auch `move`/`zoom` zählen: die Fahrt beim Start kann schon laufen, wenn dieses Modul lädt
  let moving = false;
  map.on('movestart zoomstart move zoom', () => { moving = true; });
  map.on('moveend', () => { moving = false; });

  const europeName = () => app.i18n.get('countries.Europe');
  const nameOf = group => (group.europe ? europeName() : group.country ? app.i18n.get(`countries.${group.country}`) || group.country
    : names[app.i18n.currentLang]?.[group.code] ?? names.en[group.code] ?? group.code);
  /** Langer Name, beim Überfahren direkt links an Marke bzw. Flagge (CSS) */
  const nameTag = group => `<span class="regio-name" aria-hidden="true">${nameOf(group)}</span>`;
  /** Das Zeichen einer Gruppe, auf der Karte und im Filter-Chip dasselbe: Flagge (libs/flag-icons) oder Kürzel */
  const badge = group => (group.country || group.europe ? `<span class="fi fi-${group.code.toLowerCase()} regio-badge"></span>` : `<b class="regio-badge regio-code">${shortCode(group.code)}</b>`);
  /** Was die Liste zeigt; in einem Kreis bzw. einer Region nur deren Spaces */
  const shown = () => { const ids = searchFilter.lastFilteredIds, circle = searchFilter.circle; return app.locations.filter(s => (!ids || ids.has(s.ID)) && (!circle || circle.has(s.ID))); };

  const codeOfCountry = name => deps.countries[name]?.code.toUpperCase();
  const countryOf = code => Object.keys(deps.countries).find(name => codeOfCountry(name) === code);
  const allCodes = () => groupsOf(app.locations, deps.countries).map(c => c.code);
  const boxes = new Map();
  /** Rechteck um die europäischen Grenzen dieser Fläche, je Kürzel einmal gerechnet @param {string} code */
  const boxOf = code => boxes.get(code) ?? boxes.set(code, L.latLngBounds(borderPoints([shapes[code]]))).get(code);
  /** Ausschnitt, der die Grenzen dieser Länder oder Regionen ganz zeigt @param {string[]} codes */
  function borders(codes) {
    const key = `${codes.join()} ${map.getSize()} ${document.querySelector('.search-container')?.getBoundingClientRect().height}`;
    let view = views.get(key);
    if (!view) {
      const bounds = codes.filter(code => shapes[code]).reduce((all, code) => all.extend(boxOf(code)), L.latLngBounds([]));
      views.set(key, view = { bounds, ...app.searchHeader.zoomManager.fitView(bounds, null, CLOSEST) });
    }
    return view;
  }
  const views = new Map();
  /** @param {string[]} codes */
  function flyInto(codes) {
    const { bounds, center, zoom } = borders(codes);
    app.searchHeader.zoomManager.cancelAutoZoom();
    app.searchHeader.zoomManager.flyToArea(bounds, null, center, zoom);
  }

  /** Die betretene Ebene, abgelesen aus Filter und Maßstab: ein gewähltes Land ab seinem Grenz-Ausschnitt, Europa genau dort */
  /** Gewählte Region: als Marke oder als Stufe über dem gewählten Kreis */
  const region = () => /** @type {any} */ (searchFilter.circle)?.mark?.code ?? /** @type {any} */ (searchFilter.circle)?.within?.code;

  function entered() {
    const country = codeOfCountry(app.searchHeader.filters.active('country')[0]);
    const circle = app.searchHeader.searchFilter.circle;
    if (circle) return region()?.split('-')[0] ?? null;   // gewählte Region: ihr Land ist betreten, sonst stünde es wieder als Fläche darüber
    const code = country ?? 'EU', { zoom } = borders(country ? [country] : allCodes()), now = map.getZoom();
    return now >= zoom - 0.5 && (country || now <= zoom + 0.5) ? code : null;
  }

  // Eine Ebene hinauf, wenn der Chip weggenommen wird (CategoryFilters bzw. leaveCircle rufen das)
  app.regions = { up: () => { if (ready()) flyInto(allCodes()); }, crumbs, leadsUp, holds: () => ready() && map.getContainer().classList.contains('regio-on'), toggle: deps.toggle };
  let items = [];

  function open(group) {
    highlight([]);
    announce();
    flash(group);
    const search = app.searchHeader, { filters } = search;
    const country = filters.active('country')[0], circle = searchFilter.circle;
    const back = () => {
      if (country) filters.select('country', country); else if (filters.active('country').length) filters.clear('country');
      search.restoreCircle(circle);
    };
    // Es ist immer nur EINE Marke gewählt, Land oder Region; „‹“ stellt die vorige wieder her
    if (group.europe) {
      return deps.recordStep(map, () => {
        search.restoreCircle(null);
        if (country) filters.clear('country');
        flyInto(group.codes);
      }, back);
    }
    if (!group.country) {
      const parent = group.code.split('-')[0];
      const up = () => { filters.select('country', countryOf(parent)); flyInto([parent]); };
      return deps.openGroup({ latlngs: group.spaces.map(s => L.latLng(s.loc.lat, s.loc.long)), ids: group.spaces.map(s => s.ID), bounds: borders([group.code]).bounds,
        mark: { html: badge(group), name: nameOf(group), code: group.code, up }, leave: () => { if (country) filters.clear('country'); }, undo: country ? back : undefined });
    }
    // Über die Marke betreten = ein Schritt für „‹“ (über die Filterleiste gewählt: nur ein Filter, kein Schritt)
    deps.recordStep(map, () => {
      search.restoreCircle(null);
      if (country !== group.country) filters.select('country', group.country);
      flyInto([group.code]);
    }, country === group.country && !circle ? undefined : back);
  }

  // Grenzen (Natural Earth): unter der Maus als Fläche, bei Marken als Linie
  /** @param {any} target LayerGroup @param {string} code @param {string} className */
  function draw(target, code, className) {
    if (!shapes[code]) return null;
    const layer = L.geoJSON(shapes[code], { pane: 'regionShape', interactive: false, style: { className } });
    target.addLayer(layer);
    return layer;
  }
  const hover = L.layerGroup().addTo(map), edges = L.layerGroup().addTo(map);
  let lit = '';
  /** @param {string[]} codes Flächen unter der Maus */
  function highlight(codes) {
    if (moving) codes = [];
    if (codes.join() === lit) return;
    lit = codes.join();
    hover.clearLayers();
    for (const code of codes) draw(hover, code, 'regio-shape');
    map.getContainer().classList.toggle('regio-area', !!codes.length);
  }
  const codesOf = group => group.codes ?? [group.code];
  const within = (code, x, y) => { const at = map.containerPointToLatLng([x, y]); return boxOf(code).contains(at) && contains(shapes[code], at); };
  /** Rechteck der Fläche auf dem Bild, ganz bzw. nur der sichtbare Teil @param {string} code @param {boolean} [visible] */
  function screenBox(code, visible) {
    const bounds = boxOf(code), size = map.getSize();
    let a = map.latLngToContainerPoint(bounds.getNorthWest()), b = map.latLngToContainerPoint(bounds.getSouthEast());
    if (visible) { a = L.point(Math.max(a.x, 0), Math.max(a.y, 0)); b = L.point(Math.min(b.x, size.x), Math.min(b.y, size.y)); }
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, w: b.x - a.x, h: b.y - a.y };
  }
  const ink = document.createElement('canvas').getContext('2d');
  /** Großer Name in der Fläche: so groß, wie er ganz hineinpasst, neben ihrer Marke vorbei (`fitLabel`)
   *  @param {string} code @param {string} name @param {number[]} [fallback] Ort, wenn die Fläche keine Grenzen hat (Europa) */
  function title(code, name, fallback) {
    const html = Object.assign(document.createElement('span'), { className: 'regio-title', textContent: name });
    let at = fallback;
    if (shapes[code]) {
      ink.font = `600 100px ${getComputedStyle(map.getContainer()).fontFamily}`;
      const own = items.find(item => item.group.code === code && markers.has(code));
      const spot = fitLabel(screenBox(code, true), ink.measureText(name).width / 100, (x, y, w, h) =>
        (!own || gap({ x, y, w, h }, own) >= 0) && [-.5, -.25, 0, .25, .5].every(dx => [-.4, 0, .4].every(dy => within(code, x + dx * w, y + dy * h))));
      at = map.containerPointToLatLng([spot.x, spot.y]);
      html.style.setProperty('--regio-title-size', `${Math.round(spot.size)}px`);
    }
    return L.marker(/** @type {any} */ (at), { pane: 'regionName', interactive: false, icon: L.divIcon({ className: 'regio-title-marker', html, iconSize: [0, 0] }) });
  }
  const titles = L.layerGroup().addTo(map), flashes = L.layerGroup().addTo(map), markers = new Map();
  let named = '';
  /** @param {string} [code] ohne: Name weg @param {string} [name] @param {number[]} [fallback] */
  function announce(code = '', name = '', fallback) {
    if (moving) code = '';
    if (code === named) return;
    named = code;
    titles.clearLayers();
    if (!code) return;
    titles.addLayer(title(code, name, fallback));
  }
  /** Kurz nach dem Wählen bleibt der Name stehen */
  function flash(group) {
    flashes.clearLayers();
    if (deps.touch) return;   // am Handy/Tablet verdeckt der große Name die Karte; er steht ohnehin in der Filterzeile
    const label = title(group.code, nameOf(group), group.latlng);
    flashes.addLayer(label);
    map.once('zoomstart', () => label.getElement()?.firstElementChild?.classList.add('is-leaving'));   // zur halben Fahrt zügig weg (CSS)
    setTimeout(() => flashes.removeLayer(label), FLASH_MS);
  }
  /** Die Gruppe, in deren Fläche der Ort liegt (nur die gerade gezeigten Ebenen) @param {{ lat: number, lng: number }} latlng */
  const areaAt = latlng => items.map(item => item.group).find(group => codesOf(group).some(code => shapes[code] && contains(shapes[code], latlng)));
  /** Alle Grenzen, solange Marken stehen (die gewählte Region auch danach): Länder dick, Regionen darin dünner. Was schon steht, bleibt
   *  (Leaflet rechnet es beim Zoomen selbst um) @param {string[]} codes */
  function outline(codes) {
    map.getContainer().style.setProperty('--regio-line', `${2 ** (map.getZoom() - LINE_ZOOM)}px`);   // wächst genau wie der Maßstab
    const wanted = new Set(codes.filter(code => shapes[code]));
    for (const [code, line] of drawnEdges) if (!wanted.has(code)) { edges.removeLayer(line); drawnEdges.delete(code); }
    for (const code of wanted) if (!drawnEdges.has(code)) drawnEdges.set(code, draw(edges, code, code.includes('-') ? 'regio-edge' : 'regio-edge regio-edge-country'));
  }
  const drawnEdges = new Map();
  /** Brotkrumen: höhere Ebenen als Flagge, die aktuelle ausgeschrieben mit Auswahl der Nachbarn und ×, wie jeder Filter-Chip */
  function crumbs() {
    if (!ready()) return null;
    const search = app.searchHeader, { filters } = search;
    const country = filters.active('country')[0], code = region();
    const cluster = !!searchFilter.circle && !(/** @type {any} */ (searchFilter.circle).mark);   // angetippter Kreis: die Stufe darunter
    const countryCode = code ? code.split('-')[0] : codeOfCountry(country);
    const countries = groupsOf(app.locations, deps.countries);
    const current = code ? countries.find(c => c.code === countryCode)?.states.find(s => s.code === code) : countries.find(c => c.code === countryCode);
    const group = current ?? europeOf(countries);
    const bar = Object.assign(document.createElement('div'), { className: 'region-crumbs' });
    bar.dataset.anim = 'crumbs';
    const button = (className, html, onClick) => {
      const el = Object.assign(document.createElement('button'), { type: 'button', className, innerHTML: html });
      el.addEventListener('click', e => { e.stopPropagation(); onClick(el); });
      return el;
    };
    /** Höhere Ebene: kurz — Länder ihre Flagge, Regionen ihr Kürzel */
    const ancestor = (code, name, onClick) => {
      const short = code.includes('-') ? `<span>${shortCode(code)}</span>` : `<span class="fi fi-${code.toLowerCase()}"></span>`;
      const el = button(code.includes('-') ? 'region-crumb' : 'region-crumb region-crumb-flag', `<span class="regio-name" aria-hidden="true">${name}</span>${short}`, onClick);
      el.setAttribute('aria-label', name);
      return el;
    };
    const toEurope = () => { if (country) filters.clear('country'); else { search.restoreCircle(null); flyInto(allCodes()); } };
    const inCircle = !!current && cluster;   // dann steht der Kreis ausgeschrieben am Ende, alles davor kurz
    if (inCircle) bar.dataset.circle = code ? 'region' : 'country';
    else if (code) bar.dataset.circle = 'mark';
    if (current) bar.append(ancestor('EU', europeName(), toEurope));
    if (current && code) bar.append(ancestor(countryCode, nameOf(countries.find(c => c.code === countryCode)), () => (inCircle ? stepUp(code) : filters.clear('circle'))));
    if (inCircle) bar.append(ancestor(group.code, nameOf(group), () => filters.clear('circle')));
    const chip = Object.assign(document.createElement('span'), { className: 'region-crumb region-crumb-current' });
    chip.dataset.code = current && !inCircle ? group.code : '';
    if (current) { chip.dataset.category = code || inCircle ? 'circle' : 'country'; chip.dataset.value = inCircle ? 'circle' : code ?? country; }
    if (inCircle) chip.append(Object.assign(document.createElement('span'), { className: 'region-crumb-label', innerHTML: filters.label('circle', 'circle') }));
    else chip.append(button('region-crumb-name', `<span></span> <span class="region-crumb-more" aria-hidden="true">▾</span>`, el => {
      const siblings = code ? countries.find(c => c.code === countryCode).states : countries;
      app.searchHeader.categoryBar.popover(el, 'region', [...siblings].sort((a, b) => nameOf(a).localeCompare(nameOf(b), app.i18n.currentLang)).map(g => ({
        html: `${badge(g)} <span>${nameOf(g)}</span> <span class="country-total-count">(${g.spaces.length})</span>`,
        active: g.code === group.code, pick: () => open(g),
      })));
    }));
    if (!inCircle) chip.querySelector('.region-crumb-name span').textContent = nameOf(group);
    if (current) {
      const close = button('region-crumb-x', '<i class="fas fa-xmark"></i>', () => filters.clear(code || inCircle ? 'circle' : 'country'));
      app.searchHeader.categoryBar.removeTip(close, inCircle ? filters.spoken('circle', 'circle') : nameOf(group));
      chip.append(close);
    }
    bar.append(chip);
    return bar;
  }
  const CRUMB = '.region-crumb-current';
  document.addEventListener('mouseover', e => { const el = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest?.(CRUMB)); if (el?.dataset.code) { highlight([el.dataset.code]); announce(el.dataset.code, el.querySelector('.region-crumb-name span')?.textContent ?? ''); } });
  document.addEventListener('mouseout', e => {
    const el = /** @type {Element} */ (e.target).closest?.(CRUMB);
    if (el && !el.contains(/** @type {Node} */ (e.relatedTarget))) { highlight([]); announce(); }
  });

  /** Gewähltes Land bzw. Region: außerhalb davon ist es dunkel */
  const selected = () => region() ?? (searchFilter.circle ? undefined : codeOfCountry(app.searchHeader.filters.active('country')[0]));

  const polygons = geometry => (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates);
  /** Umschließt die gewählte Fläche den Teil von `inner`, in dem der Ort liegt? Ja, wenn die beiden fast die ganze Grenze teilen
   *  (Bremen, Bremerhaven, Berlin; Hamburg mit zwei Nachbarn nicht) @param {any} outer @param {any} inner @param {any} latlng */
  function enclosed(outer, inner, latlng) {
    const part = polygons(inner).find(polygon => contains({ type: 'Polygon', coordinates: polygon }, latlng));
    if (!part) return false;
    const own = new Set(polygons(outer).flat(2).map(String));
    return part[0].filter(point => own.has(String(point))).length >= SHARED_BORDER * part[0].length;
  }

  /** Ein anderes Land, in dem die laufende Suche nichts findet (dort steht keine Marke): ein Tipp dorthin beendet die Suche, sonst gäbe es kein Herauskommen
   *  @param {any} latlng */
  function unsearched(latlng) {
    if (!app.searchHeader.searchBar.value.trim()) return undefined;
    const country = groupsOf(app.locations, deps.countries).find(c => shapes[c.code] && contains(shapes[c.code], latlng));
    return country && !country.spaces.some(space => searchFilter.lastFilteredIds.has(space.ID)) ? country : undefined;
  }

  /** Was ein Tipp hier bewirkt: eine Fläche wählen (`group`), eine Ebene hinauf (`up`) oder nichts. Enklaven (Bremen in Niedersachsen) sind direkt wählbar
   *  @param {any} latlng @returns {{ group?: any, up?: string, fresh?: boolean }} */
  function targetAt(latlng) {
    const elsewhere = unsearched(latlng);
    if (elsewhere) return { group: elsewhere, fresh: true };
    const code = selected(), geometry = code && shapes[code];
    if (!geometry || contains(geometry, latlng)) { const group = areaAt(latlng); return group && group.code !== code ? { group } : {}; }
    const all = groupsOf(app.locations, deps.countries).flatMap(country => [...country.states, country]);
    const group = all.find(g => g.code !== code && shapes[g.code] && enclosed(geometry, shapes[g.code], latlng));
    return group ? { group } : { up: code };
  }
  /** Führt ein Klick an dieser Mausstelle eine Ebene hinauf? @param {MouseEvent} event */
  function leadsUp(event) {
    if (!ready() || !selected() || /** @type {Element} */ (event.target).closest?.('.leaflet-marker-icon, .leaflet-popup')) return false;
    return !!targetAt(map.mouseEventToLatLng(event)).up;
  }

  /** Eine Ebene hinauf als „‹“-Schritt: von der Region ins Land, vom Land nach Europa @param {string} code */
  function stepUp(code) {
    const search = app.searchHeader, { filters } = search;
    const country = filters.active('country')[0], circle = searchFilter.circle, parent = code.split('-')[0];
    deps.recordStep(map, () => {
      if (!code.includes('-')) { filters.clear('country'); return; }   // fliegt selbst nach Europa (regions.up)
      search.restoreCircle(null);
      filters.select('country', countryOf(parent));
      flyInto([parent]);
    }, () => {
      if (country) filters.select('country', country); else if (filters.active('country').length) filters.clear('country');
      search.restoreCircle(circle);
    });
  }

  // Tipp in eine Fläche = Tipp auf ihre Marke, ins Dunkle = eine Ebene hinauf. Pins, Kreise, Marken, Popups und der Umkreis haben Vorrang; Doppelklick und -tipp zoomen nur
  let waiting, acted = 0;
  map.on('dblclick zoomstart movestart', () => clearTimeout(waiting));
  /** Tipp auf freie Karte, nicht auf Pin, Marke, Popup oder in den Umkreis @param {any} e */
  const free = e => ready() && !e.originalEvent.target.closest('.leaflet-marker-icon, .search-container') && !app.mapUtils?.groupJustOpened() && !app.nearbyHeader?.circle?.contains(e.latlng);
  map.on('singletap', (/** @type {any} */ e) => {
    if (e.closedPopup || !free(e) || Date.now() - acted < deps.delay) return;
    const { group, up, fresh } = targetAt(e.latlng);
    if (!group && !up) return;
    acted = Date.now();
    // Sofort wirken; ein Doppelklick darf die Fahrt nicht mit seinem Zoom durchkreuzen
    if (!deps.touch && map.doubleClickZoom.enabled()) { map.doubleClickZoom.disable(); setTimeout(() => map.doubleClickZoom.enable(), 2 * deps.delay); }
    if (fresh) app.searchHeader.clearSearchTerms();
    if (up) stepUp(up); else open(group);
  });
  // Am Finger muss auf einen zweiten Tipp gewartet werden (Doppeltippen zoomt): die Fläche antwortet trotzdem sofort
  if (deps.touch) map.on('click', (/** @type {any} */ e) => {
    if (!free(e)) return;
    const { group } = targetAt(e.latlng);
    if (group) { highlight(codesOf(group)); announce(group.code, nameOf(group), group.latlng); }
  });
  map.on('zoomstart', () => { highlight([]); announce(); map.getContainer().classList.add('regio-zooming'); });   // Linien zeigten währenddessen daneben
  map.on('moveend', () => map.getContainer().classList.remove('regio-zooming'));
  if (!deps.touch) {
    map.on('mousemove', (/** @type {any} */ e) => {
      const icon = e.originalEvent.target.closest('.leaflet-marker-icon');
      if (!ready() || moving || icon?.classList.contains('regio-marker')) return;
      const group = icon ? undefined : targetAt(e.latlng).group;   // über Pin oder Kreis gehört die Maus ihm
      highlight(group ? codesOf(group) : []);
      announce(group?.code, group && nameOf(group), group?.latlng);
    });
    map.on('mouseout', () => { highlight([]); announce(); });
  }

  function marker({ group, x, y, w, anchor }) {
    const n = group.spaces.length;
    const mirrored = !!anchor && anchor.x < x;   // Ziel links: Marke gespiegelt, der Schweif zeigt immer zum Ziel (CSS)
    const html = `<span class="regio-pin${mirrored ? ' is-mirrored' : ''}">${nameTag(group)}${badge(group)}<span class="regio-count">${n}</span><span class="visually-hidden"> ${app.i18n.spacesWord(n)}, ${nameOf(group)}</span>${anchor ? tail(Math.abs(anchor.x - x) - w / 2, anchor.y - y) : ''}</span>`;
    const m = L.marker(map.containerPointToLatLng([x, y]), { pane: 'regions', riseOnHover: true, icon: L.divIcon({ className: 'regio-marker', html, iconSize: [0, 0] }) });
    m.on('mouseover', () => { announce(); highlight(codesOf(group)); });   // an der Marke steht ihr Name links daneben
    m.on('mouseout', () => highlight([]));
    m.on('click', () => open(group));
    return m;
  }

  /** Was die Cluster-Gruppe gerade zeichnet (Kreise und Pins) als belegte Rechtecke */
  const drawn = () => app.clusterGroup._featureGroup.getLayers().map(l => {
    const { iconSize: [w, h], iconAnchor: [ax, ay] = [w / 2, h / 2] } = (l._iconObj ?? l.options.icon).options, p = map.latLngToContainerPoint(l.getLatLng());   // Kreise: _iconObj
    const scale = l.getAllChildMarkers ? clusterScale(map.getZoom()) * CLUSTER_ROOM : 1;   // Kreise sind kleiner gezeichnet, und eine Marke darf ihren Rand etwas überlappen
    return { x: p.x - ax + w / 2, y: p.y - ay + h / 2, w: w * scale, h: h * scale };
  });

  /** Der Kartenrand zählt auch als belegt, sonst wichen Marken aus dem Bild hinaus */
  function walls() {
    const { x: w, y: h } = map.getSize(), far = 4000;
    const base = map.getContainer().getBoundingClientRect();
    const controls = [...document.querySelectorAll('.title-bar, .search-container, .settings-switcher, #map-zoom-out-btn')].map(el => el.getBoundingClientRect()).filter(r => r.width && r.height)
      .map(r => ({ x: r.x - base.x + r.width / 2, y: r.y - base.y + r.height / 2, w: r.width, h: r.height }));
    return [...controls, ...[[-far / 2, h / 2, far, far], [w + far / 2, h / 2, far, far], [w / 2, -far / 2, far, far], [w / 2, h + far / 2, far, far]].map(([x, y, bw, bh]) => ({ x, y, w: bw, h: bh }))];
  }

  /** Außen stehende Marke: kleiner Schweif an der Anzahl (gegenüber dem langen Namen; bei gespiegelter Marke spiegelt das CSS alles; dieselbe Form wie bei der Liste, `tailPath`),
   *  Linie und Punkt in der Fläche. Gehört zur Marke, wandert also mit ihr @param {number} x Ziel, ab dem rechten Rand der Marke @param {number} y ab ihrer Mitte */
  function tail(x, y) {
    const { path, width } = deps.tail, end = width * TAIL_SCALE - TAIL_TUCK, bend = Math.max(Math.abs(x - end) / 2, 24);
    const bow = Math.abs(y) < TAIL_BOW ? y - TAIL_BOW : y;   // auch waagerecht leicht gebogen
    return `<svg class="regio-tail" aria-hidden="true"><path class="regio-tail-fill" d="${path(HEIGHT / 2, 1)}" transform="translate(${-TAIL_TUCK} 0) scale(${-TAIL_SCALE} 1)"/>`
      + `<path class="regio-tail-line" d="M${end} 0C${end + bend} 0 ${x > end ? x - bend : x + bend} ${bow} ${x} ${y}"/><circle cx="${x}" cy="${y}" r="5"/></svg>`;
  }

  const dim = L.layerGroup().addTo(map);
  /** Alles außerhalb des gewählten Landes bzw. der Region abdunkeln: die Welt mit der Fläche als Loch (gerade-ungerade, Enklaven bleiben dunkel) @param {string | undefined} code */
  function shade(code) {
    if (code === shaded) return;   // dieselbe Auswahl: die Flächen stehen schon, nichts blinkt beim Zoomen
    shaded = code;
    dim.clearLayers();
    const geometry = code && shapes[code];
    if (!geometry) return;
    const world = [[-90, -360], [90, -360], [90, 360], [-90, 360]];
    const rings = (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates).flat().map(ring => ring.map(([long, lat]) => [lat, long]));
    const area = (latlngs, className) => dim.addLayer(L.polygon(latlngs, { pane: 'regionDim', interactive: false, className }));
    area([world, ...rings], 'regio-dim');
    area(rings, 'regio-flash');   // leuchtet beim Wählen kurz auf
  }
  let shaded;

  let last = '';
  function render() {
    if (moving) return;   // `moveend` zeichnet nach
    if (!ready()) {
      items = []; last = '';
      layer.clearLayers(); outline([]); shade(undefined); highlight([]);
      map.getContainer().classList.remove('regio-on', 'regio-overview');
      return;
    }
    const level = entered();
    const on = map.getZoom() < CLUSTERS_FROM || (!!level && level !== 'EU' && map.getZoom() <= borders([level]).zoom + 0.5);   // kleine Länder passen erst nah ganz hinein
    map.getContainer().classList.toggle('regio-on', on);
    map.getContainer().style.setProperty('--regio-cluster', String(clusterScale(map.getZoom())));
    // Mehrere Anlässe je Fahrt: gleiche Ansicht, gleiche Pins und Treffer = nichts neu zu rechnen
    const overview = on && !searchFilter.circle && !app.searchHeader.filters.active('country')[0] && map.getZoom() <= borders(allCodes()).zoom + 0.5;   // oberste Ebene: nur Marken, Kreise und Pins weg (CSS)
    map.getContainer().classList.toggle('regio-overview', overview);
    const occupied = on ? [...(overview ? [] : drawn()), ...walls()] : [], spaces = on ? shown() : [];
    const now = JSON.stringify([map.getZoom(), map.getCenter(), level, app.i18n.currentLang, selected(), spaces.map(s => s.ID), occupied.map(o => [Math.round(o.x), Math.round(o.y), o.w])]);
    if (now === last) return;
    last = now;
    layer.clearLayers();
    markers.clear();
    announce();
    highlight([]);
    // Oberste Ebene ohne Schweife und Linien: die Flagge nennt das Land schon. Die Marke steht an ihrem Ort und weicht nur anderen Marken aus
    const near = { area: () => null, inside: () => true, outside: () => false };
    const shape = {
      area: group => (group.europe || !shapes[group.code] ? null : screenBox(group.code)),
      // Ort der Marke: der Schwerpunkt ihrer Spaces; liegt er außerhalb des Bildes, die Mitte des sichtbaren Teils
      where: group => {
        const p = map.latLngToContainerPoint(group.latlng), size = map.getSize();
        if (group.europe || !shapes[group.code]) return p;
        const box = screenBox(group.code, true);
        if (box.w <= 0 || box.h <= 0) return null;
        return p.x >= 0 && p.y >= 0 && p.x <= size.x && p.y <= size.y ? p : L.point(box.x, box.y);
      },
      inside: (group, { x, y }) => group.europe || !shapes[group.code] || within(group.code, x, y),
      outside: (group, { x, y, w, h }) => !group.europe && !!shapes[group.code]
        && [[0, 0], [-w / 2, -h / 2], [w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2], [0, -h / 2], [0, h / 2]].every(([dx, dy]) => !within(group.code, x + dx, y + dy)),
    };
    items = on ? layoutOf(groupsOf(spaces, deps.countries), latlng => map.latLngToContainerPoint(latlng), occupied, level, overview ? { ...shape, ...near } : shape) : [];
    const own = selected(), marked = items.filter(item => !item.hidden && item.group.code !== own);   // die gewählte Fläche braucht keine Marke mehr
    for (const item of marked) { const pin = marker(item); markers.set(item.group.code, pin); layer.addLayer(pin); }
    const chosen = region();
    shade(selected());
    const active = shapes[selected() ?? ''];
    for (const l of app.clusterGroup._featureGroup.getLayers()) l._icon?.classList.toggle('regio-inside', !!active && contains(active, l.getLatLng()));
    outline([...items.flatMap(({ group }) => group.codes ?? [group.code.split('-')[0], group.code]), ...(chosen ? [chosen] : [])]);
  }

  let queued = 0;
  const redraw = () => { queued ||= requestAnimationFrame(() => { queued = 0; render(); }); };   // mehrere Anlässe je Bild: einmal zeichnen
  map.on('moveend', redraw);
  app.clusterGroup.on('animationend', redraw);   // erst dann stehen die neuen Kreise allein
  document.addEventListener('filterResultsChanged', redraw);
  document.addEventListener('languageChanged', redraw);
  window.addEventListener('resize', redraw);
  /** An oder aus: Daten holen, dann Karte und Filterzeile neu */
  async function toggle() {
    if (deps.enabled()) await load();
    redraw();
    if (!data) return;   // nie angeschaltet (etwa die eingefrorene Hintergrund-Karte): an den Filterzeilen gibt es nichts zu ändern
    app.searchHeader.categoryBar?.render();
    app.mobileFilterUI?.updateChipBar?.();
  }
  document.addEventListener('regionsToggled', () => { toggle().catch(error => console.warn('Regionen:', error)); });
  await toggle();
}
