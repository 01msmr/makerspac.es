// @ts-check
// issue-patterns.js — wie Vorschläge in GitHub-Issues stehen: Muster, Labels, Titel. Eine Definition für die Review-Seite (admin/),
// die Apply-Skripte und die Crawler (tools/), damit alle dasselbe lesen. Reine Werte, keine Importe.

export const RE_ID = /\*\*ID:\*\*\s*(\d+)/;
/** erster JSON-Block mit Objekt (SpaceAPI, Treffen, Schalter) */
export const RE_JSON = /```json\s*(\{[\s\S]*?\})\s*```/;
export const RE_WORKSHOPS = /```json\s*"workshops":\s*(\[[^\]]*\])\s*```/s;
/** Kalenderlink; der Wert darf leer sein (= kein Kalender) */
export const RE_EVENTS = /```json\s*\{\s*"events":\s*"([^"]*)"\s*\}\s*```/s;
/** nur http(s): der Wert wird verlinkt und übernommen */
export const RE_WEBSITE = /\*\*Website:\*\*\s*(https?:\/\/\S+)/;
export const RE_APPROVED = /- \[x\] Freigegeben/i;
/** vom Admin geschrieben: bestehende Angaben ersetzen bzw. entfernen */
export const RE_REPLACE = /\*\*Modus:\*\*\s*ersetzen/i;
export const RE_CONFIDENCE = /\|\s*(high|medium|low)\s*\|/i;

export const REPO = '01msmr/makerspac.es';
export const OK_LABEL = 'ok';
export const PROBLEM_LABEL = 'problem';   // gesetzt von den Apply-Skripten, wenn ein Vorschlag nicht übernommen werden konnte
export const SPACEAPI_PREFIX = 'SpaceAPI:';
export const WEEKLY_PREFIX = 'Treffen-Daten:';

/** Trägt das Issue (REST- oder gh-Objekt) dieses Label? */
export const hasLabel = (/** @type {{ labels?: (string | { name?: string })[] }} */ issue, /** @type {string} */ name) =>
  (issue?.labels || []).some(l => (typeof l === 'string' ? l : l?.name) === name);
