// admin/swap.js — nach einer Entscheidung ist die Seite kurz leer, erst dann steht der nächste Eintrag (von oben) da: So sieht man den Wechsel.
// Der Aufrufer bleibt so lange „busy“, damit kein zweiter Tastendruck einen noch unsichtbaren Eintrag entscheidet.
export const BLANK_MS = 300;

/** @param {() => void} render baut den nächsten Eintrag, während noch nichts zu sehen ist */
export async function swap(render) {
  document.body.classList.add('swap');
  await new Promise(resolve => setTimeout(resolve, BLANK_MS));
  try { document.body.scrollTop = document.documentElement.scrollTop = 0; render(); } finally { document.body.classList.remove('swap'); }
}
