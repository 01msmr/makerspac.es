// @ts-check
// search-pills.js - SearchPillsManager: Werkzeug-Pillen im Suchfeld („/zoom“)

/**
 * Pillen in der Suchleiste, die etwas anzeigen und per Klick wieder ausschalten. Sie sind KEINE Filter.
 */
class SearchPillsManager {
  /**
   * @param {HTMLInputElement} searchBar - Das #search-bar Input-Element
   */
  constructor(searchBar) {
    this.searchBar = searchBar;
    this.container = this.createContainer();
    this.toolPills = new Map();

    this.initializeEventListeners();
  }

  createContainer() {
    const container = document.createElement('div');
    container.className = 'search-pills-container';
    container.id = 'search-pills-container';
    this.searchBar.parentElement.insertBefore(container, this.searchBar);
    return container;
  }

  /**
   * Zeigt eine Pill. Klick entfernt sie über `onRemove`.
   * @param {string} id
   * @param {string} text
   * @param {() => void} onRemove
   */
  setToolPill(id, text, onRemove) {
    this.toolPills.set(id, { text, onRemove });
    const label = this.container.querySelector(`[data-id="${id}"] .search-pill-text`);
    if (label) label.textContent = text;
    this.render();
    this.updateSearchBarPadding();
  }

  /** @param {string} id */
  removeToolPill(id) {
    if (!this.toolPills.delete(id)) return;
    this.render();
    this.updateSearchBarPadding();
  }

  render() {
    this.searchBar.classList.toggle('has-pills', this.toolPills.size > 0);

    this.container.querySelectorAll('[data-id]').forEach(el => {
      if (!this.toolPills.has(/** @type {HTMLElement} */ (el).dataset.id)) el.remove();
    });

    this.toolPills.forEach((tool, id) => {
      if (this.container.querySelector(`[data-id="${id}"]`)) return;
      const el = document.createElement('div');
      el.className = 'search-pill';
      el.dataset.id = id;
      el.dataset.type = 'tool';
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', `Remove ${tool.text}`);
      const textSpan = document.createElement('span');
      textSpan.className = 'search-pill-text';
      textSpan.textContent = tool.text;
      const removeSpan = document.createElement('span');
      removeSpan.className = 'search-pill-remove';
      removeSpan.setAttribute('aria-hidden', 'true');
      removeSpan.textContent = '×';
      el.append(textSpan, removeSpan);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toolPills.get(id)?.onRemove();
      });
      this.container.appendChild(el);
    });
  }

  updateSearchBarPadding() {
    if (!this.toolPills.size) {
      this.searchBar.style.removeProperty('--dynamic-pill-padding');
      return;
    }
    requestAnimationFrame(() => {
      this.searchBar.style.setProperty('--dynamic-pill-padding', `${this.container.scrollWidth + 24}px`);
      this.searchBar.style.removeProperty('--pills-width');
    });
  }

  initializeEventListeners() {
    this.container.addEventListener('click', (e) => {
      if (e.target === this.container) this.searchBar.focus();
    });

    const resizeObserver = new ResizeObserver(() => {
      if (this.toolPills.size) this.updateSearchBarPadding();
    });
    resizeObserver.observe(this.container);
  }
}

export { SearchPillsManager };
