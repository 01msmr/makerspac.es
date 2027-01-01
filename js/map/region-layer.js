// region-layer.js — Probe hinter ?regio=1 bzw. /regio: weit draußen zeigen Länder (Flagge) und Regionen (Kürzel, ISO 3166-2) ihre Anzahl
// über den gewohnten Kreisen und Pins; ab CLUSTERS_FROM stehen nur noch diese. Ein Tipp ist ein Filter wie Kreis oder Land.
// Ohne den Schalter wird die Datei nie geladen. Keine Importe: alles kommt als `deps`, sonst zerschnitte der Bau das Startpaket.

export const CLUSTERS_FROM = 8;   // ab dieser Zoomstufe keine Marken mehr, nur Kreise und Pins
/** Länder, deren Regionen Buchstaben-Kürzel haben (Österreichs AT-1 … AT-9 sagen nichts: dort bleibt die Flagge) */
const WITH_STATES = new Set(['DE', 'CH']);
const HEIGHT = 22, BADGE = 32, DIGIT = 8, PILL = 14, MAX_OVERLAPS = 1, GAP = 2, RINGS = 4, CLOSEST = 11;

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
 * Was bei diesem Maßstab steht: je Land seine Regionen, wenn sie Platz haben, sonst die höhere Ebene (das Land). Keine Marke verdeckt einen Kreis,
 * einen Pin oder eine andere Marke, solange in der Nähe Platz ist.
 * @param {ReturnType<typeof groupsOf>} countries @param {(latlng: number[]) => { x: number, y: number }} project
 * @param {{ x: number, y: number, w: number, h: number }[]} [obstacles] Kreise und Pins (Mitte, Breite, Höhe)
 */
export function layoutOf(countries, project, obstacles = []) {
  const at = group => { const { x, y } = project(group.latlng); return { group, x, y, w: width(group), h: HEIGHT }; };
  const items = countries.flatMap(country => {
    const states = country.states.map(at);
    const crowded = states.reduce((n, a, i) => n + states.slice(i + 1).filter(b => gap(a, b) < 0).length, 0) > MAX_OVERLAPS;
    return states.length && !crowded ? states : [at(country)];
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
 *   openGroup: (group: { latlngs: any[], ids: number[], mark: { html: string, name: string, code: string } }) => void }} deps
 */
export async function initRegions(app, deps) {
  const map = app.map, searchFilter = app.searchHeader.searchFilter;
  const [names] = await Promise.all([fetch('data/region-names.json').then(r => r.json()), deps.css]);
  map.createPane('regions').style.zIndex = '650';   // über den Pins (600)
  map.createPane('regionShape').style.zIndex = '450';   // Grenze: über der Karte, unter Schein und Pins
  const layer = L.layerGroup().addTo(map);

  const nameOf = group => (group.country ? app.i18n.get(`countries.${group.country}`) || group.country
    : names[app.i18n.currentLang]?.[group.code] ?? names.en[group.code] ?? group.code);
  /** Das Zeichen einer Gruppe, auf der Karte und im Filter-Chip dasselbe: Flagge (libs/flag-icons) oder Kürzel */
  const badge = group => (group.country ? `<span class="fi fi-${group.code.toLowerCase()} regio-badge"></span>` : `<b class="regio-badge regio-code">${group.code.split('-')[1]}</b>`);
  const shown = () => { const ids = searchFilter.lastFilteredIds; return ids ? app.locations.filter(s => ids.has(s.ID)) : app.locations; };

  function open(group) {
    highlight(null);
    const latlngs = group.spaces.map(s => L.latLng(s.loc.lat, s.loc.long));
    const { filters, zoomManager } = app.searchHeader;
    if (!group.country) return deps.openGroup({ latlngs, ids: group.spaces.map(s => s.ID), mark: { html: badge(group), name: nameOf(group), code: group.code } });
    // Über die Marke betreten = ein Schritt für „‹“ (über die Filterleiste gewählt: nur ein Filter, kein Schritt)
    const before = filters.active('country')[0];
    if (before !== group.country) {
      return deps.recordStep(map, () => filters.select('country', group.country), () => (before ? filters.select('country', before) : filters.clear('country')));
    }
    // Land schon gewählt, aber seine Regionen haben noch keinen Platz: näher heran
    const bounds = L.latLngBounds(latlngs), { center, zoom } = zoomManager.fitView(bounds, latlngs, CLOSEST);
    deps.recordStep(map, () => zoomManager.flyToArea(bounds, latlngs, center, Math.max(zoom, map.getZoom() + 1)));
  }

  // Grenze der Region unter der Maus (Natural Earth, erst beim ersten Gebrauch geladen)
  let shapes, wanted = null;
  /** @type {any} */ let outline = null;
  async function highlight(code) {
    wanted = code;
    outline?.remove();
    outline = null;
    if (!code) return;
    const geometry = (await (shapes ??= fetch('data/region-shapes.json').then(r => r.json())))[code];
    if (wanted !== code || !geometry) return;
    outline?.remove();
    outline = L.geoJSON(geometry, { pane: 'regionShape', interactive: false, style: { className: 'regio-shape' } }).addTo(map);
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
    const on = map.getZoom() < CLUSTERS_FROM && !searchFilter.circle;   // in einem Kreis bzw. einer Region: die gewohnten Pins
    map.getContainer().classList.toggle('regio-on', on);
    layer.clearLayers();
    highlight(null);
    if (on) for (const item of layoutOf(groupsOf(shown(), deps.countries), latlng => map.latLngToContainerPoint(latlng), drawn())) layer.addLayer(marker(item));
  }

  map.on('zoomend', render);
  app.clusterGroup.on('animationend', render);   // erst dann stehen die neuen Kreise allein
  document.addEventListener('filterResultsChanged', () => requestAnimationFrame(render));
  document.addEventListener('languageChanged', () => requestAnimationFrame(render));
  render();
}
