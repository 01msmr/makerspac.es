// tools/visual-diff.js — vergleicht die Website Bildpunkt für Bildpunkt mit einem früheren Stand: npm run visual [-- <git-stand oder Ordner>]
// Vorgabe origin/main. Beide Seiten bekommen dieselben Daten, dieselbe Uhrzeit und keine Animationen. Unterschiede liegen als Bilder (vorher/nachher/diff) im Ausgabeordner.
// Für Umbauten gedacht, die nichts ändern dürfen; vergleicht nur, prüft nicht, ob etwas schön ist. SITE_DIR=<Ordner> nimmt statt der Arbeitskopie einen gebauten Stand.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DESKTOP, PHONE, REPO, TABLET, launch, openPage, ready, serve } from '../tests/browser/_site.js';

const FREEZE = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important} .settings-hash-toast{display:none!important}';
const NOISE = 12;   // so viele Bildpunkte schwanken schon zwischen zwei Aufnahmen desselben Stands (Kantenglättung)
const favs = { makerspace_bookmarks: '[37,63,91,22,32,41]' };
const dark = { colorScheme: 'dark' };
const click = (...sel) => async p => { for (const s of sel) { await p.locator(s).first().click(); await p.waitForTimeout(400); } };
const overlayTab = tab => click('.tool-add', `.embed-tab[data-tab="${tab}"]`);

/** [Name, Gerät, Optionen für openPage, Schritte] */
const VIEWS = [
  ...[['desktop', DESKTOP], ['phone', PHONE], ['tablet', TABLET]].flatMap(([d, device]) => [
    [`${d}-start`, device, {}],
    [`${d}-dunkel`, device, { ...dark, storage: favs }],
    [`${d}-popup`, device, { hash: '#/45' }],
    [`${d}-plus`, device, {}, click('.tool-add')],
    [`${d}-einstellungen`, device, {}, click('.settings-gear-button-solo:has(.fa-gear)')],
  ]),
  ['desktop-filter', DESKTOP, { hash: '#/germany?open&laser' }],
  ['desktop-filterliste', DESKTOP, {}, click('.filter-pill[data-category="workshops"]')],
  ['desktop-suche', DESKTOP, {}, p => p.fill('#search-bar', 'ber')],
  ['desktop-tooltip', DESKTOP, {}, p => p.locator('#suggestions-dropdown .listing-workshops').nth(1).hover()],
  ['desktop-tooltip-heute', DESKTOP, {}, async p => { await p.locator('.listing-meeting-today').nth(3).scrollIntoViewIfNeeded(); await p.locator('.listing-meeting-today').nth(3).hover(); }],
  ['desktop-naehe', DESKTOP, { hash: '#/germany/berlin' }, p => p.mouse.click(500, 420, { button: 'right' })],
  ['desktop-bearbeiten', DESKTOP, dark, overlayTab('editspace')],
  ['desktop-einbetten', DESKTOP, {}, overlayTab('embed')],
  ['desktop-info', DESKTOP, {}, overlayTab('about')],
  ['desktop-news', DESKTOP, {}, overlayTab('changes')],
  ['phone-filter', PHONE, dark, p => p.tap('#filter-toggle-btn')],
  ['phone-hinzufuegen', PHONE, {}, overlayTab('addspace')],
  ['tablet-filter', TABLET, {}, p => p.tap('#filter-toggle-btn')],
  ['embed', { viewport: { width: 800, height: 500 } }, { hash: 'embed.html?id=1&friends=2,45,67&minimap', embed: true }],
  ['admin', DESKTOP, { hash: 'admin/', embed: true }],
];

const arg = process.argv[2] || 'origin/main';
const out = mkdtempSync(path.join(process.env.VISUAL_OUT || tmpdir(), 'visual-'));
const before = existsSync(arg) ? path.resolve(arg) : path.join(out, 'stand');
const after = process.env.SITE_DIR || REPO;
if (!existsSync(arg)) {
  mkdirSync(before);
  execFileSync('sh', ['-c', 'git archive "$1" | tar -x -C "$2"', 'sh', arg, before], { cwd: REPO });
}
// gleiche Daten auf beiden Seiten: verglichen wird das Aussehen, nicht der Datenstand
if (before.startsWith(out)) for (const f of ['data', 'locations.json', 'loc-enrichment.json']) cpSync(path.join(after, f), path.join(before, f), { recursive: true });

const [browser, a, b] = await Promise.all([launch(), serve(before), serve(after)]);
const judge = await (await browser.newContext()).newPage();
/** Unterschiedliche Bildpunkte zählen + Diff-Bild (rot) — im Browser, damit keine Bildbibliothek nötig ist */
const compare = (x, y) => judge.evaluate(async ([x, y]) => {
  const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = `data:image/png;base64,${s}`; });
  const [i, j] = await Promise.all([load(x), load(y)]);
  const px = img => { const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d'); c.drawImage(img, 0, 0); return c.getImageData(0, 0, i.width, i.height); };
  const p = px(i), q = px(j); let n = 0;
  for (let k = 0; k < p.data.length; k += 4) {
    const d = Math.max(...[0, 1, 2].map(o => Math.abs(p.data[k + o] - q.data[k + o])));
    if (d > 8) { n++; q.data.set([255, 0, 0, 255], k); }
  }
  const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }); c.getContext('2d').putImageData(q, 0, 0);
  return { n, png: c.toDataURL('image/png').split(',')[1] };
}, [x, y].map(s => s.toString('base64')));

/** Karte in Ruhe: kein Auto-Zoom wartet oder läuft, kein Vorschau-Rahmen, Ausschnitt 1,5 s unverändert — sonst trifft jede Aufnahme einen anderen Moment der Kamerafahrt */
async function calm(page) {
  for (let same = 0, last = '', tries = 0; same < 6 && tries < 80; tries++) {
    const now = await page.evaluate(() => {
      const { map, zoomManager } = window.app ?? {};
      if (!map) return 'ohne Karte';
      const moving = map._animatingZoom || zoomManager?.isBusy || document.querySelector('.zoom-preview-overlay');
      return moving ? null : `${map.getZoom()} ${map.getCenter()}`;
    });
    same = now !== null && now === last ? same + 1 : 0;
    last = now;
    await page.waitForTimeout(250);
  }
}

async function shoot(site, [, device, { embed, ...opts }, steps]) {
  const page = await openPage(browser, site.url, device, opts);
  try {
    if (!embed) await ready(page);
    await page.addStyleTag({ content: FREEZE });
    await page.waitForTimeout(2500);   // nachgeladene Module, Hinweise
    await calm(page);
    if (steps) { await steps(page); await page.waitForTimeout(1200); await calm(page); }
    return await page.screenshot();
  } finally { await page.context().close(); }
}

let bad = 0;
const queue = VIEWS.filter(([n]) => !process.env.ONLY || n.includes(process.env.ONLY));
const total = queue.length;
await Promise.all([1, 2, 3].map(async () => {
  for (let v; (v = queue.shift());) {
    let r, x, y;
    // Karte und Schriften zeichnen nicht immer im selben Moment: erst zwei Abweichungen in Folge zählen
    for (let i = 0; i < 2; i++) { [x, y] = await Promise.all([shoot(a, v), shoot(b, v)]); r = await compare(x, y); if (r.n <= NOISE) break; }
    if (r.n <= NOISE) continue;
    bad++;
    console.log(`✖ ${v[0]}: ${r.n} Bildpunkte anders`);
    for (const [k, d] of [['vorher', x], ['nachher', y], ['diff', Buffer.from(r.png, 'base64')]]) writeFileSync(path.join(out, `${v[0]}-${k}.png`), d);
  }
}));
await browser.close(); a.close(); b.close();
if (before.startsWith(out)) rmSync(before, { recursive: true });
console.log(bad ? `${bad} von ${total} Ansichten anders, Bilder: ${out}` : `${total} Ansichten, kein Unterschied zu ${arg}`);
process.exitCode = bad ? 1 : 0;
