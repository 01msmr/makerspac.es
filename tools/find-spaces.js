// tools/find-spaces.js — sucht in OpenStreetMap Werkstätten, die noch nicht auf der Karte sind. Schreibt nur eine Kandidatenliste, ändert keine Daten.
// Aufruf: node tools/find-spaces.js [--out <Ordner>] [PL CZ …]      Quelle: © OpenStreetMap-Mitwirkende (ODbL)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://overpass-api.de/api/interpreter';
const AGENT = 'space-directory-search/1.0';
const NEAR_M = 250;

export const COUNTRIES = {
  PL: 'Poland', CZ: 'Czechia', NL: 'Netherlands', BE: 'Belgium', LU: 'Luxembourg', DK: 'Denmark',
  FR: 'France', CH: 'Switzerland', AT: 'Austria', IT: 'Italy', ES: 'Spain',
};

export const query = code => `[out:json][timeout:180];
area["ISO3166-1"="${code}"][admin_level=2]->.a;
(
  nwr["leisure"="hackerspace"](area.a);
  nwr["name"~"fab ?lab|maker ?space|hacker ?space",i](area.a);
);
out center tags;`;

const hostOf = url => { try { return new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
/** Gemeinsame Seiten sagen nichts darüber, ob zwei Einträge derselbe Ort sind */
const SHARED_HOSTS = /(^|\.)(facebook|instagram|meetup|github|google|fablabs|wikipedia|linktr)\./;
const plain = name => String(name).toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');

export function distanceMeters(a, b) {
  const rad = d => d * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/** OSM-Element → Kandidat, oder null (ohne Namen, stillgelegt, offensichtlich kein Ort zum Werken) */
export function candidate(element, country) {
  const tags = element.tags || {}, lat = element.lat ?? element.center?.lat, lon = element.lon ?? element.center?.lon;
  if (!tags.name || lat == null || lon == null) return null;
  if (Object.keys(tags).some(k => /^(disused|abandoned|was|demolished):/.test(k)) || tags.disused === 'yes') return null;
  if (tags.highway || tags.public_transport || tags.railway) return null;
  return {
    country, name: tags.name, lat: +lat.toFixed(6), lon: +lon.toFixed(6),
    city: tags['addr:city'] || '', plz: tags['addr:postcode'] || '',
    street: [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' '),
    website: tags.website || tags['contact:website'] || tags.url || '',
    osm: `https://www.openstreetmap.org/${element.type}/${element.id}`,
    tagged: tags.leisure === 'hackerspace',   // ausdrücklich als Hackerspace eingetragen, nicht nur dem Namen nach
  };
}

/** Schon auf der Karte? Gleiche eigene Website, oder ganz nah, oder gleicher Name in derselben Gegend */
export function known(c, locations) {
  const host = hostOf(c.website);
  return locations.some(l => {
    const here = { lat: l.loc.lat, lon: l.loc.long }, d = distanceMeters(c, here);
    if (host && !SHARED_HOSTS.test(host) && hostOf(l.link?.url || '') === host && d < 20000) return true;
    return d < NEAR_M || (d < 20000 && plain(l.name) === plain(c.name));
  });
}

/** Doppelt in OSM (Punkt und Gebäude): nur der erste, mit Website bevorzugt */
export function unique(list) {
  const out = [];
  for (const c of list.toSorted((a, b) => Number(!!b.website) - Number(!!a.website))) {
    if (!out.some(o => distanceMeters(o, c) < NEAR_M && (plain(o.name).includes(plain(c.name)) || plain(c.name).includes(plain(o.name))))) out.push(c);
  }
  return out.toSorted((a, b) => a.country.localeCompare(b.country) || a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
}

async function overpass(code) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(API, { method: 'POST', headers: { 'User-Agent': AGENT }, body: new URLSearchParams({ data: query(code) }), signal: AbortSignal.timeout(200000) });
    if (res.ok) {
      const json = await res.json();
      if (!json.remark) return json.elements;
      if (attempt >= 3) throw new Error(json.remark);
    } else if (attempt >= 3) throw new Error(`HTTP ${res.status}`);
    await new Promise(r => setTimeout(r, 30000 * attempt));
  }
}

const cell = s => String(s).replace(/[|\r\n<>[\]]/g, ' ').trim();   // fremder Text: darf die Tabelle nicht sprengen

export function report(found, totals, errors) {
  const rows = Object.entries(COUNTRIES).filter(([, name]) => name in totals || errors[name]);
  return ['# Kandidaten für neue Spaces', '', 'Quelle: © OpenStreetMap-Mitwirkende (ODbL). Ungeprüft: vor dem Eintragen Website ansehen.', '',
    '| Land | in OSM gefunden | davon neu | mit Website |', '|---|---:|---:|---:|',
    ...rows.map(([, name]) => errors[name] ? `| ${name} | Fehler: ${cell(errors[name])} | | |`
      : `| ${name} | ${totals[name]} | ${found.filter(c => c.country === name).length} | ${found.filter(c => c.country === name && c.website).length} |`),
    ...rows.flatMap(([, name]) => {
      const list = found.filter(c => c.country === name);
      return list.length ? ['', `## ${name}`, '', '| Name | Ort | Website | OSM |', '|---|---|---|---|',
        ...list.map(c => `| ${cell(c.name)} | ${cell(c.city)} | ${/^https?:\/\/\S+$/.test(c.website) ? cell(c.website) : cell(hostOf(c.website))} | ${c.osm} |`)] : [];
    }), ''].join('\n');
}

async function main(argv) {
  const out = argv.includes('--out') ? argv.splice(argv.indexOf('--out'), 2)[1] : path.join(ROOT, 'kandidaten');
  const codes = argv.length ? argv : Object.keys(COUNTRIES);
  const locations = JSON.parse(readFileSync(path.join(ROOT, 'locations.json'), 'utf8'));
  const found = [], totals = {}, errors = {};
  for (const code of codes) {
    const country = COUNTRIES[code];
    try {
      const list = (await overpass(code)).map(e => candidate(e, country)).filter(Boolean);
      totals[country] = unique(list).length;
      found.push(...unique(list.filter(c => !known(c, locations))));
    } catch (err) { errors[country] = err.message; }
    console.log(country, errors[country] || `${totals[country]} gefunden, ${found.filter(c => c.country === country).length} neu`);
    await new Promise(r => setTimeout(r, 8000));   // Rücksicht auf den gemeinsamen Dienst
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, 'kandidaten.json'), JSON.stringify(found, null, 1) + '\n');
  writeFileSync(path.join(out, 'kandidaten.md'), report(found, totals, errors));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main(process.argv.slice(2));
