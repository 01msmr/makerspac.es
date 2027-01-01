// region-layer.js — Probe hinter ?regio=1 bzw. /regio: weit draußen zeigen Länder (Flagge) und Regionen (Kürzel, ISO 3166-2) ihre Anzahl
// über den gewohnten Kreisen und Pins; ab CLUSTERS_FROM stehen nur noch diese. Wie Cluster und Sub-Cluster: ein Tipp ist ein Filter und fährt in die Grenzen,
// dort stehen die Marken der Ebene darunter (Europa → Länder → Regionen); Zurück, Wegnehmen oder Herauszoomen führt wieder hinauf.
// Ohne den Schalter wird die Datei nie geladen. Keine Importe: alles kommt als `deps`, sonst zerschnitte der Bau das Startpaket.

export const CLUSTERS_FROM = 8;   // ab dieser Zoomstufe keine Marken mehr, nur Kreise und Pins
/** Länder, deren Regionen Buchstaben-Kürzel haben (Österreichs AT-1 … AT-9 sagen nichts: dort bleibt die Flagge) */
const WITH_STATES = new Set(['DE', 'CH']);
const HEIGHT = 22, BADGE = 32, DIGIT = 8, PILL = 10, MAX_OVERLAPS = 1, GAP = 2, RINGS = 4, CLOSEST = 11, LINE_ZOOM = 6;

/** Spaces → je Land und je Region ein Eintrag (Mitte = Mittel der Orte) @param {any[]} spaces @param {Record<string, { code: string }>} countryCodes */
export function groupsOf(spaces, countryCodes) {
  const countries = new Map();
  const add = (map, code, extra, space) => (map.get(code) ?? map.set(code, { code, spaces: [], ...extra }).get(code)).spaces.push(space);
  for (const space of spaces) {
    const code = countryCodes[space.loc?.country]?.code.toUpperCase();
    if (!code || typeof space.loc.lat !== 'number' || typeof space.loc.long !== 'number') continue;
    add(countries, code, { country: space.loc.country, states: new Map() }, space);
    if (WITH_STATES.has(code) && space.region) add(countries.get(code).states, space.region, {}, space);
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

const width = group => BADGE + PILL + String(group.spaces.length).length * DIGIT;

/** Freier Abstand zweier Rechtecke (Mitte, Breite, Höhe); negativ = sie überdecken sich */
const gap = (a, b) => Math.max(Math.abs(a.x - b.x) - (a.w + b.w) / 2, Math.abs(a.y - b.y) - (a.h + b.h) / 2);
const DIRECTIONS = [[0, -1], [-1, 0], [0, 1], [1, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]];

/** Nächste freie Stelle um den eigenen Ort; gibt es in einem Ring mehrere, die mit dem meisten Platz @param {any} box @param {any[]} taken */
function freeSpot(box, taken) {
  const clearance = at => taken.reduce((least, other) => Math.min(least, gap(at, other)), Infinity);
  let best = { ...box, room: clearance(box) };
  for (let ring = 1; ring <= RINGS && best.room < GAP; ring++) {
    for (const [dx, dy] of DIRECTIONS) {
      const at = { ...box, x: box.x + dx * ring * (box.w / 2), y: box.y + dy * ring * (box.h / 2 + 4) };
      const room = clearance(at);
      if (room > best.room) best = { ...at, room };
    }
  }
  return best;
}

/** Nur das europäische Stammland zählt zu den Grenzen (sonst reichte Frankreich bis Übersee, Spanien bis zu den Kanaren) */
const inEurope = ([long, lat]) => lat > 34 && lat < 72 && long > -11 && long < 41;

/** Alle Grenzpunkte als [Breite, Länge] @param {{ type: string, coordinates: any[] }[]} geometries */
export function borderPoints(geometries) {
  const rings = geometries.flatMap(g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)).map(polygon => polygon[0]);
  return rings.filter(ring => inEurope(ring[0])).flatMap(ring => ring.map(([long, lat]) => [lat, long]));
}

/**
 * Was bei diesem Maßstab steht: je Land seine Regionen, wenn sie Platz haben, sonst die höhere Ebene (das Land); haben auch die Länder keinen Platz, Europa. Keine Marke verdeckt einen Kreis,
 * einen Pin oder eine andere Marke, solange in der Nähe Platz ist.
 * @param {ReturnType<typeof groupsOf>} countries @param {(latlng: number[]) => { x: number, y: number }} project
 * @param {{ x: number, y: number, w: number, h: number }[]} [obstacles] Kreise und Pins (Mitte, Breite, Höhe)
 * @param {string | null} [open] gerade betretene Ebene: 'EU' zeigt die Länder, ein Länderkürzel seine Regionen, auch wenn es eng ist
 */
export function layoutOf(countries, project, obstacles = [], open = null) {
  const at = group => { const { x, y } = project(group.latlng); return { group, x, y, w: width(group), h: HEIGHT }; };
  const crowded = marks => marks.reduce((n, a, i) => n + marks.slice(i + 1).filter(b => gap(a, b) < 0).length, 0) > MAX_OVERLAPS;
  const entered = open === 'EU' || countries.some(c => c.code === open);
  const items = !entered && crowded(countries.map(at)) ? [at(europeOf(countries))] : countries.flatMap(country => {
    const states = country.states.map(at);
    const split = states.length && open !== 'EU' && (open === country.code || !crowded(states));
    return split ? states : [at(country)];
  });
  const taken = [...obstacles];
  return items.sort((a, b) => b.group.spaces.length - a.group.spaces.length).map(item => {
    const spot = freeSpot(item, taken);
    taken.push(spot);
    return spot;
  });
}

/**
 * @param {any} app appContext, Phase „app“
 * @param {{ countries: Record<string, { code: string }>, css: Promise<unknown>, touch: boolean, recordStep: (map: any, enter: () => void, undo?: () => void) => void,
 *   openGroup: (group: { latlngs: any[], ids: number[], mark: { html: string, name: string, code: string, up: () => void }, leave: () => void, undo?: () => void, bounds: any }) => void }} deps
 */
export async function initRegions(app, deps) {
  const map = app.map, searchFilter = app.searchHeader.searchFilter;
  const json = url => fetch(url).then(r => r.json());
  const [names, shapes] = await Promise.all([json('data/region-names.json'), json('data/region-shapes.json'), deps.css]);
  map.createPane('regions').style.zIndex = '650';   // über den Pins (600)
  map.createPane('regionShape').style.zIndex = '450';   // Grenze: über der Karte, unter Schein und Pins
  const layer = L.layerGroup().addTo(map);

  const europeName = () => new Intl.DisplayNames(app.i18n.currentLang, { type: 'region' }).of('150');   // 150 = Europa (UN M.49), Namen aus CLDR
  const nameOf = group => (group.europe ? europeName() : group.country ? app.i18n.get(`countries.${group.country}`) || group.country
    : names[app.i18n.currentLang]?.[group.code] ?? names.en[group.code] ?? group.code);
  /** Das Zeichen einer Gruppe, auf der Karte und im Filter-Chip dasselbe: Flagge (libs/flag-icons) oder Kürzel */
  const badge = group => (group.country || group.europe ? `<span class="fi fi-${group.code.toLowerCase()} regio-badge"></span>` : `<b class="regio-badge regio-code">${group.code.split('-')[1]}</b>`);
  /** Was die Liste zeigt; in einem Kreis bzw. einer Region nur deren Spaces */
  const shown = () => { const ids = searchFilter.lastFilteredIds, circle = searchFilter.circle; return app.locations.filter(s => (!ids || ids.has(s.ID)) && (!circle || circle.has(s.ID))); };

  const codeOfCountry = name => deps.countries[name]?.code.toUpperCase();
  const countryOf = code => Object.keys(deps.countries).find(name => codeOfCountry(name) === code);
  const allCodes = () => groupsOf(app.locations, deps.countries).map(c => c.code);
  /** Ausschnitt, der die Grenzen dieser Länder oder Regionen ganz zeigt @param {string[]} codes */
  function borders(codes) {
    const bounds = L.latLngBounds(borderPoints(codes.map(code => shapes[code]).filter(Boolean)));
    return { bounds, ...app.searchHeader.zoomManager.fitView(bounds, null, CLOSEST) };
  }
  /** @param {string[]} codes */
  function flyInto(codes) {
    const { bounds, center, zoom } = borders(codes);
    app.searchHeader.zoomManager.cancelAutoZoom();
    app.searchHeader.zoomManager.flyToArea(bounds, null, center, zoom);
  }

  /** Die betretene Ebene, abgelesen aus Filter und Maßstab: ein gewähltes Land ab seinem Grenz-Ausschnitt, Europa genau dort */
  function entered() {
    const country = codeOfCountry(app.searchHeader.filters.active('country')[0]);
    if (app.searchHeader.searchFilter.circle) return null;
    const code = country ?? 'EU', { zoom } = borders(country ? [country] : allCodes()), now = map.getZoom();
    return now >= zoom - 0.5 && (country || now <= zoom + 0.5) ? code : null;
  }

  // Eine Ebene hinauf, wenn der Chip weggenommen wird (CategoryFilters bzw. leaveCircle rufen das)
  app.regions = { up: () => flyInto(allCodes()) };

  function open(group) {
    highlight(null);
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
    if (shapes[code]) target.addLayer(L.geoJSON(shapes[code], { pane: 'regionShape', interactive: false, style: { className } }));
  }
  const hover = L.layerGroup().addTo(map), edges = L.layerGroup().addTo(map);
  /** @param {string | null} code */
  function highlight(code) {
    hover.clearLayers();
    if (code) draw(hover, code, 'regio-shape');
  }
  /** Alle Grenzen, solange Marken stehen (die gewählte Region auch danach): Länder dick, Regionen darin dünner @param {string[]} codes */
  function outline(codes) {
    edges.clearLayers();
    map.getContainer().style.setProperty('--regio-line', `${2 ** (map.getZoom() - LINE_ZOOM)}px`);   // wächst genau wie der Maßstab
    for (const code of new Set(codes)) draw(edges, code, code.includes('-') ? 'regio-edge' : 'regio-edge regio-edge-country');
  }
  /** Kürzel zum Chip einer Region oder eines Landes @param {Element} chip */
  const codeOf = chip => (chip.getAttribute('data-category') === 'country'
    ? deps.countries[chip.getAttribute('data-value')]?.code.toUpperCase() : searchFilter.circle?.mark?.code);
  const CHIPS = '.filter-pill[data-category="country"], .filter-pill[data-category="circle"]';
  document.addEventListener('mouseover', e => { const chip = /** @type {Element} */ (e.target).closest?.(CHIPS); if (chip) highlight(codeOf(chip)); });
  document.addEventListener('mouseout', e => {
    const chip = /** @type {Element} */ (e.target).closest?.(CHIPS);
    if (chip && !chip.contains(/** @type {Node} */ (e.relatedTarget))) highlight(null);
  });

  function marker({ group, x, y }) {
    const n = group.spaces.length;
    const html = `<span class="regio-pin">${badge(group)}<span class="regio-count">${n}</span><span class="visually-hidden"> ${app.i18n.spacesWord(n)}, ${nameOf(group)}</span></span>`;
    const m = L.marker(map.containerPointToLatLng([x, y]), { pane: 'regions', riseOnHover: true, icon: L.divIcon({ className: 'regio-marker', html, iconSize: [0, 0] }) });
    // Langer Name links vor der Flagge, dazu die Grenze
    if (!deps.touch) m.bindTooltip(nameOf(group), { direction: 'left', offset: [-width(group) / 2 - 2, 0], className: 'regio-tip' });
    m.on('mouseover', () => highlight(group.code));
    m.on('mouseout', () => highlight(null));
    m.on('click', () => open(group));
    return m;
  }

  /** Was die Cluster-Gruppe gerade zeichnet (Kreise und Pins) als belegte Rechtecke */
  const drawn = () => app.clusterGroup._featureGroup.getLayers().map(l => {
    const { iconSize: [w, h], iconAnchor: [ax, ay] = [w / 2, h / 2] } = (l._iconObj ?? l.options.icon).options, p = map.latLngToContainerPoint(l.getLatLng());   // Kreise: _iconObj
    return { x: p.x - ax + w / 2, y: p.y - ay + h / 2, w, h };
  });

  /** Der Kartenrand zählt auch als belegt, sonst wichen Marken aus dem Bild hinaus */
  function walls() {
    const { x: w, y: h } = map.getSize(), far = 4000;
    return [[-far / 2, h / 2, far, far], [w + far / 2, h / 2, far, far], [w / 2, -far / 2, far, far], [w / 2, h + far / 2, far, far]].map(([x, y, bw, bh]) => ({ x, y, w: bw, h: bh }));
  }

  function render() {
    const level = entered();
    const on = map.getZoom() < CLUSTERS_FROM || (!!level && level !== 'EU' && map.getZoom() <= borders([level]).zoom + 0.5);   // kleine Länder passen erst nah ganz hinein
    map.getContainer().classList.toggle('regio-on', on);
    layer.clearLayers();
    highlight(null);
    const items = on ? layoutOf(groupsOf(shown(), deps.countries), latlng => map.latLngToContainerPoint(latlng), [...drawn(), ...walls()], level) : [];
    for (const item of items) layer.addLayer(marker(item));
    const chosen = searchFilter.circle?.mark?.code;
    outline([...items.flatMap(({ group }) => group.codes ?? [group.code.split('-')[0], group.code]), ...(chosen ? [chosen] : [])]);
  }

  map.on('zoomend', render);
  app.clusterGroup.on('animationend', render);   // erst dann stehen die neuen Kreise allein
  document.addEventListener('filterResultsChanged', () => requestAnimationFrame(render));
  document.addEventListener('languageChanged', () => requestAnimationFrame(render));
  render();
}
