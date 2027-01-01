// tools/run-crawler.js — die Crawler-Workflows starten hier: Eingaben aus der Umgebung → Aufrufparameter (nie als Text in eine Befehlszeile).
//   node tools/run-crawler.js <Name>     Umgebung: MODE, LIMIT, SPACE_ID, MISSING, FORCE, EVENT (github.event_name; 'schedule' = Cron ohne Eingaben)
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { ISSUE_KINDS } from '../js/shared/issue-patterns.js';
import { ROOT, gh, isMain } from './lib/run.js';

const given = value => Boolean(value) && value !== '0';
const option = (name, value) => (given(value) ? [name, value] : []);
/** Cron legt Vorschläge an; von Hand nur auf ausdrücklichen Wunsch */
const creates = env => (env.EVENT === 'schedule' || env.MODE === 'create-issues' ? ['--create-issues'] : []);

/** Label, das der Crawler vor dem ersten Issue braucht: [Name, Beschreibung] */
const PROPOSAL = 'Automatisch generierter Datenvorschlag';

export const CRAWLERS = {
  calendar: { script: 'calendar-crawler.js', label: [ISSUE_KINDS.calendar.label, PROPOSAL], args: env => [...creates(env), ...option('--limit', env.LIMIT), ...option('--id', env.SPACE_ID)] },
  weekly: { script: 'weekly-crawler.js', label: [ISSUE_KINDS.weekly.label, 'Weekly meeting / founding date proposals'], args: env => [...creates(env), ...option('--limit', env.LIMIT), ...option('--id', env.SPACE_ID)] },
  'dead-site': { script: 'dead-site-crawler.js', args: env => [...creates(env), ...option('--id', env.SPACE_ID)] },
  'spaceapi-directory': { script: 'spaceapi-directory-sync.js', label: [ISSUE_KINDS.calendar.label, PROPOSAL], args: env => [...creates(env), ...option('--id', env.SPACE_ID)] },
  workshop: { script: 'workshop-crawler.js', label: [ISSUE_KINDS.workshops.label, 'Workshop equipment data for a makerspace'], args: env => [env.MODE === 'create-issues' ? '--create-issues' : '--research',
    ...(env.MISSING === 'true' ? ['--missing'] : []), ...option('--limit', env.LIMIT), ...option('--id', env.SPACE_ID)] },
  'enrich-newspace': { script: 'enrich-newspace-issues.js', args: env => [...option('--limit', env.LIMIT), ...(env.MODE === 'apply' ? ['--apply'] : []), ...(env.FORCE === 'true' ? ['--force'] : [])] },
};

if (isMain(import.meta.url)) {
  const crawler = CRAWLERS[process.argv[2]];
  if (!crawler) { console.error(`Aufruf: node tools/run-crawler.js ${Object.keys(CRAWLERS).join('|')}`); process.exit(1); }
  const args = crawler.args(process.env);
  if (crawler.label) {
    try { gh('label', 'create', crawler.label[0], '--description', crawler.label[1], '--color', '0075ca'); } catch { /* gibt es schon */ }
  }
  console.log(`node tools/${crawler.script} ${args.join(' ')}`);
  try { execFileSync('node', [path.join(ROOT, 'tools', crawler.script), ...args], { cwd: ROOT, stdio: 'inherit' }); }
  catch (err) { process.exit(err.status || 1); }
}
