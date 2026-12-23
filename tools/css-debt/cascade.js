// Kaskaden-Analyse: Welche `!important` ändern wirklich etwas? Läuft im Browser über alle aktiven Regeln und Elemente eines UI-Zustands
// (dump.js --cascade <out.json>). Hover/Fokus/Aktiv gelten dabei als möglich, werden also auch ohne echten Mauszeiger verglichen.
// Ergebnis je Deklaration „datei | @media | selektor | eigenschaft“: { n: Elemente, lose: {Gegenregel: Zustand}, inline: Zustand }. Ohne lose/inline ist das !important wirkungslos.

export function analyse() {
  const DYN = /:(hover|active|focus-visible|focus-within|focus)\b/g;
  const split = (s) => { const o = []; let d = 0, c = ''; for (const ch of s) { if ('([' .includes(ch)) d++; if (')]'.includes(ch)) d--; if (ch === ',' && !d) { o.push(c.trim()); c = ''; } else c += ch; } o.push(c.trim()); return o; };
  const spec = (sel) => {   // Spezifität [a,b,c]; :is/:not/:has = höchstes Argument, :where = 0
    let a = 0, b = 0, c = 0, s = sel;
    for (;;) {
      const m = s.match(/:(is|not|has|where)\(/); if (!m) break;
      let i = m.index + m[0].length, d = 1, j = i; while (d) { if (s[j] === '(') d++; if (s[j] === ')') d--; j++; }
      if (m[1] !== 'where') { const [x, y, z] = split(s.slice(i, j - 1)).map(spec).sort((p, q) => q[0] - p[0] || q[1] - p[1] || q[2] - p[2])[0]; a += x; b += y; c += z; }
      s = s.slice(0, m.index) + s.slice(j);
    }
    s = s.replace(/::[\w-]+(\([^)]*\))?/g, () => { c++; return ''; }).replace(/\[[^\]]*\]/g, () => { b++; return ''; }).replace(/:[\w-]+(\([^)]*\))?/g, () => { b++; return ''; });
    s = s.replace(/#[\w-]+/g, () => { a++; return ''; }).replace(/\.[\w-]+/g, () => { b++; return ''; });
    c += (s.match(/[a-zA-Z][\w-]*/g) || []).length;
    return [a, b, c];
  };
  const decls = []; let order = 0;
  const walk = (rules, file, media, layer) => {
    for (const r of rules) {
      if (r.constructor.name === 'CSSLayerBlockRule') { walk(r.cssRules, file, media, r.name); continue; }
      if (r.constructor.name === 'CSSMediaRule') { if (matchMedia(r.conditionText).matches) walk(r.cssRules, file, r.conditionText, layer); continue; }
      if (r.constructor.name === 'CSSSupportsRule') { walk(r.cssRules, file, media, layer); continue; }
      if (!r.selectorText) continue;
      for (const sel of split(r.selectorText)) {
        const pe = sel.match(/::?(before|after|placeholder|marker|-webkit[\w-]+)/)?.[1] || '';
        const q = sel.replace(/::?(before|after|placeholder|marker|-webkit[\w-]+)(\([^)]*\))?/g, '').replace(/:not\(:(hover|active|focus-visible|focus-within|focus)\)/g, '').replace(DYN, '').replace(/(^|[\s>+~])(?=$|[\s>+~])/g, (m, p) => p) || '*';
        decls.push({ file, media, layer, sel, q: q.trim() || '*', pe, spec: spec(sel), order: order++, style: r.style });
      }
    }
  };
  for (const sh of document.styleSheets) { if (sh.disabled || (sh.media.length && !matchMedia(sh.media.mediaText).matches)) continue; const file = sh.href ? new URL(sh.href).pathname.slice(1) : 'inline'; if (file === 'inline') continue; try { walk(sh.cssRules, file, '', ''); } catch { /* fremd */ } }
  const before = (x, y) => (x.layer !== y.layer ? (x.layer === 'vendor') : (x.spec[0] - y.spec[0] || x.spec[1] - y.spec[1] || x.spec[2] - y.spec[2] || x.order - y.order) < 0);   // x verliert gegen y (ohne !important)
  const imp = decls.map((d) => ({ d, props: [...d.style].filter((p) => d.style.getPropertyPriority(p) === 'important') })).filter((x) => x.props.length && !x.d.file.startsWith('libs/'));
  const out = {}, byEl = new Map();
  const rulesOf = (el) => { if (!byEl.has(el)) byEl.set(el, decls.filter((d) => { try { return el.matches(d.q); } catch { return false; } })); return byEl.get(el); };
  for (const { d, props } of imp) {
    let els = []; try { els = [...document.querySelectorAll(d.q)]; } catch { /* ungültig */ }
    const sig = new Set(); els = els.filter((e) => { const k = e.id + '|' + e.className + '|' + (e.parentElement?.className ?? '') + '|' + e.getAttribute('style'); if (sig.has(k)) return false; sig.add(k); return true; }).slice(0, 60);
    for (const p of props) {
      const o = out[`${d.file} | ${d.media} | ${d.sel} | ${p}`] = { v: d.style.getPropertyValue(p), n: els.length, lose: {}, inline: '' };
      for (const el of els) {
        if (!d.pe && el.style?.getPropertyValue(p)) o.inline = `${el.id || el.className}: ${el.style.getPropertyValue(p)}`;
        for (const x of rulesOf(el)) {
          if (x === d || x.pe !== d.pe || ![...x.style].includes(p) || before(x, d)) continue;
          if (x.style.getPropertyValue(p) === o.v && o.v) continue;   // gleicher Wert
          o.lose[`${x.file} | ${x.media} | ${x.sel} = ${x.style.getPropertyValue(p)}${x.style.getPropertyPriority(p) ? ' !' : ''}`] = 1;
        }
      }
    }
  }
  return out;
}

export function merge(all, part, state) {
  for (const [k, v] of Object.entries(part)) {
    const o = (all[k] ??= { v: v.v, n: 0, lose: {}, inline: null });
    o.n = Math.max(o.n, v.n); if (v.inline) o.inline = `${state}: ${v.inline}`;
    for (const x of Object.keys(v.lose)) o.lose[x] ??= state;
  }
}
