// tools/dead-site-crawler.js — findet Spaces, deren Website es nicht mehr gibt, und schlägt „deaktivieren“ vor.
// Ergebnis: je Space ein Issue „Deaktiviert: <Name>“ (Label data-update, OHNE ok) mit Grund; geprüft im /admin/ (Reiter „Spaces“), erst danach übernommen.
// Vorgeschlagen wird nur Eindeutiges (GONE), und erst nach DAYS_NEEDED Tagen, die nie direkt aufeinander folgen; je Tag müssen zwei Prüfungen
// dasselbe ergeben. Antwortet die Website dazwischen auch nur einmal, beginnt die Zählung von vorn. Die gezählten Tage stehen in MEMORY_FILE
// (nur im Actions-Cache, nie in git). Störungen (Timeout, Zertifikat, Serverfehler) und umgezogene Adressen stehen nur im Bericht.
// Entscheidung „schon vorgeschlagen?“: crawl-selection.js (kind 'disabled').
//
// Usage: node tools/dead-site-crawler.js                    # Dry-Run (nur Bericht, zählt keinen Tag)
//        node tools/dead-site-crawler.js --create-issues    # Tag zählen, Issues anlegen; eigene offene Vorschläge schließen, deren Website wieder antwortet
//        node tools/dead-site-crawler.js --id 42

import fs from 'fs';
import path from 'path';
import { Resolver } from 'dns/promises';
import { execFileSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import { loadMergedLocations, loadSpaceIssues, decideProposal } from './lib/crawl-selection.js';
import { errorText, mapLimit } from './lib/fetch-pool.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIMEOUT_MS = 20000;
const PARALLEL = 8;
const PAUSE_MS = 120000;   // zwischen erster und zweiter Prüfung
export const DAYS_NEEDED = 5;
const DAY_MS = 86400000;
const MEMORY_FILE = path.join(ROOT, 'dead-sites-memory.json');
const CONTROL = ['denic.de', 'nic.at', 'wikipedia.org'];   // gibt es sicher
const LABEL = 'data-update', PREFIX = 'Deaktiviert:';
const SIGNATURE = 'tools/dead-site-crawler.js';

/** Ergebnis je Website → Text für Bericht und Admin */
export const TEXT = {
  domain: 'Die Domain gibt es nicht mehr',
  noaddress: 'Zur Domain gehört keine Website mehr (kein Namensserver findet eine Adresse)',
  parked: 'Die Domain steht zum Verkauf oder zeigt nur eine Platzhalterseite',
  missing: 'Die Website zeigt nur noch „Seite nicht gefunden“',
  page: 'Diese Unterseite gibt es nicht mehr, die Hauptseite antwortet noch (vielleicht nur umgezogen)',
  moved: 'Unter anderer Schreibweise erreichbar',
  unsure: 'Antwortet nicht richtig (Störung möglich)',
};
/** Eindeutig weg: nur diese Ergebnisse zählen einen Tag */
export const GONE = new Set(['domain', 'noaddress', 'parked', 'missing', 'page']);

const PARKING_HOST = /(^|\.)(sedo|sedoparking|dan|afternic|hugedomains|parkingcrew|bodis|undeveloped|domainmarket|nicsell|above)\.(com|net|de)$/i;
const PARKING_TEXT = /domain (is |may be |ist |steht )?(for sale|zum verkauf|zu verkaufen)|buy this domain|domain kaufen|diese domain (wurde|ist) (registriert|reserviert|geparkt)|this domain (is|has been) (parked|registered)|hier entsteht (eine|in kürze)/i;
const SHORT_PAGE = 3000;   // Platzhalterseiten sind kurz; im langen Text eines Space zählt derselbe Satz nicht

/** @param {{status:number, url:string, html:string}} res @returns {'ok'|'missing'|'parked'|'unsure'} */
export function judge({ status, url, html }) {
  if (status === 404 || status === 410) return 'missing';
  if (status >= 500) return 'unsure';
  if (status >= 400) return 'ok';   // 401/403/429: Server lebt und mag nur keine Automaten
  if (PARKING_HOST.test(new URL(url).hostname)) return 'parked';
  const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  return text.length < SHORT_PAGE && PARKING_TEXT.test(text) ? 'parked' : 'ok';
}

/** Urteil aus den Antworten zweier unabhängiger Namensserver: 'domain' = gibt es nicht, 'noaddress' = eingetragen, aber beide finden keine Adresse, '' = da oder Störung */
export function judgeDns(answers) {
  if (answers.every(a => a === 'ENOTFOUND')) return 'domain';
  return answers.every(a => ['ENOTFOUND', 'ENODATA', 'ESERVFAIL', 'EREFUSED'].includes(a)) ? 'noaddress' : '';
}

async function domainGone(hostname) {
  const answers = await Promise.all(['1.1.1.1', '8.8.8.8'].map(async server => {
    const resolver = new Resolver({ timeout: 5000, tries: 2 });
    resolver.setServers([server]);
    return resolver.resolve4(hostname).catch(() => resolver.resolve6(hostname)).then(() => 'da', e => e.code);
  }));
  return judgeDns(answers);
}

/** @returns {Promise<{state:string, detail:string}>} */
async function probe(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': 'makerspaces-crawler/1.0 (https://makerspac.es; link check)', Accept: 'text/html' } });
    return { state: judge({ status: res.status, url: res.url, html: await res.text() }), detail: `HTTP ${res.status}${res.url !== url ? ` → ${res.url}` : ''}` };
  } catch (error) {
    const gone = await domainGone(new URL(url).hostname);
    return { state: gone || 'unsure', detail: errorText(error) };
  }
}

const withWww = (/** @type {string} */ url) => { const u = new URL(url); u.hostname = u.hostname.startsWith('www.') ? u.hostname.slice(4) : `www.${u.hostname}`; return u.href; };

/** Eine Website prüfen: eingetragene Adresse, sonst mit/ohne www, sonst die Hauptseite */
export async function checkSite(url, ask = probe) {
  const first = await ask(url);
  if (first.state === 'ok') return first;
  const other = withWww(url), second = await ask(other);
  if (second.state === 'ok') return { state: 'moved', detail: other };
  if (first.state === 'missing' && new URL(url).pathname !== '/' && (await ask(new URL('/', url).href)).state === 'ok') return { state: 'page', detail: first.detail };
  return first;
}

/**
 * Gedächtnis eines Space fortschreiben: gezählte Tage (JJJJ-MM-TT), an denen seine Website weg war.
 * Antwortet sie (auch unter anderer Schreibweise) oder ist eine neue Adresse eingetragen → von vorn; bloße Störung → unverändert.
 * @param {{url:string, days:string[]}|undefined} old @param {string} state @param {string} url @param {string} today
 * @returns {{url:string, days:string[]}|undefined}
 */
export function countDay(old, state, url, today) {
  const known = old?.url === url ? old : undefined;
  if (state === 'unsure') return known;
  if (!GONE.has(state)) return undefined;
  const days = known?.days ?? [];
  const last = days.at(-1);
  return { url, days: last && Date.parse(today) - Date.parse(last) < 2 * DAY_MS ? days : [...days, today] };
}

/** Issue im Format, das Admin und tools/apply-disabled-issues.js lesen */
export function buildIssue(space, { state, detail }, days) {
  return {
    title: `${PREFIX} ${space.name}`,
    body: `**ID:** ${space.ID}\n**Website:** ${space.link.url}\n**Grund:** ${TEXT[state]} (${detail}), geprüft am ${days.map(d => d.split('-').reverse().join('.')).join(', ')}\n\n\`\`\`json\n{"disabled":true}\n\`\`\`\n\n---\n*Automatisch generiert von ${SIGNATURE} — bitte vor dem Übernehmen prüfen, ob der Space nur umgezogen ist*`,
  };
}

/** Eigene, noch nicht freigegebene Vorschläge, deren Website wieder antwortet */
export const outdated = (issues, state) => (state === 'ok' ? issues.filter(i => i.state === 'OPEN' && i.body.includes(SIGNATURE) && !(i.labels || []).some(l => l.name === 'ok')) : []);

const gh = (...args) => execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });

async function main() {
  const args = process.argv.slice(2), create = args.includes('--create-issues');
  const id = args.includes('--id') ? parseInt(args[args.indexOf('--id') + 1], 10) : 0;
  const spaces = loadMergedLocations(ROOT).filter(s => s.link?.url && (!id || s.ID === id));
  const issues = loadSpaceIssues({ label: LABEL, prefix: PREFIX, required: create, root: ROOT });
  console.log(`=== Tote Websites ===\n${spaces.length} Spaces, Modus: ${create ? 'Issues anlegen' : 'Dry-Run'}\n`);

  // Gegenprobe: In einem gefilterten Netz (z. B. Claude-Cloud-Sitzung) heißt es für jede gesperrte Domain „gibt es nicht“
  if ((await Promise.all(CONTROL.map(domainGone))).some(Boolean)) throw new Error(`Von hier ist nicht jede bekannte Domain auffindbar (${CONTROL.join(', ')}): Netz gestört oder gefiltert, nichts gezählt`);
  const memory = fs.existsSync(MEMORY_FILE) ? JSON.parse(fs.readFileSync(MEMORY_FILE, 'utf8')) : {};
  const today = new Date().toISOString().slice(0, 10);

  const results = await mapLimit(spaces, PARALLEL, s => checkSite(s.link.url));
  const suspects = spaces.map((space, i) => ({ space, ...results[i] })).filter(r => r.state !== 'ok');
  if (suspects.length) await new Promise(r => setTimeout(r, PAUSE_MS));
  const again = await mapLimit(suspects, PARALLEL, r => checkSite(r.space.link.url));
  const found = suspects.map((r, i) => (again[i].state === r.state ? r : { ...r, state: again[i].state === 'ok' ? 'ok' : 'unsure', detail: `erst ${r.state}, dann ${again[i].state}` })).filter(r => r.state !== 'ok');

  const stateOf = new Map(found.map(r => [r.space.ID, r.state]));
  const next = Object.fromEntries(Object.entries(memory).filter(([key]) => id && Number(key) !== id));   // bei --id bleiben die übrigen stehen
  for (const s of spaces) {
    const entry = countDay(memory[s.ID], stateOf.get(s.ID) ?? 'ok', s.link.url, today);
    if (entry) next[s.ID] = entry;
  }
  if (create) fs.writeFileSync(MEMORY_FILE, JSON.stringify(next));

  const lines = [];
  for (const state of Object.keys(TEXT)) for (const r of found.filter(f => f.state === state)) {
    const days = next[r.space.ID]?.days ?? [];
    let action = GONE.has(state) ? `Tag ${days.length} von ${DAYS_NEEDED}` : 'nur Hinweis';
    if (GONE.has(state) && days.length >= DAYS_NEEDED) {
      const d = decideProposal({ kind: 'disabled', found: true, integrated: null, issues: issues.get(r.space.ID) ?? [] });
      const { title, body } = buildIssue(r.space, r, days.slice(-DAYS_NEEDED));
      action = d.action === 'skip' ? `kein Vorschlag: ${d.reason}` : create ? gh('issue', 'create', '--title', title, '--body', body, '--label', LABEL).trim() : 'würde vorschlagen';
    }
    lines.push(`| ${r.space.ID} | ${r.space.name} | ${r.space.link.url} | ${TEXT[state]} | ${r.detail} | ${action} |`);
  }
  for (const s of spaces) for (const i of outdated(issues.get(s.ID) ?? [], stateOf.get(s.ID) ?? 'ok')) {
    lines.push(`| ${s.ID} | ${s.name} | ${s.link.url} | antwortet wieder | | Vorschlag #${i.number} ${create ? 'geschlossen' : 'würde geschlossen'} |`);
    if (create) gh('issue', 'close', String(i.number), '--comment', 'Die Website antwortet wieder, Vorschlag zurückgezogen.');
  }
  const report = `| ID | Space | Website | Ergebnis | Genauer | Aktion |\n|---|---|---|---|---|---|\n${lines.join('\n')}\n\n${spaces.length} geprüft, ${found.length} auffällig, ${found.filter(r => GONE.has(r.state)).length} eindeutig`;
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(err => { console.error('Fataler Fehler:', err.message); process.exit(1); });
