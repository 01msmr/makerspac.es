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
/** Übernimmt alle Vorschlagsarten in einem Lauf (Admin „Übernehmen“ und Cron) */
export const APPLY_WORKFLOW = 'apply-all-issues.yml';
export const OK_LABEL = 'ok';
export const PROBLEM_LABEL = 'problem';   // gesetzt von den Apply-Skripten, wenn ein Vorschlag nicht übernommen werden konnte

/** Arten von Vorschlägen: Titel-Präfix und Label je Art — nur hier (Admin, Crawler, Apply-Skripte lesen alle daraus) */
export const ISSUE_KINDS = Object.freeze({
  workshops:  { prefix: '[Workshop-Daten]', label: 'workshop-data' },
  calendar:   { prefix: 'Kalenderlink:',    label: 'data-update' },
  spaceapi:   { prefix: 'SpaceAPI:',        label: 'data-update' },
  weekly:     { prefix: 'Treffen-Daten:',   label: 'weekly-data' },
  disabled:   { prefix: 'Deaktiviert:',     label: 'data-update' },
  sharesWith: { prefix: 'Teilt Räume:',     label: 'data-update' },
  newSpace:   { prefix: 'Neuer Space:',     label: 'new-space' },
  /** nur gelistet, nie automatisch übernommen */
  suggestion: { prefix: 'Datenvorschlag:',  label: 'data-update' },
});

/** Trägt das Issue (REST- oder gh-Objekt) dieses Label? */
export const hasLabel = (/** @type {{ labels?: (string | { name?: string })[] }} */ issue, /** @type {string} */ name) =>
  (issue?.labels || []).some(l => (typeof l === 'string' ? l : l?.name) === name);

export const isOk = (/** @type {Parameters<typeof hasLabel>[0]} */ issue) => hasLabel(issue, OK_LABEL);
/** Freigegeben = Checkbox angehakt ODER Label „ok“ (gesetzt von /admin/) */
export const isApproved = (/** @type {Parameters<typeof hasLabel>[0] & { body?: string }} */ issue) => RE_APPROVED.test(issue.body || '') || isOk(issue);
