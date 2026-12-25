// @ts-check
// list-rewind.js — Umbruch Ende ↔ Anfang der Trefferliste (Pfeiltasten): anfahren, unter einem verwischten Symbolbild über die Mitte springen, ins Ziel
// ausrollen. Immer gleich lang, egal wie weit. Rad oder Klick beenden die Fahrt sofort. Leaf, erst bei der ersten Pfeiltaste geladen (listing-core.js).

const DURATION_MS = 600;
const SCREENS = 4;   // so viele Listenhöhen werden von der Strecke gezeigt

/**
 * @param {HTMLElement} list @param {() => number} remaining Weg bis zum Ziel, jedes Mal neu gemessen (Einträge bekommen erst beim Zeichnen ihre Höhe)
 * @returns {() => void} beendet die Fahrt sofort am Ziel; weitere Aufrufe tun nichts
 */
export function rewind(list, remaining) {
  const from = list.scrollTop, way = remaining(), shown = Math.sign(way) * Math.min(Math.abs(way), SCREENS * list.clientHeight);
  const veil = document.createElement('div'), box = list.getBoundingClientRect(), outer = /** @type {HTMLElement} */ (list.parentElement),
    at = outer.getBoundingClientRect(), head = /** @type {HTMLElement | null} */ (list.querySelector('.country-group-header'))?.offsetHeight ?? 0;
  veil.className = 'rush-veil';   // Aussehen: result-list.css
  veil.setAttribute('aria-hidden', 'true');
  veil.style.cssText = `top:${box.top - at.top + head}px;left:${box.left - at.left + 1}px;width:${box.width - 2}px;height:${box.height - head - 1}px`;
  outer.append(veil);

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
