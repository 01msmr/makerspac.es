// @ts-check
// measure.js — Mess-Modus (VORÜBERGEHEND, nur mit ?messen in der Adresse, lazy aus map.js): zeichnet je Kartenfahrt die Bildzeiten auf und was
// im selben Bild geschah, direkt auf dem Gerät. Schalter: ?messen&ohne=kacheln (MapLibre zeichnet nicht), ohne=pins (Pins unsichtbar), auch beide
// mit Komma. Den Bericht teilt der Knopf der Meldung. Nach der Messung wieder entfernen.

import { showToast } from '../shared/toast.js';

const SLOW_MS = 25;     // darüber ist mindestens ein Bild ausgefallen (60 Hz: 16,7 ms)
const TAIL_MS = 1200;   // so lange nach der Fahrt weiter messen: Pins gleiten, Liste kommt nach
const RUNS = 8;         // so viele Fahrten bleiben im Bericht

/** @param {{ map: any }} app @param {string} [without] Wert von ?ohne= */
export function initMeasure({ map }, without = '') {
  const off = without.split(',');
  /** @type {string[]} */ const runs = [];
  /** @type {Record<string, number>} */ let events = {};
  const note = (/** @type {string} */ what, n = 1) => { events[what] = (events[what] || 0) + n; };

  // Was sich in Pins und Liste ändert (Anzahl eingehängter und entfernter Elemente)
  const watch = (/** @type {Node | null} */ el, /** @type {string} */ name, subtree = false) => el && new MutationObserver(list => {
    let plus = 0, minus = 0;
    for (const m of list) { plus += m.addedNodes.length; minus += m.removedNodes.length; }
    if (plus) note(`${name}+`, plus);
    if (minus) note(`${name}-`, minus);
  }).observe(el, { childList: true, subtree });
  watch(map.getPane('markerPane'), 'Pins');
  watch(document.getElementById('suggestions-dropdown'), 'Liste', true);
  if (off.includes('pins')) map.getPane('markerPane').style.opacity = '0';   // durchsichtig, aber antippbar: Kreise zoomen weiter

  // Finger und Rollen: sonst sieht man nicht, ob nebenbei bedient wurde
  for (const [type, name] of [['touchmove', 'Finger'], ['scroll', 'Rollen']]) document.addEventListener(type, () => note(name), { capture: true, passive: true });

  /** Was der Browser gerade selbst bewegt (CSS-Animationen und -Übergänge), je Name und Ziel */
  const moving = () => {
    /** @type {Record<string, number>} */ const names = {};
    for (const a of /** @type {any[]} */ (document.getAnimations())) {
      if (a.playState !== 'running') continue;
      const el = a.effect?.target, name = `${a.animationName || a.transitionProperty || 'Animation'} @ ${el?.id || el?.classList?.[0] || el?.nodeName}`;
      names[name] = (names[name] || 0) + 1;
    }
    return Object.entries(names).slice(0, 6).map(([k, n]) => `${k}×${n}`).join(', ');
  };

  // MapLibre kommt nach den Pins: bis dahin bei jeder Fahrt erneut versuchen
  /** @type {any} */ let gl = null;
  const hook = () => {
    if (gl) return;
    map.eachLayer((/** @type {any} */ layer) => { gl ||= layer.getMaplibreMap?.(); });
    if (!gl) return;
    gl.on('data', (/** @type {any} */ e) => { if (e.tile) note('Kachel da'); });
    gl.on('idle', () => note('Karte fertig'));
    const draw = gl._render.bind(gl);   // Interna von MapLibre: nur hier, nur zum Messen
    gl._render = (/** @type {any[]} */ ...args) => {
      if (off.includes('kacheln')) return;
      const start = performance.now();
      draw(...args);
      note('Karte zeichnen ms', performance.now() - start);
    };
    if (off.includes('kacheln')) gl.getCanvas().hidden = true;
  };
  hook();
  setTimeout(hook, 3000);

  /** @type {{ t0: number, last: number, from: number, ends: number, frames: number, longest: number, slow: string[] } | null} */
  let run = null;
  function finish() {
    if (!run) return;
    const { t0, last, from, frames, longest, slow } = run;
    run = null;
    runs.push(`Fahrt Zoom ${from.toFixed(2)} → ${map.getZoom().toFixed(2)}: ${frames} Bilder in ${Math.round(last - t0)} ms, längstes ${Math.round(longest)} ms, ${slow.length} langsam\n${slow.join('\n')}`);
    if (runs.length > RUNS) runs.shift();
    show();
  }
  let frame = 0;   // nur EINE Bildschleife: sonst zählt eine abgelöste Fahrt die Bilder der neuen doppelt
  const tick = () => {
    if (!run) return;
    const now = performance.now(), dt = now - run.last;
    run.last = now;
    run.frames++;
    run.longest = Math.max(run.longest, dt);
    if (dt > SLOW_MS) {
      const what = Object.entries(events).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ');
      run.slow.push(`  ${Math.round(now - run.t0)} ms: ${Math.round(dt)} ms, Zoom ${map.getZoom().toFixed(2)} | ${what || '–'} | läuft: ${moving() || '–'}`);
    }
    events = {};
    if (now < run.ends) frame = requestAnimationFrame(tick);
    else finish();
  };
  function record() {
    hook();
    if (run?.ends === Infinity) return;   // dieselbe Fahrt
    finish();   // neue Fahrt während der Nachlaufzeit: eigener Eintrag
    const now = performance.now();
    events = {};
    run = { t0: now, last: now, from: map.getZoom(), ends: Infinity, frames: 0, longest: 0, slow: [] };
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }
  map.on('movestart', record);
  map.on('moveend', () => { if (run) run.ends = performance.now() + TAIL_MS; });

  // Knopf in der vorhandenen Meldung: Teilen-Menü, sonst Zwischenablage
  const share = () => {
    const text = [`${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}, ohne: ${off.filter(Boolean).join(', ') || 'nichts'}, Kartenebene: ${gl ? 'Vektor' : 'keine/Raster'}`, ...runs].join('\n\n');
    (navigator.share ? navigator.share({ text }) : navigator.clipboard.writeText(text)).catch(() => {});
  };
  function show() { showToast(`Messung: ${runs.length} Fahrten`, { sticky: true, action: { label: 'Bericht', onClick: share } }); }
  show();
}
