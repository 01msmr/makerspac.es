// @ts-check
// pin-halo.js — grauer Schein um einen Pin, damit er sich ab Stadt-Zoom von der dichten Karte abhebt.
// Ebenen von unten: Schein (Leaflets Schatten-Ebene, 500) → Linie zur Liste (LINE_PANE) → Pins (600). So verdeckt kein Schein die Linie oder einen Nachbar-Pin.

import AppConfig from '../shared/config.js';

export const HALO_PEAK = 0.7;      // Deckkraft in der Mitte (Pin-Mittelpunkt)
const HALO_STEPS = 4;   // 5 Stützstellen

/** Ebene der Linie zwischen Listeneintrag und Pin */
export const LINE_PANE = 'linePane';
const LINE_PANE_Z = 550;

/**
 * Deckkraft über den Radius t = 0 … 1 (Mitte → Rand): Smoothstep 1 − (3t² − 2t³), Steigung 0 an BEIDEN Enden, also kein Knick im Verlauf.
 * SVG-Verläufe sind stückweise linear, daher aus Stützstellen zusammengesetzt (Farbe: .pin-halo-s in main-layout.css).
 * @param {number} t
 */
export const haloOpacity = t => HALO_PEAK * (1 - t * t * (3 - 2 * t));

const stops = Array.from({ length: HALO_STEPS + 1 }, (_, i) => i / HALO_STEPS)
  .map(t => `<stop class="pin-halo-s" offset="${t}" stop-opacity="${+haloOpacity(t).toFixed(4)}"/>`).join('');
// Größe und Lage: .pin-halo-box in main-layout.css. Kreis mit Verlauf im SVG statt CSS-Verlauf mit Farbfunktion: der war auf dem iPhone schon einmal nicht zu sehen
export const HALO_SVG = '<svg class="leaflet-marker-shadow pin-halo-box" aria-hidden="true">' +
  `<defs><radialGradient id="pin-halo-g">${stops}</radialGradient></defs><circle class="pin-halo" cx="50%" cy="50%" r="50%" fill="url(#pin-halo-g)"/></svg>`;

/**
 * Gibt dem Pin-Symbol den Schein als Leaflet-Schatten mit. Beim Farbwechsel des Pins bleibt das Element, nichts blendet neu ein.
 * @param {any} icon @returns {any}
 */
export function withHalo(icon) {
  icon.createShadow = (/** @type {Element | undefined} */ existing) => {
    if (existing) return existing;
    const box = document.createElement('div');
    box.innerHTML = HALO_SVG;
    return box.firstElementChild;
  };
  return icon;
}

/** Ebene für die Linie anlegen; Schein erst bei hohem Zoom zeigen (Klasse am Karten-Container, das Einblenden macht CSS) @param {import('leaflet').Map} map */
export function initPinHalo(map) {
  map.createPane(LINE_PANE).style.zIndex = String(LINE_PANE_Z);
  const syncHalo = () => map.getContainer().classList.toggle('halo-on', map.getZoom() >= AppConfig.settings.haloMinZoom);
  map.on('zoomend', syncHalo);
  syncHalo();
}
