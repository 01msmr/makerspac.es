// tools/lib/apply-kinds.js — die Vorschlags-Arten, die gemeinsam übernommen werden: eine Liste für Übernahme (apply-all.js) und Cron (auto-apply-check.js).
// `args`: Aufruf beim Übernehmen. „--only-ok“ dort, wo das Skript sonst auch Vorschläge ohne Freigabe nähme.
export const APPLY_KINDS = [
  { name: 'SpaceAPI', kind: 'spaceapi', script: 'apply-spaceapi-issues.js', args: ['--apply', '--only-ok'] },
  { name: 'Workshops', kind: 'workshops', script: 'apply-workshop-issues.js', args: ['--apply'] },
  { name: 'Kalender', kind: 'calendar', script: 'apply-calendar-issues.js', args: ['--apply', '--only-ok'] },
  { name: 'Treffen', kind: 'weekly', script: 'apply-weekly-issues.js', args: ['--apply', '--only-ok'] },
  { name: 'Deaktiviert', kind: 'disabled', script: 'apply-disabled-issues.js', args: ['--apply'] },
  { name: 'Neue Spaces', kind: 'newSpace', script: 'apply-newspace-issues.js', args: ['--apply'] },
];
