// @ts-check
// popup-scale.js — Popups (flach und ganz) wachsen aus der Pfeilspitze und schrumpfen samt Spitze dorthin zurück (lazy aus map.js).
// Reine Verzierung: hängt an popupopen/popupclose (Leaflet) und popupdismiss/popupstay (map-gestures.js) und ändert nichts am Öffnen und Schließen. Den Wechsel flach ↔ ganz bewegt popup-morph.js.

import AppConfig from '../shared/config.js';
import { reducedMotion } from '../shared/layout-mode.js';

const SMALL = 0;   // ganz in die Spitze hinein
const ID = 'popup-scale';

/** @param {any} map */
export function initPopupScale(map) {
  /** Schrumpfen, das schon läuft, während noch offen ist, ob der Tipp ins Leere gilt @type {WeakMap<HTMLElement, Animation>} */
  const dismissing = new WeakMap();
  map.on('popupdismiss', (/** @type {any} */ e) => {
    const element = e.popup.getElement(), animation = element && scale(element, true, e.duration);
    if (animation) dismissing.set(element, animation);
  });
  map.on('popupstay', (/** @type {any} */ e) => {
    const element = e.popup.getElement(), animation = element && dismissing.get(element);
    if (!animation || animation.playState === 'idle') return;
    dismissing.delete(element);
    animation.reverse();   // von hier zurück zur vollen Größe
    animation.finished.then(() => animation.cancel(), () => {});
  });
  /** @param {any} popup @param {boolean} leaving */
  const react = (popup, leaving) => {
    const element = popup.getElement();
    if (!element) return;
    // Ein Pin, der nur fürs Popup aus dem Kreis geholt war, meldet beim Zurücklegen ein zweites popupclose: nicht noch einmal schrumpfen
    if (leaving && element.classList.contains('popup-leaving')) return;
    element.classList.toggle('popup-leaving', leaving);   // sofort: ein schwindendes Popup fängt nichts mehr ab
    // Erst wenn Öffnen/Schließen ganz durch ist (Klassen); was dann schon wieder anders ist, bleibt unbewegt.
    // Beim Öffnen misst marker-manager.js noch ein Bild später (Platz, Logo): erst danach verkleinern, sonst misst es das kleine
    const run = () => {
      if (map.hasLayer(popup) === leaving) return;
      // Läuft das Schrumpfen schon (popupdismiss), geht es weiter statt von vorn
      const early = leaving ? dismissing.get(element) : undefined;
      dismissing.delete(element);
      const animation = early && early.playState !== 'idle' ? early : scale(element, leaving);
      // Geschrumpft heißt weg: bliebe es stehen (Leaflet: 200 ms), wartete ein gleich danach geöffnetes unnötig (popup.css)
      if (leaving) animation?.finished.then(() => { if (!map.hasLayer(popup)) element.remove(); }, () => {});
    };
    queueMicrotask(leaving ? run : () => requestAnimationFrame(run));
  };
  map.on('popupopen', (/** @type {any} */ e) => react(e.popup, false));
  map.on('popupclose', (/** @type {any} */ e) => react(e.popup, true));
}

/** @param {HTMLElement} element @param {boolean} leaving @param {number} [duration] */
function scale(element, leaving, duration = AppConfig.settings.popupScaleMs) {
  element.getAnimations().forEach(animation => { if (animation.id === ID) animation.cancel(); });
  const tip = element.querySelector('.leaflet-popup-tip');
  if (!tip || !element.isConnected || element.matches('.popup-growing, .popup-shrinking, .is-waiting')) return;
  if (reducedMotion()) return;
  // Fester Punkt ist die Pfeilspitze. `scale` wirkt vor Leaflets Verschiebung (transform), darum zählt sie zum Ursprung dazu.
  // Gewartet wird wie beim laufenden Einblenden (popup.css: erst schrumpft das alte), auch wenn das alte inzwischen weg ist
  const fade = leaving ? null : element.getAnimations().find(a => /** @type {any} */ (a).transitionProperty === 'opacity');
  const box = element.getBoundingClientRect(), point = tip.getBoundingClientRect(), shift = L.DomUtil.getPosition(element) ?? { x: 0, y: 0 };
  const apex = element.classList.contains('popup-flipped') ? point.top : point.bottom;
  element.style.setProperty('--grow-origin', `${shift.x + point.left + point.width / 2 - box.left}px ${shift.y + apex - box.top}px`);
  return element.animate([{ scale: SMALL }, { scale: 1 }], {
    id: ID, duration, easing: 'ease-out',
    direction: leaving ? 'reverse' : 'normal', fill: leaving ? 'forwards' : 'backwards',
    delay: Number(fade?.effect?.getTiming().delay) || 0,
  });
}
