import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { planAdd, planUpdate, submittedValues } from '../tools/lib/submission.js';
import { applySubmission, planSubmission, submissionKind } from '../tools/apply-submission.js';
import { buildIssueBody } from '../js/overlay/space-submit.js';
import { ISSUE_FIELDS } from '../js/shared/space-fields.js';
import { validateEntry } from '../tools/lib/validate-locations.js';
import { validateEnrichment } from '../tools/lib/validate-enrichment.js';

const TODAY = 20261201;
const OLD = [{ name: 'Alt', ID: 10, loc: { lat: 52.5, long: 13.4, plz: '10115', city: 'Berlin', street: { name: 'Weg', number: '1', ext: 'a' }, country: 'Germany' },
  style: 'for all', link: { url: 'https://alt.example', text: 'alt.example' }, dates: { 'space.init': 20010000, 'space.edited.latest': 20200101 } }];
const MORE = { 10: { workshops: ['laser'], weekly: { weekday: 1, time: 1800 }, events: 'https://alt.example/termine' } };
const NEW = { name: 'Neu', country: 'Netherlands', city: 'Leiden', plz: '2312pg', street_name: 'Gracht', street_number: '30', street_ext: '', lat: '52,16', long: '4.49', style: 'for all',
  url: 'neu.example', url_text: 'neu.example', weekly_weekday: 'Thursday', weekly_time: '19:00', spaceapi: '', events_url: '', founded: '2015-03-01', closed: '' };

// Die Texte erzeugt das Formular selbst: so bleiben Absender und Ablauf auf demselben Stand
const newBody = (values = {}) => buildIssueBody({ id: null, workshops: [{ name: 'laser cutting', checked: true }, { name: '3D printing', checked: false }], workshopsSubmitted: true,
  fields: ISSUE_FIELDS.map(([label, name]) => ({ label, value: { ...NEW, ...values }[name] })) });
const current = { name: 'Alt', country: 'Germany', city: 'Berlin', plz: '10115', street_name: 'Weg', street_number: '1', street_ext: 'a', lat: '52.5', long: '13.4', style: 'for all',
  url: 'https://alt.example', url_text: 'alt.example', weekly_weekday: 'Monday', weekly_time: '18:00', spaceapi: '', events_url: 'https://alt.example/termine', founded: '', closed: '' };
const editBody = values => buildIssueBody({ id: 10, workshops: null, workshopsSubmitted: true,
  fields: ISSUE_FIELDS.map(([label, name]) => ({ label, old: current[name], value: { ...current, ...values }[name] })) });

test('neuer Space: Eintrag und Zusatzdaten sind gültig; PLZ, https:// und Datum werden gesetzt', () => {
  const { locations, enrichment, id } = planAdd(newBody(), OLD, MORE, { today: TODAY });
  const entry = locations.find(l => l.ID === id);
  assert.equal(id, 11);
  assert.deepEqual(validateEntry(entry, 0), []);
  assert.deepEqual([entry.loc.plz, entry.loc.lat, entry.link.url, entry.dates['space.init']], ['2312 PG', 52.16, 'https://neu.example', 20150301]);
  assert.deepEqual(enrichment[11], { workshops: ['laser'], weekly: { weekday: 4, time: 1900 } });
  assert.deepEqual(validateEnrichment(enrichment, new Set([10, 11])), []);
  assert.deepEqual(locations.map(l => l.ID), [10, 11], 'nach Land sortiert');
});

test('neuer Space: abgewiesen wird mit Grund', () => {
  for (const [values, reason] of [[{ street_number: '' }, /Hausnummer fehlt/], [{ weekly_weekday: '' }, /gehören zusammen/], [{ lat: '5' }, /Europa/],
    [{ plz: '1' }, /PLZ passt nicht/], [{ founded: '2099-01-01' }, /Gründung/],
    [{ url_text: '' }, /Anzeigetext gehören zusammen/]]) {
    assert.throws(() => planAdd(newBody(values), OLD, MORE, { today: TODAY }), reason);
  }
});

test('Änderung: nur Eingesendetes; Leeren entfernt Treffen, Kalender und Adresszusatz', () => {
  const body = editBody({ name: 'Neu', street_ext: '', weekly_weekday: '', weekly_time: '', events_url: '', founded: '2016-05-04' });
  assert.equal(submittedValues(body).get('Weekly open day'), '');
  const { locations, enrichment } = planUpdate(body, OLD, MORE, { today: TODAY });
  assert.deepEqual([locations[0].name, locations[0].loc.street.ext, locations[0].loc.city, locations[0].dates['space.init']], ['Neu', '', 'Berlin', 20160504]);
  assert.deepEqual(enrichment[10], { workshops: ['laser'] });
  assert.equal(OLD[0].name, 'Alt', 'Eingabe bleibt unverändert');
});

test('Änderung: nur die Uhrzeit oder nur der Tag genügt, wenn es schon ein Treffen gibt', () => {
  assert.deepEqual(planUpdate(editBody({ weekly_time: '19:30' }), OLD, MORE, { today: TODAY }).enrichment[10].weekly, { weekday: 1, time: 1930 });
  assert.deepEqual(planUpdate(editBody({ weekly_weekday: 'Sunday' }), OLD, MORE, { today: TODAY }).enrichment[10].weekly, { weekday: 0, time: 1800 });
  assert.throws(() => planUpdate(editBody({ weekly_time: '19:30' }), OLD, {}, { today: TODAY }), /gehören zusammen/);
});

test('Änderung: Schließung braucht keine vollständige Adresse, alles andere schon', () => {
  const bare = structuredClone(OLD);
  bare[0].loc.street.number = '';
  assert.throws(() => planUpdate(editBody({ name: 'Neu' }), bare, MORE, { today: TODAY }), /Hausnummer/);
  assert.equal(planUpdate(editBody({ closed: 'yes' }), bare, MORE, { today: TODAY }).locations[0].disabled, true);
  assert.throws(() => planUpdate('### Existing ID\n\n99', OLD, MORE, { today: TODAY }), /ID 99/);
});

test('Ablauf: schreibt beide Dateien, bei Ablehnung keine', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sub-'));
  const read = f => fs.readFileSync(path.join(dir, f), 'utf8');
  fs.writeFileSync(path.join(dir, 'locations.json'), JSON.stringify(OLD, null, 2));
  fs.writeFileSync(path.join(dir, 'loc-enrichment.json'), JSON.stringify(MORE, null, 2) + '\n');
  const before = read('locations.json');
  assert.throws(() => applySubmission('add', newBody({ name: '' }), dir, TODAY), /Name fehlt/);
  assert.equal(read('locations.json'), before);
  assert.deepEqual(applySubmission('add', newBody(), dir, TODAY), { id: 11, name: 'Neu' });
  assert.equal(JSON.parse(read('loc-enrichment.json'))[11].weekly.time, 1900);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('Änderung: geleerter Anzeigetext wird gemeldet, nicht still ignoriert', () => {
  assert.throws(() => planUpdate(editBody({ url_text: '' }), OLD, MORE, { today: TODAY }), /Anzeigetext/);
});

test('Issue-Prüfung = Übernahme ohne Schreiben: Art aus dem Text, Fehler mit Grund, Dateien unverändert', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'check-'));
  const files = { 'locations.json': JSON.stringify(OLD), 'loc-enrichment.json': JSON.stringify(MORE) };
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(root, name), text);
  assert.deepEqual([submissionKind(newBody()), submissionKind(editBody({ name: 'Neu' })), submissionKind('freier Text')], ['add', 'update', '']);
  assert.equal(planSubmission('add', newBody(), root, TODAY).id, 11);
  assert.throws(() => planSubmission('update', editBody({ url: 'kaputt' }), root, TODAY), /Website|Adresse|URL/i);
  for (const [name, text] of Object.entries(files)) assert.equal(fs.readFileSync(path.join(root, name), 'utf8'), text);
  fs.rmSync(root, { recursive: true });
  const workflow = fs.readFileSync(new URL('../.github/workflows/validate-makerspace-issue.yml', import.meta.url), 'utf8');
  assert.match(workflow, /node tools\/apply-submission\.js check/, 'keine zweite Regel-Sammlung im Workflow');
});
