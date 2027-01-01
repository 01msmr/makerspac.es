// tests/workflow-guards.test.js — Wächter für Workflows, die Daten ändern
// Hintergrund (Vorfall 2026-11-22): Bot-Merges per GITHUB_TOKEN lösen weder CI noch Deploy aus. Der Update-Workflow
// mergte ungeprüft und deployte nicht, der PR-Check lief gar nicht (0 Jobs), die Rückmeldung behauptete „Deploy läuft“.
// Diese Regeln sorgen dafür, dass das bei neuen/geänderten Workflows nicht wieder passiert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = rel => readFileSync(new URL(rel, ROOT), 'utf8');
const workflows = readdirSync(new URL('.github/workflows/', ROOT)).filter(f => f.endsWith('.yml'))
  .map(f => ({ name: f, text: read(`.github/workflows/${f}`) }));

/** Workflows, die bewusst ohne Deploy-Dispatch nach git push/merge auskommen (mit Begründung) */
const NO_DEPLOY_NEEDED = {
  'deploy.yml': 'ist der Deploy selbst (pusht nur Tag/SW-Bump mit [skip ci])',
};
const VALIDATE_ACTION = './.github/actions/validate-data';

test('Workflows, die nach main pushen/mergen, starten den Deploy explizit (Bot-Pushes lösen keinen aus)', () => {
  for (const { name, text } of workflows) {
    if (!/git push|gh pr merge/.test(text) || name in NO_DEPLOY_NEEDED) continue;
    assert.match(text, /workflow run deploy\.yml/, `${name}: pusht/mergt, startet aber keinen Deploy`);
  }
});

test('Workflows mit Deploy-Dispatch haben actions: write', () => {
  for (const { name, text } of workflows) {
    if (/workflow run deploy\.yml/.test(text)) assert.match(text, /actions:\s*write/, `${name}: gh workflow run braucht actions: write`);
  }
});

test('Workflows, die per PR/Merge Daten ändern, validieren vorher (CI-Check für Bot-PRs läuft nicht zuverlässig)', () => {
  for (const { name, text } of workflows) {
    if (!/gh pr merge|create-pull-request/.test(text)) continue;
    assert.ok(text.includes(VALIDATE_ACTION), `${name}: erstellt/mergt PRs ohne ${VALIDATE_ACTION}`);
  }
});

test('Validate-Action installiert die Pakete selbst, bevor sie die Tests startet (Vorfall: „Cannot find package esbuild“ → nichts wurde übernommen)', () => {
  const action = read('.github/actions/validate-data/action.yml');
  const install = action.indexOf('npm install'), run = action.indexOf('npm run validate:ci >');
  assert.ok(install > 0 && install < run);
});

test('Validate-Action wird erst nach actions/checkout verwendet', () => {
  for (const { name, text } of workflows) {
    const use = text.indexOf(VALIDATE_ACTION);
    if (use === -1) continue;
    const checkout = text.indexOf('actions/checkout');
    assert.ok(checkout !== -1 && checkout < use, `${name}: ${VALIDATE_ACTION} braucht vorher actions/checkout`);
  }
});

test('Apply-Skripte prüfen loc-enrichment.json vor dem Schreiben/Schließen', () => {
  const tools = readdirSync(new URL('tools/', ROOT)).filter(f => /^apply-.*\.js$/.test(f) && read(`tools/${f}`).includes('loc-enrichment.json'));
  assert.ok(tools.length >= 3);
  for (const f of tools) {
    assert.match(read(`tools/${f}`), /validate(Enrichment|AfterPatch|Proposal)/, `tools/${f}: keine Validierung vor dem Schreiben`);
  }
});

test('Online geht nur Geprüftes: deploy.yml prüft vor SW-Bump und Veröffentlichung; PRs prüft validate.yml', () => {
  assert.ok(existsSync(new URL('.github/actions/validate-data/action.yml', ROOT)));
  const text = n => workflows.find(w => w.name === n).text;
  const deploy = text('deploy.yml'), at = s => { const i = deploy.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at(VALIDATE_ACTION) < at('name: SW-Version erhöhen') && at(VALIDATE_ACTION) < at('run: tools/publish-live.sh'));
  assert.ok(at('npm run test:browser') < at('name: SW-Version erhöhen'), 'Browser-Tests vor dem Veröffentlichen');
  assert.doesNotMatch(deploy, /fail-on-error|continue-on-error/);
  assert.ok(text('validate.yml').includes(VALIDATE_ACTION));
  assert.ok(text('validate.yml').includes('npm run test:browser'));
  assert.match(text('validate.yml'), /pull_request:/);
});

test('npm run validate:ci = Daten + ALLE Unit-Tests (keine kuratierte Liste, an der neue Tests vorbeilaufen)', () => {
  const { scripts } = JSON.parse(read('package.json'));
  for (const part of ['npm run validate ', 'npm run generate', "'tests/*.test.js'"]) assert.ok(scripts['validate:ci'].includes(part), `validate:ci fehlt: ${part}`);
  assert.ok(scripts.validate.includes('validate-enrichment.js'));
});

test('Feedback-Texte versprechen keinen Deploy, den der Workflow nicht startet', () => {
  for (const { name, text } of workflows) {
    if (/Deploy (läuft|wurde gestartet)/.test(text)) assert.match(text, /workflow run deploy\.yml/, `${name}: Rückmeldung nennt Deploy, startet aber keinen`);
  }
});

test('Workflows der Concurrency-Gruppe data-apply holen main zum Ausführungszeitpunkt (Vorfall: veralteter Checkout → Merge-Konflikt)', () => {
  // Ohne `ref: main` gilt der Commit beim AUSLÖSEN. Wartet der Lauf in der Gruppe, schreibt er sonst auf Basis eines
  // älteren Stands und der PR/Push kollidiert mit dem Lauf davor (update-space-id-103, 2026-11-22).
  for (const { name, text } of workflows) {
    if (!/group:\s*data-apply/.test(text)) continue;
    assert.match(text, /actions\/checkout@v4\s*\n\s*with:\s*\n\s*ref:\s*main/, `${name}: actions/checkout braucht "with: ref: main"`);
  }
});

test('alle Workflows nutzen dieselbe aktuelle Node-Version (22, wie lokal getestet; 18/20 sind End-of-Life, Node < 21 kennt kein --test mit Glob)', async () => {
  const { readdirSync, readFileSync: rf } = await import('node:fs');
  const files = [...readdirSync(new URL('../.github/workflows/', import.meta.url)).map(f => `.github/workflows/${f}`), '.github/actions/validate-data/action.yml'];
  for (const f of files) for (const m of read(f).matchAll(/node-version: '(\d+)'/g)) assert.equal(m[1], '22', `${f}: node-version ${m[1]}`);
});


test('Von außen bestimmte Werte (Issue, PR, Kommentar) stehen nie in einer Befehlszeile, nur in env:', () => {
  const FREMD = /\$\{\{[^}]*(event\.(issue|comment|pull_request)\.(title|body|head\.ref)|outputs\.space_name)[^}]*\}\}/;
  for (const { name, text } of workflows) {
    let block = null;   // Einrückung des offenen „run: |“
    for (const line of text.split('\n')) {
      const indent = line.search(/\S/);
      if (block !== null && indent >= 0 && indent <= block) block = null;
      const run = line.match(/^(\s*)(- )?run:(.*)$/);
      if (run) block = run[1].length + (run[2]?.length || 0);
      if (block !== null) assert.doesNotMatch(line, FREMD, `${name}: ${line.trim()}`);
    }
  }
});

test('Formular-Einsendungen gehen nur nach Freigabe durch Schreibrechte nach main', () => {
  const read = f => readFileSync(new URL(`../.github/${f}`, import.meta.url), 'utf8');
  assert.doesNotMatch(read('ISSUE_TEMPLATE/add-makerspace.yml'), /(add|update)-space/, 'die Vorlage darf die Freigabe nicht selbst setzen');
  for (const f of ['workflows/submission-apply.yml']) {
    const text = read(f);
    assert.match(text, /collaborators\/\$SENDER\/permission/, f);
    assert.match(text, /needs: gate\n {4}if: needs\.gate\.outputs\.ok == 'true'/, f);
  }
});

test('Logik steht in Skripten unter tools/, nicht im YAML (nur dort erreichen sie die Tests)', () => {
  // erlaubt: Rechte-Prüfung vor dem Checkout, Upload mit Wiederholung, Ergebnis der Daten-Prüfung
  const ALLOWED = { 'submission-apply.yml': ['case'], 'update-status.yml': ['for', '||'], 'validate-data': ['if'] };
  const files = [...workflows.map(w => [w.name, w.text]), ...['validate-data', 'reject-submission'].map(a => [a, read(`.github/actions/${a}/action.yml`)])];
  for (const [name, text] of files) {
    let indent = null;
    for (const line of text.split('\n')) {
      const at = line.search(/\S/), run = line.match(/^(\s*)(- )?run:\s*(.*)$/);
      if (indent !== null && at >= 0 && at <= indent) indent = null;
      if (run) indent = run[1].length + (run[2]?.length || 0);
      if (indent === null || line.trim().startsWith('#')) continue;
      for (const [word, pattern] of [['if', /(^|[;|]\s*|run:\s*)if\s/], ['case', /\bcase\s/], ['for', /\bfor\s+\w+\s+in\b/], ['grep', /\b(grep|sed|awk)\b/]]) {
        if (pattern.test(line)) assert.ok(ALLOWED[name]?.includes(word), `${name}: „${word}“ gehört in ein Skript: ${line.trim()}`);
      }
    }
  }
});

test('actionlint läuft vor dem Veröffentlichen und bei PRs, mit fester Version und Prüfsumme', () => {
  for (const f of ['deploy.yml', 'validate.yml']) assert.match(read(`.github/workflows/${f}`), /uses: \.\/\.github\/actions\/lint-workflows/, f);
  const action = read('.github/actions/lint-workflows/action.yml');
  assert.match(action, /VERSION: "\d+\.\d+\.\d+"[\s\S]*SHA256: "[0-9a-f]{64}"[\s\S]*sha256sum -c/);
});
