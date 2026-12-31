// @ts-check
// list-rewind.js — Umbruch Ende ↔ Anfang der Trefferliste (Pfeiltasten): anfahren, unter einem verwischten Symbolbild über die Mitte springen, ins Ziel
// ausrollen. Bei kurzen Listen (unter AppConfig.rewind.far Listenhöhen) ohne Bild und Sprung: die ganze Strecke rollt. Immer gleich lang, egal wie weit. Rad oder Klick beenden die Fahrt sofort. Erst bei der ersten Pfeiltaste geladen (listing-core.js).

import AppConfig from '../shared/config.js';

// Symbolbild: drei Einträge je Kachel (Symbol, Name, Anschrift, Lesezeichen), senkrecht verwischt; Zeilen oben und unten doppelt → nahtlos.
// Hier statt in einer CSS-Datei, damit es den Start nicht belastet (erst mit dieser Datei geladen).
/** Wert aus tokens.css (ein Bild im data:-Link kann selbst keine Variablen lesen) */
const token = (/** @type {string} */ name) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
function image() {
  const { width: w, rowHeight: h, blur } = AppConfig.rewind;
  // Ein Eintrag: Symbol, Name und Lesezeichen, Anschrift, Trennlinie
  const row = `<circle cx='22' cy='24' r='11'/><path d='M44 14h210v16H44zM${w - 36} 14h14v19h-14z'/>`
    + `<path opacity='${token('op-secondary')}' d='M44 40h165v9H44zm0 16h125v9H44z'/><path opacity='${token('op-muted')}' d='M10 ${h - 4}h${w - 20}v2H10z'/>`;
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${3 * h}'><filter id='v' filterUnits='userSpaceOnUse' x='0' y='-60' width='${w}' height='${3 * h + 120}'>`
    + `<feGaussianBlur stdDeviation='0 ${blur}'/></filter><g filter='url(#v)' fill='${token('grey-47')}' opacity='${token('op-secondary')}'>`
    + [-1, 0, 1, 2, 3].map(i => `<g transform='translate(0 ${i * h})'>${row}</g>`).join('') + '</g></svg>';
}

/**
 * @param {HTMLElement} list @param {() => number} remaining Weg bis zum Ziel, jedes Mal neu gemessen (Einträge bekommen erst beim Zeichnen ihre Höhe)
 * @returns {() => void} beendet die Fahrt sofort am Ziel; weitere Aufrufe tun nichts
 */
export function rewind(list, remaining) {
  const { screens, far: farFrom } = AppConfig.rewind, duration = 1000 * parseFloat(token('dur-rewind'));
  const far = list.scrollHeight >= farFrom * list.clientHeight;
  const from = list.scrollTop, way = remaining(), shown = far ? Math.sign(way) * Math.min(Math.abs(way), screens * list.clientHeight) : way;
  const veil = document.createElement('div'), box = list.getBoundingClientRect(), outer = /** @type {HTMLElement} */ (list.parentElement),
    at = outer.getBoundingClientRect(), head = /** @type {HTMLElement | null} */ (list.querySelector('.country-group-header'))?.offsetHeight ?? 0;
  veil.className = 'rush-veil';
  veil.setAttribute('aria-hidden', 'true');
  const px = (/** @type {string} */ name, /** @type {number} */ value) => veil.style.setProperty(`--veil-${name}`, `${value}px`);
  px('y', box.top - at.top + head);
  px('x', box.left - at.left + 1);
  px('w', box.width - 2);
  px('h', box.height - head - 1);
  veil.style.setProperty('--veil-image', `url("data:image/svg+xml,${encodeURIComponent(image())}")`);
  if (far) outer.append(veil);

  let start = 0, frame = 0, over = false;
  const stop = () => {
    if (over) return;
    over = true;
    cancelAnimationFrame(frame);
    list.removeEventListener('wheel', stop, true);
    list.removeEventListener('mousedown', stop, true);
    veil.remove();
    list.scrollTop += remaining();
  };
  const step = (/** @type {number} */ now) => {
    start ||= now;
    const t = Math.min(1, (now - start) / duration), done = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    if (t === 1) { stop(); return; }
    veil.style.opacity = String(Math.min(1, 2.5 * (2 * Math.min(t, 1 - t)) ** 2));   // wie das Tempo, um die Mitte voll deckend
    veil.style.backgroundPositionY = `${-Math.round(shown * done / 3)}px`;
    list.scrollTop = done < 0.5 ? from + shown * done : list.scrollTop + remaining() - shown * (1 - done);
    frame = requestAnimationFrame(step);
  };
  // In der Einfang-Phase: erst ans Ziel, dann wirkt das Rad (rollInStep) von dort aus
  list.addEventListener('wheel', stop, { capture: true, passive: true });
  list.addEventListener('mousedown', stop, true);
  frame = requestAnimationFrame(step);
  return stop;
}
