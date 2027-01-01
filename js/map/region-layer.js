// region-layer.js — Probe hinter ?regio=1 bzw. /regio: weit draußen zeigen Länder (Flagge) und Regionen (Kürzel, ISO 3166-2) ihre Anzahl
// über den gewohnten Kreisen und Pins; ab CLUSTERS_FROM stehen nur noch diese. Ein Tipp ist ein Filter wie Kreis oder Land.
// Ohne den Schalter wird die Datei nie geladen. Keine Importe: alles kommt als `deps`, sonst zerschnitte der Bau das Startpaket.

export const CLUSTERS_FROM = 8;   // ab dieser Zoomstufe keine Marken mehr, nur Kreise und Pins
/** Länder, deren Regionen Buchstaben-Kürzel haben (Österreichs AT-1 … AT-9 sagen nichts: dort bleibt die Flagge) */
const WITH_STATES = new Set(['DE', 'CH']);
const HEIGHT = 22, BADGE = 32, DIGIT = 8, PILL = 14, MAX_OVERLAPS = 1, GAP = 2, RINGS = 4, CLOSEST = 11, LINE_ZOOM = 6;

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

/**
 * Was bei diesem Maßstab steht: je Land seine Regionen, wenn sie Platz haben, sonst die höhere Ebene (das Land); haben auch die Länder keinen Platz, Europa. Keine Marke verdeckt einen Kreis,
 * einen Pin oder eine andere Marke, solange in der Nähe Platz ist.
 * @param {ReturnType<typeof groupsOf>} countries @param {(latlng: number[]) => { x: number, y: number }} project
 * @param {{ x: number, y: number, w: number, h: number }[]} [obstacles] Kreise und Pins (Mitte, Breite, Höhe)
 */
export function layoutOf(countries, project, obstacles = []) {
  const at = group => { const { x, y } = project(group.latlng); return { group, x, y, w: width(group), h: HEIGHT }; };
  const crowded = marks => marks.reduce((n, a, i) => n + marks.slice(i + 1).filter(b => gap(a, b) < 0).length, 0) > MAX_OVERLAPS;
  const items = crowded(countries.map(at)) ? [at(europeOf(countries))] : countries.flatMap(country => {
    const states = country.states.map(at);
    return states.length && !crowded(states) ? states : [at(country)];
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
 *   openGroup: (group: { latlngs: any[], ids: number[], mark: { html: string, name: string, code: string }, leave: () => void, undo?: () => void }) => void }} deps
 */
export async function initRegions(app, deps) {
  const map = app.map, searchFilter = app.searchHeader.searchFilter;
  const [names] = await Promise.all([fetch('data/region-names.json').then(r => r.json()), deps.css]);
  map.createPane('regions').style.zIndex = '650';   // über den Pins (600)
  map.createPane('regionShape').style.zIndex = '450';   // Grenze: über der Karte, unter Schein und Pins
  const layer = L.layerGroup().addTo(map);

  const europeName = () => new Intl.DisplayNames(app.i18n.currentLang, { type: 'region' }).of('150');   // 150 = Europa (UN M.49), Namen aus CLDR
  const nameOf = group => (group.europe ? europeName() : group.country ? app.i18n.get(`countries.${group.country}`) || group.country
    : names[app.i18n.currentLang]?.[group.code] ?? names.en[group.code] ?? group.code);
  /** Das Zeichen einer Gruppe, auf der Karte und im Filter-Chip dasselbe: Flagge (libs/flag-icons) oder Kürzel */
  const badge = group => (group.country || group.europe ? `<span class="fi fi-${group.code.toLowerCase()} regio-badge"></span>` : `<b class="regio-badge regio-code">${group.code.split('-')[1]}</b>`);
  const shown = () => { const ids = searchFilter.lastFilteredIds; return ids ? app.locations.filter(s => ids.has(s.ID)) : app.locations; };

  function open(group) {
    highlight(null);
    const latlngs = group.spaces.map(s => L.latLng(s.loc.lat, s.loc.long));
    const search = app.searchHeader, { filters, zoomManager } = search;
    if (group.europe) {   // ganz oben heißt: kein Land, keine Region
      const bounds = L.latLngBounds(latlngs), target = zoomManager.fitView(bounds, latlngs, CLOSEST);
      const before = filters.active('country')[0], chosen = searchFilter.circle;
      return deps.recordStep(map, () => {
        search.restoreCircle(null);
        if (before) filters.clear('country');
        let zoom = Math.max(target.zoom, map.getZoom() + 1);   // so nah, dass die Länder Platz haben
        const countries = groupsOf(group.spaces, deps.countries);
        while (zoom < CLOSEST && layoutOf(countries, p => map.project(p, zoom))[0].group.europe) zoom += 0.5;
        zoomManager.flyToArea(bounds, latlngs, target.center, zoom);
      }, () => { if (before) filters.select('country', before); search.restoreCircle(chosen); });
    }
    // Es ist immer nur EINE Marke gewählt, Land oder Region; „‹“ stellt die vorige wieder her
    const country = filters.active('country')[0], circle = searchFilter.circle;
    const back = () => {
      if (country) filters.select('country', country); else if (filters.active('country').length) filters.clear('country');
      search.restoreCircle(circle);
    };
    if (!group.country) {
      return deps.openGroup({ latlngs, ids: group.spaces.map(s => s.ID), mark: { html: badge(group), name: nameOf(group), code: group.code },
        leave: () => { if (country) filters.clear('country'); }, undo: country ? back : undefined });
    }
    // Über die Marke betreten = ein Schritt für „‹“ (über die Filterleiste gewählt: nur ein Filter, kein Schritt)
    if (country !== group.country) {
      return deps.recordStep(map, () => { search.restoreCircle(null); filters.select('country', group.country); }, back);
    }
    if (circle) search.restoreCircle(null);
    // Land schon gewählt, aber seine Regionen haben noch keinen Platz: näher heran
    const bounds = L.latLngBounds(latlngs), { center, zoom } = zoomManager.fitView(bounds, latlngs, CLOSEST);
    deps.recordStep(map, () => zoomManager.flyToArea(bounds, latlngs, center, Math.max(zoom, map.getZoom() + 1)));
  }

  // Grenzen (Natural Earth, erst beim ersten Gebrauch geladen): unter der Maus als Fläche, bei aktivem Filter als Linie
  let shapes;
  /** @param {any} target LayerGroup @param {string} code @param {string} className */
  async function draw(target, code, className) {
    const geometry = (await (shapes ??= fetch('data/region-shapes.json').then(r => r.json())))[code];
    if (geometry) target.addLayer(L.geoJSON(geometry, { pane: 'regionShape', interactive: false, style: { className } }));
  }
  const hover = L.layerGroup().addTo(map), edges = L.layerGroup().addTo(map);
  /** @param {string | null} code */
  function highlight(code) {
    hover.clearLayers();
    const now = L.layerGroup().addTo(hover);   // ein später geladenes Ergebnis landet in der schon entfernten Gruppe
    if (code) draw(now, code, 'regio-shape');
  }
  /** Alle Grenzen, solange Marken stehen: Länder dick, Regionen darin dünner @param {any[]} groups was gerade eine Marke hat */
  function outline(groups) {
    edges.clearLayers();
    map.getContainer().style.setProperty('--regio-line', `${2 ** (map.getZoom() - LINE_ZOOM)}px`);   // wächst genau wie der Maßstab
    const now = L.layerGroup().addTo(edges);
    for (const code of new Set(groups.flatMap(g => g.codes ?? [g.code.split('-')[0], g.code]))) draw(now, code, code.includes('-') ? 'regio-edge' : 'regio-edge regio-edge-country');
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

  function render() {
    const on = map.getZoom() < CLUSTERS_FROM;   // auch mit gewählter Marke: so wechselt man direkt zur nächsten
    map.getContainer().classList.toggle('regio-on', on);
    layer.clearLayers();
    highlight(null);
    const items = on ? layoutOf(groupsOf(shown(), deps.countries), latlng => map.latLngToContainerPoint(latlng), drawn()) : [];
    for (const item of items) layer.addLayer(marker(item));
    outline(items.map(item => item.group));
  }

  map.on('zoomend', render);
  app.clusterGroup.on('animationend', render);   // erst dann stehen die neuen Kreise allein
  document.addEventListener('filterResultsChanged', () => requestAnimationFrame(render));
  document.addEventListener('languageChanged', () => requestAnimationFrame(render));
  render();
}
