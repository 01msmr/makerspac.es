// @ts-check
// pointer.js — Hover gilt nur, wenn sich die Maus selbst bewegt. Rutscht etwas unter den ruhenden Zeiger (Umkreis per Tastatur verkleinert, Fenster wird
// kürzer, Zoom), meldet der Browser trotzdem „mouseover“: dann erst bei der ersten Bewegung darüber. Leaf-Modul.

let x = -1, y = -1;
globalThis.addEventListener?.('mousemove', (/** @type {MouseEvent} */ e) => { x = e.clientX; y = e.clientY; }, true);   // in Node (Tests) gibt es das nicht

/** @param {MouseEvent | undefined} event das „mouseover“ @param {Element} element worüber @param {() => void} run
 *  @param {boolean} [open] ist schon offen: dann gilt auch die ruhende Maus (die Liste rückt nach dem Wachsen selbst unter ihr weg) */
export function onRealHover(event, element, run, open) {
  if (open || event?.clientX !== x || event.clientY !== y) return run();
  element.addEventListener('mousemove', run, { once: true });
  element.addEventListener('mouseleave', () => element.removeEventListener('mousemove', run), { once: true });
}
