// tools/lib/status-plan.js — wann wird welcher Space abgefragt, und welcher Status gilt dazwischen? (pure; ADR-012 A + B)
//
// Zustand je Endpunkt (im Actions-Cache, status-memory.json unter „#state“):
//   s = letzter bestätigter Status (true/false/null), m = Hinweistext, ok = Zeit der letzten gelungenen Abfrage, q = Zeit der letzten Abfrage,
//   n = Bestätigungen seit dem letzten Wechsel (ab 2 gilt der normale Takt), f = Fehler in Folge
import { localParts } from '../../js/data/push-due.js';

export const SLOT_MS = 5 * 60e3;   // Auslöser alle 5 Min; gerechnet wird in Schlitzen, damit 30 s Startschwankung aus 5 Min nicht 10 machen
const MIN = 60e3, HOUR = 60 * MIN;
const OPEN_KEEP_MS = 30 * MIN, CLOSED_KEEP_MS = 24 * HOUR;

const slot = t => Math.floor(t / SLOT_MS);
const hourAt = (now, tz) => localParts(new Date(now), tz).minutes / 60;
/** 19–4 Uhr: Zeit, in der Spaces meist schließen */
const closingHours = h => h >= 19 || h < 4;

/** Normaler Takt in Minuten nach Status und Ortszeit (unbekannt zählt wie geschlossen) */
export function shiftMinutes(status, hour) {
  if (status === true) return closingHours(hour) ? 5 : 15;
  if (hour < 7) return 60;
  return hour < 20 ? 15 : 30;
}

/** Minuten bis zur nächsten Abfrage; die erste zutreffende Regel gilt: Fehler → Bestätigung nach Wechsel → Schicht */
export function intervalMinutes(e, now, tz) {
  if (e.f > 0) return [5, 15, 30, 60][Math.min(e.f, 4) - 1];
  if (e.n < 2) return e.n === 0 ? 5 : 10;
  return shiftMinutes(e.s, hourAt(now, tz));
}

const valid = e => !!e && Number.isFinite(e.q) && Number.isFinite(e.n) && Number.isFinite(e.f);

/** Ohne brauchbaren Zustand oder mit Zeit in der Zukunft: abfragen */
export function isDue(e, now, tz) {
  if (!valid(e) || e.q > now) return true;
  return slot(now) - slot(e.q) >= intervalMinutes(e, now, tz) * MIN / SLOT_MS;
}

/** Freitext eines fremden Endpunkts (state.message) als kurzer reiner Text: ohne Steuerzeichen, einzeilig, höchstens 80 Zeichen; sonst null.
 *  Die eigentliche Sicherung ist das Maskieren bei der Ausgabe (popup-builder.js). */
export function plainHint(value) {
  if (typeof value !== 'string') return null;
  const text = value.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();
  return text.length > 80 ? `${text.slice(0, 79)}…` : text || null;
}

/** Zustand nach einer Abfrage. r = { status, message?, failed } — failed: Server nicht erreichbar oder HTTP-Fehler, sagt nichts über den Space */
export function afterQuery(e, r, now) {
  const old = valid(e) ? e : null;
  if (r.failed) return { s: null, ok: 0, n: 2, ...old, q: now, f: (old?.f || 0) + 1 };
  const changed = old !== null && old.ok > 0 && old.s !== r.status;
  return { s: r.status, ...(r.message ? { m: r.message } : {}), ok: now, q: now, n: changed ? 0 : Math.min((old?.n ?? 2) + 1, 2), f: 0 };
}

/** Angezeigter Status: ohne neue Bestätigung gilt „offen“ höchstens 30 Min (19–4 Uhr nur bis zur zweiten gescheiterten Abfrage), „geschlossen“ 24 Std. */
export function shownStatus(e, now, tz) {
  if (!valid(e) || e.s === null || !e.ok) return null;
  const age = now - e.ok;
  if (e.s === false) return age <= CLOSED_KEEP_MS ? false : null;
  if (age > OPEN_KEEP_MS || (e.f >= 2 && closingHours(hourAt(now, tz)))) return null;
  return true;
}
