// Test-Hilfe (kein *.test.js): appContext.i18n-Attrappe mit allen Sprachen aus lang.json — wie i18n.js get()/t() nach load('./lang.json')
import { readFileSync } from 'node:fs';
import { appContext } from '../js/shared/app-context.js';

export const LANG = JSON.parse(readFileSync(new URL('../lang.json', import.meta.url), 'utf8'));

/** @param {string} [lang] aktuelle Sprache */
export function installI18n(lang = 'de') {
  const get = (path, l = i18n.currentLang) => {
    let v = LANG;
    for (const k of path.split('.')) { if (v && typeof v === 'object') v = v[k]; else return undefined; }
    return v && typeof v === 'object' ? v[l] : undefined;
  };
  const i18n = { currentLang: lang, get, t: path => { const v = get(path); return typeof v === 'string' ? v : path; } };
  appContext.i18n = i18n;
  return i18n;
}
