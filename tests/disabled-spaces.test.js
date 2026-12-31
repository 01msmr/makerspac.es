// tests/disabled-spaces.test.js — „Deaktiviert“ je Space: Admin-Häkchen → Issue → locations.json → fehlt auf Karte/Liste
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FIELDS, currentValue, planDecision, groupBySpace, findSpaceId, spaceLabel } from '../admin/spaces-lib.js';
import { parseDisabledIssue, replaceDisabled, parseSharesIssue } from '../admin/admin-lib.js';
import { collectDisabled } from '../tools/apply-disabled-issues.js';
import { stampLocationsFile } from '../tools/lib/edit-stamp.js';
import { loadMergedLocations } from '../tools/lib/crawl-selection.js';
import { decideAll } from '../tools/auto-apply-check.js';
import { validateLocations } from '../tools/lib/validate-locations.js';

const loc = (ID, extra = {}) => ({ name: `Space ${ID}`, ID, loc: { lat: 52.5, long: 13.4, plz: '12053', city: 'Berlin', street: { name: 'Weg', number: '1', ext: '' }, country: 'Germany' }, style: 'for youth', link: { url: 'https://a.example', text: 'a' }, dates: { 'space.edited.latest': 20260101 }, ...extra });
const model = l => ({ id: l.ID, name: l.name, website: 'https://a.example', proposals: {}, current: Object.fromEntries(FIELDS.map(f => [f.key, currentValue(f.key, l, {})])) });
const issue = (number, id, body, labels = ['data-update', 'ok']) => ({ number, title: `Deaktiviert: Space ${id}`, body, labels: labels.map(name => ({ name })), html_url: 'x', updated_at: '2026-01-01T00:00:00Z' });

test('Häkchen setzen und entfernen ergibt je ein freigegebenes Issue, das der Parser liest', () => {
  for (const [l, value] of [[loc(5), true], [loc(5, { disabled: true }), false]]) {
    const { actions, errors } = planDecision(model(l), [{ key: 'disabled', enabled: true, include: true, value }]);
    assert.deepEqual(errors, []);
    assert.equal(actions.length, 1);
    assert.deepEqual(actions[0].labels, ['data-update', 'ok']);
    const p = parseDisabledIssue(issue(9, 5, actions[0].body));
    assert.deepEqual([p.spaceId, p.disabled, p.ok], [5, value, true]);
  }
  assert.deepEqual(planDecision(model(loc(5)), [{ key: 'disabled', enabled: true, include: true, value: false }]).actions, [], 'unverändert → nichts');
});

test('zurückgegebenes Issue (ohne ok) erscheint als Vorschlag am Space', () => {
  const body = replaceDisabled('**ID:** 5\n```json\n{}\n```', true);
  assert.equal(groupBySpace({ disabled: [issue(9, 5, body, ['data-update', 'problem'])] }).get(5).proposals.disabled.disabled, true);
});

test('Übernahme: nur mit ok, neuestes gewinnt, unbekannte ID bleibt offen', () => {
  const b = (id, v) => replaceDisabled(`**ID:** ${id}\n\`\`\`json\n{}\n\`\`\``, v);
  const r = collectDisabled([issue(3, 5, b(5, false)), issue(1, 5, b(5, true)), issue(2, 6, b(6, true), ['data-update']), issue(4, 99, b(99, true))], new Set([5, 6]));
  assert.deepEqual([...r.changes], [[5, false]]);
  assert.deepEqual(r.numbers, [1, 3]);
  assert.deepEqual(r.unknown.map(p => p.number), [4]);
});

test('locations.json: Feld nur bei deaktivierten, übrige Daten unverändert; Crawler überspringt sie', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'disabled-')), file = path.join(dir, 'locations.json');
  const read = () => JSON.parse(fs.readFileSync(file, 'utf8'));
  try {
    fs.writeFileSync(file, JSON.stringify([loc(5), loc(6)], null, 2));
    stampLocationsFile(file, [], 20260202, { disabled: new Map([[5, true]]) });
    assert.deepEqual(read(), [loc(5, { disabled: true, dates: { 'space.edited.latest': 20260202 } }), loc(6)]);
    assert.deepEqual(validateLocations(read()), []);
    assert.deepEqual(loadMergedLocations(dir).map(l => l.ID), [6]);
    stampLocationsFile(file, [], 20260202, { disabled: new Map([[5, false]]) });   // gleicher Tag: Stempel unverändert, trotzdem schreiben
    assert.ok(!('disabled' in read()[0]));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  assert.equal(validateLocations([loc(5, { disabled: false })]).length, 1);
});

test('Suche „Space öffnen“: ID, Listeneintrag, eindeutiger Name', () => {
  const all = [{ ID: 23, name: 'Happylab Berlin' }, { ID: 235, name: 'Happylab Wien', disabled: true }, { ID: 7, name: '7 Zwerge' }];
  assert.equal(findSpaceId('23', all), 23);
  assert.equal(findSpaceId(spaceLabel(all[1]), all), 235);
  assert.equal(findSpaceId('happylab b', all), 23);
  assert.equal(findSpaceId('7 zwerge', all), 7);
  assert.equal(findSpaceId('happylab', all), null, 'mehrdeutig');
  assert.equal(findSpaceId('999', all), null);
});

test('Cron zählt „Deaktiviert“ mit; Karten-Daten und Status lassen deaktivierte weg', () => {
  assert.equal(decideAll([{ ...issue(1, 5, ''), updatedAt: '2026-01-01T00:00:00Z' }]).count, 1);
  const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.match(read('tools/build-spaces.js'), /rawLocations\.filter\(isActive\)/);
  assert.match(read('tools/fetch-spaceapi-status.js'), /!loc\.disabled/);
});

test('Teilt Räume: Häkchen → Issue → locations.json auf beiden Seiten, abwählen löst beide', () => {
  const value = [6];
  const { actions } = planDecision(model(loc(5)), [{ key: 'sharesWith', enabled: true, include: true, value }]);
  assert.equal(actions.length, 1);
  const found = collectDisabled([{ ...issue(9, 5, actions[0].body), title: actions[0].title }], new Set([5, 6]), parseSharesIssue, 'sharesWith');
  assert.deepEqual([...found.changes], [[5, value]]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shares-')), file = path.join(dir, 'locations.json');
  const read = () => JSON.parse(fs.readFileSync(file, 'utf8'));
  try {
    fs.writeFileSync(file, JSON.stringify([loc(5), loc(6)], null, 2));
    stampLocationsFile(file, [], 20260202, { shares: found.changes });
    assert.deepEqual(read().map(l => l.sharesWith), [[6], [5]]);
    assert.deepEqual(validateLocations(read()), []);
    stampLocationsFile(file, [], 20260202, { shares: new Map([[6, []]]) });
    assert.ok(read().every(l => !('sharesWith' in l)));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
