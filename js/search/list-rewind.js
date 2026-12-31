// @ts-check
// list-rewind.js — Umbruch Ende ↔ Anfang der Trefferliste (Pfeiltasten): anfahren, unter einem verwischten Symbolbild über die Mitte springen, ins Ziel
// ausrollen. Bei kurzen Listen (unter FAR Listenhöhen) ohne Bild und Sprung: die ganze Strecke rollt. Immer gleich lang, egal wie weit. Rad oder Klick beenden die Fahrt sofort. Leaf, erst bei der ersten Pfeiltaste geladen (listing-core.js).

const DURATION_MS = 600;
const SCREENS = 4;   // so viele Listenhöhen werden von der Strecke gezeigt
const FAR = 3;       // erst ab so vielen Listenhöhen Inhalt: Symbolbild und Sprung

// Symbolbild: drei Einträge je Kachel (Symbol, Name, Anschrift, Lesezeichen), senkrecht verwischt; Zeilen oben und unten doppelt → nahtlos.
// Hier statt in einer CSS-Datei, damit es den Start nicht belastet (erst mit dieser Datei geladen).
/** Wert aus tokens.css (ein Bild im data:-Link kann selbst keine Variablen lesen) */
const token = (/** @type {string} */ name) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
function image() {
  const row = `<circle cx='22' cy='24' r='11'/><path d='M44 14h210v16H44zM324 14h14v19h-14z'/><path opacity='${token('op-secondary')}' d='M44 40h165v9H44zm0 16h125v9H44z'/><path opacity='${token('op-muted')}' d='M10 76h340v2H10z'/>`;
  return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 240'><filter id='v' filterUnits='userSpaceOnUse' x='0' y='-60' width='360' height='360'>"
    + `<feGaussianBlur stdDeviation='0 7'/></filter><g filter='url(#v)' fill='${token('grey-47')}' opacity='${token('op-secondary')}'>`
    + [-80, 0, 80, 160, 240].map(y => `<g transform='translate(0 ${y})'>${row}</g>`).join('') + '</g></svg>';
}

/**
 * @param {HTMLElement} list @param {() => number} remaining Weg bis zum Ziel, jedes Mal neu gemessen (Einträge bekommen erst beim Zeichnen ihre Höhe)
 * @returns {() => void} beendet die Fahrt sofort am Ziel; weitere Aufrufe tun nichts
 */
export function rewind(list, remaining) {
  const far = list.scrollHeight >= FAR * list.clientHeight;
  const from = list.scrollTop, way = remaining(), shown = far ? Math.sign(way) * Math.min(Math.abs(way), SCREENS * list.clientHeight) : way;
  const veil = document.createElement('div'), box = list.getBoundingClientRect(), outer = /** @type {HTMLElement} */ (list.parentElement),
    at = outer.getBoundingClientRect(), head = /** @type {HTMLElement | null} */ (list.querySelector('.country-group-header'))?.offsetHeight ?? 0;
  veil.className = 'rush-veil';
  veil.setAttribute('aria-hidden', 'true');
  veil.style.cssText = `top:${box.top - at.top + head}px;left:${box.left - at.left + 1}px;width:${box.width - 2}px;height:${box.height - head - 1}px;`
    + `background:var(--dropdown-bg) url("data:image/svg+xml,${encodeURIComponent(image())}") 0 0/100% auto repeat-y`;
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
    const t = Math.min(1, (now - start) / DURATION_MS), done = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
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
