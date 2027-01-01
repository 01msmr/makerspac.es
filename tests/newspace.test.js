// tests/newspace.test.js — „Neuer Space:“-Issues: lesen, prüfen, IDs vergeben (Admin-Reiter „Kandidaten“ + apply-newspace-issues)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NEW_PREFIX, parseNewSpaceIssue, newSpaceBody, newSpaceErrors, newSpaceEntry, addressFromPhoton, classifyItem, newSpaceNeighbours, newSpaceEnrichment, cleanSpaceData } from '../admin/admin-lib.js';
import { planNewSpaces, reservedIds } from '../tools/apply-newspace-issues.js';
import { validateEntry } from '../tools/lib/validate-locations.js';
import { validateEnrichment } from '../tools/lib/validate-enrichment.js';
import { matchDirectory, findLinks, mergeFound } from '../tools/enrich-newspace-issues.js';
import { APPLY_KINDS } from '../tools/lib/apply-kinds.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const DATA = { name: 'Testwerk', style: 'for all', website: 'https://www.test.example/x', country: 'Austria', city: 'Graz', plz: '8010', street: 'Hauptplatz', number: '1', ext: 'a', lat: 47.07, long: 15.43, osm: 'https://www.openstreetmap.org/node/1' };
const OLD = [{ name: 'Alt', ID: 10, loc: { lat: 48.2, long: 16.4, plz: 1020, city: 'Wien', country: 'Austria' } }];
const issue = (number, data = DATA, labels = ['new-space', 'ok']) => ({ number, title: `${NEW_PREFIX} ${data.name}`, body: newSpaceBody(data), labels: labels.map(name => ({ name })) });

test('Text und Parser passen zusammen; fremder Text bleibt ohne Erwähnung und Codeblock', () => {
  const p = parseNewSpaceIssue(issue(1, { ...DATA, name: 'A @jemand ``` #5' }));
  assert.equal(p.data.name, 'A @jemand #5');
  assert.ok(p.ok && p.labelled);
  const body = newSpaceBody({ ...DATA, name: '@jemand', website: 'javascript:alert(1)' });
  assert.match(body, /\*\*Neuer Space:\*\* @\u200bjemand/);
  assert.match(body, /\*\*Website:\*\* fehlt/);
});

test('IDs der Reihe nach, offene Formular-Zweige zählen mit, Einträge bestehen die Prüfung', () => {
  const second = { ...DATA, name: 'Zweitwerk', lat: 47.5 };
  const { accepted, locations, rejected } = planNewSpaces([issue(7, second), issue(3)], OLD, { today: 20261225, reserved: reservedIds(['refs/heads/add-space-id-12']) });
  assert.deepEqual(accepted.map(a => [a.number, a.id]), [[3, 13], [7, 14]]);
  assert.deepEqual(rejected, []);
  assert.equal(locations.length, 3);
  for (const l of locations.slice(0)) if (l.ID > 10) assert.deepEqual(validateEntry(l, 0), []);
  const entry = locations.find(l => l.ID === 13);
  assert.equal(entry.loc.plz, '8010');
  assert.equal(entry.loc.street.number, '1');
  assert.deepEqual(entry.link, { url: DATA.website, text: 'test.example' });
});

test('ohne ok oder ohne Label nichts; doppelt und unvollständig wird abgelehnt und verbraucht keine ID', () => {
  const issues = [issue(1, DATA, ['new-space']), issue(2, DATA, ['ok']), issue(3, { ...DATA, city: '' }), issue(4), issue(5, { ...DATA, name: 'Gleicher Ort' })];
  const { accepted, rejected } = planNewSpaces(issues, OLD, { today: 20261225 });
  assert.deepEqual(accepted.map(a => [a.number, a.id]), [[4, 11]]);
  assert.deepEqual(rejected.map(r => r.number), [3, 5]);
  assert.match(rejected[1].errors[0], /gibt es schon: #11/);
  assert.match(newSpaceErrors({ ...DATA, lat: 'x' }, OLD)[0], /Koordinaten/);
});

test('Admin: nur mit Label im Reiter „Kandidaten“; freigegebene verschwinden', () => {
  assert.equal(classifyItem(issue(1, DATA, ['new-space'])), 'candidate');
  assert.equal(classifyItem(issue(1)), null);
  assert.equal(classifyItem(issue(1, DATA, [])), 'other');
  assert.equal(classifyItem({ title: `${NEW_PREFIX} x`, body: '', labels: [] }), 'data');
});

test('Workflows: Übernahme läuft mit, die Formular-Prüfung nicht', () => {
  assert.ok(APPLY_KINDS.some(k => k.script === 'apply-newspace-issues.js'));
  assert.match(read('.github/workflows/validate-makerspace-issue.yml'), /!startsWith\(github\.event\.issue\.title, 'Neuer Space:'\)/);
});

test('Schnell bestätigen: Name, Website und vollständige Adresse genügen; der Rest darf leer sein', () => {
  const quick = { name: 'Kurz', website: 'https://kurz.example', street: 'Markt', number: '1', plz: '8010', city: 'Graz', country: 'Austria', lat: 47.3, long: 15.4 };
  assert.deepEqual(newSpaceErrors(quick, OLD), []);
  const entry = newSpaceEntry(quick, 11, 20261225);
  assert.deepEqual(validateEntry(entry, 0), []);
  assert.equal(entry.loc.plz, '8010');
  assert.equal(entry.style, 'for all');
  for (const key of ['name', 'website', 'street', 'number', 'plz', 'city', 'country']) assert.equal(newSpaceErrors({ ...quick, [key]: '' }, OLD).length, 1, key);
  assert.deepEqual(addressFromPhoton({ town: 'Weiz', postcode: '8160', street: 'Markt', country: 'Austria' }), { city: 'Weiz', plz: '8160', street: 'Markt' });
});

test('Hausnummer wird von der Straße getrennt; niederländische PLZ wie im Bestand', () => {
  const at = street => { const { loc } = newSpaceEntry({ ...DATA, street, number: '', ext: '' }, 11, 20261225); return [loc.street.name, loc.street.number, loc.street.ext]; };
  assert.deepEqual(at('Zielona 30'), ['Zielona', '30', '']);
  assert.deepEqual(at('Żelazna 103A'), ['Żelazna', '103', 'A']);
  assert.deepEqual(at('Quai de Brazza 10-16'), ['Quai de Brazza', '10', '-16']);
  assert.deepEqual(at('Rue Montplaisir 13 bis'), ['Rue Montplaisir', '13', 'bis']);
  assert.deepEqual(at('Straße des 17. Juni'), ['Straße des 17. Juni', '', '']);
  const nl = newSpaceEntry({ ...DATA, country: 'Netherlands', plz: '2312 pg', city: 'Leiden' }, 11, 20261225).loc;
  assert.deepEqual([nl.plz, nl.city], ['2312 PG', 'Leiden']);
});

test('Selbes Haus: andere Website und anderer Name sind erlaubt, nur ein Hinweis', () => {
  const house = [{ name: 'Nachbarverein', ID: 7, loc: { lat: DATA.lat, long: DATA.long, city: 'Graz' }, link: { url: 'https://nachbar.example' } }];
  assert.deepEqual(newSpaceErrors(DATA, house), []);
  assert.deepEqual(newSpaceNeighbours(DATA, house), ['#7 Nachbarverein']);
  assert.match(newSpaceErrors(DATA, [{ ...house[0], link: { url: 'http://test.example/' } }])[0], /gibt es schon: #7/);
  assert.match(newSpaceErrors(DATA, [{ ...house[0], name: 'testwerk' }])[0], /gibt es schon: #7/);
});

const FULL = { ...DATA, linkText: 'Testwerk online', init: '2015', weekday: '4', time: '19:00', events: 'https://test.example/termine', spaceapi: 'https://test.example/spaceapi.json', workshops: ['laser', 'wood', 'quatsch'] };

test('Alle Eigenschaften landen beim Übernehmen in locations.json und loc-enrichment.json', () => {
  const { accepted, locations, extra } = planNewSpaces([issue(1, FULL)], OLD, { today: 20261225 });
  assert.equal(accepted.length, 1);
  const entry = locations.find(l => l.ID === 11);
  assert.equal(entry.dates['space.init'], 20150101);
  assert.equal(entry.link.text, 'Testwerk online');
  assert.deepEqual(extra[11], { workshops: ['laser', 'wood'], events: FULL.events, spaceapi: { endpoint: FULL.spaceapi }, weekly: { weekday: 4, time: 1900 } });
  assert.deepEqual(validateEnrichment(extra, new Set([11])), []);
  assert.deepEqual(newSpaceEnrichment(DATA), {});
  assert.match(newSpaceErrors({ ...FULL, time: '' }, OLD)[0], /gehören zusammen/);
  assert.match(newSpaceErrors({ ...FULL, init: 'früher' }, OLD)[0], /Gründung/);
  assert.match(newSpaceErrors({ ...FULL, events: 'kalender' }, OLD)[0], /Kalender-URL/);
});

test('Vorbefüllen: nur leere Felder, gefundene benannt; Verzeichnis und Links', () => {
  const { data, added } = mergeFound({ ...DATA, init: '2012' }, { init: 20200101, workshops: ['3d'], weekly: { weekday: 2, time: 930 }, events: '', spaceapi: 'https://x.example/api' });
  assert.deepEqual(added, ['Werkstätten', 'Treffen', 'SpaceAPI']);
  assert.deepEqual([data.init, data.weekday, data.time, data.found], ['2012', '2', '09:30', added]);
  assert.deepEqual(cleanSpaceData(parseNewSpaceIssue(issue(1, data)).data).workshops, ['3d']);
  const entries = [{ endpoint: 'https://a', data: { space: 'A', url: 'https://www.test.example/' } }, { endpoint: 'https://b', data: { space: 'B', url: 'https://b.example', location: { lat: 1, lon: 1 } } }];
  assert.equal(matchDirectory(DATA, entries).endpoint, 'https://a');
  assert.equal(matchDirectory({ ...DATA, website: 'https://andere.example' }, entries), null);
  const next = [{ endpoint: 'https://n', data: { space: 'Bitlair', location: { lat: DATA.lat, lon: DATA.long } } }];
  assert.equal(matchDirectory({ ...DATA, name: 'DJO', website: 'https://djo.example' }, next), null, 'Nachbar im selben Haus');
  assert.equal(matchDirectory({ ...DATA, name: 'Bitlair Hackerspace', website: 'https://b.example' }, next).endpoint, 'https://n');
  const links = findLinks('<a href="/termine/">T</a> <a href="/spaceapi.json">API</a> <a href="https://calendar.google.com/calendar/embed?src=x">K</a>', 'https://test.example/');
  assert.deepEqual(links, { events: 'https://calendar.google.com/calendar/embed?src=x', spaceapi: 'https://test.example/spaceapi.json' });
  assert.equal(findLinks('<a href="https://test.example/public.ics">ICS</a>', 'https://test.example/').events, '');
});
