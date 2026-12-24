// node tools/css-debt/diff.js <a.json> <b.json> [q]  — vergleicht zwei dump.js-Ergebnisse; „identisch“ oder die ersten Abweichungen (Zustand, Element, Eigenschaft: alt → neu)
import fs from 'node:fs';
const [A, B, mode] = process.argv.slice(2);
const a = JSON.parse(fs.readFileSync(A)), b = JSON.parse(fs.readFileSync(B));
let n = 0; const by = {};
for (const s of new Set([...Object.keys(a), ...Object.keys(b)])) {
  const x = a[s] || {}, y = b[s] || {};
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
    if (!x[k] || !y[k]) { n++; (by[`${s} ${k.split('>').slice(-2).join('>')}`] ??= []).push('Element nur in einer Seite'); continue; }
    if (x[k].display === 'none' && y[k].display === 'none') continue;   // unsichtbar in beiden Fassungen
    for (const p of Object.keys(x[k])) if (x[k][p] !== y[k][p]) { n++; (by[`${s} ${k.split('>').slice(-2).join('>')}`] ??= []).push(`${p}: ${x[k][p]} → ${y[k][p]}`); }
  }
}
console.log(n ? `${n} Abweichungen` : 'identisch');
if (n && mode !== 'q') for (const [k, v] of Object.entries(by).slice(0, 25)) console.log(k, v.slice(0, 3).join(' | '));
process.exitCode = n ? 1 : 0;
