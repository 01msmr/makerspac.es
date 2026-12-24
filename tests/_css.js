// tests/_css.js — Stylesheets für die Wächter-Tests: alle Bauteile (Popup, Begrüßung, Einstellungen, „+“-Fenster …) in Lade-Reihenfolge
import { readFileSync } from 'node:fs';

const css = names => names.map(n => readFileSync(new URL(`../css/${n}.css`, import.meta.url), 'utf8')).join('\n');

export const componentsCss = () => css(['main-components', 'popup', 'greeting', 'settings', 'overlay']);
/** Suche: Eingabezeile, Trefferliste, Filter-Leiste (Desktop), Filter-Fenster (Handy/Tablet) */
export const searchCss = () => css(['search', 'result-list', 'category-bar', 'mobile-filter']);
