// tools/lib/region-places.js — je Fläche der feste Platz ihrer Marke, einmal beim Bauen gerechnet (der Browser prüft nur noch Marke gegen Marke):
//   at:  [Länge, Breite, Luft] so mittig wie möglich in der eigenen Fläche, nie auf einer eingeschlossenen (Berlin); Luft = Abstand zum Rand in Bildpunkten bei Zoom 0
//   Liegt eine Eingeschlossene mitten in ihrer Umgebung (Berlin), steht die äußere Marke darunter
//   out: [Länge, Breite] Randpunkt links unten, der an keine Nachbarfläche derselben Ebene grenzt: dort darf eine Marke knapp überlappen (fehlt bei Eingeschlossenen)
const GRID = 120, ENOUGH = .7, ACROSS = 2, MIDDLE = .12;

const project = ([long, lat]) => [(long + 180) / 360 * 256, (1 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / Math.PI) * 128];
const unproject = ([x, y]) => [x / 256 * 360 - 180, (Math.atan(Math.exp((1 - y / 128) * Math.PI)) - Math.PI / 4) * 360 / Math.PI];
const inEurope = ([long, lat]) => lat > 34 && lat < 72 && long > -11 && long < 41;
const polygonsOf = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

/** Gerade-ungerade über alle Ringe, Löcher zählen damit nicht */
function inside(rings, x, y) {
  let hit = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

function distance(rings, x, y) {
  let least = Infinity;
  for (const ring of rings) for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1], [bx, by] = ring[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    least = Math.min(least, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return least;
}

const boundsOf = ring => ring.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
const area = ([x1, y1, x2, y2]) => (x2 - x1) * (y2 - y1);

/** @param {Record<string, { type: string, coordinates: any[] }>} shapes Kürzel → Geometrie */
export function placesOf(shapes) {
  const flat = Object.fromEntries(Object.entries(shapes).map(([code, g]) => [code, polygonsOf(g).filter(p => inEurope(p[0][0])).map(p => p.map(ring => ring.map(project)))]));
  /** Dieselbe Ebene: Länder untereinander, Regionen je Land */
  const level = code => (code.includes('-') ? code.split('-')[0] : '');
  const mains = Object.fromEntries(Object.entries(flat).filter(([, polygons]) => polygons.length)
    .map(([code, polygons]) => [code, polygons.map(rings => ({ rings, box: boundsOf(rings[0]) })).sort((a, b) => area(b.box) - area(a.box))[0]]));
  const points = Object.fromEntries(Object.entries(flat).map(([code, polygons]) => [code, new Set(polygons.flat(2).map(String))]));
  /** Fläche → die Eingeschlossene in ihrer Mitte */
  const enclosing = {};
  for (const [code, { box }] of Object.entries(mains)) {
    const hosts = Object.keys(mains).filter(other => other !== code && level(other) === level(code) && [...points[code]].some(point => points[other].has(point)));
    if (!code.includes('-') || hosts.length !== 1) continue;
    const [x1, y1, x2, y2] = mains[hosts[0]].box;
    if (Math.abs((box[0] + box[2]) / 2 - (x1 + x2) / 2) < MIDDLE * (x2 - x1) && Math.abs((box[1] + box[3]) / 2 - (y1 + y2) / 2) < MIDDLE * (y2 - y1)) enclosing[hosts[0]] = code;
  }
  return Object.fromEntries(Object.entries(mains).map(([code, main]) => {
    const [x1, y1, x2, y2] = main.box, cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    const others = Object.entries(flat).filter(([other]) => other !== code && level(other) === level(code))
      .flatMap(([, list]) => list).filter(rings => { const [a, b, c, d] = boundsOf(rings[0]); return a < x2 && c > x1 && b < y2 && d > y1; });
    const spots = [];
    for (let i = 1; i < GRID; i++) for (let j = 1; j < GRID; j++) {
      const x = x1 + (x2 - x1) * i / GRID, y = y1 + (y2 - y1) * j / GRID;
      if (!inside(main.rings, x, y) || others.some(rings => inside(rings, x, y))) continue;
      spots.push({ x, y, room: Math.min(distance(main.rings, x, y), ...others.map(rings => distance(rings, x, y))) });
    }
    const roomiest = spots.reduce((most, s) => Math.max(most, s.room), 0), off = s => (ACROSS * (s.x - cx)) ** 2 + (s.y - cy) ** 2;
    const below = enclosing[code] ? spots.filter(s => s.y > mains[enclosing[code]].box[3]) : spots;
    const widest = below.reduce((most, s) => Math.max(most, s.room), 0);
    const best = below.filter(s => s.room >= ENOUGH * Math.min(widest, roomiest)).sort((a, b) => off(a) - off(b))[0] ?? { x: cx, y: cy, room: 0 };
    const shared = new Set(others.flat(2).map(String));
    const edge = main.rings[0].filter(point => !shared.has(String(point))).sort((a, b) => (a[0] - a[1]) - (b[0] - b[1]))[0];
    const round = n => Math.round(n * 1000) / 1000;
    return [code, { at: [...unproject([best.x, best.y]).map(round), round(best.room)], ...(shared.size && edge ? { out: unproject(edge).map(round) } : {}) }];
  }));
}
