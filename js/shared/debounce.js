// debounce.js — Aufruf erst, wenn `ms` lang nichts Neues kam (Leaf)

/**
 * @template {any[]} A
 * @param {(...args: A) => unknown} fn
 * @param {number} ms
 * @returns {((...args: A) => void) & { cancel: () => void }}
 */
export function debounce(fn, ms) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  const run = (/** @type {A} */ ...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
  return Object.assign(run, { cancel: () => clearTimeout(timer) });
}
