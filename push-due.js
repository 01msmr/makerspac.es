// push-due.js — welche Favoriten sollen jetzt gemeldet werden? (pure, ohne Netz/Dateien; Server-Versand: tools/send-push.js,
// Browser: favorite-greeting.js — beide teilen diese Regel; tools/lib/push-due.js re-exportiert sie)
//
// Regel: Ein Favorit mit Wochentermin (weekly.weekday 0–6 + weekly.time als HHMM) wird gemeldet, wenn der Termin HEUTE (Ortszeit des
// Space) beginnt und in höchstens LEAD_MINUTES Minuten (3 Std.) ansteht — einmal pro Space und Tag und Abo. Nachts (vor 07:00 / ab 22:00
// Ortszeit) wird nichts gesendet; ein Termin um 07:30 wird dann ab 07:00 gemeldet.

export const LEAD_MINUTES = 180;
export const QUIET_BEFORE_HOUR = 7;
export const QUIET_FROM_HOUR = 22;

/** Zeitzone je Land (Daten-Feld loc.country, englisch); alles andere: Mitteleuropa */
const TZ = { Ukraine: 'Europe/Kyiv' };
export const tzForCountry = country => TZ[country] || 'Europe/Berlin';

const WEEKDAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/**
 * Ortszeit-Bestandteile eines Zeitpunkts in einer Zeitzone.
 * @param {Date} now @param {string} timeZone
 * @returns {{date: string, weekday: number, minutes: number}} date = YYYY-MM-DD, minutes = Minuten seit 00:00
 */
export function localParts(now, timeZone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short',
  }).formatToParts(now).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, weekday: WEEKDAY_INDEX[p.weekday], minutes: Number(p.hour) * 60 + Number(p.minute) };
}

/** weekly.time (HHMM, z. B. 1900; Altbestand „19“ = 19 Uhr) → Minuten seit 00:00, sonst null */
export function weeklyStartMinutes(time) {
  if (typeof time !== 'number' || !Number.isFinite(time) || time <= 0) return null;
  const h = time < 100 ? time : Math.floor(time / 100);
  const m = time < 100 ? 0 : time % 100;
  return h > 23 || m > 59 ? null : h * 60 + m;
}

/**
 * @typedef {{ID: number, name: string, loc?: {country?: string}, weekly?: {weekday?: number, time?: number}}} PushSpace
 * @typedef {{id: number, name: string, weekday: number, startMinutes: number, inMinutes: number, date: string}} DueSpace
 */

/**
 * @param {number[]} favorites Favoriten-IDs des Abos
 * @param {Map<number, PushSpace>} spacesById
 * @param {Record<string, string>} sent bisher gemeldet: Space-ID → Datum (Ortszeit) der letzten Meldung
 * @param {Date} now
 * @param {{ignoreQuiet?: boolean}} [opts] ignoreQuiet: Ruhezeit (vor 07:00 / ab 22:00) ignorieren — die Begrüßung beim Seitenbesuch stört niemanden
 * @returns {DueSpace[]}
 */
export function dueSpaces(favorites, spacesById, sent, now, opts = {}) {
  const out = [];
  for (const id of favorites) {
    const s = spacesById.get(id);
    const w = s?.weekly;
    if (!s || !w || typeof w.weekday !== 'number' || w.weekday > 6) continue;
    const start = weeklyStartMinutes(w.time);
    if (start === null) continue;
    const t = localParts(now, tzForCountry(s.loc?.country));
    if (t.weekday !== w.weekday) continue;
    if (!opts.ignoreQuiet && (t.minutes < QUIET_BEFORE_HOUR * 60 || t.minutes >= QUIET_FROM_HOUR * 60)) continue;
    const inMinutes = start - t.minutes;
    if (inMinutes < 0 || inMinutes > LEAD_MINUTES) continue;
    if (sent?.[id] === t.date) continue;
    out.push({ id, name: s.name, weekday: w.weekday, startMinutes: start, inMinutes, date: t.date });
  }
  return out.sort((a, b) => a.inMinutes - b.inMinutes);
}

/** „Gemeldet“-Merkliste fortschreiben und aufräumen (nur das heutige Datum je Space bleibt relevant; alte Einträge fliegen raus) */
export function markSent(sent, due, keepDates) {
  const next = {};
  for (const [id, date] of Object.entries(sent || {})) if (keepDates.has(date)) next[id] = date;
  for (const d of due) next[d.id] = d.date;
  return next;
}

/**
 * Uhr-Emoji zur Terminzeit (Push-Meldungen sind reiner Text — Font Awesome geht nicht, Emoji zeichnet jedes Gerät selbst): auf die nächste halbe Stunde gerundet,
 * 12-Stunden-Zeiger (19:00 → 🕖, 19:30 → 🕢). U+1F550…1F55B = volle Stunden 1–12, U+1F55C…1F567 = halbe Stunden 1:30–12:30.
 * @param {number} startMinutes Minuten seit 00:00
 */
export function clockEmoji(startMinutes) {
  const half = Math.round(startMinutes / 30) % 48;                 // Halbstunden seit 00:00 (0–47)
  const hour12 = Math.floor(half / 2) % 12 || 12;                   // 1–12
  return String.fromCodePoint((half % 2 ? 0x1F55C : 0x1F550) + hour12 - 1);
}

/**
 * Meldung — Inhalt nach Wichtigkeit, damit man ihn auf iOS/Android/Watch SOFORT sieht (Banner zeigt den Titel nur einzeilig, nach ~25 Zeichen „…“):
 *   Titel  = Name des Spaces (eine Zeile; bei 96 % der Spaces mit Wochentermin ≤ 25 Zeichen)
 *   Text   = „🕖 19:00 Meeting⏎Kommst Du auch?“ (erste Zeile ≤ 18 Zeichen: passt auch auf der Watch in eine Zeile) (lang.json → push.<Sprache>.body mit {clock} {time}; Sprache des Abos, Fallback en)
 * Den Absender („from <App-Name>“) zeigt das Gerät selbst. Tag je Space (ersetzt statt zu stapeln), Link auf den Space.
 * `push` = die Texte (der Server liest sie aus lang.json: tools/lib/push-due.js).
 * @param {DueSpace} due
 * @param {string} lang
 * @param {Record<string, {body: string}>} push
 */
export function buildPayload(due, lang, push) {
  const t = push[lang] || push.en;
  const hh = String(Math.floor(due.startMinutes / 60)).padStart(2, '0');
  const mm = String(due.startMinutes % 60).padStart(2, '0');
  const body = t.body.replace('{clock}', () => clockEmoji(due.startMinutes)).replace('{time}', () => `${hh}:${mm}`);
  return { title: due.name, body, tag: `space-${due.id}`, url: `/#/${due.id}` };
}
