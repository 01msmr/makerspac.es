// dropdown-pager.js — Seitenweises Blättern im Dropdown-Grid (Phone/Tablet)
//
// Zuständig für: Auffüllen der letzten Zeile (Raster, Nummern, Snap-Punkte: result-list.css), Hoch/Runter-Buttons
// (1× Seite, 2× 4 Seiten, 3× ein Land zurück / weiter, sonst zum Rand), Mausrad, Fast-Scroll-Erkennung per Touch und die Rand-Indikatoren.
// Das Filter-Pane und die Chip-Leiste liegen in mobile-filter.js. Grid-Maße: layout-mode.js (`gridSpec`).

import { isMobileUI, isTablet, currentGridSpec } from '../shared/layout-mode.js';

const DROPDOWN_ID = 'suggestions-dropdown';
const NAV_RESET_MS = 600;       // Klick-Zähler/Icon nach dieser Pause zurücksetzen
const SCROLL_SESSION_MS = 600;  // Fast-Scroll-Session nach dieser Pause beenden
const PAGES_PER_DOUBLE_CLICK = 4;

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
    this._scrollingToEnd = false;    // Triple-Klick-Animation zum Rand läuft
    this._tapStart = 0;              // Scroll-Stand vor dem ersten Tipp einer Folge
    this._touchFastDir = null;       // Fast-Scroll bereits ausgelöst (pro Geste einmal)
    this._scrollLastTop = null;
    this._scrollSessionDir = null;
    this._scrollSessionDist = 0;
    this._scrollSessionTimer = null;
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

    dropdown.addEventListener('touchstart', () => {
      if (isMobileUI()) this._touchFastDir = null; // erlaubt Re-Aktivierung pro Geste
    }, { passive: true });
    dropdown.addEventListener('touchend', () => this._updateEndIndicators(), { passive: true });
    dropdown.addEventListener('scroll', () => this._onScroll(dropdown), { passive: true });

    this._updateEndIndicators();
  }

  // ── Scrollen ────────────────────────────────────────────────────────────

  /** Rand-Indikatoren + kumulative Fast-Scroll-Erkennung (≥ 1 Seite in gleicher Richtung → 2-Seiten-Icon) */
  _onScroll(dropdown) {
    if (!isMobileUI()) return;
    this._updateEndIndicators();
    if (this._scrollRaf) return; // programmatischen Scroll ausschließen

    const top = dropdown.scrollTop;
    const step = top - (this._scrollLastTop ?? top);
    this._scrollLastTop = top;
    if (step === 0) return;

    const dir = step > 0 ? 'down' : 'up';
    if (dir !== this._scrollSessionDir) { // Richtungswechsel → Session zurücksetzen
      this._scrollSessionDir = dir;
      this._scrollSessionDist = 0;
    }
    this._scrollSessionDist += Math.abs(step);

    if (this._scrollSessionDist >= currentGridSpec().pageHeight && this._touchFastDir !== dir) {
      this._touchFastDir = dir;
      this._navClickCounts[dir] = 1; // nächster Klick → Stufe 2 (4 Seiten)
      const icon = navIcon(dir);
      if (icon && !icon.className.includes('arrows')) icon.className = `fas ${NAV_ICONS[dir][1]}`;
      this._scheduleNavReset(dir);
    }

    clearTimeout(this._scrollSessionTimer);
    this._scrollSessionTimer = setTimeout(() => {
      this._scrollSessionDir = null;
      this._scrollSessionDist = 0;
    }, SCROLL_SESSION_MS);
  }

  /** Um `pages` Seiten scrollen (negativ = hoch); rundet zuerst auf die nächste Seitengrenze */
  _scrollPages(pages) {
    const dropdown = dropdownEl();
    if (!dropdown) return;
    const pageH = currentGridSpec().pageHeight;
    const base = Math.round((this._scrollTarget ?? dropdown.scrollTop) / pageH) * pageH;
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
    clearTimeout(this._navClickTimers[direction]);
    const count = (this._navClickCounts[direction] || 0) + 1;
    this._navClickCounts[direction] = count;
    const sign = direction === 'up' ? -1 : 1;
    const icon = navIcon(direction);

    if (count === 1) {
      this._tapStart = this._scrollTarget ?? dropdownEl()?.scrollTop ?? 0;
      this._scrollPages(sign);
    } else if (count === 2) {
      this._scrollPages(sign * PAGES_PER_DOUBLE_CLICK);
    } else { // Triple-Klick: ein Land zurück / weiter; gibt es keines, an den Rand (to-line-Icon während der Animation halten)
      const dropdown = dropdownEl();
      const next = dropdown && this._countryTop(dropdown, sign);
      this._scrollingToEnd = next === null;
      if (next === null && icon) icon.className = `fas ${NAV_ICONS[direction][2]}`;
      if (dropdown) this._smoothScroll(dropdown, next ?? (direction === 'up' ? 0 : dropdown.scrollHeight), direction === 'up' ? 500 : 600);
      this._navClickCounts[direction] = 0;
      this._scheduleNavReset(direction);
      return;
    }

    if (icon) icon.className = `fas ${NAV_ICONS[direction][count - 1]}`;
    this._scheduleNavReset(direction);
  }

  /** Scroll-Stand der Länderzeile gleich davor / danach, vom Stand vor dem ersten Tipp aus; nie reihum @returns {number | null} */
  _countryTop(dropdown, sign) {
    const zero = dropdown.getBoundingClientRect().top - dropdown.scrollTop, from = this._tapStart ?? 0;
    const max = dropdown.scrollHeight - dropdown.clientHeight;   // die letzten Länder kommen nicht bis ganz nach oben
    const tops = [...dropdown.querySelectorAll('.country-header')].map(el => Math.min(max, Math.round(el.getBoundingClientRect().top - zero)));
    return (sign > 0 ? tops.find(top => top > from + 1) : tops.reverse().find(top => top < from - 1)) ?? null;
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

  /** Raster aus Einträgen und Länderzeilen: füllt vor jeder Länderzeile und am Ende die Zeile auf und kennzeichnet Linien, Ecken und Seitenanfänge (result-list.css „Raster“) */
  fillLastRow(dropdown) {
    dropdown.querySelectorAll('.mf-ghost-item').forEach(el => el.remove());
    const cells = [...dropdown.querySelectorAll('.listing-item, .country-header')];
    dropdown.querySelectorAll(GRID_CLASSES.map(c => `.${c}`).join()).forEach(el => el.classList.remove(...GRID_CLASSES));
    if (!isMobileUI()) return;
    const { cols, rowsPerPage } = currentGridSpec();
    gridLayout(cells.map(el => el.classList.contains('country-header')), cols, rowsPerPage).forEach(({ index, before, classes }) => {
      let el = cells[index];
      if (before !== undefined) {   // Füll-Kachel
        el = document.createElement('div');
        el.className = 'mf-ghost-item';
        dropdown.insertBefore(el, cells[before] ?? null);
      }
      if (classes.length) el.classList.add(...classes);
    });
  }
}

const GRID_CLASSES = ['grid-page-start', 'grid-col-end', 'grid-row-end', 'grid-top-right', 'grid-bottom-left'];

/**
 * Lage aller Zellen: eine Länderzeile ist eine ganze Zeile, die Zeile davor wird aufgefüllt.
 * @param {boolean[]} heads je Element: ist es eine Länderzeile? @param {number} cols @param {number} rowsPerPage
 * @returns {{index?: number, before?: number, classes: string[]}[]} `index` = vorhandenes Element, `before` = Füll-Kachel vor diesem Element
 */
export function gridLayout(heads, cols, rowsPerPage) {
  /** @type {{index?: number, before?: number, head: boolean, row: number, col: number}[]} */
  const cells = [];
  let row = 0, col = 0;
  const fill = (/** @type {number} */ before) => {
    if (!col) return;
    while (col < cols) cells.push({ before, head: false, row, col: col++ });
    row++; col = 0;
  };
  heads.forEach((head, index) => {
    if (head) { fill(index); cells.push({ index, head, row: row++, col: 0 }); return; }
    cells.push({ index, head, row, col });
    if (++col === cols) { row++; col = 0; }
  });
  fill(heads.length);
  const last = cells.length ? cells[cells.length - 1].row : 0;
  return cells.map(({ index, before, head, row: r, col: c }) => ({ index, before, classes: [
    r % rowsPerPage === 0 && c === 0 && 'grid-page-start',
    (head || c === cols - 1) && 'grid-col-end',
    r === last && 'grid-row-end',
    r === 0 && (head || c === cols - 1) && 'grid-top-right',
    r === last && c === 0 && 'grid-bottom-left',
  ].filter(x => typeof x === 'string') }));
}

export { DropdownPager };
