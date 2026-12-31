// actions.js — die EINE Entscheider-Leiste aller Admin-Reiter: y übernehmen · ä später · n verwerfen · z zurück.
// Immer alle vier Knöpfe in derselben Anordnung; was es an einer Stelle nicht gibt, ist ausgegraut.

/** „verwerfen“ steht nirgends als Wort: immer der Papierkorb, das Wort nur als Tooltip */
const trashIcon = () => Object.assign(document.createElement('i'), { className: 'fas fa-trash', title: 'verwerfen', role: 'img', ariaLabel: 'verwerfen' });

/** [Aktion, Taste, Text, Farbe, Zeichen am Handy] */
const ACTIONS = [
  ['ok', 'y', 'übernehmen', 'ok'],
  ['later', 'ä', 'später', 'warn'],
  ['reject', 'n', 'verwerfen', 'no'],
  ['undo', 'z', 'zurück', 'neutral', ['b', 'glyph', '↶']],
];

/** Taste → Aktion (nie mit Strg/Alt/Cmd und nie beim Tippen in einem Feld) */
export function actionForKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const t = e.target;
  if ((/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) && t.type !== 'checkbox') || t.closest?.('#sp-split')) return null;
  return ACTIONS.find(a => a[1] === e.key.toLowerCase())?.[0] ?? null;
}

/**
 * @param {Record<string, Function>} handlers je Aktion; ohne Funktion bleibt der Knopf grau
 * @returns {{el: HTMLElement, button: Record<string, HTMLButtonElement>, enable: (action: string, on: boolean) => void}}
 */
export function actionBar(handlers) {
  const el = Object.assign(document.createElement('div'), { className: 'sp-actions' }), button = {};
  for (const [act, key, text, tone, icon] of ACTIONS) {
    const b = Object.assign(document.createElement('button'), { type: 'button', title: text, ariaLabel: text, disabled: !handlers[act] });
    b.dataset.act = act; b.dataset.tone = tone;
    b.append(Object.assign(document.createElement('kbd'), { textContent: key }), ' ');
    if (act === 'reject') b.append(trashIcon());
    else if (icon) b.append(Object.assign(document.createElement(icon[0]), { className: icon[1], textContent: icon[2], ariaHidden: 'true' }));
    if (!icon && act !== 'reject') b.append(Object.assign(document.createElement('span'), { textContent: text }));
    // Ein Feld behält beim Tippen auf den Knopf den Fokus und wird erst im Klick verlassen: Was beim Verlassen erscheint (Freitext-Ergebnis),
    // schöbe den Knopf sonst vor dem Klick weg, und erst das zweite Tippen träfe
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', () => { if (document.activeElement?.matches('input, textarea, select')) document.activeElement.blur(); handlers[act]?.(); });
    button[act] = b; el.append(b);
  }
  return { el, button, enable: (act, on) => { button[act].disabled = !on || !handlers[act]; } };
}

/** Die Tasten unter der Leiste, überall dieselben; `extra` = was nur dieser Reiter zusätzlich kann */
export function keysHint(extra = '') {
  const p = Object.assign(document.createElement('p'), { className: 'sp-keys' }), kbd = text => Object.assign(document.createElement('kbd'), { textContent: text });
  p.append(kbd('y'), ' übernehmen · ', kbd('n'), ' ', trashIcon(), ' · ', kbd('ä'), ' später · ', kbd('z'), ' zurück');
  if (extra === 'modes') p.append(' · ', kbd('←'), ' ', kbd('→'), ' Bearbeiten-Auswahl');
  return p;
}
