// embed-overlay.js — „+“-Fenster: Rahmen (öffnen, schließen, Tastatur) und Reiter. Inhalte: space-form-view.js + space-editor.js (add/edit), overlay-panels.js, changes-panel.js

import { appContext } from '../shared/app-context.js';
import { renderChanges } from './changes-panel.js';
import { aboutPanel, embedPanel, newsPanel, snippets, tabBar, brand } from './overlay-panels.js';
import { embedText, ts } from './overlay-texts.js';
import { initSpaceEditor } from './space-editor.js';
import { spacePanel } from './space-form-view.js';
import { closeButtonHtml } from '../shared/close-button.js';

/** „add“ und „edit“ sind zwei Reiter, aber EIN Bereich (Formular + Suche): der Reiter bestimmt den Modus. */
const PANEL_OF = { editspace: 'addspace' };

// ─── Öffnen und Schließen ─────────────────────────────────────────────────────

/** Der Klick auf „+“ liegt in overlay-loader.js (lädt dieses Modul erst bei Bedarf). `editId`: diesen Space gleich zum Bearbeiten öffnen */
export function openOverlayTab(tab, { editId = null } = {}) {
  const existing = document.querySelector('.embed-overlay');
  if (existing && editId == null) {
    existing.querySelector(`.embed-tab[data-tab="${tab}"]`)?.click();
    return;
  }
  if (existing) closeOverlay();   // neu aufbauen, damit der Space frisch vorbelegt wird
  showOverlay(tab, editId);
}

function closeOverlay() {
  const backdrop = document.querySelector('.embed-backdrop');
  if (backdrop) {
    backdrop.classList.remove('show');
    backdrop.classList.add('fade-out');
    setTimeout(() => backdrop.remove(), 300);
  }
  document.querySelector('.embed-overlay')?.remove();
  document.body.style.overflow = '';
}

function showOverlay(tab, editId) {
  const backdrop = document.createElement('div');
  backdrop.className = 'map-backdrop embed-backdrop';
  backdrop.style.zIndex = 'calc(var(--z-overlay) - 1)';   // knapp unter dem Overlay
  document.body.appendChild(backdrop);
  requestAnimationFrame(() => backdrop.classList.add('show'));

  const overlay = document.createElement('div');
  overlay.className = 'embed-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', ts('moreTitle', 'more on makerspac.es'));
  overlay.innerHTML = `
    <div class="embed-modal">
      <div class="embed-modal-header">
        <div class="embed-modal-header-text">
          <h2>${brand(ts('moreTitle', 'more on makerspac.es'))}</h2>
          ${tabBar()}
        </div>
        ${closeButtonHtml(ts('close', 'close'), 'embed-close-btn')}
      </div>
      <hr class="embed-modal-divider">
      <div class="embed-modal-scroll">
        ${spacePanel()}
        ${embedPanel()}
        ${aboutPanel()}
        ${newsPanel()}
      </div>
    </div>`;
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';

  overlay.addEventListener('click', e => { if (e.target === overlay) closeOverlay(); });
  overlay.querySelector('.embed-close-btn').addEventListener('click', closeOverlay);
  trapKeyboard(overlay);
  linkHeaderToScroll(overlay);
  initCopyButtons(overlay);

  const editor = initSpaceEditor(overlay.querySelector('.embed-tab-panel[data-tab="addspace"]'));
  const switchTab = initTabs(overlay, editor);
  const space = editId == null ? null : appContext.locationById?.get(editId);   // Einstieg über den Stift im Popup
  if (space) {
    switchTab('editspace', { focus: false });   // kein Fokus → keine Bildschirmtastatur auf Touch
    editor.chooseSpace(space);
  } else {
    switchTab(tab);
  }
}

// ─── Rahmen ───────────────────────────────────────────────────────────────────

const FOCUSABLE = 'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';

/** Escape schließt, Tab bleibt im Fenster, alle anderen Tasten erreichen die Karte dahinter nicht (capture: vor deren Listenern) */
function trapKeyboard(overlay) {
  const onKey = e => {
    if (!overlay.isConnected) { document.removeEventListener('keydown', onKey, true); return; }
    // In Formularfeldern nur Escape + Tab abfangen, damit deren eigene Tasten (Vorschlagslisten) weiter funktionieren
    const inField = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (!inField || e.key === 'Escape' || e.key === 'Tab') e.stopImmediatePropagation();
    if (e.key === 'Escape') closeOverlay();
    if (e.key === 'Tab') keepFocusInside(overlay, e);
  };
  document.addEventListener('keydown', onKey, true);
}

function keepFocusInside(overlay, e) {
  const focusable = [...overlay.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null);
  const [first, last] = [focusable[0], focusable.at(-1)];
  if (document.activeElement !== (e.shiftKey ? first : last) && overlay.contains(document.activeElement)) return;
  e.preventDefault();
  (e.shiftKey ? last : first)?.focus();
}

/** Schatten unter dem Kopf und der stehenden Tagesüberschrift („news“), sobald Inhalt darunterliegt; Mausrad über dem Kopf scrollt den Inhalt */
function linkHeaderToScroll(overlay) {
  const header = overlay.querySelector('.embed-modal-header'), scroller = overlay.querySelector('.embed-modal-scroll');
  scroller.addEventListener('scroll', () => {
    header.classList.toggle('scrolled', scroller.scrollTop >= 100);
    const top = scroller.getBoundingClientRect().top;
    for (const group of scroller.querySelectorAll('.changes-day-group')) {
      // Die Gruppe beginnt über dem Rand: ihre Überschrift steht, die Einträge laufen darunter durch
      group.firstElementChild?.classList.toggle('stuck', group.getBoundingClientRect().top < top - 1);
    }
  }, { passive: true });
  header.addEventListener('wheel', e => { scroller.scrollTop += e.deltaY; e.preventDefault(); }, { passive: false });
}

// ─── Reiter ───────────────────────────────────────────────────────────────────

/** @returns {(tab: string, opts?: { focus?: boolean }) => void} */
function initTabs(overlay, editor) {
  const buttons = [...overlay.querySelectorAll('.embed-tab')], panels = [...overlay.querySelectorAll('.embed-tab-panel')];
  let newsLoaded = false;
  function switchTab(tab, { focus = true } = {}) {
    const panel = PANEL_OF[tab] || tab;
    buttons.forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    panels.forEach(p => { p.hidden = p.dataset.tab !== panel; });
    overlay.querySelector('.embed-modal-scroll').scrollTop = 0;
    overlay.querySelector('.embed-modal-header').classList.remove('scrolled');
    if (panel === 'addspace') editor.setEditMode(tab === 'editspace', { focus });
    if (tab === 'changes' && !newsLoaded) { newsLoaded = true; loadNews(overlay.querySelector('.changes-list')); }
  }
  buttons.forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  return switchTab;
}

function initCopyButtons(overlay) {
  overlay.querySelectorAll('.embed-copy-btn').forEach((btn, i) => btn.addEventListener('click', () => {
    navigator.clipboard.writeText(snippets[i]);
    btn.textContent = embedText().copied;
    setTimeout(() => { btn.textContent = embedText().copy; }, 2500);
  }));
}

// ─── Reiter „news“ ────────────────────────────────────────────────────────────

/** Daten erst beim ersten Anzeigen (data/changes.json, über den Service Worker Netz zuerst) */
async function loadNews(list) {
  const data = await fetch('./data/changes.json').then(async res => (res.ok ? await res.json() : null)).catch(() => null);   // offline → leere Liste
  renderChanges(list, data?.entries ?? [], { features: data?.features, lang: appContext.i18n?.currentLang || 'en', locationById: appContext.locationById, onOpen: openSpaceOnMap });
}

/**
 * Space aus dem Reiter „news“ auf der Karte öffnen: Overlay zu, Space wie bei einem Listen-Klick wählen und das Popup öffnen.
 * Auf Touch öffnet handleItemClick das Popup selbst; am Desktop (Hover-Popups) nicht → hier ergänzt und „sticky“ gesetzt.
 */
function openSpaceOnMap(location) {
  closeOverlay();
  appContext.routingManager?.releaseCountryFor(location);
  appContext.searchHeader?.handleItemClick(location);
  const marker = appContext.markerById.get(location.ID);
  if (!marker) return;
  const open = () => {
    if (!marker.isPopupOpen()) { marker._openedByItemClick = true; marker.openPopup(); }
    appContext.mapUtils?.setStickyPopup?.(marker);
  };
  setTimeout(() => {
    const clusters = appContext.clusterGroup;
    if (/** @type {any} */ (marker)._map || marker._icon || !clusters?.zoomToShowLayer) open();
    else clusters.zoomToShowLayer(marker, open);   // Marker steckt in einem Cluster → erst aufdecken
  }, 500);
}
