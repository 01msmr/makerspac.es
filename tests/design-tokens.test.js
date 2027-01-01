// tests/design-tokens.test.js — zentrale Design-Variablen (tokens.css): Ebenen (z-index), Radien, Dauern stehen nur dort
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const appCss = readdirSync(new URL('../css/', import.meta.url)).map(f => `css/${f}`).filter(f => f.endsWith('.css') && f !== 'css/tokens.css');
const tokens = read('css/tokens.css');

test('1: tokens.css definiert Radien, Ebenen-Leiter und Dauern', () => {
  for (const t of ['--radius-panel: 20px', '--radius-modal: 30px', '--radius-card: 12px', '--radius-small: 8px',
    '--dur-fast: .15s', '--dur-quick: .2s', '--dur-base: .3s', '--dur-slow: .5s', '--z-popup: 800', '--z-controls: 1000', '--z-panel: 1001', '--z-overlay: 100000']) {
    assert.ok(tokens.includes(t), `${t} fehlt in tokens.css`);
  }
});

test('2: z-index ≥ 100 steht nur in tokens.css (sonst var(--z-…)); lokale kleine Werte bleiben erlaubt', () => {
  for (const f of appCss) {
    const bad = [...stripComments(read(f)).matchAll(/z-index:\s*(\d{3,})/g)].map(m => m[1]);
    assert.deepEqual(bad, [], `${f}: z-index ${bad} → var(--z-…) aus tokens.css verwenden`);
  }
});

test('3: die Radien 8/12/20/30 px stehen nur in tokens.css (sonst var(--radius-…))', () => {
  for (const f of appCss) {
    const bad = [...stripComments(read(f)).matchAll(/border-radius:\s*([^;{}]*)/g)].map(m => m[1]).filter(v => /(?<![\d.\-])(8|12|20|30)px(?!\w)/.test(v));
    assert.deepEqual(bad, [], `${f}: border-radius ${bad.join(' | ')} → var(--radius-…)`);
  }
});

test('4: transition/animation-Dauern .15/.2/.3/.5 s stehen nur in tokens.css (sonst var(--dur-…))', () => {
  for (const f of appCss) {
    const decls = [...stripComments(read(f)).matchAll(/(?<![\w-])(?:transition|animation)(?:-duration)?\s*:[^;{}]*;/g)].map(m => m[0]);
    const bad = decls.filter(d => /(?<![\d.\w-])0?\.(?:15|2|3|5)s\b/.test(d));
    assert.deepEqual(bad, [], `${f}: ${bad.join(' | ')}`);
  }
});

test('Radien 4 px und „Pille“ sowie die mehrfach genutzten Schatten stehen nur in tokens.css', () => {
  for (const f of appCss) {
    const css = stripComments(read(f));
    assert.doesNotMatch(css, /border-radius:\s*(4|100|200|999)px;/, `${f}: var(--radius-mini) bzw. var(--radius-pill)`);
    assert.doesNotMatch(css, /box-shadow:\s*3px 1px 10px 3px var\(--microtip-shadow-color\);/, `${f}: var(--shadow-…)`);
    assert.doesNotMatch(css, /(?:transition|animation)[^;{}]*(?<![\d.\w-])0?\.08s/, `${f}: var(--dur-instant)`);
  }
});

test('5: tokens.css ist das erste App-Stylesheet (blockierend) in index.html und embed.html und steht im SW-Precache', () => {
  for (const f of ['index.html', 'embed.html']) {
    const html = read(f);
    assert.ok(html.indexOf('href="css/tokens.css"') > 0 && html.indexOf('href="css/tokens.css"') < html.indexOf('href="css/main-layout.css"'), f);
    assert.ok(!/href="css\/tokens\.css"[^>]*media="print"/.test(html), `${f}: tokens.css darf nicht nachgeladen werden`);
  }
  assert.match(read('sw.js'), /'\/css\/tokens\.css'/);
});

test('6: die Ebenen-Leiter ist aufsteigend (Popup < Steuerung < Suchspalte < Hinweis < Toast < Overlay)', () => {
  const v = n => Number(tokens.match(new RegExp(`--z-${n}:\\s*(\\d+)`))[1]);
  const order = ['map-ui', 'title', 'popup', 'controls', 'panel', 'notice', 'hint', 'toast', 'sheet', 'sheet-top', 'overlay', 'overlay-top'];
  for (let i = 1; i < order.length; i++) assert.ok(v(order[i]) > v(order[i - 1]), `${order[i]} muss über ${order[i - 1]} liegen`);
});

test('Jeder benutzte Grauton ist in tokens.css festgelegt (ein unbekannter macht die ganze Angabe wirkungslos)', () => {
  const known = new Set(tokens.match(/--grey-\d+(?=:)/g));
  for (const f of appCss) assert.deepEqual((read(f).match(/(?<=var\()--grey-\d+/g) ?? []).filter(name => !known.has(name)), [], f);
});

test('Jede benutzte Dauer ist in tokens.css festgelegt (ein unbekannter Name macht die Angabe wirkungslos)', () => {
  const known = new Set(tokens.match(/--dur-[a-z]+(?=:)/g));
  for (const f of appCss) assert.deepEqual((read(f).match(/(?<=var\()--dur-[a-z]+/g) ?? []).filter(name => !known.has(name)), [], f);
});

/** App und Admin: alles außer den Stufen selbst */
const styleFiles = ['css', 'admin'].flatMap(d => readdirSync(new URL(`../${d}/`, import.meta.url)).filter(f => f.endsWith('.css') && f !== 'tokens.css').map(f => `${d}/${f}`));

test('Eckradien ab 5 px und kurze Dauern (80–500 ms) nur als Stufe aus tokens.css', () => {
  for (const f of styleFiles) {
    const css = stripComments(read(f));
    assert.deepEqual([...css.matchAll(/border-radius:(?![^;}]*calc)[^;}]*(?<![\d.])([5-9]|\d\d+)px/g)].map(m => m[0]), [], `${f}: var(--radius-…)`);
    const times = [...css.matchAll(/(?:transition|animation)[^;{}]*/g)].flatMap(m => m[0].match(/(?<![\d.\w-])(\d*\.\d+s|\d+ms)\b/g) ?? []);
    assert.deepEqual(times.filter(t => { const ms = parseFloat(t) * (t.endsWith('ms') ? 1 : 1000); return ms >= 80 && ms <= 500; }), [], `${f}: var(--dur-…)`);
  }
});

test('Schriftgrößen: nur die Stufen aus tokens.css, sonst 1em/inherit oder eine begründete Ausnahme', () => {
  const bad = [];
  for (const f of styleFiles) {
    for (const [i, line] of read(f).split('\n').entries()) {
      if (line.includes('Ausnahme:')) continue;
      const sizes = [...line.matchAll(/(?<![-\w])font-size:\s*([^;}]+)/g)].map(m => m[1].replace('!important', '').trim());
      const short = /(?<![-\w])font:\s+(?:[a-z0-9]+\s+)*[0-9.]+(px|em|rem)\b/.test(line);
      if (short || sizes.some(v => !/^(var\(--(fs|icon|close|microtip)-|calc\(var\(|1em$|inherit$)/.test(v))) bad.push(`${f}:${i + 1}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('Schatten: nur die Stufen aus tokens.css; Linien, Ringe, Innen- und gerichtete Schatten ausgenommen', () => {
  const bad = [];
  for (const f of styleFiles) {
    for (const [i, line] of read(f).split('\n').entries()) {
      if (line.includes('Ausnahme:')) continue;
      const values = [...line.matchAll(/(?<![-\w])box-shadow:\s*([^;}]+)/g)].map(m => m[1].trim());
      if (values.some(v => !/^(none|var\(--shadow-|0 1px 0 |0 0 0 2px|calc\()|inset/.test(v))) bad.push(`${f}:${i + 1}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('Deckkraft nur 0, 1 oder als Stufe aus tokens.css (css/ und admin/; Animationsschritte ausgenommen)', () => {
  const admin = readdirSync(new URL('../admin/', import.meta.url)).filter(f => f.endsWith('.css')).map(f => `admin/${f}`);
  for (const f of [...appCss, ...admin]) {
    const rules = stripComments(read(f)).replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
    const bad = [...rules.matchAll(/(?<![\w-])(?:fill-|stroke-)?opacity(?:\s*:\s*|\()(0?\.\d+)/g)].map(m => m[1]);
    assert.deepEqual(bad, [], `${f}: opacity ${bad} → var(--op-…)`);
  }
});

test('Jede Variable, die JavaScript per token(…) liest, steht in tokens.css', () => {
  const names = [...read('js/search/list-rewind.js').matchAll(/token\('([\w-]+)'\)/g)].map(m => m[1]);
  assert.ok(names.includes('dur-rewind'));
  for (const n of names) assert.match(tokens, new RegExp(`--${n}\\s*:`), `--${n} fehlt`);
});

test('Roboto hat zwei Stärken (400, 600): normaler Text SemiBold, keine 500 und kein zweiter Schriftname', () => {
  const css = readdirSync(new URL('../css/', import.meta.url)).map(f => read(`css/${f}`)).join('\n') + read('admin/admin.css') + read('admin/spaces.css');
  assert.doesNotMatch(css, /font-weight:\s*500|Roboto Text/);
  assert.match(read('css/main-layout.css'), /body \{[^}]*font-weight: 600;/);
});

test('Symbolschrift: nur die Namen „Font Awesome 7“, jede genannte Datei gibt es', () => {
  const css = read('libs/fontawesome/css/subset.min.css');
  assert.doesNotMatch(css, /Font Awesome [56]|"FontAwesome"|v4compat/);
  for (const [, file] of css.matchAll(/url\(\.\.\/webfonts\/([\w.-]+)\)/g))
    assert.ok(readdirSync(new URL('../libs/fontawesome/webfonts/', import.meta.url)).includes(file), file);
});

test('JavaScript setzt Zustände als Klasse/hidden, Maße als Variable; style.… nur für Werte je Bild (transform, translate, opacity …)', () => {
  const files = ['js', 'admin'].flatMap(d => readdirSync(new URL(`../${d}/`, import.meta.url), { recursive: true }).filter(f => f.endsWith('.js')).map(f => `${d}/${f}`));
  // Ausnahmen: Fehleranzeige (muss ohne CSS laufen), embed-loader (fremde Seiten), Leaflet-Ebenen und -Popup
  const except = /embed-loader\.js$/;
  const state = /\.style\.(display|visibility|pointerEvents|cursor|overflow|position|transition|scrollSnapType|flexShrink|background|color|boxSizing|grid\w+|transformOrigin|cssText)\s*=|Object\.assign\([\w.]+\.style\b(?!, \{ font)/;
  const bad = files.filter(f => !except.test(f)).flatMap(f => read(f).split('\n').map((l, i) => [l, `${f}:${i + 1}`]).filter(([l]) => state.test(l)).map(([, at]) => at));
  assert.deepEqual(bad, []);
});

const cssFiles = ['css', 'admin'].flatMap(d => readdirSync(new URL(`../${d}/`, import.meta.url)).filter(f => f.endsWith('.css')).map(f => `${d}/${f}`));
const code = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('Abstände von 2 bis 24 px nur als Stufe (--sp-1 … --sp-9, tokens.css)', () => {
  const bad = cssFiles.filter(f => f !== 'css/tokens.css').flatMap(f => [...code(f).matchAll(/(?<![-\w])(?:padding|margin|gap|row-gap|column-gap)(?:-[a-z]+)?\s*:\s*([^;}]+)/g)]
    .filter(m => { let v = m[1], last; do { last = v; v = v.replace(/[\w-]*\([^()]*\)/g, ''); } while (v !== last);
      return [...v.matchAll(/(?<![\w.-])(\d*\.?\d+)px/g)].some(n => +n[1] >= 2 && +n[1] <= 24); })
    .map(m => `${f}: ${m[0]}`));
  assert.deepEqual(bad, []);
});

test('Farbwerte (Hex, rgb, hsl) stehen nur in Variablen — auch einmalige', () => {
  const bad = cssFiles.filter(f => !['css/tokens.css', 'css/main-layout.css', 'css/colors-dark.css'].includes(f))
    .flatMap(f => [...code(f).replace(/--[\w-]+\s*:[^;{}]*;?/g, '').matchAll(/[\w-]+\s*:[^;{}]*?(?:#[0-9a-fA-F]{3,8}\b|\b(?:rgb|hsl)a?\()[^;}]*/g)].map(m => `${f}: ${m[0]}`));
  assert.deepEqual(bad, []);
});

test('Trennlinie der Listen und Felder nur als --dropdown-line', () => {
  const offenders = ['css', 'admin'].flatMap(dir => readdirSync(new URL(`../${dir}`, import.meta.url)).filter(f => f.endsWith('.css')).map(f => `${dir}/${f}`))
    .filter(f => f !== 'css/main-layout.css' && readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').includes('1px solid var(--dropdown-border)'));
  assert.deepEqual(offenders, []);
});
