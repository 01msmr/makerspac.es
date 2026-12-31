// @ts-check
// issue-readers.js — Vorschlags-Issues lesen: je Art EINE Funktion für die Review-Seite (admin/) und die Apply-Skripte (tools/).
// Ergebnis null = nicht lesbar (fremder Titel, PR, keine ID, kein Block). `valid: false` = lesbar, aber der Wert taugt nicht:
// der Admin zeigt so etwas nicht als Vorschlag, die Apply-Skripte lehnen es mit Begründung ab (tools/lib/validate-enrichment.js).

import { ISSUE_KINDS, RE_ID, RE_JSON, RE_WORKSHOPS, RE_EVENTS, RE_REPLACE } from './issue-patterns.js';

/** @typedef {{ title?: string, body?: string, pull_request?: unknown }} Issue */

/** Titel, ID und Datenblock; null, wenn eins davon fehlt */
function open(/** @type {Issue} */ issue, /** @type {string} */ prefix, /** @type {RegExp} */ pattern) {
  if (!issue?.title?.startsWith(prefix) || issue.pull_request) return null;
  const body = issue.body || '';
  const id = body.match(RE_ID), block = body.match(pattern);
  return id && block ? { body, spaceId: parseInt(id[1], 10), block: block[1] } : null;
}
const json = (/** @type {string} */ text) => { try { return JSON.parse(text); } catch { return undefined; } };

export function readSpaceapi(/** @type {Issue} */ issue) {
  const o = open(issue, ISSUE_KINDS.spaceapi.prefix, RE_JSON);
  const endpoint = o && json(o.block)?.spaceapi?.endpoint;
  return o && typeof endpoint === 'string' && endpoint.startsWith('http') ? { spaceId: o.spaceId, endpoint } : null;
}

/** Leere Liste ist nur im Modus „ersetzen“ lesbar (= Workshops entfernen) */
export function readWorkshops(/** @type {Issue} */ issue) {
  const o = open(issue, ISSUE_KINDS.workshops.prefix, RE_WORKSHOPS);
  const workshops = o && json(o.block);
  if (!o || !Array.isArray(workshops)) return null;
  const replace = RE_REPLACE.test(o.body);
  if (!workshops.length && !replace) return null;
  return { spaceId: o.spaceId, workshops, replace, valid: workshops.every(w => typeof w === 'string') };
}

/** Leere URL ist nur im Modus „ersetzen“ lesbar (= Kalenderlink entfernen) */
export function readCalendar(/** @type {Issue} */ issue) {
  const o = open(issue, ISSUE_KINDS.calendar.prefix, RE_EVENTS);
  if (!o) return null;
  const replace = RE_REPLACE.test(o.body), events = o.block;
  if (events === '' && !replace) return null;
  return { spaceId: o.spaceId, events, replace, valid: events === '' || /^https?:\/\//.test(events) };
}

/** Werte wie im Block; `weekly: null` = Treffen entfernen, `init` = space.init. Fehlende Angaben fehlen auch hier. */
export function readWeekly(/** @type {Issue} */ issue) {
  const o = open(issue, ISSUE_KINDS.weekly.prefix, RE_JSON);
  const v = o && json(o.block);
  if (!o || !v) return null;
  /** @type {{ spaceId: number, weekly?: {weekday: number, time: number} | null, init?: number }} */
  const out = { spaceId: o.spaceId };
  if (v.weekly === null) out.weekly = null;
  else if (v.weekly) out.weekly = { weekday: v.weekly.weekday, time: v.weekly.time };
  if (v['space.init'] !== undefined) out.init = v['space.init'];
  return out.weekly !== undefined || out.init !== undefined ? out : null;
}

/** Schalter je Space (Häkchen im Admin): JSON-Block {feld: wert} */
const switchReader = (/** @type {string} */ prefix, /** @type {string} */ field, /** @type {(v: any) => boolean} */ check) => (/** @type {Issue} */ issue) => {
  const o = open(issue, prefix, RE_JSON);
  const value = o ? json(o.block)?.[field] : undefined;
  return o && check(value) ? { spaceId: o.spaceId, [field]: value } : null;
};
export const readDisabled = switchReader(ISSUE_KINDS.disabled.prefix, 'disabled', v => typeof v === 'boolean');
export const readShares = switchReader(ISSUE_KINDS.sharesWith.prefix, 'sharesWith', v => Array.isArray(v) && v.every(Number.isInteger));
