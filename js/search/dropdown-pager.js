// dropdown-pager.js — Seitenweises Blättern im Dropdown-Grid (Phone/Tablet)
//
// Zuständig für: Auffüllen der letzten Zeile (Raster, Nummern, Snap-Punkte: result-list.css), Hoch/Runter-Buttons
// (1× Seite, 2× ein Land zurück / weiter, bei nur einem Land Anfang / Ende, 3× Anfang / Ende), Mausrad und die Rand-Indikatoren.
// Das Filter-Pane und die Chip-Leiste liegen in mobile-filter.js. Grid-Maße: layout-mode.js (`gridSpec`).

import { COMPLETE_LIST } from './listing-core.js';
import { appContext } from '../shared/app-context.js';
import { isMobileUI, isTablet, currentGridSpec } from '../shared/layout-mode.js';

const DROPDOWN_ID = 'suggestions-dropdown';
const FLASH_MS = 1200;
const FLASH_DELAY_MS = 250;   // der Ländername wartet so lange: folgt ein dritter Tipp, erscheint nur dessen Ansage
const FLASH_IN = 120 / FLASH_MS, FLASH_OUT = 60 / FLASH_MS;   // schnell ein, noch schneller aus
const NAV_RESET_MS = 600;       // Klick-Zähler/Icon nach dieser Pause zurücksetzen

// Icon je Klick-Stufe (1 Seite → 4 Seiten → zum Rand)
const NAV_ICONS = {
  up:   ['fa-angle-up', 'fa-angles-up', 'fa-arrows-up-to-line'],
  down: ['fa-angle-down', 'fa-angles-down', 'fa-arrows-down-to-line'],
};

const dropdownEl = () => document.getElementById(DROPDOWN_ID);
const navIcon = direction => document.querySelector(`#dropdown-nav-${direction} i`);

class DropdownPager {
  constructor() {
    this._navClickCounts = { up: 0, down: 0 };
    this._navClickTimers = { up: null, down: null };
    this._endRaf = 0;                // geplante Prüfung der Rand-Indikatoren
    this._scrollRaf = null;          // laufende programmatische Scroll-Animation
    this._scrollTarget = null;
    this._scrollingToEnd = false;    // Animation zum Rand läuft
    this._tapStart = 0;              // Scroll-Stand vor dem ersten Tipp einer Folge
    /** @type {number | null} Land des letzten Länder-Sprungs (Platz in der Liste); Wischen und neue Liste vergessen es */
    this._atCountry = null;
  }

  init() {
    document.getElementById('dropdown-nav-up')?.addEventListener('click', () => this._navClick('up'));
    document.getElementById('dropdown-nav-down')?.addEventListener('click', () => this._navClick('down'));

    const dropdown = dropdownEl();
    if (!dropdown) return;

    // Letzte Zeile auffüllen und Blätter-Knöpfe zurücksetzen, wenn sich der Inhalt ändert
    new MutationObserver(mutations => {
      // Ghost-Items ignorieren (würden sonst Endlosschleife erzeugen)
      const ghostOnly = mutations.every(m =>
        /** @type {Element[]} */ ([...m.addedNodes, ...m.removedNodes]).every(node => node.classList?.contains('mf-ghost-item')));
      if (ghostOnly) return;
      this._atCountry = null;
      this.fillLastRow(dropdown);
      this._resetNavClick('up', false);
      this._resetNavClick('down', false);
      // erst nach dem nächsten Bild: sofort gelesen, erzwänge scrollTop ein zusätzliches Layout der frischen Liste
      cancelAnimationFrame(this._endRaf);
      this._endRaf = requestAnimationFrame(() => setTimeout(() => this._updateEndIndicators()));
    }).observe(dropdown, { childList: true, subtree: false });
    window.addEventListener('resize', () => this.fillLastRow(dropdown));   // Drehen: andere Spaltenzahl

    // Maus-Wheel → Snap-Seiten
    dropdown.addEventListener('wheel', e => {
      if (!isMobileUI()) return;
      e.preventDefault();
      this._scrollPages(e.deltaY > 0 ? 1 : -1);
    }, { passive: false });

    dropdown.addEventListener('touchstart', () => { this._atCountry = null; }, { passive: true });
    dropdown.addEventListener('touchend', () => this._updateEndIndicators(), { passive: true });
    dropdown.addEventListener('scroll', () => this._updateEndIndicators(), { passive: true });

    this._updateEndIndicators();
  }

  // ── Scrollen ────────────────────────────────────────────────────────────

  /** Um `pages` Seiten scrollen (negativ = hoch); rundet zuerst auf die nächste Seitengrenze */
  _scrollPages(pages) {
    const dropdown = dropdownEl();
    if (!dropdown) return;
    const pageH = currentGridSpec().pageHeight;
    // Nach einem Länder-Sprung steht die Liste zwischen zwei Seiten: zur nächsten Seitengrenze, ohne Zeilen zu überspringen
    const at = this._scrollTarget ?? dropdown.scrollTop;
    const base = (pages > 0 ? Math.floor((at + 1) / pageH) : Math.ceil((at - 1) / pageH)) * pageH;
    this._scrollTarget = base + pages * pageH;
    this._smoothScroll(dropdown, this._scrollTarget, 420);
  }

  _smoothScroll(el, targetTop, duration = 420) {
    if (this._scrollRaf) { // laufende Animation abbrechen (verhindert parallele RAF-Loops)
      cancelAnimationFrame(this._scrollRaf);
      this._scrollRaf = null;
    }
    const start = el.scrollTop;
    const end = Math.max(0, Math.min(targetTop, el.scrollHeight - el.clientHeight));
    const dist = end - start;
    const finish = () => {
      this._scrollRaf = null;
      this._scrollTarget = null;
      this._scrollingToEnd = false;
      el.classList.remove('is-paging'); // Snap nach der Animation wiederherstellen
    };
    if (dist === 0) { finish(); return; }

    el.classList.add('is-paging');
    const t0 = performance.now();
    const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const step = now => {
      const p = Math.min((now - t0) / duration, 1);
      el.scrollTop = start + dist * easeInOutCubic(p);
      if (p < 1) {
        this._scrollRaf = requestAnimationFrame(step);
      } else {
        finish();
        this._updateEndIndicators();
      }
    };
    this._scrollRaf = requestAnimationFrame(step);
  }

  // ── Hoch/Runter-Buttons ─────────────────────────────────────────────────

  _navClick(direction) {
    if (!isMobileUI()) return;
    dropdownEl()?.dispatchEvent(new Event(COMPLETE_LIST));   // Sprünge brauchen die ganze Liste
    clearTimeout(this._navClickTimers[direction]);
    const count = (this._navClickCounts[direction] || 0) + 1;
    this._navClickCounts[direction] = count;
    const sign = direction === 'up' ? -1 : 1;
    const icon = navIcon(direction);

    if (count === 1) {
      this._tapStart = this._scrollTarget ?? dropdownEl()?.scrollTop ?? 0;
      this._scrollPages(sign);
    } else if (count === 2) {
      // Zweiter Tipp: ein Land zurück / weiter; bei nur einem Land (Länderfilter) an Anfang / Ende, wie beim dritten
      if ((dropdownEl()?.querySelectorAll('.country-header').length ?? 0) > 1) this._jumpCountry(direction, sign);
      else this._jumpEdge(direction);
    } else {
      // Dritter Tipp: Anfang / Ende
      this._jumpEdge(direction);
      this._navClickCounts[direction] = 0;
      this._scheduleNavReset(direction);
      return;
    }

    if (icon && !this._scrollingToEnd) icon.className = `fas ${NAV_ICONS[direction][count - 1]}`;
    this._scheduleNavReset(direction);
  }

  /** Ein Land zurück / weiter vom Stand vor dem ersten Tipp, mit Namen über dem Raster; gibt es keines, an den Rand */
  _jumpCountry(direction, sign) {
    const dropdown = dropdownEl();
    const next = dropdown && this._countryStart(dropdown, sign);
    if (!next) { this._jumpEdge(direction); return; }
    closePopups();
    this._atCountry = next.index;
    this._smoothScroll(dropdown, next.top, direction === 'up' ? 500 : 600);
    flashName(dropdown, next.name, FLASH_DELAY_MS);
  }

  /** An Anfang / Ende, mit Ansage über dem Raster; das to-line-Icon bleibt während der Animation */
  _jumpEdge(direction) {
    const dropdown = dropdownEl();
    if (!dropdown) return;
    closePopups();
    this._scrollingToEnd = true;
    const icon = navIcon(direction);
    if (icon) icon.className = `fas ${NAV_ICONS[direction][2]}`;
    this._smoothScroll(dropdown, direction === 'up' ? 0 : dropdown.scrollHeight, direction === 'up' ? 500 : 600);
    const key = direction === 'up' ? 'listStart' : 'listEnd';
    flashName(dropdown, appContext.i18n?.t(`searchResults.${key}`) || key);   // sofort; ersetzt eine noch wartende Ansage des Landes
  }

  /** Erster Eintrag des Landes gleich davor / danach, vom Stand vor dem ersten Tipp aus; nie reihum. Die Länderzeile selbst ist hier unsichtbar.
   *  Die letzten Länder passen zusammen auf den letzten Bildschirm und teilen sich den Stand ganz unten: dort zählt ab dem letzten Sprung Land für Land.
   *  @returns {{top: number, name: string, index: number} | null} */
  _countryStart(dropdown, sign) {
    const zero = dropdown.getBoundingClientRect().top - dropdown.scrollTop, from = this._tapStart ?? 0;
    const max = dropdown.scrollHeight - dropdown.clientHeight;
    const starts = [...dropdown.querySelectorAll('.country-header + .listing-item')].map((el, index) => ({
      index,
      top: Math.min(max, Math.round(el.getBoundingClientRect().top - zero)),
      name: el.previousElementSibling?.querySelector('.country-filter-name')?.textContent ?? '',
    }));
    const last = this._atCountry === null ? undefined : starts[this._atCountry];
    if (last && Math.abs(last.top - from) <= currentGridSpec().rowH / 2) return starts[last.index + sign] ?? null;
    return (sign > 0 ? starts.find(s => s.top > from + 1) : starts.reverse().find(s => s.top < from - 1)) ?? null;
  }

  _scheduleNavReset(direction) {
    clearTimeout(this._navClickTimers[direction]);
    this._navClickTimers[direction] = setTimeout(() => this._resetNavClick(direction), NAV_RESET_MS);
  }

  _resetNavClick(direction, updateEnds = true) {
    clearTimeout(this._navClickTimers[direction]);
    this._navClickCounts[direction] = 0;
    const icon = navIcon(direction);
    if (icon) icon.className = `fas ${NAV_ICONS[direction][0]}`;
    if (updateEnds) this._updateEndIndicators(); // ggf. to-line-Icon wiederherstellen
  }

  /** Am Anfang/Ende: Button als `at-end` markieren und to-line-Icon zeigen; sonst normales Icon zurück */
  _updateEndIndicators() {
    const dropdown = dropdownEl();
    if (!dropdown || !isMobileUI()) return;
    const atTop = dropdown.scrollTop <= 1;
    const atBottom = dropdown.scrollTop >= dropdown.scrollHeight - dropdown.clientHeight - 1;
    this._applyEndState('up', atTop);
    this._applyEndState('down', atBottom);
  }

  _applyEndState(direction, atEnd) {
    const btn = document.getElementById(`dropdown-nav-${direction}`);
    const icon = btn?.querySelector('i');
    btn?.classList.toggle('at-end', atEnd);
    if (!icon) return;
    const [, , toLine] = NAV_ICONS[direction];
    if (atEnd) {
      icon.className = `fas ${toLine}`;
    } else if (!this._scrollingToEnd && icon.className.includes(toLine)) {
      // Endposition verlassen → normales Icon (außer während der Triple-Klick-Animation zum Rand)
      icon.className = `fas ${NAV_ICONS[direction][this._navClickCounts[direction] >= 2 ? 1 : 0]}`;
    }
  }

  // ── Raster ──────────────────────────────────────────────────────────────

  /** Füllt die letzte Zeile mit leeren Kacheln auf. Linien, Ecken, Nummern und Seitenanfänge macht das CSS (result-list.css „Raster“). */
  fillLastRow(dropdown) {
    // Länder-Anfänge sind zusätzliche Rastpunkte, sonst zöge das Raster den Sprung auf die Seitengrenze zurück
    dropdown.querySelectorAll('.country-header + .listing-item').forEach(el => el.classList.toggle('grid-country-start', isMobileUI()));
    const ghosts = dropdown.querySelectorAll('.mf-ghost-item');
    const { cols } = currentGridSpec();
    const missing = isMobileUI() ? (cols - (dropdown.querySelectorAll('.listing-item').length % cols)) % cols : 0;
    // schon passend und am Ende: nichts anfassen (jede Änderung weckt den MutationObserver)
    if (ghosts.length === missing && (missing === 0 || ghosts[missing - 1] === dropdown.lastElementChild)) return;
    ghosts.forEach(el => el.remove());
    for (let g = 0; g < missing; g++) {
      const ghost = document.createElement('div');
      ghost.className = 'mf-ghost-item';
      dropdown.appendChild(ghost);
    }
  }
}

/** Nach einem Sprung gehört ein offenes Popup nicht mehr zum Gezeigten */
function closePopups() {
  appContext.mapUtils?.clearStickyPopup?.();
  appContext.map?.closePopup();
}

/** Ländername bzw. Anfang/Ende groß über dem abgedunkelten Raster, blendet von selbst aus */
function flashName(dropdown, name, delay = 0) {
  document.querySelector('.grid-flash')?.remove();
  const el = Object.assign(document.createElement('div'), { className: 'grid-flash', textContent: name });
  el.setAttribute('role', 'status');
  const r = dropdown.getBoundingClientRect();
  for (const key of /** @type {const} */ (['left', 'top', 'width', 'height'])) el.style.setProperty(`--flash-${key}`, `${r[key]}px`);
  document.body.append(el);
  el.animate([{ opacity: 0 }, { opacity: 1, offset: FLASH_IN }, { opacity: 1, offset: 1 - FLASH_OUT }, { opacity: 0 }], { duration: FLASH_MS, delay, fill: 'both' })
    .finished.then(() => el.remove(), () => {});
}

export { DropdownPager };
