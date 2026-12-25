// only-values.js — Wurde seit <Basis> nur an Werten ohne Bezug zum Verhalten gedreht (Farbe, Deckkraft, Wortlaut)?
// Dann veröffentlicht deploy.yml ohne Browser-Tests (Unit-Tests laufen immer). Im Zweifel „nein“.
//   node tools/only-values.js <Basis-Commit>     → Ausgang 0 = ja, 1 = nein (mit Grund)
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const IGNORED = /\.md$|^(docs|adr)\//;                 // ändert nichts an der Website
const TEXTS = /^(lang|lang-once)\.json$/;

/** Farben und Deckkraft durch Platzhalter ersetzen, aber nur im Wert einer abgeschlossenen Angabe (`name: wert;`), nie in Selektoren */
export function maskCss(line) {
  return line.replace(/\/\*.*?\*\//g, '').replace(/([-\w]+)(\s*:\s*)([^;{}]+);/g, (all, name, colon, value) => {
    if (/^(transition|animation)/.test(name)) return all;
    let masked = value.replace(/#[0-9a-f]{3,8}\b/gi, '§').replace(/\b(?:rgba?|hsla?)\([^()]*\)/gi, '§');
    if (masked.includes('color-mix(')) masked = masked.replace(/\s\d+(?:\.\d+)?%(?=\s*[,)])/g, ' %');
    // von oder auf 0 heißt sichtbar ↔ unsichtbar: das ist Verhalten
    if (name === 'opacity' && !/^\s*0(?:\.0*)?\s*(!important)?$/.test(masked)) masked = masked.replace(/\d*\.?\d+/, '§');
    return `${name}${colon}${masked};`;
  }).trim();
}

/** Änderungen (`git diff -U0`) einer Datei: je Abschnitt müssen alte und neue Zeilen maskiert gleich sein */
export function sameAfterMask(diff, mask) {
  return diff.split(/^@@.*$/m).slice(1).every(hunk => {
    const side = sign => hunk.split('\n').filter(l => l.startsWith(sign)).map(l => mask(l.slice(1))).filter(Boolean).join('\n');
    return side('-') === side('+');
  });
}

/** Gleicher Aufbau, nur andere Texte */
export function sameShape(a, b) {
  if (typeof a === 'string') return typeof b === 'string';
  if (a === null || typeof a !== 'object') return a === b;
  if (!b || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && sameShape(a[k], b[k]));
}

const maskSw = line => line.replace(/const VERSION = 'v\d+'/, 'const VERSION');

/** @returns {string} '' = nur Werte, sonst der erste Grund dagegen */
export function reasonAgainst(base, git = args => execFileSync('git', args, { encoding: 'utf8' })) {
  const changes = git(['diff', '--name-status', '--no-renames', base, 'HEAD']).split('\n').filter(Boolean)
    .map(l => l.split('\t')).filter(([, file]) => !IGNORED.test(file));
  if (!changes.length) return 'nichts an der Website geändert (erneuter Lauf)';
  for (const [status, file] of changes) {
    if (status !== 'M') return `${file}: neu oder gelöscht`;
    const diff = () => git(['diff', '-U0', base, 'HEAD', '--', file]);
    if (file.startsWith('css/')) {
      if (!sameAfterMask(diff(), maskCss)) return `${file}: mehr als Farbe oder Deckkraft`;
    } else if (file === 'sw.js') {
      if (!sameAfterMask(diff(), maskSw)) return `${file}: mehr als die Versionsnummer`;
    } else if (TEXTS.test(file)) {
      const json = rev => JSON.parse(git(['show', `${rev}:${file}`]));
      // lang-once.json: auch neue Einträge sind nur Text
      if (file === 'lang.json' && !sameShape(json(base), json('HEAD'))) return `${file}: mehr als Wortlaut`;
    } else return file;
  }
  return '';
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const reason = reasonAgainst(process.argv[2]);
  console.log(reason ? `Browser-Tests nötig: ${reason}` : 'Nur Farben, Deckkraft oder Texte geändert: ohne Browser-Tests');
  process.exit(reason ? 1 : 0);
}
