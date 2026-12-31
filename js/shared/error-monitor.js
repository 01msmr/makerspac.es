// error-monitor.js — Globales Error-Monitoring für makerspac.es
// Fängt uncaught Errors und unhandled Promise Rejections ab.
// Dev-Modus (localhost): zeigt ein Badge + Klick-Panel.
// Logs abrufbar via: errorMonitor.getLogs() / errorMonitor.exportLogs()

import { appContext } from './app-context.js';
import { ensureCss } from '../overlay/overlay-loader.js';

const MAX_LOGS = 50;

class ErrorMonitor {
  #logs = [];
  /** Marke neu zeichnen (nur auf localhost, error-overlay.js) */
  #redraw = null;

  init() {
    // window.onerror returning true suppresses browser console output (cancelable: false on ErrorEvent)
    const prevOnError = window.onerror;
    window.onerror = (msg, src, line, col, error) => {
      // Suppress benign MapLibre GL tile-parsing errors (null values in OpenFreeMap tiles)
      if (typeof msg === 'string' && msg.includes('Expected value to be of type number')) return true;
      return prevOnError ? prevOnError(msg, src, line, col, error) : false;
    };
    window.addEventListener('error', e => this.#record('uncaught', e.error || e));
    window.addEventListener('unhandledrejection', e => this.#record('promise', e.reason));

    if (this.#isDev()) import('./error-overlay.js').then(m => { this.#redraw = m.showErrors(this, ensureCss); });
  }

  #isDev() {
    return location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  }

  #getContext() {
    return {
      hash:         location.hash,
      viewport:     `${window.innerWidth}x${window.innerHeight}`,
      addressLocked: appContext.routingManager?._addressLocked ?? null,
      manualClick:  appContext.searchHeader?._manualSpaceClick ?? null,
    };
  }

  #record(type, error) {
    const entry = {
      t:     new Date().toISOString(),
      type,
      msg:   error?.message || String(error),
      stack: error?.stack?.split('\n').slice(0, 5).join('\n') || null,
      ctx:   this.#getContext(),
    };
    this.#logs.push(entry);
    if (this.#logs.length > MAX_LOGS) this.#logs.shift();
    this.#redraw?.();
  }

  // ─── Öffentliche API ─────────────────────────────────────────────────────

  /**
   * Explizites Error-Reporting aus Modulen heraus.
   * Ersetzt verstreute console.error()-Aufrufe in try/catch-Blöcken.
   *
   * @param {string} context - Kurzbeschreibung wo der Fehler auftrat, z.B. 'SpaceAPI fetch'
   * @param {Error|unknown} error - Der aufgetretene Fehler
   *
   * @example
   * try {
   *   await fetch(endpoint);
   * } catch (e) {
   *   errorMonitor.report('SpaceAPI fetch', e);
   * }
   */
  report(context, error) {
    const wrapped = error instanceof Error ? error : new Error(String(error));
    wrapped.message = `[${context}] ${wrapped.message}`;
    this.#record('reported', wrapped);
  }

  getLogs()    { return [...this.#logs]; }
  exportLogs() { return JSON.stringify(this.#logs, null, 2); }
  clear()      { this.#logs = []; this.#redraw?.(); }
}

export const errorMonitor = new ErrorMonitor();


