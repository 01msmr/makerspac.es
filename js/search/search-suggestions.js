// @ts-check
// search-suggestions.js — Handy/Tablet: Orte und Space-Namen als <datalist> am Suchfeld; das System zeigt die Treffer über der Tastatur.
// Nicht am Desktop: dessen Aufklappmenü läge über der Trefferliste. Ein gewählter Vorschlag ist eine normale Eingabe (`input`).

import { isTouch } from '../shared/layout-mode.js';

const LIST_ID = 'search-suggestions';

/** Die Liste entsteht erst beim ersten Antippen (vor dem Fokus, damit die Tastatur sie gleich kennt).
 *  @param {HTMLInputElement} input @param {() => import('../shared/types.js').MakerSpace[]} spaces */
export function offerSuggestions(input, spaces) {
  if (!isTouch()) return;
  const build = () => {
    if (document.getElementById(LIST_ID)) return;
    const all = spaces(), sorted = (/** @type {(string | undefined)[]} */ list) => /** @type {string[]} */ (list.filter(Boolean)).sort((a, b) => a.localeCompare(b));
    const values = new Set([...sorted(all.map(s => s.loc?.city)), ...sorted(all.map(s => s.name))]);
    const list = Object.assign(document.createElement('datalist'), { id: LIST_ID });
    list.append(...[...values].map(value => new Option('', value)));
    input.after(list);
    input.setAttribute('list', LIST_ID);
  };
  input.addEventListener('pointerdown', build);
  input.addEventListener('focus', build);
}
