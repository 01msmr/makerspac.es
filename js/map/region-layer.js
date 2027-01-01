// region-layer.js — Probe hinter ?regio=1 bzw. /regio: weit draußen zeigen Länder (Flagge) und Regionen (Kürzel, ISO 3166-2) ihre Anzahl
// statt der Kreise; ab CLUSTERS_FROM gelten die gewohnten Kreise und Pins. Ein Tipp ist ein Filter wie Kreis oder Land.
// Ohne den Schalter wird die Datei nie geladen. Keine Importe: alles kommt als `deps`, sonst zerschnitte der Bau das Startpaket.

export const CLUSTERS_FROM = 8;   // ab dieser Zoomstufe wieder Kreise und Pins
/** Länder, deren Regionen Buchstaben-Kürzel haben (Österreichs AT-1 … AT-9 sagen nichts: dort bleibt die Flagge) */
const WITH_STATES = new Set(['DE', 'CH']);
const HEIGHT = 22, BADGE = 32, DIGIT = 8, PILL = 14, MAX_OVERLAPS = 1, CLOSEST = 11;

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
const overlap = (a, b) => Math.abs(a.x - b.x) < (width(a.group) + width(b.group)) / 2 && Math.abs(a.y - b.y) < HEIGHT;

/**
 * Was bei diesem Maßstab steht: je Land seine Regionen, wenn sie Platz haben, sonst die höhere Ebene (das Land); einzelne Überschneidungen werden auseinandergeschoben.
 * @param {ReturnType<typeof groupsOf>} countries @param {(latlng: number[]) => { x: number, y: number }} project
 */
export function layoutOf(countries, project) {
  const at = group => { const { x, y } = project(group.latlng); return { group, x, y }; };
  const items = countries.flatMap(country => {
    const states = country.states.map(at);
    const crowded = states.reduce((n, a, i) => n + states.slice(i + 1).filter(b => overlap(a, b)).length, 0) > MAX_OVERLAPS;
    return states.length && !crowded ? states : [at(country)];
  });
  for (let round = 0; round < 4; round++) {
    items.forEach((a, i) => items.slice(i + 1).forEach(b => {
      if (!overlap(a, b)) return;
      const push = (HEIGHT - Math.abs(a.y - b.y)) / 2 + 1, [top, bottom] = a.y <= b.y ? [a, b] : [b, a];
      top.y -= push; bottom.y += push;
    }));
  }
  return items;
}

/**
 * @param {any} app appContext, Phase „app“
 * @param {{ countries: Record<string, { code: string }>, css: Promise<unknown>, touch: boolean, openGroup: (group: { latlngs: any[], ids: number[], mark: { html: string, name: string } }) => void }} deps
 */
export async function initRegions(app, deps) {
  const map = app.map, searchFilter = app.searchHeader.searchFilter;
  const [names] = await Promise.all([fetch('data/region-names.json').then(r => r.json()), deps.css]);
  map.createPane('regions').style.zIndex = '600';
  const layer = L.layerGroup().addTo(map);

  const nameOf = group => (group.country ? app.i18n.get(`countries.${group.country}`) || group.country
    : names[app.i18n.currentLang]?.[group.code] ?? names.en[group.code] ?? group.code);
  /** Das Zeichen einer Gruppe, auf der Karte und im Filter-Chip dasselbe: Flagge (libs/flag-icons) oder Kürzel */
  const badge = group => (group.country ? `<span class="fi fi-${group.code.toLowerCase()} regio-badge"></span>` : `<b class="regio-badge regio-code">${group.code.split('-')[1]}</b>`);
  const shown = () => { const ids = searchFilter.lastFilteredIds; return ids ? app.locations.filter(s => ids.has(s.ID)) : app.locations; };

  function open(group) {
    const latlngs = group.spaces.map(s => L.latLng(s.loc.lat, s.loc.long));
    const { filters, zoomManager } = app.searchHeader;
    if (!group.country) return deps.openGroup({ latlngs, ids: group.spaces.map(s => s.ID), mark: { html: badge(group), name: nameOf(group) } });
    if (!filters.active('country').includes(group.country)) return filters.select('country', group.country);
    // Land schon gewählt, aber seine Regionen haben noch keinen Platz: näher heran
    const bounds = L.latLngBounds(latlngs), { center, zoom } = zoomManager.fitView(bounds, latlngs, CLOSEST);
    zoomManager.flyToArea(bounds, latlngs, center, Math.max(zoom, map.getZoom() + 1));
  }

  function marker({ group, x, y }) {
    const n = group.spaces.length;
    const html = `<span class="regio-pin">${badge(group)}<span class="regio-count">${n}</span><span class="visually-hidden"> ${app.i18n.spacesWord(n)}, ${nameOf(group)}</span></span>`;
    const m = L.marker(map.containerPointToLatLng([x, y]), { pane: 'regions', riseOnHover: true, icon: L.divIcon({ className: 'regio-marker', html, iconSize: [0, 0] }) });
    if (!deps.touch) m.bindTooltip(nameOf(group), { direction: 'top', offset: [0, -14], className: 'regio-tip' });
    m.on('click', () => open(group));
    return m;
  }

  function render() {
    const on = map.getZoom() < CLUSTERS_FROM && !searchFilter.circle;   // in einem Kreis bzw. einer Region: die gewohnten Pins
    map.getContainer().classList.toggle('regio-on', on);
    layer.clearLayers();
    if (on) for (const item of layoutOf(groupsOf(shown(), deps.countries), latlng => map.latLngToContainerPoint(latlng))) layer.addLayer(marker(item));
  }

  map.on('zoomend', render);
  document.addEventListener('filterResultsChanged', () => requestAnimationFrame(render));
  document.addEventListener('languageChanged', () => requestAnimationFrame(render));
  render();
}
