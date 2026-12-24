// debounce.js — Aufruf erst, wenn `ms` lang nichts Neues kam (Leaf)

/**
 * @template {any[]} A
 * @param {(...args: A) => unknown} fn
 * @param {number} ms
 * @returns {((...args: A) => void) & { cancel: () => void }}
 */
export function debounce(fn, ms) {
  let timer;
  const run = (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
  return Object.assign(run, { cancel: () => clearTimeout(timer) });
}
