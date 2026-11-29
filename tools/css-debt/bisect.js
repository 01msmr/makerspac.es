// node tools/css-debt/bisect.js <css-datei> [<css-datei> …]   (Repo-Wurzel; Playwright global)
// Findet `!important`-Gruppen, deren Entfernen KEINEN berechneten Stil in den Testzuständen (dump.js) ändert, und entfernt sie. Nur Regeln, die Chromium laut CSS-Coverage in diesen Zuständen
// wirklich ausführt, sind Kandidaten (alles andere bleibt: nicht belegbar). Ablauf: Ebenen-Wrapper temporär entfernen (Coverage braucht Regel-Granularität), Basislauf + Determinismus-Prüfung,
// Delta-Suche über Gruppen aufeinanderfolgender Zeilen, am Ende (auch bei Fehler) wieder in die Ebenen einwickeln. Danach: npm test, Pixelvergleich, tests/css-debt.test.js senken, committen.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cp from 'node:child_process';

const FILES = process.argv.slice(2);
if (!FILES.length) { console.error('Aufruf: bisect.js <datei.css> …'); process.exit(2); }
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'css-debt-'));
const run = (args) => cp.spawnSync('node', args, { encoding: 'utf8', env: process.env });
const DUMP = 'tools/css-debt/dump.js', DIFF = 'tools/css-debt/diff.js', WRAP = 'tools/wrap-css-layers.js';

const stripImportant = (src, offs) => { let s = src; for (const o of [...offs].sort((a, b) => b.off - a.off)) s = s.slice(0, o.off) + s.slice(o.off + o.len); return s; };
const originals = Object.fromEntries(FILES.map((f) => [f, null]));
let finished = false;

try {
  run([WRAP, '--unwrap']);
  for (const f of FILES) originals[f] = fs.readFileSync(f, 'utf8');
  const base = path.join(TMP, 'base.json'), base2 = path.join(TMP, 'base2.json'), covFile = path.join(TMP, 'cov.json');
  run([DUMP, base, '--cov', covFile]); run([DUMP, base2]);
  if (run([DIFF, base, base2, 'q']).status !== 0) { console.error('Basislauf nicht deterministisch — Abbruch'); process.exitCode = 1; throw new Error('nondeterministic'); }
  const cov = JSON.parse(fs.readFileSync(covFile, 'utf8'));
  let runs = 2;
  for (const f of FILES) {
    const orig = originals[f];
    const used = cov[f] || [];
    const inUsed = (off) => used.some(([a, b]) => off >= a && off < b);
    const cands = []; const re = /\s*!important/g; let m;
    while ((m = re.exec(orig))) {
      const lineStart = orig.lastIndexOf('\n', m.index) + 1;
      if (/\/\*(?!.*\*\/)/.test(orig.slice(lineStart, m.index))) continue;   // in einem Kommentar
      cands.push({ off: m.index, len: m[0].length, line: orig.slice(0, m.index).split('\n').length, exercised: inUsed(m.index) });
    }
    const groups = []; for (const c of cands.filter((c) => c.exercised)) { const g = groups[groups.length - 1]; if (g && c.line - g[g.length - 1].line <= 1) g.push(c); else groups.push([c]); }
    console.log(`${f}: ${cands.length} !important, davon ${cands.filter((c) => c.exercised).length} in ausgeführten Regeln (${groups.length} Gruppen)`);
    const removable = [];
    const ok = (sel) => {
      runs++; fs.writeFileSync(f, stripImportant(orig, [...removable, ...sel].flat()));
      const out = path.join(TMP, 'try.json'); run([DUMP, out]);
      return run([DIFF, base, out, 'q']).status === 0;
    };
    const search = (gs) => {
      if (!gs.length) return;
      if (ok(gs)) { removable.push(...gs); console.log(`  entfernbar: ${gs.map((g) => g[0].line + (g.length > 1 ? '-' + g[g.length - 1].line : '')).join(' ')}`); return; }
      if (gs.length === 1) { console.log(`  nötig: ${gs[0][0].line}`); return; }
      const h = gs.length >> 1; search(gs.slice(0, h)); search(gs.slice(h));
    };
    search(groups);
    fs.writeFileSync(f, stripImportant(orig, removable.flat()));
    console.log(`  → ${f}: ${removable.flat().length} von ${cands.length} entfernt`);
  }
  console.log(`Läufe: ${runs}`);
  finished = true;
} finally {
  if (!finished) for (const [f, s] of Object.entries(originals)) if (s !== null) fs.writeFileSync(f, s);   // Abbruch: Originalstand zurück
  run([WRAP]);   // wieder in die Ebenen einwickeln (idempotent)
  fs.rmSync(TMP, { recursive: true, force: true });
}
