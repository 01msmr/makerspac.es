// Die Regel „welche Favoriten sind jetzt fällig?“ liegt in js/data/push-due.js, weil auch der Browser sie nutzt
// (favorite-greeting.js: Begrüßungskarten). tools/build-push-plan.js (Versand: push/send.php) importiert sie von hier — mit den Meldungstexten aus
// lang.json → push (ein i18n-Mechanismus für alle Texte).
import { readFileSync } from 'node:fs';
import { buildPayload as buildPayloadFrom } from '../../js/data/push-due.js';
export * from '../../js/data/push-due.js';

const PUSH = JSON.parse(readFileSync(new URL('../../lang.json', import.meta.url), 'utf8')).push;

/** Meldung für ein Abo (Sprache des Abos, Fallback en) */
export const buildPayload = (due, lang) => buildPayloadFrom(due, lang, PUSH);
