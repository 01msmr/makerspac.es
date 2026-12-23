// tests/deploy-hygiene.test.js — FTPS-Zertifikat wird geprüft, Dev-Inhalte gehen nicht auf den Webspace, keine toten Dateien
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, ROOT), 'utf8');
const workflows = readdirSync(new URL('.github/workflows/', ROOT)).filter(f => f.endsWith('.yml')).map(f => [f, read(`.github/workflows/${f}`)]);

test('1: kein Workflow schaltet die FTPS-Zertifikatsprüfung fest ab — nur über die Repository-Variable FTP_INSECURE (Notausgang)', () => {
  for (const [name, text] of workflows) {
    const hard = text.split('\n').filter(l => /--insecure/.test(l) && !/FTP_INSECURE/.test(l) && !/^\s*#/.test(l));
    assert.deepEqual(hard, [], `${name}: festes --insecure`);
    if (/ftp:\/\//.test(text) || /--ftp-pasv/.test(text)) {
      assert.match(text, /FTP_TLS_FLAGS: \$\{\{ vars\.FTP_INSECURE == 'true' && '--ssl --insecure' \|\| '--ssl-reqd' \}\}/, `${name}: FTPS ohne FTP_TLS_FLAGS`);
      assert.ok(!/--ssl --ftp-pasv|--ssl --silent/.test(text), `${name}: --ssl ohne -reqd (würde bei fehlendem TLS unverschlüsselt weitermachen)`);
    }
  }
});

test('2: deploy.yml lädt Dev-Inhalte nicht hoch (Tests, Tools, ADRs, Design-Quellen images/origin, Editor-/KI-Ordner) — admin/ und push/ bleiben', () => {
  const deploy = read('.github/workflows/deploy.yml');
  const upload = deploy.slice(deploy.indexOf('Geänderte Dateien ermitteln'));
  assert.match(upload, /grep -vE '\^\(tests\|tools\|adr\|docs\|images\/origin\|AI logs\|\\\.claude\|\\\.vscode\|_design\)\/'/);
  assert.match(upload, /grep -vE '\^\(package\(-lock\)\?\\\.json\|jsconfig\\\.json\|globals\\\.d\\\.ts\|\\\.gitignore\)\$'/);
  const greps = upload.split('\n').filter(l => /^\s*\| grep -/.test(l)).join('\n');
  assert.ok(!/admin|push/.test(greps), 'admin/ und push/ werden NICHT ausgeschlossen');
});

test('3: Änderungen an Design-Quellen/Editor-Ordnern lösen keinen Service-Worker-Bump aus', () => {
  const deploy = read('.github/workflows/deploy.yml');
  assert.match(deploy, /\^\(\\\.github\/\|_OLD\/\|data\/\|tools\/\|tests\/\|docs\/\|admin\/\|adr\/\|AI logs\/\|images\/origin\/\|\\\.claude\/\|\\\.vscode\/\|_design\/\)/);
});

test('4: main.css (alter Sammel-Import, nirgends eingebunden) ist entfernt', () => {
  assert.ok(!existsSync(new URL('main.css', ROOT)));
  for (const f of ['index.html', 'embed.html', 'sw.js']) assert.ok(!/["'\/]main\.css/.test(read(f)), f);
});

test('FTPS: FTP_CERT_NAME (Wildcard-Zertifikat *.netcup.net) steuert --connect-to und den URL-Host; Diagnose-Schritt nutzt immer den echten Host', () => {
  for (const name of ['deploy.yml', 'send-push.yml', 'update-status.yml']) {
    const text = readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), 'utf8');
    assert.match(text, /vars\.FTP_CERT_NAME && format\(' --connect-to \{0\}::\{1\}:', vars\.FTP_CERT_NAME, secrets\.NETCUP_FTP_HOST\)/, `${name}: --connect-to fehlt`);
    const plain = (text.match(/FTP_HOST: \$\{\{ secrets\.NETCUP_FTP_HOST \}\}/g) || []).length;
    assert.equal(plain, name === 'send-push.yml' ? 0 : 1, `${name}: FTP_HOST ohne FTP_CERT_NAME-Vorrang (nur Diagnose-Schritte dürfen den echten Host nutzen)`);
  }
});
