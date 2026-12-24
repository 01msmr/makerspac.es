// tools/build-site.js — macht aus einer Kopie der Website die ausgelieferte Fassung (ADR-016). Aufruf: node tools/build-site.js <Ordner>, ändert NUR diesen Ordner.
//
// Der Quelltext bleibt, wie er ist: lokal läuft die Seite weiter ohne Build-Schritt. Beim Veröffentlichen (tools/publish-live.sh) entsteht zusätzlich:
//   css/<name>-<PRÜFSUMME>.css   jede eigene CSS-Datei verkleinert; bewusst NICHT zusammengefasst (die Reihenfolge der <link> bestimmt, welche Regel gewinnt)
//   js/<name>-<PRÜFSUMME>.js     der Startpfad (map.js + Importe) in wenigen Dateien, Lazy-Module als eigene Dateien; dazu .map für die Fehlersuche
// index.html, embed.html und sw.js verweisen danach nur noch auf diese Namen. Neuer Inhalt = neuer Name → alte und neue Dateien können sich nicht mischen.
// Die Quelldateien (js/map.js …) bleiben daneben liegen: die Admin-Seite importiert sie, und alte Adressen bleiben gültig.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

/** Seiten der App und ihre Einstiege. Beide getrennt gebaut: sie laufen nie gemeinsam, so bleibt der Start der Karte in möglichst wenigen Dateien. */
const PAGES = {
  'index.html': ['js/map.js', 'js/tile-loader.js', 'js/update-notice.js'],
  'embed.html': ['js/embed.js'],
};
const COMMON = { bundle: true, minify: true, metafile: true, target: 'esnext', logLevel: 'warning' };
const withoutComments = html => html.replace(/<!--[\s\S]*?-->/g, '');

/**
 * @param {string} dir Kopie der Website
 * @returns {Promise<{ files: string[], start: string[], names: Record<string, string> }>} erzeugte Dateien · Skripte beim Start der Karte · Quelle → ausgelieferter Name
 */
export async function buildSite(dir) {
  const read = f => readFileSync(path.join(dir, f), 'utf8');
  const write = (f, text) => writeFileSync(path.join(dir, f), text);
  const files = [], names = {};
  const options = { ...COMMON, absWorkingDir: path.resolve(dir), outbase: '.', outdir: '.' };
  /** Ergebnis merken: Quelle → erzeugter Name */
  const collect = ({ outputs }) => {
    for (const [out, { entryPoint }] of Object.entries(outputs)) {
      files.push(out);
      if (entryPoint) names[entryPoint] = out;
    }
    return outputs;
  };

  const css = readdirSync(path.join(dir, 'css')).filter(f => f.endsWith('.css')).map(f => `css/${f}`);
  collect((await build({ ...options, entryPoints: css, entryNames: '[dir]/[name]-[hash]', external: ['*.woff2', '*.svg', '*.png'] })).metafile);
  const renameCss = text => text.replace(/(?<=["'`/])css\/[\w-]+\.css/g, f => {
    if (!names[f]) throw new Error(`${f} gibt es nicht`);
    return names[f];
  });

  // CSS-Namen in den Modulen (ensureCss('css/settings.css')) beim Einlesen ersetzen
  const cssNames = { name: 'css-namen', setup(b) { b.onLoad({ filter: /[\\/]js[\\/][\w-]+\.js$/ }, a => ({ contents: renameCss(readFileSync(a.path, 'utf8')), loader: 'js' })); } };
  const bundled = new Set();
  let start = [], app = [];   // Skripte der Karte: sofort nötig · alle (auch Lazy-Module)
  for (const [page, entryPoints] of Object.entries(PAGES)) {
    const outputs = collect((await build({
      ...options, entryPoints, format: 'esm', splitting: true, sourcemap: true, plugins: [cssNames], entryNames: '[dir]/[name]-[hash]', chunkNames: 'js/[name]-[hash]',
    })).metafile);
    for (const o of Object.values(outputs)) for (const f of Object.keys(o.inputs)) bundled.add(f);
    // alles, was der erste Einstieg sofort (nicht per import()) braucht
    const needed = new Set([names[entryPoints[0]]]);
    for (const f of needed) for (const i of outputs[f].imports) if (i.kind === 'import-statement') needed.add(i.path);

    let html = renameCss(read(page)).replace(/^[ \t]*<link rel="modulepreload"[^>]*>\n/gm, '');
    for (const f of entryPoints) html = html.replaceAll(new RegExp(`(["'](?:\\./|/)?)${f}(?=["'])`, 'g'), `$1${names[f]}`);
    const preload = [...needed].map(f => `  <link rel="modulepreload" href="${f}" />\n`).join('');
    html = html.replace(/^(?=[ \t]*<script type="module" src=)/m, preload);
    for (const [, f] of withoutComments(html).matchAll(/["'](?:\.\/|\/)?(js\/[\w-]+\.js)["']/g)) {
      if (!files.includes(f)) throw new Error(`${page} verweist noch auf ${f}: liefe doppelt neben dem gebauten Stand`);
    }
    write(page, html);
    if (page === 'index.html') { start = [...needed]; app = Object.keys(outputs).filter(f => f.endsWith('.js')); }
  }
  write('sw.js', serviceWorker(read('sw.js'), { names, bundled, app }));
  // Für publish-live.sh: diese Dateien bleiben nach dem nächsten Deploy noch eine Weile liegen (offene Seiten laden daraus nach)
  write('built-files.txt', files.filter(f => !f.endsWith('.map')).sort().join('\n') + '\n');
  return { files, start, names };
}

/** Precache-Liste: statt der einzelnen Module und Stylesheets die gebauten Dateien der Karte (die Einbettung läuft auf fremden Seiten, dort hilft kein Precache) */
function serviceWorker(text, { names, bundled, app }) {
  let inserted = false;
  const out = text.split('\n').flatMap(line => {
    const f = line.match(/^\s*'\/((?:js|css)\/[\w-]+\.(?:js|css))',/)?.[1];
    if (!f) return [line];
    if (f.startsWith('css/')) return [`  '/${names[f]}',`];
    if (!bundled.has(f)) return [line];
    if (inserted) return [];
    inserted = true;
    return app.map(b => `  '/${b}',`);
  });
  if (!inserted) throw new Error('sw.js: STATIC_ASSETS nicht gefunden');
  return out.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) { console.error('Aufruf: node tools/build-site.js <Ordner>'); process.exit(1); }
  const { files, start } = await buildSite(process.argv[2]);
  console.log(`✅ ${files.length} Dateien gebaut; Start der Karte: ${start.length} Skripte (${start.join(', ')})`);
}
