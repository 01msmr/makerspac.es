// tests/deploy-hygiene.test.js — kein FTP, Dev-Inhalte gehen nicht auf den Webspace, keine toten Dateien
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, ROOT), 'utf8');
const workflows = readdirSync(new URL('.github/workflows/', ROOT)).filter(f => f.endsWith('.yml')).map(f => [f, read(`.github/workflows/${f}`)]);

test('kein Workflow nutzt FTP: Netcup sperrt einzelne GitHub-Runner; der Webspace holt alles selbst ab (ADR-012/013)', () => {
  for (const [name, text] of workflows) assert.doesNotMatch(text, /ftps?:\/\/|--ftp-pasv|NETCUP_FTP/i, name);
  const deploy = read('.github/workflows/deploy.yml');
  assert.ok(deploy.indexOf('run: tools/publish-live.sh') < deploy.indexOf('makerspac.es/version.txt'));
});

test('3: Änderungen an Design-Quellen/Editor-Ordnern lösen keinen Service-Worker-Bump aus', () => {
  const deploy = read('.github/workflows/deploy.yml');
  assert.match(deploy, /\^\(\\\.github\/\|_OLD\/\|data\/\|tools\/\|tests\/\|docs\/\|admin\/\|adr\/\|AI logs\/\|images\/origin\/\|\\\.claude\/\|\\\.vscode\/\|_design\/\)/);
});

test('4: main.css (alter Sammel-Import, nirgends eingebunden) ist entfernt', () => {
  assert.ok(!existsSync(new URL('main.css', ROOT)));
  for (const f of ['index.html', 'embed.html', 'sw.js']) assert.ok(!/["'\/]main\.css/.test(read(f)), f);
});

test('App-Manifest: verlinkt, vorhanden, gültig und nicht unter /icons/ (Webspace antwortet dort mit 404, außer bei Bildern)', () => {
  const href = read('index.html').match(/rel="manifest" href="([^"]+)"/)[1];
  assert.doesNotMatch(href, /^\/?icons\//);
  const m = JSON.parse(read(href));
  assert.equal(m.display, 'standalone');
  for (const i of m.icons) assert.ok(existsSync(new URL('.' + i.src, ROOT)), i.src);
});
