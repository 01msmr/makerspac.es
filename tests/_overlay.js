// Test-Hilfe (kein *.test.js): Inhalte des „+“-Fensters als HTML, so wie es sie im Browser zeigt (Texte aus lang.json)
import { installI18n } from './_i18n.js';

const noop = () => {};
installI18n('de');
globalThis.window = Object.assign({}, { innerWidth: 1024, addEventListener: noop, matchMedia: () => ({ matches: false, addEventListener: noop }) }, globalThis.window);
globalThis.document ??= { documentElement: { style: { setProperty: noop } }, querySelector: () => null, addEventListener: noop };

const panels = await import('../js/overlay/overlay-panels.js');
export const { spacePanel, WORKSHOPS } = await import('../js/overlay/space-form-view.js');
export const { tabBar, embedPanel, aboutPanel, newsPanel, snippets, brand } = panels;

/** @param {string} lang @param {() => string} view */
export const inLang = (lang, view) => { installI18n(lang); try { return view(); } finally { installI18n('de'); } };
/** Alle Bereiche zusammen */
export const overlayHtml = (lang = 'de') => inLang(lang, () => [tabBar(), spacePanel(), embedPanel(), aboutPanel(), newsPanel()].join('\n'));
/** Reiter in Reihenfolge: { id, icon, name, aria } */
export const tabs = (lang = 'de') => [...inLang(lang, tabBar).matchAll(/data-tab="(\w+)" aria-label="([^"]+)"[^>]*><i class="fas ([\w-]+)"><\/i> <span class="tab-label-full">([^<]+)</g)]
  .map(([, id, aria, icon, name]) => ({ id, aria, icon, name }));
