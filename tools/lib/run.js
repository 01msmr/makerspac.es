// tools/lib/run.js — was jedes Werkzeug braucht: Projektordner, `gh`-Aufruf, Warten.
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** `gh …` im Projektordner; Ausgabe als Text, bei Fehler wirft es */
export const gh = (...args) => execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8, stdio: ['pipe', 'pipe', 'pipe'] });
/** offene Issues mit diesem Label */
export const openIssues = (label, limit) => JSON.parse(gh('issue', 'list', '--label', label, '--state', 'open', '--json', 'number,title,body,labels', '--limit', String(limit)));
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
/** Direkt gestartet (nicht importiert)? Aufruf: `if (isMain(import.meta.url)) main();` */
export const isMain = url => !!process.argv[1] && url === pathToFileURL(process.argv[1]).href;
/** Zahl hinter einem Schalter wie `--id 235`; 0 = nicht angegeben */
export const argNumber = (name, args = process.argv.slice(2)) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) || 0 : 0);
