// tools/workshop-crawler.js - Makerspace Workshop Crawler
// Crawlt Makerspace-Websites nach vorhandenen Werkstätten/Equipment.
//
// Kein API-Aufruf — rein keywordbasiert, mit Evidenz-Sammlung.
//
// Usage:
//   node tools/workshop-crawler.js --research          # Analyse + unbekannte Typen
//   node tools/workshop-crawler.js --research --limit 20
//   node tools/workshop-crawler.js --dry-json          # JSON-Diff in workshop-suggestions.json
//   node tools/workshop-crawler.js --create-issues     # GitHub Issues erstellen
//   node tools/workshop-crawler.js --limit 5           # Nur N Spaces
//   node tools/workshop-crawler.js --id 42             # Nur Space mit ID 42
//   node tools/workshop-crawler.js --missing          # Nur Spaces ohne Werkstätten und ohne offenen Vorschlag
//   node tools/workshop-crawler.js --force             # Auch Spaces mit vorhandenen workshops

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import { WORKSHOP_KEYWORDS } from '../js/data/workshop-keywords.js';
import { mapLimit } from './lib/fetch-pool.js';
import { loadMergedLocations, loadSpaceIssues, decideProposal, closeSuperseded } from './lib/crawl-selection.js';

// Enrichment-Datei
const ENRICHMENT_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'loc-enrichment.json');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// === Konfiguration ===

const TIMEOUT_MS = 15000;
const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 2000;
const PARALLEL_SPACES = 8;          // verschiedene Websites gleichzeitig; je Website bleibt es bei einer Anfrage nach der anderen
const MAX_LINKED_PAGES = 12;        // von der Startseite verlinkte Ausstattungs-Seiten je Space
const MAX_NET_ERRORS = 3;           // so viele Netzfehler in Folge → Website nicht weiter abfragen
const DELAY_BETWEEN_SUBPAGES_MS = 300;
const ISSUE_LABEL = 'workshop-data';

// Sub-Seiten die häufig Equipment/Ausstattung listen
const EQUIPMENT_PATHS = [
  '/ausstattung', '/equipment', '/maschinen', '/werkzeuge', '/werkstatt',
  '/tools', '/geraete', '/infrastruktur', '/technik', '/hardware',
  '/mitmachen', '/about', '/ueber-uns', '/ueber', '/about-us',
  '/raeume', '/raum', '/spaces', '/facilities',
];

// Links der Startseite, die zu Ausstattung/Werkstätten führen (Adresse oder Linktext)
const EQUIPMENT_LINK = /ausstattung|equipment|maschine|machine|werkzeug|werkst[aä]tt|werkstaett|workshop|\btools?\b|ger[aä]te|geraete|infrastruktur|infrastructure|technik|hardware|r[aä]um(e|lichkeiten)|raeume|facilit|labor|\blabs?\b|\bwiki\b|3d.?druck|laser|holz|metall|elektronik|textil|inventar|apparatuur|werkplaats|machinepark|equipamiento|maquinaria|m[aá]quinas|herramientas|taller(es)?\b|instalaciones|attrezzatur|macchinari|strumenti|laboratori|officina|[ée]quipement|outils|atelier|wyposa[zż]enie|sprz[eę]t|maszyny|narz[eę]dzia|pracowni|warsztat|vybaven|d[ií]lny|n[aá]stroje|udstyr|v[aæ]rksted|maskiner|maquines|обладнання|майстерн/i;
// schwächere Hinweise: nur, wenn noch Platz ist
const MAYBE_LINK = /makerspace|fablab|[üu]ber.uns|ueber.uns|about|angebot/i;
const NO_PAGE = /\.(pdf|jpe?g|png|gif|svg|webp|zip|ics|mp[34]|docx?|xlsx?)$|\/(impressum|datenschutz|privacy|login|wp-admin|feed|tags?|category|events?|veranstaltung(en)?|termine?|kalender|calendar|blog|news|aktuelles)\b|\/20\d\d\//i;

// Stichwörter je Workshop-Typ: SSOT in workshop-keywords.js (auch von /admin/ genutzt)

// Kandidaten für noch nicht erfasste Workshop-Typen
// Format: 'label' → { keywords: [...], suggestedId: 'id', description: '...' }
const RESEARCH_CANDIDATES = {
  'casting/molding': {
    suggestedId: 'casting',
    description: 'Gießen, Vakuumguss, Silikonformen',
    keywords: [
      'gießen', 'giessen', 'gussformen', 'vakuumguss', 'vakuum guss',
      'silikonformen', 'silikon formen', 'casting', 'molding', 'moulding',
      'resin casting', 'epoxidharz', 'metallguss',
    ],
  },
  'food lab': {
    suggestedId: 'food',
    description: 'Foodlab, Küche, Kochen',
    keywords: [
      'foodlab', 'food lab', 'küchenstudio', 'küche', 'kochen',
      'food hacking', 'food workshop', 'fermentation',
      'gemeinschaftsküche', 'lehrküche',
    ],
  },
  'glass': {
    suggestedId: 'glass',
    description: 'Glaswerkstatt, Glasschneiden, Glasblase',
    keywords: [
      'glaswerkstatt', 'glas werkstatt', 'glasschneiden', 'glas schneiden',
      'glasblase', 'glasblasen', 'glaskünstler', 'glaskunst',
      'glassblowing', 'glass cutting', 'stained glass',
    ],
  },
  'leather': {
    suggestedId: 'leather',
    description: 'Lederwerkstatt, Lederbearbeitung',
    keywords: [
      'lederwerkstatt', 'leder werkstatt', 'lederbearbeitung',
      'leder verarbeitung', 'sattlerei', 'leder nähen',
      'leatherwork', 'leather craft',
    ],
  },
  'plotter/vinyl': {
    suggestedId: 'plotter',
    description: 'Schneideplotter, Folienschneider (über Textile hinaus)',
    keywords: [
      'schneideplotter', 'schneid plotter', 'folienschneider', 'folien schneider',
      'vinylplotter', 'vinyl plotter', 'plotter schneiden',
      'roland plotter', 'graphtec', 'cutting plotter',
    ],
  },
  'bio/chem lab': {
    suggestedId: 'biolab',
    description: 'Biohacking, Chemielabor, Biolabor',
    keywords: [
      'biolabor', 'bio labor', 'chemielabor', 'chemie labor',
      'biohacking', 'bio hacking', 'wetlab', 'wet lab',
      'mikroskop', 'mikrobiologie', 'pcr', 'dna',
    ],
  },
  'ham radio': {
    suggestedId: 'hamradio',
    description: 'Amateurfunk, Funkwerkstatt',
    keywords: [
      'amateurfunk', 'amateur funk', 'funkwerkstatt', 'funk werkstatt',
      'ham radio', 'amateur radio', 'cw morse', 'transceiver',
      'antennenbau', 'sdr', 'software defined radio',
    ],
  },
};

// Muster für "rohe" Equipmentbegriffe (für unbekannte Typen)
// Sucht nach deutschen Komposita mit Equipment-Suffixen
const EQUIPMENT_SUFFIX_PATTERNS = [
  /\b\w{4,}werkstatt\b/g,
  /\b\w{4,}maschine\b/g,
  /\b\w{4,}drucker\b/g,
  /\b\w{4,}fräse\b/g,
  /\b\w{4,}schneider\b/g,
  /\b\w{4,}anlage\b/g,
  /\b\w{4,}labor\b/g,
  /\b\w{4,}studio\b/g,
  /\b\w{4,}gerät\b/g,
  /\b\w{4,}ofen\b/g,
];

// === CLI Args ===

const args = process.argv.slice(2);
const researchMode = args.includes('--research');
const createIssues = args.includes('--create-issues');
const dryJson = args.includes('--dry-json');
const missingOnly = args.includes('--missing');
const force = args.includes('--force');
const limitIndex = args.indexOf('--limit');
const limit = limitIndex !== -1 ? parseInt(args[limitIndex + 1], 10) : 0;
const idIndex = args.indexOf('--id');
const targetId = idIndex !== -1 ? parseInt(args[idIndex + 1], 10) : 0;

// === Helpers ===

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchWithTimeout(url, timeout = TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'makerspaces-crawler/1.0 (https://makerspac.es; data enrichment)',
        'Accept': 'text/html,application/xhtml+xml,*/*',
      },
      redirect: 'follow',
    });
    clearTimeout(timer);
    return response;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

async function fetchWithRetry(url, retries = MAX_RETRIES) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fetchWithTimeout(url);
    } catch (err) {
      if (attempt < retries) await sleep(RETRY_DELAY_MS);
      else throw err;
    }
  }
}

const UMLAUTS = { auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é',
  aacute: 'á', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', agrave: 'à', egrave: 'è', igrave: 'ì', ograve: 'ò', ugrave: 'ù', ccedil: 'ç', ecirc: 'ê', aelig: 'æ', oslash: 'ø', aring: 'å', rsquo: '’' };
const NAMED_ENTITY = new RegExp(`&(${Object.keys(UMLAUTS).join('|')});`, 'g');

export function htmlToText(html) {
  let text = html;
  text = text.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  text = text.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  text = text.replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ');
  text = text.replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
  text = text.replace(/<\/(p|div|h[1-6]|li|tr|br|section|article)[\s>]/gi, '\n');
  text = text.replace(/<br\s*\/?>/gi, '\n');
  text = text.replace(/<[^>]+>/g, ' ');
  text = text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
             .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
             .replace(NAMED_ENTITY, (_, n) => UMLAUTS[n]).replace(/&shy;/g, '')
             .replace(/&#(\d+);/g, (_, n) => (+n >= 192 && +n <= 591 ? String.fromCharCode(+n) : '')).replace(/&\w+;/g, '');
  text = text.replace(/[ \t]+/g, ' ').replace(/\n\s*\n/g, '\n').trim();
  return text;
}

/** Ausstattungs-Seiten, die die Startseite selbst verlinkt (gleiche Website oder Unteradresse wie wiki.…, ohne Doppelte und feste Pfade) */
export function equipmentLinks(html, pageUrl, max = MAX_LINKED_PAGES) {
  const host = u => u.hostname.replace(/^www\./, '');
  const page = new URL(pageUrl), strong = new Set(), maybe = new Set();
  for (const [, , href, label] of html.matchAll(/<a\s[^>]*?href\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
    let url;
    try { url = new URL(href.replace(/&amp;/g, '&'), page); } catch { continue; }
    url.hash = '';
    if (!/^https?:$/.test(url.protocol) || !(host(url) === host(page) || host(url).endsWith('.' + host(page))) || url.href === page.href || NO_PAGE.test(url.pathname)) continue;
    if (host(url) === host(page) && EQUIPMENT_PATHS.includes(url.pathname.replace(/\/$/, '')) && !url.search) continue;
    const hit = re => re.test(url.pathname + url.search) || re.test(htmlToText(label));
    if (hit(EQUIPMENT_LINK)) strong.add(url.href);
    else if (hit(MAYBE_LINK)) maybe.add(url.href);
  }
  return [...strong, ...maybe].slice(0, max);
}

// Bindestrich = Leerzeichen („Holz-Werkstatt“ trifft „holz werkstatt“); gleiche Länge, damit die Fundstelle stimmt
const flat = s => s.toLowerCase().replace(/[-‐‑–]/g, ' ');

// Kurze Einzelwörter nur am Wortanfang: sonst trifft „trotec“ QElectroTech, „schmied“ geschmiedet, „löten“ Flöten
const SHORT_WORD = /^\p{L}{1,7}$/u;
const keywordIndex = (lower, kw) => {
  const k = flat(kw);
  return SHORT_WORD.test(k) ? lower.search(new RegExp(`(?<!\\p{L})${k}`, 'u')) : lower.indexOf(k);
};

// Keyword-Matching mit Evidenz-Sammlung
export function detectWorkshops(text, sourceLabel) {
  const lower = flat(text);
  const results = {};

  for (const [type, keywords] of Object.entries(WORKSHOP_KEYWORDS)) {
    const matched = [];
    for (const kw of keywords) {
      if (keywordIndex(lower, kw) >= 0 && !matched.some(m => flat(m) === flat(kw))) matched.push(kw);
    }
    if (matched.length > 0) {
      const idx = keywordIndex(lower, matched[0]);
      const start = Math.max(0, idx - 60);
      const end = Math.min(text.length, idx + matched[0].length + 60);
      const snippet = text.slice(start, end).replace(/\n/g, ' ').trim();
      results[type] = {
        matches: matched,
        snippets: [`"…${snippet}…"`],
        sources: [sourceLabel],
      };
    }
  }
  return results;
}

// Research: Kandidaten für neue Typen matchen
function detectCandidates(text, sourceLabel) {
  const lower = text.toLowerCase();
  const results = {};

  for (const [label, def] of Object.entries(RESEARCH_CANDIDATES)) {
    const matched = def.keywords.filter(kw => lower.includes(kw));
    if (matched.length > 0) {
      results[label] = { matched, source: sourceLabel, suggestedId: def.suggestedId };
    }
  }
  return results;
}

// Research: Rohe Equipment-Komposita extrahieren (lowercase)
function extractEquipmentTerms(text) {
  const lower = text.toLowerCase();
  const terms = new Set();
  for (const pattern of EQUIPMENT_SUFFIX_PATTERNS) {
    const matches = lower.matchAll(pattern);
    for (const m of matches) {
      const term = m[0].trim();
      if (term.length > 6 && term.length < 40) terms.add(term);
    }
  }
  return [...terms];
}

function mergeDetections(acc, detected) {
  for (const [type, data] of Object.entries(detected)) {
    if (!acc[type]) {
      acc[type] = { matches: [], snippets: [], sources: [] };
    }
    for (const m of data.matches) {
      if (!acc[type].matches.includes(m)) acc[type].matches.push(m);
    }
    acc[type].snippets.push(...data.snippets.slice(0, 1));
    for (const s of data.sources) {
      if (!acc[type].sources.includes(s)) acc[type].sources.push(s);
    }
  }
}

export function calcConfidence(data) {
  const fromEquipment = data.sources.some(s => s !== 'homepage');
  if (data.matches.length >= 2 || fromEquipment) return 'high';
  return 'medium';
}

function buildIssueBody(space, detection) {
  const types = Object.keys(detection).sort();

  let body = `## Workshop-Daten für: ${space.name}\n\n`;
  body += `**ID:** ${space.ID}\n`;
  body += `**Website:** ${space.link.url}\n`;
  if (space.workshops && space.workshops.length > 0) {
    body += `**Aktuell:** \`${space.workshops.join(', ')}\`\n`;
  }
  body += '\n';

  body += `### Gefundene Workshop-Typen\n\n`;
  body += `| Typ | Keywords | Confidence | Quelle(n) |\n`;
  body += `|-----|----------|------------|----------|\n`;
  for (const type of types) {
    const d = detection[type];
    const conf = calcConfidence(d);
    body += `| \`${type}\` | ${d.matches.slice(0, 3).join(', ')} | **${conf}** | ${d.sources.join(', ')} |\n`;
  }

  body += '\n### Evidenz\n\n';
  for (const type of types) {
    const d = detection[type];
    if (d.snippets.length > 0) body += `**${type}:** ${d.snippets[0]}\n\n`;
  }

  body += `### Vorgeschlagene Änderung in locations.json\n\n`;
  body += '```json\n';
  body += `"workshops": ${JSON.stringify(types)}\n`;
  body += '```\n\n';
  body += `Bitte prüfen und ggf. anpassen bevor der Wert übernommen wird.\n\n`;
  body += `---\n*Automatisch generiert von tools/workshop-crawler.js*`;
  return body;
}

function createGitHubIssue(space, detection, supersedes = []) {
  const title = `[Workshop-Daten] ${space.name} (#${space.ID})`;
  let body = buildIssueBody(space, detection);
  if (supersedes.length) body = body.replace('### Gefundene Workshop-Typen', `**Ersetzt:** ${supersedes.map(n => '#' + n).join(', ')}\n\n### Gefundene Workshop-Typen`);
  const tmpFile = path.join(__dirname, '.issue-body-tmp.md');
  fs.writeFileSync(tmpFile, body, 'utf8');
  try {
    const out = execSync(
      `gh issue create --title "${title.replace(/"/g, '\\"')}" --body-file "${tmpFile}" --label "${ISSUE_LABEL}"`,
      { cwd: path.join(__dirname, '..'), stdio: 'pipe' }
    ).toString();
    fs.unlinkSync(tmpFile);
    const m = out.match(/issues\/(\d+)/);
    return m ? Number(m[1]) : true;
  } catch (err) {
    fs.unlinkSync(tmpFile);
    console.error(`   Fehler: ${err.message}`);
    return false;
  }
}

// === Crawl one space ===

export async function crawlSpace(space) {
  const allDetections = {};
  const allCandidates = {};   // research only
  const allRawTerms = [];     // research only
  let pagesChecked = 0;

  // 1. Homepage
  let res;
  try {
    res = await fetchWithRetry(space.link.url);
  } catch (err) {
    return { error: err.message };
  }
  if (!res.ok) return { error: `HTTP ${res.status}` };

  const homepageHtml = await res.text();
  const homepageText = htmlToText(homepageHtml);
  pagesChecked++;

  mergeDetections(allDetections, detectWorkshops(homepageText, 'homepage'));
  if (researchMode) {
    const cands = detectCandidates(homepageText, 'homepage');
    for (const [k, v] of Object.entries(cands)) {
      if (!allCandidates[k]) allCandidates[k] = v;
    }
    allRawTerms.push(...extractEquipmentTerms(homepageText));
  }

  // 2. Basis-URL
  let baseUrl;
  try {
    const u = new URL(space.link.url);
    baseUrl = `${u.protocol}//${u.host}`;
  } catch {
    baseUrl = space.link.url.replace(/\/$/, '');
  }

  // 3. Sub-Seiten
  let links = [];
  try { links = equipmentLinks(homepageHtml, res.url || space.link.url); } catch { /* kaputte Adresse: nur feste Pfade */ }
  const pages = [...links.map(u => { const l = new URL(u); return [u, (l.host.replace(/^www\./, '') === new URL(baseUrl).host.replace(/^www\./, '') ? '' : l.host) + l.pathname + l.search]; }), ...EQUIPMENT_PATHS.map(p => [baseUrl + p, p])];
  const seen = new Set([homepageText]);
  let netErrors = 0;
  for (const [url, p] of pages) {
    if (netErrors >= MAX_NET_ERRORS) break;
    await sleep(DELAY_BETWEEN_SUBPAGES_MS);
    try {
      const r = await fetchWithTimeout(url, 8000);
      netErrors = 0;
      if (r.ok && /html|text\/plain/.test(r.headers.get('content-type') || 'html')) {
        const html = await r.text();
        const text = htmlToText(html);
        if (text.length > 200 && !seen.has(text)) {
          seen.add(text);
          pagesChecked++;
          mergeDetections(allDetections, detectWorkshops(text, p));
          if (researchMode) {
            const cands = detectCandidates(text, p);
            for (const [k, v] of Object.entries(cands)) {
              if (!allCandidates[k]) allCandidates[k] = v;
              else if (!allCandidates[k].sources) allCandidates[k].sources = [v.source];
              else allCandidates[k].sources.push(v.source);
            }
            allRawTerms.push(...extractEquipmentTerms(text));
          }
        }
      }
    } catch { netErrors++; }
  }

  return { detections: allDetections, candidates: allCandidates, rawTerms: allRawTerms, pagesChecked };
}

// === Main ===

async function main() {
  const mode = researchMode ? 'Research' : createIssues ? 'Issues erstellen' : dryJson ? 'JSON-Diff' : 'Dry-Run';
  console.log('=== Makerspace Workshop Crawler ===');
  console.log(`Modus: ${mode}`);
  if (force) console.log('--force aktiv');
  if (missingOnly) console.log('--missing: nur Spaces ohne Werkstätten und ohne offenen Vorschlag');
  if (limit) console.log(`Limit: ${limit}`);
  if (targetId) console.log(`Ziel-ID: ${targetId}`);
  console.log('');

  // Ist-Stand = verschmolzen (locations.json + loc-enrichment.json), wie die Karte
  const root = path.join(__dirname, '..');
  const locations = loadMergedLocations(root);

  let spaces = locations;
  if (targetId) {
    spaces = spaces.filter(s => s.ID === targetId);
    if (!spaces.length) { console.error(`ID ${targetId} nicht gefunden.`); process.exit(1); }
  }
  // Alle Spaces werden gecrawlt; ob ein Fund vorgeschlagen wird, entscheidet der INHALT (decideProposal), nicht die Existenz von Issues
  const issuesBySpace = loadSpaceIssues({ label: ISSUE_LABEL, prefix: '[Workshop-Daten]', required: createIssues, root });
  if (missingOnly) {
    const open = s => (issuesBySpace.get(s.ID) || []).some(i => String(i.state).toUpperCase() === 'OPEN');
    // zuerst, was in „offen“ und beim Wochentag am häufigsten erscheint: SpaceAPI + Termin, dann eins davon, dann der Rest
    const rank = s => (s.spaceapi ? 2 : 0) + (s.weekly ? 1 : 0);
    spaces = spaces.filter(s => !s.workshops?.length && !open(s)).sort((a, b) => rank(b) - rank(a));
  }
  if (limit && limit < spaces.length) spaces = spaces.slice(0, limit);

  console.log(`${spaces.length} Spaces zu prüfen\n`);

  const stats = { total: spaces.length, fetched: 0, detected: 0, issues: 0, errors: 0 };
  const jsonDiff = [];

  // Research accumulators
  const candidateFreq = {};   // label → count of spaces that matched
  const rawTermFreq = {};     // term → count

  const results = await mapLimit(spaces, PARALLEL_SPACES, s => crawlSpace(s).catch(err => ({ error: err.message })));

  for (let i = 0; i < spaces.length; i++) {
    const space = spaces[i];
    process.stdout.write(`[${i + 1}/${spaces.length}] ${space.name} … `);

    const result = results[i];

    if (result.error) {
      console.log(`SKIP: ${result.error}`);
      stats.errors++;
      continue;
    }

    stats.fetched++;
    const { detections, candidates, rawTerms, pagesChecked } = result;
    const foundTypes = Object.keys(detections);

    if (foundTypes.length === 0) {
      console.log(`keine Treffer (${pagesChecked} Seiten)`);
    } else {
      stats.detected++;
      const summary = foundTypes.map(t => `${t}(${calcConfidence(detections[t])})`).join(', ');
      console.log(`${summary} [${pagesChecked} Seiten]`);

      for (const t of foundTypes) console.log(`     ${t}: ${detections[t].matches.slice(0, 3).join(', ')} [${detections[t].sources.slice(0, 2).join(' ')}] ${detections[t].snippets[0]}`);
      jsonDiff.push({
        id: space.ID,
        name: space.name,
        url: space.link.url,
        current: space.workshops || [],
        suggested: foundTypes.sort(),
        confidence: Object.fromEntries(foundTypes.map(t => [t, calcConfidence(detections[t])])),
      });
    }

    // Research: Kandidaten akkumulieren
    if (researchMode) {
      const seenLabels = new Set();
      for (const [label] of Object.entries(candidates)) {
        if (!seenLabels.has(label)) {
          candidateFreq[label] = (candidateFreq[label] || 0) + 1;
          seenLabels.add(label);
        }
      }
      for (const term of rawTerms) {
        rawTermFreq[term] = (rawTermFreq[term] || 0) + 1;
      }
    }

    // Vorschlag nur bei neuerer Änderung (Inhalt), nicht bei Gleichem
    if (foundTypes.length > 0) {
      const d = decideProposal({ kind: 'workshops', found: foundTypes.slice().sort(), integrated: space.workshops || [], issues: issuesBySpace.get(space.ID) || [] });
      if (d.action === 'skip') { stats.unchanged = (stats.unchanged || 0) + 1; console.log(`   → kein Vorschlag: ${d.reason}`); }
      else if (!createIssues) console.log(`   → würde vorschlagen (${d.reason}${d.supersede.length ? `, ersetzt ${d.supersede.map(n => '#' + n).join(', ')}` : ''})`);
      else {
        const n = createGitHubIssue(space, detections, d.supersede);
        if (n) {
          stats.issues++;
          console.log(`   → Issue ${typeof n === 'number' ? '#' + n + ' ' : ''}erstellt (${d.reason})`);
          if (typeof n === 'number') closeSuperseded(d.supersede, n, root);
        }
      }
    }

  }

  // === Zusammenfassung ===
  console.log('\n' + '='.repeat(60));
  console.log('ZUSAMMENFASSUNG');
  console.log('='.repeat(60));
  console.log(`Gesamt:       ${stats.total}`);
  console.log(`Gefetched:    ${stats.fetched}`);
  console.log(`Mit Befunden: ${stats.detected}`);
  if (stats.unchanged) console.log(`Unverändert:  ${stats.unchanged} (gleich wie integrierter Stand oder jüngster Vorschlag)`);
  if (createIssues) console.log(`Issues:       ${stats.issues}`);
  console.log(`Fehler:       ${stats.errors}`);

  // === Research-Report ===
  if (researchMode) {
    console.log('\n' + '='.repeat(60));
    console.log('KANDIDATEN FÜR NEUE WORKSHOP-TYPEN');
    console.log('='.repeat(60));
    console.log('(Anzahl Spaces, in denen Keywords gefunden wurden)\n');

    const sortedCandidates = Object.entries(candidateFreq)
      .sort((a, b) => b[1] - a[1]);

    if (sortedCandidates.length === 0) {
      console.log('Keine neuen Kandidaten gefunden.');
    } else {
      for (const [label, count] of sortedCandidates) {
        const def = RESEARCH_CANDIDATES[label];
        console.log(`  ${count.toString().padStart(3)}x  ${label}`);
        console.log(`         → id: "${def.suggestedId}"  (${def.description})`);
      }
    }

    console.log('\n' + '='.repeat(60));
    console.log('HÄUFIGE EQUIPMENT-BEGRIFFE (unklassifiziert, ≥3 Spaces)');
    console.log('='.repeat(60));

    const sortedTerms = Object.entries(rawTermFreq)
      .filter(([, n]) => n >= 3)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 50);

    if (sortedTerms.length === 0) {
      console.log('Keine häufigen Begriffe (evtl. --limit erhöhen).');
    } else {
      for (const [term, count] of sortedTerms) {
        console.log(`  ${count.toString().padStart(3)}x  ${term}`);
      }
    }

    console.log('\nNächste Schritte:');
    console.log('  1. Neue Typen nach Bedarf in workshop-types.js + WORKSHOP_KEYWORDS ergänzen');
    console.log('  2. node tools/workshop-crawler.js --dry-json     (Vorschau)');
    console.log('  3. node tools/workshop-crawler.js --create-issues');
  }

  if (dryJson) {
    // loc-enrichment.json aktualisieren (nur workshops, nur Lücken füllen)
    const enrichment = fs.existsSync(ENRICHMENT_FILE)
      ? JSON.parse(fs.readFileSync(ENRICHMENT_FILE, 'utf8'))
      : {};

    let written = 0;
    for (const diff of jsonDiff) {
      const id = String(diff.id);
      if (!enrichment[id]) enrichment[id] = {};
      // Nur setzen wenn noch nicht vorhanden (bestehende Daten nicht überschreiben)
      if (!enrichment[id].workshops?.length) {
        enrichment[id].workshops = diff.suggested;
        written++;
      }
    }

    // Sortiert nach ID
    const sorted = Object.fromEntries(
      Object.entries(enrichment).sort((a, b) => Number(a[0]) - Number(b[0]))
    );
    fs.writeFileSync(ENRICHMENT_FILE, JSON.stringify(sorted, null, 2) + '\n', 'utf8');
    console.log(`\n✅ loc-enrichment.json: ${written} neue Workshop-Einträge geschrieben (Vorschau, keine Issues)`);
  } else if (!researchMode && !createIssues && stats.detected > 0) {
    console.log(`\nMit --dry-json (nur Datei) oder --create-issues (Issues erstellen) fortfahren.`);
  }
}

// Nur bei direktem Aufruf starten (tools/scan-workshop-url.js importiert crawlSpace)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    console.error('Fataler Fehler:', err);
    process.exit(1);
  });
}
