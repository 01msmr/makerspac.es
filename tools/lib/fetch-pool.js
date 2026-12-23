// tools/lib/fetch-pool.js — Abfragen mit begrenzter Parallelität und echtem Abbruch (Node, ohne Abhängigkeiten; Nutzer: tools/fetch-spaceapi-status.js)
//
// Hintergrund (12/2026): 102 gleichzeitige Verbindungen ließen je Lauf rund 55 erste Versuche nach 10 s scheitern, und ein nie gelöschter
// 45-s-Timer hielt den Prozess nach der letzten Antwort weiter offen (ADR-012).

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Fehlertext mit Ursache: Node meldet Netzfehler nur als „fetch failed“, der Grund (ENOTFOUND, UND_ERR_CONNECT_TIMEOUT …) steht in `cause` */
export function errorText(error) {
  if (error?.name === 'TimeoutError') return 'Timeout';
  const cause = error?.cause?.code || error?.cause?.message;
  return cause ? `${error.message} (${cause})` : String(error?.message || error);
}

/**
 * Führt `fn` für alle Einträge aus, höchstens `limit` gleichzeitig. Reihenfolge der Ergebnisse = Reihenfolge der Einträge.
 * @template T, R
 * @param {T[]} items @param {number} limit @param {(item: T, index: number) => Promise<R>} fn
 * @returns {Promise<R[]>}
 */
export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) { const i = next++; results[i] = await fn(items[i], i); }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * Holt Antwort UND Text; das Zeitlimit gilt für beides und bricht die Verbindung wirklich ab. Netzfehler/Timeout → erneuter Versuch,
 * HTTP-Fehler nicht (die Quelle hat geantwortet). `budget` (AbortSignal) begrenzt den ganzen Lauf: ist es abgelaufen, folgt kein Versuch mehr.
 * @param {string} url
 * @param {{timeoutMs: number, attempts: number, retryDelayMs: number, budget?: AbortSignal, onRetry?: (attempt: number, reason: string) => void}} opts
 * @returns {Promise<{ok: boolean, status: number, headers: Headers, text: string}>}
 */
export async function fetchText(url, { timeoutMs, attempts, retryDelayMs, budget, onRetry }) {
  for (let attempt = 1; ; attempt++) {
    if (budget?.aborted) throw new Error('Zeitbudget des Laufs aufgebraucht');
    try {
      const timeout = AbortSignal.timeout(timeoutMs);
      const response = await fetch(url, { signal: budget ? AbortSignal.any([timeout, budget]) : timeout });
      return { ok: response.ok, status: response.status, headers: response.headers, text: await response.text() };
    } catch (error) {
      if (attempt >= attempts || budget?.aborted) throw error;
      onRetry?.(attempt, errorText(error));
      await sleep(retryDelayMs);
    }
  }
}
