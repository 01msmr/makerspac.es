// overlay-loader.js — lädt das "+"-Overlay (Add Space / Embed / About) erst bei Bedarf (Leaf, ≈ 70 KB gespart)
//
// embed-overlay.js importiert das Formular (space-editor.js …) und die Hilfetexte; beides wird nur nach Tipp auf
// "+" oder auf die Einstellungs-Links gebraucht. Deshalb steht es nicht im Import-Graph von map.js / modulepreload.

// Lazy-Stylesheets (settings.css: Einstellungen + Sync-Dialoge, overlay.css: „+“-Overlay): als <link> VOR main-responsive.css eingefügt, damit die
// Kaskadenposition der Regeln wie vorher bleibt (vorher standen sie in main-components.css). Idempotent; löst auch bei Ladefehlern auf (nie hängen bleiben).
import { appContext } from '../shared/app-context.js';

const cssLoads = new Map();
export function ensureCss(href) {
  if (!cssLoads.has(href)) {
    cssLoads.set(href, new Promise(resolve => {
      if (document.querySelector(`link[rel="stylesheet"][href="${href}"]`)) return resolve();
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = link.onerror = () => resolve();
      const anchor = document.querySelector('link[rel="stylesheet"][href="css/main-responsive.css"]');
      if (anchor) anchor.before(link); else document.head.appendChild(link);
    }));
  }
  return cssLoads.get(href);
}
/** Stylesheets des „+“-Overlays, Reihenfolge = Kaskade */
const loadOverlayCss = () => Promise.all([ensureCss('css/overlay.css'), ensureCss('css/space-form-view.css'), ensureCss('css/changes-panel.css')]);
/** Alle Lazy-Stylesheets nach dem Start im Leerlauf laden (map.js) — vor dem ersten Gebrauch wartet ensureCss ohnehin darauf */
export const preloadStyles = () => Promise.all([ensureCss('css/settings.css'), loadOverlayCss()]);

let overlayModule = null;
const loadOverlay = async () => {
  // Modul + Stylesheet + Texte des Overlays (Bundle „overlay“: about, embedGuide, changes) parallel
  const [mod] = await Promise.all([(overlayModule ??= import('./embed-overlay.js')), loadOverlayCss(), appContext.i18n?.loadBundle?.('overlay')]);
  return mod;
};

let qrPromise = null;
/** QR-Code-Bibliothek (libs/qrcode.min.js, 7 KB komprimiert) erst bei Bedarf laden — nur die QR-Dialoge (Einstellungen, Favoriten-Sync) brauchen sie; vorher lud sie bei jedem Start mit */
export function loadQrCode() {
  if (typeof globalThis.QRCode !== 'undefined') return Promise.resolve(globalThis.QRCode);
  return (qrPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'libs/qrcode.min.js';
    s.onload = () => resolve(globalThis.QRCode);
    s.onerror = () => { qrPromise = null; reject(new Error('libs/qrcode.min.js konnte nicht geladen werden')); };
    document.head.appendChild(s);
  }));
}

/** Öffnet das Overlay auf dem gewünschten Tab ('addspace' | 'embed' | 'about' | 'changes'); `editId`: Space direkt zum Bearbeiten wählen */
export async function openOverlayTab(tab, opts) {
  (await loadOverlay()).openOverlayTab(tab, opts);
}

/** `/?edit=ID` (Link aus dem Admin, Reiter „Spaces“): Overlay direkt im Bearbeiten-Modus für diesen Space; Parameter wird entfernt */
export async function openEditFromUrl() {
  const url = new URL(location.href);
  // `/?overlay=changes` (Link „Änderungen“ aus dem Admin): Overlay direkt auf dem Reiter „new“; Parameter wird entfernt
  if (url.searchParams.get('overlay') === 'changes') {
    url.searchParams.delete('overlay');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
    openOverlayTab('changes');
    return;
  }
  const id = Number(url.searchParams.get('edit'));
  if (!url.searchParams.has('edit')) return;
  url.searchParams.delete('edit');
  history.replaceState(null, '', url.pathname + url.search + url.hash);
  if (!Number.isInteger(id) || id <= 0) return;
  // Auf die Daten warten (Phase „data“) — das Formular liest sie beim Öffnen
  for (let i = 0; i < 40 && !appContext.locationById?.has(id); i++) await new Promise(r => setTimeout(r, 250));
  openOverlayTab('editspace', { editId: id });
}

/** "+" im Logo: Overlay öffnen; Modul bei erster Absicht (pointerdown/hover) vorladen */
export function initOverlayTrigger() {
  const btn = document.querySelector('.tool-add');
  if (!btn) return;
  for (const type of ['pointerdown', 'mouseenter']) btn.addEventListener(type, loadOverlay, { passive: true, once: true });
  btn.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    openOverlayTab('changes');   // erster Reiter „news“
  });
}
