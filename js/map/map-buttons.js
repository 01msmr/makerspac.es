// map-buttons.js — Knopf „‹“ zurück (Phone: in der Karte, Desktop: neben dem Zahnrad) samt Verlauf der Kreise, und Klick auf das Logo (alles zurücksetzen)

import { appContext } from '../shared/app-context.js';
import { isTouch } from '../shared/layout-mode.js';
import { clearStickyPopup } from './marker-manager.js';
import { zoomManager } from './zoom-manager.js';

/** Schritte in Kreise hinein: je der Stand davor @type {any[]} */
const steps = [];
/** @type {(() => void)[]} */ const updates = [];
const updateButtons = () => updates.forEach(update => update());

/** Filter und Suche, zu denen der Verlauf gehört */
const filterState = () => {
  const search = appContext.searchHeader;
  return JSON.stringify([search.searchBar?.value ?? '', search.pillsManager?.getPillsArray(), [...search.searchFilter.selectedStyles]]);
};

/** Neue Suche, neuer Filter, × am Chip oder Logo: Der Verlauf gilt nicht mehr */
function prune() {
  const top = steps.at(-1);
  if (top && (top.own !== appContext.searchHeader.searchFilter.circle || top.filters !== filterState())) steps.length = 0;
}

/** Merkt den Stand vor einem Kreis. @param {any} map @param {() => void} enter schränkt die Liste ein und fährt hinein */
export function recordStep(map, enter) {
  const filter = appContext.searchHeader.searchFilter;
  const step = { center: map.getCenter(), zoom: map.getZoom(), circle: filter.circle, bounds: zoomManager.previousZoomBounds, area: zoomManager._area, moved: zoomManager._userMoved };
  enter();
  steps.push({ ...step, own: filter.circle, filters: filterState() });
  updateButtons();
}

/** Einen Kreis zurück: Ausschnitt und Liste von davor. @returns {boolean} false: es gab keinen */
export function stepBack() {
  prune();
  const step = steps.pop();
  if (!step) return false;
  clearStickyPopup();
  appContext.searchHeader.restoreCircle(step.circle);
  zoomManager.flyBack(step);
  updateButtons();
  return true;
}

/** @param {any} map */
export function initMapButtons(map) {
  connectRezoomButton(map, document.getElementById('map-zoom-out-btn'), () => zoomManager.showLastArea());

  const desktopButton = isTouch() ? null : document.getElementById('desktop-rezoom-btn');
  connectRezoomButton(map, desktopButton, () => appContext.searchHeader?.reZoom());
  document.addEventListener('filterResultsChanged', () => queueMicrotask(() => { prune(); updateButtons(); }));   // nach recordStep
  if (desktopButton) {
    document.addEventListener('filterResultsChanged', () => {
      zoomManager._userMoved = false;
      desktopButton.classList.remove('visible');
    });
  }

  document.querySelector('.title-bar a')?.addEventListener('click', e => {
    e.preventDefault();
    appContext.mobileFilterUI?.close?.();
    clearStickyPopup();
    appContext.searchHeader?.clearAllFilters();
    zoomManager.handleEmptySearch();
  });
}

/**
 * Ein Knopf, zwei Schritte: Nach dem Verschieben erst zurück zum Ausschnitt (goBack), danach bzw. sonst einen Kreis zurück.
 * @param {any} map @param {HTMLElement | null} button @param {() => void} goBack
 */
function connectRezoomButton(map, button, goBack) {
  if (!button) return;
  const hasMoved = () => zoomManager._userMoved && !!zoomManager.previousZoomBounds;
  const update = () => button.classList.toggle('visible', steps.length > 0 || hasMoved());
  updates.push(update);
  map.on('dragstart', () => setTimeout(update, 0));   // der ZoomManager setzt _userMoved im selben Ereignis
  map.on('moveend zoomend', update);
  button.addEventListener('click', e => {
    e.stopPropagation();
    if (hasMoved()) { zoomManager._userMoved = false; goBack(); }
    else stepBack();
    update();
  });
}
