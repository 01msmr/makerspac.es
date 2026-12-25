// tools/enrich-newspace-issues.js — füllt offene „Neuer Space:“-Issues (Reiter „Kandidaten“) mit allem, was öffentlich zu finden ist:
// SpaceAPI-Verzeichnis, OpenStreetMap (start_date) und die eigene Website (Werkstätten, Treffen, Gründung, Kalender, SpaceAPI-Link) —
// mit denselben Erkennungen wie die Crawler. Füllt NUR leere Felder, nennt sie unter „found“, fasst freigegebene Issues nicht an.
// Läuft als Workflow (enrich-newspace.yml), weil dort jede Website erreichbar ist.
//
// Usage: node tools/enrich-newspace-issues.js [--apply] [--limit N] [--force]

import { execFileSync } from 'child_process';
import { pathToFileURL } from 'url';
import { parseNewSpaceIssue, newSpaceBody, cleanSpaceData, initNumber, NEW_LABEL } from '../admin/admin-lib.js';
import { calculateDistance } from '../js/shared/place.js';
import { crawlSpace as crawlWorkshops, calcConfidence } from './workshop-crawler.js';
import { crawlSpace as crawlWeekly } from './weekly-crawler.js';

const DIRECTORY_URL = 'https://raw.githubusercontent.com/SpaceApi/directory/master/directory.json';
const OSM_URL = 'https://api.openstreetmap.org/api/0.6';
const REPO_API = 'repos/{owner}/{repo}/issues';
const AGENT = { 'User-Agent': 'makerspaces-crawler/1.0 (https://makerspac.es; data enrichment)' };
const PARALLEL = 8;

const hostOf = url => { try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
const SHARED_HOSTS = /(^|\.)(facebook|instagram|meetup|google|wordpress|github|gitlab|wixsite)\.(com|io)$/;   // gemeinsame Adresse sagt nichts

// Allerweltswörter sagen nicht, ob zwei Namen denselben Space meinen
const GENERIC = /^(hackerspace|hacker|space|makerspace|maker|fablab|fab|lab|hacklab|the)$/;
const nameWords = name => String(name).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1 && !GENERIC.test(w));
const sharesName = (a, b) => nameWords(a).some(w => nameWords(b).includes(w));

/** Eintrag im SpaceAPI-Verzeichnis: gleiche Website, oder einziger im Umkreis von 100 m mit ähnlichem Namen (sonst ist es der Nachbar) */
export function matchDirectory(data, entries) {
  const host = hostOf(data.website), valid = entries.filter(e => typeof e.data?.space === 'string');
  if (host && !SHARED_HOSTS.test(host)) {
    const same = valid.filter(e => hostOf(e.data.url) === host);
    if (same.length === 1) return same[0];
  }
  const near = valid.filter(e => calculateDistance(data.lat, data.long, e.data.location?.lat, e.data.location?.lon) <= 0.1);
  return near.length === 1 && sharesName(data.name, near[0].data.space) ? near[0] : null;
}

const CALENDAR_HOST = /calendar\.google\.com|meetup\.com\/[^/]+|pretix\.|\/apps\/calendar\/p\//i;
const CALENDAR_PATH = /\/(kalender|calendar|termine|events?|veranstaltungen|agenda|calendrier|calendario|agenda-2\d{3})\/?$/i;

/** Kalender- und SpaceAPI-Adresse, die die Startseite selbst verlinkt */
export function findLinks(html, pageUrl) {
  let events = '', ownEvents = '', spaceapi = '';
  for (const [, href] of html.matchAll(/(?:href|src)\s*=\s*["']([^"'<>\s]+)["']/gi)) {
    let url;
    try { url = new URL(href.replace(/&amp;/g, '&'), pageUrl); } catch { continue; }
    if (!/^https?:$/.test(url.protocol) || !calendarPage(url.href)) continue;
    if (!spaceapi && /space-?api[^/]*\.json$|\/space-?api\/?$/i.test(url.pathname)) spaceapi = url.href;
    else if (!events && CALENDAR_HOST.test(url.href) && !/\/embed\.js/.test(url.pathname)) events = url.href;
    else if (!ownEvents && hostOf(url.href) === hostOf(pageUrl) && CALENDAR_PATH.test(url.pathname)) ownEvents = url.href;
  }
  return { events: events || ownEvents, spaceapi };
}

const LABELS = { workshops: 'Werkstätten', weekday: 'Treffen', init: 'Gründung', events: 'Kalender', spaceapi: 'SpaceAPI' };

/** Nur leere Felder füllen; was dazukam, steht unter „found“ */
export function mergeFound(data, found) {
  const d = cleanSpaceData(data), added = [];
  const take = (key, values) => {
    const empty = key === 'workshops' ? !d.workshops.length : !d[key];
    if (!empty || !Object.values(values).every(v => String(v).length)) return;
    Object.assign(d, values);
    added.push(LABELS[key]);
  };
  if (found.workshops?.length) take('workshops', { workshops: found.workshops });
  if (found.weekly) take('weekday', { weekday: String(found.weekly.weekday), time: String(found.weekly.time).padStart(4, '0').replace(/(\d\d)$/, ':$1') });
  if (found.init) take('init', { init: String(found.init) });
  if (found.events) take('events', { events: found.events });
  if (found.spaceapi) take('spaceapi', { spaceapi: found.spaceapi });
  return { data: cleanSpaceData({ ...d, found: [...new Set([...d.found, ...added])] }), added };
}

async function getJson(url, init = {}) {
  try {
    const res = await fetch(url, { ...init, headers: { ...AGENT, ...init.headers }, signal: AbortSignal.timeout(init.timeout || 10000) });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

/** 20 Anfragen gleichzeitig */
async function pool(items, size, work) {
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (next < items.length) await work(items[next++]); }));
}

async function loadDirectory() {
  const entries = Object.values(await getJson(DIRECTORY_URL) || {}).map(endpoint => ({ endpoint, data: null }));
  await pool(entries, 20, async e => { e.data = await getJson(e.endpoint); });
  return entries;
}

/** OSM „start_date“ je Objekt-Adresse (offizielle Schnittstelle, 200 Objekte je Anfrage) */
async function loadStartDates(urls) {
  const ids = { node: new Set(), way: new Set(), relation: new Set() }, dates = new Map();
  for (const u of urls) { const m = /openstreetmap\.org\/(node|way|relation)\/(\d+)/.exec(u); if (m) ids[m[1]].add(m[2]); }
  for (const [type, set] of Object.entries(ids)) {
    const list = [...set];
    for (let i = 0; i < list.length; i += 200) {
      const json = await getJson(`${OSM_URL}/${type}s.json?${type}s=${list.slice(i, i + 200).join(',')}`, { timeout: 60000 });
      if (!json) console.log(`OSM nicht erreichbar (${type}) — Gründungsdaten aus OSM fehlen`);
      for (const e of json?.elements || []) if (initNumber(e.tags?.start_date)) dates.set(`https://www.openstreetmap.org/${e.type}/${e.id}`, e.tags.start_date);
    }
  }
  return dates;
}

/** Nur Seiten: eine .ics-Datei würde beim Klick auf der Karte bloß heruntergeladen */
const calendarPage = url => (url && !/^webcal:|\.ics($|\?)/i.test(url) ? url : '');

async function crawl(data, directory, startDates) {
  const found = { init: startDates.get(data.osm) || '' };
  const entry = matchDirectory(data, directory);
  if (entry) Object.assign(found, { spaceapi: entry.endpoint, events: calendarPage(entry.data.feeds?.calendar?.url) });
  if (!/^https?:\/\//.test(data.website)) return found;
  try {
    const res = await fetch(data.website, { headers: AGENT, signal: AbortSignal.timeout(15000) });
    if (!res.ok) { console.log(`   ${data.website}: HTTP ${res.status}`); return found; }
    const links = findLinks(await res.text(), res.url || data.website);
    found.events ||= links.events;
    if (!found.spaceapi && links.spaceapi && typeof (await getJson(links.spaceapi))?.space === 'string') found.spaceapi = links.spaceapi;
    const workshops = await crawlWorkshops({ link: { url: data.website } });
    found.workshops = Object.entries(workshops.detections || {}).filter(([, d]) => calcConfidence(d) === 'high').map(([type]) => type);
    const regular = await crawlWeekly(data.website);
    if (regular.weekly?.confidence === 'high' && regular.weekly.time % 100 % 15 === 0) found.weekly = regular.weekly;   // „20:11“ ist eine verlesene Zahl
    if (regular.init) found.init ||= regular.init.date;
  } catch (err) { console.log(`   ${data.website}: ${err.message.split('\n')[0]}`); }
  return found;
}

const gh = (args, input) => execFileSync('gh', ['api', ...args], { encoding: 'utf8', input, maxBuffer: 1e8, stdio: ['pipe', 'pipe', 'pipe'] });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const has = (issue, name) => (issue.labels || []).some(l => l.name === name);

/** Stand unmittelbar vor dem Schreiben neu holen: inzwischen freigegeben oder geschlossen → in Ruhe lassen */
async function write(number, found, today) {
  for (let attempt = 1; ; attempt++) {
    try {
      const issue = JSON.parse(gh([`${REPO_API}/${number}`]));
      const parsed = parseNewSpaceIssue(issue);
      if (!parsed || issue.state !== 'open' || has(issue, 'ok')) return 'übersprungen';
      const { data, added } = mergeFound(parsed.data, found);
      gh([`${REPO_API}/${number}`, '-X', 'PATCH', '--input', '-', '--silent'], JSON.stringify({ body: newSpaceBody({ ...data, checked: today }) }));
      return added.join(', ') || 'nichts Neues';
    } catch (err) {
      const why = String(err.stderr || err.message).split('\n')[0];
      if (attempt >= 5 || !/rate limit|403|429|50\d/i.test(why)) throw new Error(why);
      await sleep(attempt * 120000);
    }
  }
}

async function main() {
  const argv = process.argv.slice(2), apply = argv.includes('--apply'), force = argv.includes('--force');
  const limit = argv.includes('--limit') ? Number(argv[argv.indexOf('--limit') + 1]) || 0 : 0;
  const open = gh(['--paginate', `${REPO_API}?labels=${NEW_LABEL}&state=open&per_page=100`, '-q', '.[]|@json']).split('\n').filter(Boolean).map(l => JSON.parse(l));
  let todo = open.map(parseNewSpaceIssue).filter(p => p && p.labelled && !p.ok && (force || !p.data.checked));
  if (limit) todo = todo.slice(0, limit);
  console.log(`=== Kandidaten anreichern (${apply ? 'APPLY' : 'Dry-Run'}) — ${todo.length} von ${open.length} ===`);
  if (!todo.length) return;
  const directory = await loadDirectory();
  const startDates = await loadStartDates(todo.map(p => p.data.osm || ''));
  console.log(`SpaceAPI-Verzeichnis: ${directory.filter(e => e.data).length} antworten · OSM-Gründungsdaten: ${startDates.size}`);
  const today = new Date().toISOString().slice(0, 10);
  let done = 0, failed = 0;
  await pool(todo, PARALLEL, async p => {
    const found = await crawl(cleanSpaceData(p.data), directory, startDates);
    try {
      // nichts Neues und schon geprüft → nicht schreiben (spart Anfragen und Benachrichtigungen)
      const { added } = mergeFound(p.data, found);
      const result = apply && (added.length || !p.data.checked) ? await write(p.number, found, today) : added.join(', ') || 'nichts';
      console.log(`${++done}/${todo.length} #${p.number} ${p.data.name}: ${result}`);
    } catch (err) { failed++; console.log(`#${p.number}: ${err.message}`); }
  });
  if (failed) { console.error(`${failed} fehlgeschlagen`); process.exitCode = 1; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => { console.error('Fataler Fehler:', err.message); process.exit(1); });
}
