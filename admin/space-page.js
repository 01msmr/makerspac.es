// admin/space-page.js — DIE Seite zum Bearbeiten eines Eintrags, für jeden Reiter dieselbe (Space, Einsendung, „Neu“, Kandidaten).
// Von grob zu fein: Seite → Abschnitte (Kopf · Angaben samt Freitext unten rechts · Meldung · Knöpfe) → Zeilen und Felder (rows.js).
// Ein Reiter liefert nur seine Daten; er zeigt immer genau EINEN Eintrag. Neues an der Seite gehört hierher, nie in einen Reiter.
import { el, columns, withMap, withDerived, withPairs, markGaps } from './rows.js';
import { freeText } from './free-text.js';
import { actionBar, keysHint } from './actions.js';

/**
 * @param {HTMLElement} card Karte, die die Seite aufnimmt
 * @param {Record<string, Function>} handlers Knöpfe (actions.js)
 * @param {{ ids?: boolean, keys?: string }} [o] `ids`: feste IDs für den Reiter „Spaces“ · `keys`: zusätzliche Tasten dieses Reiters
 */
export function spacePage(card, handlers, { ids = false, keys = '' } = {}) {
  const id = (node, name) => { if (ids) node.id = name; return node; };
  const link = id(el('a', { target: '_blank', rel: 'noopener noreferrer', title: 'Webseite des Space öffnen' }), 'sp-link');
  const title = id(el('h2', { className: 'sp-title' }, link), 'sp-title'), meta = id(el('p', { className: 'sp-meta' }), 'sp-meta');
  const rows = id(el('table', { className: 'sp-rows' }), 'sp-rows'), free = id(el('div', { className: 'sp-free' }), 'sp-free');
  const msg = id(el('p', { className: 'sp-msg', role: 'status' }), 'sp-msg'), bar = actionBar(handlers);
  const freeRow = el('tr', { className: 'sp-free-row' }, el('td', { colSpan: 4 }, free));
  card.replaceChildren(el('div', { className: 'sp-head' }, title, meta), rows, msg, bar.el, id(keysHint(keys), 'sp-keys'));
  let shown = { trs: [], rates: {} };
  const gaps = () => markGaps(shown.trs, shown.rates);
  rows.addEventListener('input', gaps); rows.addEventListener('change', gaps);
  return {
    card, rows, bar,
    msg: text => { msg.textContent = text || ''; },
    /**
     * @param {{ name: string, url?: string, sub?: string, trs: HTMLTableRowElement[], stored?: [number, number] | null,
     *           rates?: object, freeId: string|number, issue?: number, alive?: () => boolean, gh: Function, toast: Function }} entry
     */
    show({ name, url = '', sub = '', trs, stored = null, rates = {}, freeId, issue, alive, gh, toast }) {
      link.textContent = name;
      if (/^https?:\/\/\S+$/.test(url)) link.href = url; else link.removeAttribute('href');
      meta.textContent = sub;
      withDerived(trs, { toast });
      withPairs(trs);
      const groups = columns(withMap(trs, { before: stored, toast }));
      (groups.find(g => g.className === 'col-b') ?? groups.at(-1)).append(freeRow);   // Freitext: unter den Eigenschaften (schmal damit am Ende)
      for (const [name, text] of [['col-a', 'Pflichtangaben'], ['col-b', 'optionale Angaben']]) {
        groups.find(g => g.className === name)?.prepend(el('tr', { className: 'sp-section' }, el('th', { colSpan: 4, textContent: text })));
      }
      rows.replaceChildren(...groups);
      shown = { trs, rates }; gaps();
      free.replaceChildren(freeText({ rowEl: key => trs.find(tr => tr.dataset.key === key), id: freeId, website: url, issue, alive, gh, toast }));
    },
  };
}
