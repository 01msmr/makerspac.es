// @ts-check
// search-suggestions.js — Handy/Tablet: Orte und Space-Namen als <datalist> am Suchfeld; das System zeigt die Treffer über der Tastatur.
// Nicht am Desktop: dessen Aufklappmenü läge über der Trefferliste. Ein gewählter Vorschlag ist eine normale Eingabe (`input`) und schließt die Tastatur.
// Vorgeschlagen wird nur, was an einem Wortanfang passt („ham“: OpenLab Hamburg, nicht Nottingham) — über der Tastatur ist wenig Platz.

import { isTouch } from '../shared/layout-mode.js';

const LIST_ID = 'search-suggestions';

/** Klein, Wörter durch je ein Leerzeichen getrennt, mit Leerzeichen davor @param {string} text */
const words = text => ' ' + text.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Die Liste entsteht erst beim ersten Antippen (vor dem Fokus, damit die Tastatur sie gleich kennt).
 *  @param {HTMLInputElement} input @param {() => import('../shared/types.js').MakerSpace[]} spaces */
export function offerSuggestions(input, spaces) {
  if (!isTouch()) return;
  const list = Object.assign(document.createElement('datalist'), { id: LIST_ID });
  /** Erst die Orte, dann die Namen @type {{ value: string, key: string }[] | undefined} */
  let entries;
  const collect = () => {
    const all = spaces(), sorted = (/** @type {(string | undefined)[]} */ values) => /** @type {string[]} */ (values.filter(Boolean)).sort((a, b) => a.localeCompare(b));
    const values = new Set([...sorted(all.map(s => s.loc?.city)), ...sorted(all.map(s => s.name))]);
    return [...values].map(value => ({ value, key: words(value) }));
  };
  const fill = () => {
    if (!list.isConnected) { input.after(list); input.setAttribute('list', LIST_ID); }
    entries ??= collect();
    const typed = words(input.value);
    const hits = typed === ' ' ? [] : entries.filter(e => e.key.includes(typed));
    list.replaceChildren(...hits.map(e => new Option('', e.value)));
  };
  for (const type of ['pointerdown', 'focus', 'input']) input.addEventListener(type, fill);
  // Gewählt statt getippt: Der Browser meldet eine Ersetzung oder ein `input` ohne Art, und im Feld steht genau ein Vorschlag
  input.addEventListener('input', event => {
    const type = /** @type {InputEvent} */ (event).inputType;
    if ((!type || type === 'insertReplacementText') && entries?.some(e => e.value === input.value)) input.blur();
  });
}
