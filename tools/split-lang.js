// tools/split-lang.js — erzeugt aus lang.json je Sprache: data/lang.<L>.json (Kern, ≈ 10 KB statt 65 KB mit allen 7 Sprachen) und je Bundle
// data/lang.<L>.<bundle>.json (z. B. overlay: nur beim Öffnen des „+“-Overlays nötig). Ein Blatt ist { lang: JSON-Wert } — der Wert darf Text,
// Liste oder Objekt sein (z. B. changes, about). i18n.js lädt beim Start nur die Kern-Datei der gewählten Sprache, Bundles bei Bedarf (loadBundle)
// und mischt weitere Sprachen beim Wechsel nach. Schlüssel in SERVER_ONLY (push: Meldungstexte für push/send.php über tools/build-push-plan.js) gehen nie in Browser-Dateien.
// lang.json bleibt die Quelle (von Hand gepflegt); die Sprachdateien sind erzeugt und eingecheckt (wie data/spaces-*.json).
//   node tools/split-lang.js            → schreibt data/lang.<L>.json
//   node tools/split-lang.js --check    → Exit 1, wenn die eingecheckten Dateien nicht zu lang.json passen (CI: tests/lang-split.test.js)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { SUPPORTED_LANGS } from '../js/shared/i18n.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const isLeaf = v => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 0 && Object.keys(v).every(k => SUPPORTED_LANGS.includes(k));

/** Bundles: Name → Top-Level-Schlüssel von lang.json (lazy geladen). Alles andere ist Kern. */
export const BUNDLES = { overlay: ['about', 'embedGuide', 'embedMap', 'changes'] };
/** Nur serverseitig genutzt (Push-Meldungen) — nie in Browser-Dateien */
export const SERVER_ONLY = ['push'];

/** Reduziert jedes Blatt `{de: …, en: …, …}` auf `{[lang]: …}`; die Verschachtelung bleibt. Fehlt ein Text, bricht es ab (Quelle unvollständig). */
export function pickLanguage(node, lang, trail = '') {
  const out = {};
  for (const [key, v] of Object.entries(node)) {
    const where = trail ? `${trail}.${key}` : key;
    if (isLeaf(v)) {
      if (!(lang in v)) throw new Error(`lang.json: ${where} hat keinen Text für "${lang}"`);
      out[key] = { [lang]: v[lang] };
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[key] = pickLanguage(v, lang, where);
    } else {
      out[key] = v;   // unerwartet (kein Blatt, kein Objekt): unverändert durchreichen
    }
  }
  return out;
}

/** @returns {Record<string, string>} Dateiname (relativ zum Wurzelverzeichnis) → Inhalt: Kern + je Bundle, je Sprache */
export function buildLangFiles(source) {
  const bundled = new Set(Object.values(BUNDLES).flat());
  const core = Object.fromEntries(Object.entries(source).filter(([k]) => !bundled.has(k) && !SERVER_ONLY.includes(k)));
  const files = {};
  for (const lang of SUPPORTED_LANGS) {
    files[`data/lang.${lang}.json`] = JSON.stringify(pickLanguage(core, lang)) + '\n';
    for (const [name, keys] of Object.entries(BUNDLES)) {
      files[`data/lang.${lang}.${name}.json`] = JSON.stringify(pickLanguage(Object.fromEntries(keys.map(k => [k, source[k]])), lang)) + '\n';
    }
  }
  return files;
}

function main() {
  const files = buildLangFiles(JSON.parse(readFileSync(path.join(ROOT, 'lang.json'), 'utf8')));
  if (process.argv.includes('--check')) {
    const stale = Object.entries(files).filter(([f, c]) => !existsSync(path.join(ROOT, f)) || readFileSync(path.join(ROOT, f), 'utf8') !== c).map(([f]) => f);
    if (stale.length) { console.error(`Veraltet: ${stale.join(', ')} — "npm run split:lang" ausführen`); process.exit(1); }
    console.log('Sprachdateien aktuell');
    return;
  }
  for (const [f, c] of Object.entries(files)) { writeFileSync(path.join(ROOT, f), c); console.log(`${f}  ${(c.length / 1024).toFixed(1)} KB`); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
