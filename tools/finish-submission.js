// tools/finish-submission.js — Abschluss von add-/update-makerspace-pr.yml, nachdem die Einsendung eingetragen und geprüft ist:
// direkt auf main committen (ein Bot-PR hätte nur einen zweiten, leeren Check ausgelöst, ADR-007), Deploy starten, am Issue berichten und schließen.
//   node tools/finish-submission.js add|update     Umgebung: ISSUE, SPACE_ID, SPACE_NAME (aus dem Issue!), GITHUB_REPOSITORY
import { DATA_FILES, DEPLOY, commitAndPush } from './lib/actions.js';
import { gh, isMain } from './lib/run.js';

export function finish(kind, { ISSUE, SPACE_ID, SPACE_NAME, GITHUB_REPOSITORY }, { commit = commitAndPush, cli = gh } = {}) {
  const sha = commit(DATA_FILES, `${kind === 'add' ? 'Add' : 'Update'} makerspace: ${SPACE_NAME} (ID ${SPACE_ID}) — Issue #${ISSUE}`);
  if (sha) cli(...DEPLOY);
  const what = kind === 'add' ? `Neuer Space **${SPACE_NAME}**` : `Update für **${SPACE_NAME}**`;
  cli('issue', 'comment', ISSUE, '--body', sha
    ? `✅ ${what} (ID \`${SPACE_ID}\`) wurde geprüft, nach main übernommen ([Commit ${sha}](https://github.com/${GITHUB_REPOSITORY}/commit/${sha})) und der Deploy wurde gestartet.`
    : 'ℹ️ Die Angaben entsprechen bereits dem Stand in main — es gab nichts zu übernehmen.');
  cli('issue', 'close', ISSUE, '--reason', 'completed');
}

if (isMain(import.meta.url)) finish(process.argv[2], process.env);
