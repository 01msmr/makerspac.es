// @ts-check
// host.js — Domain einer Adresse, für Vergleich und Anzeige: eine Definition für App, Admin und Werkzeuge

/** „WWW.Beispiel.de“ → „beispiel.de“ */
export const bareHost = (/** @type {string} */ host) => host.toLowerCase().replace(/^www\./, '');
/** Domain einer Adresse ohne „www.“; '' wenn die Adresse unlesbar ist */
export const hostOf = (/** @type {string} */ url) => { try { return bareHost(new URL(url).hostname); } catch { return ''; } };
