// @ts-check
// commands.js — die Befehle im Suchfeld (Leaf, von search-header.js genutzt). „/“ zeigt die Liste; ein Befehl wirkt sofort beim Tippen.
// „/zoom“ führt search-header.js aus (zoom-manager.js), die Demo-Befehle demo-mode.js; „/admin“ und „/regio“ stehen hier.

/** Alle Befehle in der Reihenfolge der Liste. Beschreibung: lang.json `commands.<Name ohne „/“>` */
export const COMMANDS = Object.freeze(['/admin', '/regio', '/zoom', '/demo', '/opendemo', '/todaydemo']);

/** Befehle, die zur Eingabe passen („/“ = alle); leer, wenn es keine Befehlseingabe ist @param {unknown} value */
export function matchCommands(value) {
  const typed = String(value ?? '').trim().toLowerCase();
  return typed.startsWith('/') ? COMMANDS.filter(name => name.startsWith(typed)) : [];
}

// „/admin“: Admin-Review in neuem Tab. Wird er vom Browser geblockt (Pop-up-Schutz, z. B. Safari bei Eingaben ohne Tastendruck),
// bleibt der Text im Feld stehen — ein Enter öffnet ihn dann (Tastendruck = Nutzeraktion).

export const ADMIN_URL = '/admin/';

/** @param {unknown} value Inhalt des Suchfelds */
export const isAdminCommand = value => /^\/admin\/?$/i.test(String(value ?? '').trim());

/**
 * Öffnet das Admin-Review in einem neuen Tab.
 * @param {Pick<Window, 'open'>} [win]
 * @returns {boolean} false = vom Browser geblockt
 */
export function openAdminTab(win = window) {
  const tab = win.open(ADMIN_URL, '_blank');
  if (!tab) return false;
  try { tab.opener = null; } catch { /* cross-origin nicht möglich — hier gleiche Origin, nur zur Sicherheit */ }
  return true;
}

// „/regio“ im Suchfeld: Regionenmarken (js/map/region-layer.js) ein- bzw. ausschalten; der Schalter steht in der Adresse, also neu laden
/** @param {unknown} value */
export const isRegionCommand = value => /^\/regio\/?$/i.test(String(value ?? '').trim());

/** @param {Pick<Location, 'search' | 'hash' | 'pathname' | 'assign'>} [loc] */
export function toggleRegions(loc = location) {
  const params = new URLSearchParams(loc.search);
  if (params.has('regio')) params.delete('regio'); else params.set('regio', '1');
  const query = params.toString();
  loc.assign(loc.pathname + (query ? `?${query}` : '') + loc.hash);
}
