// tests/dead-site-crawler.test.js — tote Websites: was als „weg“ gilt, wie Tage gezählt werden, Vorschlag bis ins Admin
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAYS_NEEDED, buildIssue, checkSite, countDay, judge, judgeDns, outdated } from '../tools/dead-site-crawler.js';
import { collectDisabled } from '../tools/apply-disabled-issues.js';
import { decideProposal } from '../tools/lib/crawl-selection.js';
import { groupBySpace } from '../admin/spaces-lib.js';

const url = 'https://space.example/werkstatt';
const run = (days, state = 'domain') => days.reduce((m, day) => countDay(m, state, url, day), undefined);

test('Antwort einer Website: weg, geparkt, lebt oder unklar', () => {
  const res = (status, html = '', at = url) => judge({ status, url: at, html });
  assert.deepEqual([res(404), res(410), res(200, '<h1>Offene Werkstatt</h1>'), res(403), res(503)], ['missing', 'missing', 'ok', 'ok', 'unsure']);
  assert.equal(res(200, '<title>x</title><p>This domain is for sale</p>'), 'parked');
  assert.equal(res(200, '', 'https://www.sedo.com/search/?domain=space.example'), 'parked');
  assert.equal(res(200, `<p>${'Wir reparieren und bauen. '.repeat(200)} Diese Domain ist reserviert</p>`), 'ok', 'langer Text eines Space ist keine Platzhalterseite');
});

test('Namensserver: beide müssen es sagen, eine Zeitüberschreitung zählt nie', () => {
  const both = (a, b = a) => judgeDns([a, b]);
  assert.deepEqual([both('ENOTFOUND'), both('ESERVFAIL'), both('ENOTFOUND', 'ENODATA')], ['domain', 'noaddress', 'noaddress']);
  assert.deepEqual([both('da'), both('ENOTFOUND', 'da'), both('ENOTFOUND', 'ETIMEOUT'), both('ESERVFAIL', 'ETIMEOUT')], ['', '', '', '']);
});

test('Vor dem Urteil: Schreibweise mit/ohne www und Hauptseite prüfen', async () => {
  const web = states => async address => ({ state: states[address] ?? 'domain', detail: '' });
  assert.equal((await checkSite(url, web({ 'https://www.space.example/werkstatt': 'ok' }))).state, 'moved');
  assert.equal((await checkSite(url, web({ [url]: 'missing', 'https://space.example/': 'ok' }))).state, 'page');
  assert.equal((await checkSite(url, web({ [url]: 'missing' }))).state, 'missing');
  assert.equal((await checkSite(url, web({}))).state, 'domain');
});

test('Fünf Tage, nie direkt aufeinander folgend', () => {
  assert.equal(DAYS_NEEDED, 5);
  assert.deepEqual(run(['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07', '2026-12-09']).days.length, 5);
  assert.deepEqual(run(['2026-12-29', '2026-12-31', '2027-01-01', '2027-01-03']).days, ['2026-12-29', '2026-12-31', '2027-01-03'], '1. Januar folgt direkt auf den 31.');
  assert.equal(run(['2026-12-01', '2026-12-01']).days.length, 1, 'zweiter Lauf am selben Tag zählt nicht');
});

test('Antwortet die Website oder ist eine neue Adresse eingetragen: von vorn; bloße Störung ändert nichts', () => {
  const three = run(['2026-12-01', '2026-12-03', '2026-12-05']);
  assert.equal(countDay(three, 'ok', url, '2026-12-07'), undefined);
  assert.equal(countDay(three, 'moved', url, '2026-12-07'), undefined);
  assert.equal(countDay(three, 'unsure', url, '2026-12-07'), three);
  assert.deepEqual(countDay(three, 'domain', 'https://neu.example/', '2026-12-07').days, ['2026-12-07']);
});

test('Vorschlag: im Admin mit Grund sichtbar, ohne ok nie übernommen, verworfen nie erneut', () => {
  const { title, body } = buildIssue({ ID: 5, name: 'Space 5', link: { url } }, { state: 'domain', detail: 'ENOTFOUND' }, ['2026-12-01', '2026-12-03']);
  const issue = { number: 9, title, body, state: 'OPEN', createdAt: '2026-12-09', labels: [{ name: 'data-update' }] };
  const shown = groupBySpace({ disabled: [issue] }).get(5).proposals.disabled;
  assert.equal(shown.disabled, true);
  assert.equal(shown.reason, 'Die Domain gibt es nicht mehr (ENOTFOUND), geprüft am 01.12.2026, 03.12.2026');
  assert.equal(collectDisabled([issue], new Set([5])).changes.size, 0);
  const decide = issues => decideProposal({ kind: 'disabled', found: true, integrated: null, issues }).action;
  assert.deepEqual([decide([]), decide([issue]), decide([{ ...issue, state: 'CLOSED' }])], ['propose', 'skip', 'skip']);
  assert.deepEqual([outdated([issue], 'ok').length, outdated([issue], 'domain').length], [1, 0], 'antwortet wieder → eigener Vorschlag wird geschlossen');
  assert.equal(outdated([{ ...issue, body: '**ID:** 5' }], 'ok').length, 0, 'von Hand angelegte Issues bleiben unberührt');
});

test('Workflow: gezählte Tage laden und speichern (nur Actions-Cache, nie in git); Vorschau speichert nicht', () => {
  const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), wf = read('.github/workflows/crawl.yml');
  assert.match(wf, /cache\/restore@v4[\s\S]*dead-sites-memory\.json[\s\S]*run-crawler\.js[\s\S]*inputs\.mode != 'dry-run'\s+uses: actions\/cache\/save@v4[\s\S]*dead-sites-memory\.json/);
  assert.match(read('.github/workflows/dead-site-crawler.yml'), /crawler: dead-site/);
  assert.match(read('.gitignore'), /^dead-sites-memory\.json$/m);
});
