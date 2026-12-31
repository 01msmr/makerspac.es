// tools/build-push-plan.js — data/push-plan.json für push/send.php: alle Spaces mit Wochentermin, fertige Meldungstexte je Sprache, Regel-Konstanten.
// Läuft im Deploy nach tools/build-spaces.js. So bleiben Texte (lang.json → push), Uhr-Emoji und Zeitzonen an einer Stelle; PHP rechnet nur „ist es fällig?“.
import { readFileSync, writeFileSync } from 'node:fs';
import { buildPayload, tzForCountry, weeklyStartMinutes, LEAD_MINUTES, QUIET_BEFORE_HOUR, QUIET_FROM_HOUR } from './lib/push-due.js';
import { PUSH_PUBLIC_KEY } from '../js/settings/push-notify.js';
import { isMain } from './lib/run.js';

/** @param {Array<{ID: number, name: string, loc?: {country?: string}, weekly?: {weekday?: number, time?: number}}>} spaces @param {string[]} langs */
export function buildPushPlan(spaces, langs) {
  const out = {};
  for (const s of spaces) {
    const weekday = s.weekly?.weekday, start = weeklyStartMinutes(s.weekly?.time);
    if (typeof weekday !== 'number' || weekday < 0 || weekday > 6 || start === null) continue;
    const { title, tag, url } = buildPayload({ id: s.ID, name: s.name, startMinutes: start }, 'en');
    out[s.ID] = { weekday, start, tz: tzForCountry(s.loc?.country), title, tag, url, body: Object.fromEntries(langs.map(l => [l, buildPayload({ id: s.ID, name: s.name, startMinutes: start }, l).body])) };
  }
  return { publicKey: PUSH_PUBLIC_KEY, leadMinutes: LEAD_MINUTES, quietBeforeHour: QUIET_BEFORE_HOUR, quietFromHour: QUIET_FROM_HOUR, spaces: out };
}

if (isMain(import.meta.url)) {
  const root = new URL('../', import.meta.url), read = f => JSON.parse(readFileSync(new URL(f, root), 'utf8'));
  const plan = buildPushPlan(read('data/spaces-all.json'), Object.keys(read('lang.json').push));
  const n = Object.keys(plan.spaces).length;
  if (n === 0) throw new Error('kein Space mit Wochentermin gefunden');
  writeFileSync(new URL('data/push-plan.json', root), JSON.stringify(plan));
  console.log(`✅ data/push-plan.json: ${n} Spaces mit Wochentermin`);
}
