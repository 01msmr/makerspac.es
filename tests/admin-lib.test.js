// tests/admin-lib.test.js — pure Logik der Admin-Review-Seite
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSpaceapiIssue, replaceEndpoint, buildComparison, distanceMeters } from '../admin/admin-lib.js';
import { spaceapiProposal as applyParse } from '../tools/apply-spaceapi-issues.js';

const body = ep => `**ID:** 37\n\n\`\`\`json\n{"spaceapi":{"endpoint":"${ep}"}}\n\`\`\`\n`;
const issue = (ep, labels = []) => ({ number: 478, title: 'SpaceAPI: Hackspace', body: body(ep), labels: labels.map(name => ({ name })) });

test('parseSpaceapiIssue: wie Apply-Skript, plus ok-Flag', () => {
  const p = parseSpaceapiIssue(issue('https://a.de/', ['data-update', 'ok']));
  assert.equal(p.spaceId, 37); assert.equal(p.endpoint, 'https://a.de/'); assert.equal(p.ok, true);
  assert.equal(applyParse(issue('https://a.de/')).endpoint, p.endpoint);
});

test('parseSpaceapiIssue: fremde Titel, PRs, kaputter Body → null', () => {
  assert.equal(parseSpaceapiIssue({ ...issue('https://a.de'), title: 'Kalenderlink: x' }), null);
  assert.equal(parseSpaceapiIssue({ ...issue('https://a.de'), pull_request: {} }), null);
  assert.equal(parseSpaceapiIssue({ ...issue('https://a.de'), body: 'nix' }), null);
});

test('replaceEndpoint: Roundtrip bleibt für parseSpaceapiIssue lesbar', () => {
  const nb = replaceEndpoint(body('https://alt.de'), 'https://neu.de/status');
  assert.equal(parseSpaceapiIssue({ ...issue('x'), body: nb }).endpoint, 'https://neu.de/status');
  assert.equal(applyParse({ ...issue('x'), body: nb }).endpoint, 'https://neu.de/status');
  assert.match(nb, /\*\*ID:\*\* 37/);
});

test('replaceEndpoint: ungültige URL / kein Block → null', () => {
  assert.equal(replaceEndpoint(body('https://a.de'), 'javascript:alert(1)'), null);
  assert.equal(replaceEndpoint('kein block', 'https://a.de'), null);
});

test('buildComparison markiert Abweichungen', () => {
  const loc = { name: 'Hackspace', link: { url: 'https://hack-hro.de' }, loc: { lat: 54.0, long: 12.0, city: 'Rostock' } };
  const data = { space: 'Hackspace', url: 'https://www.hack-hro.de/', location: { lat: 54.0, lon: 12.0 }, state: { lastchange: 0 } };
  const rows = Object.fromEntries(buildComparison(loc, undefined, data, 'https://e.de').map(r => [r.label, r]));
  assert.equal(rows.Name.differs, false);
  assert.equal(rows.Website.differs, false);
  assert.equal(rows.Koordinaten.differs, false);
  assert.equal(rows.Endpoint.differs, true);
  const far = buildComparison(loc, undefined, { ...data, location: { lat: 55, lon: 12 } }, 'x').find(r => r.label === 'Koordinaten');
  assert.equal(far.differs, true);
});

test('buildComparison ohne Live-Daten wirft nicht', () => {
  assert.equal(buildComparison(undefined, undefined, null, 'https://e.de').length, 7);
});

test('distanceMeters ~111 km pro Breitengrad', () => {
  assert.ok(Math.abs(distanceMeters(0, 0, 1, 0) - 111195) < 200);
});

import { autoApplyDelay, AUTO_APPLY_COUNT, AUTO_APPLY_IDLE_MS, AUTO_APPLY_RETRY_MS } from '../admin/admin-lib.js';

test('autoApplyDelay: nach einem Start frühestens nach der Sperrzeit wieder (fehlgeschlagener Lauf → keine Schleife)', () => {
  const now = 10 * AUTO_APPLY_IDLE_MS;
  assert.equal(autoApplyDelay(AUTO_APPLY_COUNT, now, now, now), AUTO_APPLY_RETRY_MS);
  assert.equal(autoApplyDelay(AUTO_APPLY_COUNT, now, now, now - AUTO_APPLY_RETRY_MS), 0);
  assert.equal(autoApplyDelay(1, now, now, now), AUTO_APPLY_IDLE_MS, 'die längere Wartezeit gilt');
});

test('autoApplyDelay: nichts zu tun → null', () => {
  assert.equal(autoApplyDelay(0, 0, 1000), null);
});

test('autoApplyDelay: ab 10 ok-Vorschlägen sofort', () => {
  assert.equal(autoApplyDelay(AUTO_APPLY_COUNT, 5000, 5000), 0);
  assert.equal(autoApplyDelay(AUTO_APPLY_COUNT + 3, 5000, 5000), 0);
});

test('autoApplyDelay: sonst 1 h nach dem letzten ok-Vorschlag', () => {
  assert.equal(autoApplyDelay(3, 1000, 1000), AUTO_APPLY_IDLE_MS);
  assert.equal(autoApplyDelay(3, 1000, 1000 + 600000), AUTO_APPLY_IDLE_MS - 600000);
  assert.equal(autoApplyDelay(3, 1000, 1000 + AUTO_APPLY_IDLE_MS + 5), 0);
});

import { parseWorkshopIssue, parseWorkshopList, replaceWorkshops } from '../admin/admin-lib.js';
import { workshopProposal as parseWorkshopForApply } from '../tools/apply-workshop-issues.js';
import { isApproved } from '../js/shared/issue-patterns.js';

const WBODY = (ws, checked = ' ') => `## Workshop-Daten für: X\n\n**ID:** 122\n**Website:** https://x.de\n\n### Gefundene Workshop-Typen\n\n| Typ | Keywords | Confidence | Quelle(n) |\n|-----|----------|------------|----------|\n| \`3d\` | 3d-druck | **high** | homepage |\n\n### Evidenz\n\n**3d:** "…Drucker…"\n\n### Vorgeschlagene Änderung in locations.json\n\n\`\`\`json\n"workshops": ${JSON.stringify(ws)}\n\`\`\`\n\n- [${checked}] Freigegeben zur Integration\n`;
const wissue = (ws, labels = [], checked) => ({ number: 380, title: '[Workshop-Daten] X (#122)', body: WBODY(ws, checked), labels: labels.map(name => ({ name })) });

test('parseWorkshopIssue: ID, Typen, Website, Tabelle, Evidenz', () => {
  const p = parseWorkshopIssue(wissue(['3d', 'laser']));
  assert.equal(p.spaceId, 122); assert.deepEqual(p.workshops, ['3d', 'laser']);
  assert.equal(p.website, 'https://x.de'); assert.equal(p.ok, false);
  assert.deepEqual(p.rows[0], { type: '3d', keywords: '3d-druck', confidence: 'high', sources: 'homepage' });
  assert.match(p.evidence, /Drucker/);
});

test('parseWorkshopIssue: ok per Label oder Checkbox; fremde Titel/leer → null', () => {
  assert.equal(parseWorkshopIssue(wissue(['3d'], ['ok'])).ok, true);
  assert.equal(parseWorkshopIssue(wissue(['3d'], [], 'x')).ok, true);
  assert.equal(parseWorkshopIssue({ ...wissue(['3d']), title: 'SpaceAPI: x' }), null);
  assert.equal(parseWorkshopIssue(wissue([])), null);
});

test('parseWorkshopList: gültige Typen, Duplikate raus, Unbekannte gemeldet', () => {
  assert.deepEqual(parseWorkshopList('3D, laser;wood  3d'), { list: ['3d', 'laser', 'wood'], invalid: [] });
  assert.deepEqual(parseWorkshopList('3d, foo').invalid, ['foo']);
});

test('replaceWorkshops: Roundtrip lesbar für Admin- und Apply-Parser', () => {
  const nb = replaceWorkshops(WBODY(['3d']), ['wood', 'metal']);
  assert.deepEqual(parseWorkshopIssue({ ...wissue(['3d']), body: nb }).workshops, ['wood', 'metal']);
  assert.deepEqual(parseWorkshopForApply({ ...wissue(['3d'], ['ok']), body: nb }).workshops, ['wood', 'metal']);
  assert.equal(replaceWorkshops(WBODY(['3d']), []), null);
  assert.equal(replaceWorkshops(WBODY(['3d']), ['quatsch']), null);
});

test('Apply-Skript: Label ok gilt als freigegeben, sonst nur Checkbox', () => {
  assert.equal(isApproved(wissue(['3d'], ['ok'])), true);
  assert.equal(isApproved(wissue(['3d'], [], 'x')), true);
  assert.equal(isApproved(wissue(['3d'])), false);
  assert.equal(parseWorkshopForApply(wissue(['3d'])), null);
});

import { detectFromText } from '../admin/admin-lib.js';
import { detectTypes, WORKSHOP_KEYWORDS } from '../js/data/workshop-keywords.js';
import { WORKSHOP_TYPES } from '../js/data/workshop-types.js';

test('detectFromText: Kürzel und Stichwörter, Reihenfolge wie WORKSHOP_TYPES', () => {
  assert.deepEqual(detectFromText('Wir haben einen Lasercutter und eine Nähmaschine'), ['laser', 'textile']);
  assert.deepEqual(detectFromText('wood, 3d'), ['3d', 'wood']);
  assert.deepEqual(detectFromText('Lötstation + Tonstudio, cnc'), ['cnc', 'electronics', 'music']);
  assert.deepEqual(detectFromText('nichts Passendes hier'), []);
});

test('workshop-keywords: jeder Typ aus workshop-types.js hat Stichwörter', () => {
  for (const t of Object.keys(WORKSHOP_TYPES)) assert.ok(WORKSHOP_KEYWORDS[t]?.length, `Stichwörter für ${t}`);
  assert.deepEqual(detectTypes('SIEBDRUCK'), ['screenprint']);
});

test('repair: Repair-Café/Reparatur-Treff erkannt, bloße Fahrrad-Reparatur bleibt bike', () => {
  assert.deepEqual(detectTypes('Jeden 1. Samstag Repair Café'), ['repair']);
  assert.deepEqual(detectTypes('Reparaturcafé und Reparatur-Treff'), ['repair']);
  assert.deepEqual(detectTypes('Fahrrad Reparatur'), ['bike']);
  assert.deepEqual(detectTypes('Lasercutter und Reparaturwerkstatt'), ['laser', 'repair']);
});

import { looksLikeUrl, buildScanComment, parseScanComment } from '../admin/admin-lib.js';
import { summarize } from '../tools/scan-workshop-url.js';

test('looksLikeUrl: nur einzelne http(s)-URL', () => {
  assert.equal(looksLikeUrl(' https://a.de/x '), true);
  assert.equal(looksLikeUrl('http://a.de'), true);
  assert.equal(looksLikeUrl('Lasercutter bei https://a.de'), false);
  assert.equal(looksLikeUrl('javascript:alert(1)'), false);
});

test('Scan-Kommentar: Roundtrip, fremde scanId → null, unbekannte Typen gefiltert', () => {
  const body = buildScanComment('ab12cd34', 'https://a.de', { types: ['laser', 'quatsch', 'wood'], evidence: { laser: { matches: ['lasercutter'], sources: ['homepage'] } }, pages: 3 });
  assert.deepEqual(parseScanComment(body, 'ab12cd34'), { types: ['laser', 'wood'], evidence: { laser: { matches: ['lasercutter'], sources: ['homepage'] } }, pages: 3 });
  assert.equal(parseScanComment(body, 'ffff0000'), null);
  assert.deepEqual(parseScanComment(buildScanComment('ab12cd34', 'https://a.de', { error: 'HTTP 404' }), 'ab12cd34'), { error: 'HTTP 404' });
});

test('summarize: Reihenfolge wie WORKSHOP_TYPES, Fehler durchgereicht', () => {
  const det = { wood: { matches: ['holzwerkstatt'], sources: ['homepage'] }, '3d': { matches: ['3d-druck'], sources: ['/raum'] } };
  assert.deepEqual(summarize({ detections: det, pagesChecked: 2 }).types, ['3d', 'wood']);
  assert.deepEqual(summarize({ error: 'HTTP 500' }), { error: 'HTTP 500' });
});

import { parseCalendarIssue, replaceEvents, classifyItem, groupInbox } from '../admin/admin-lib.js';

const CBODY = (url, conf = 'high') => `## Kalenderlink-Vorschlag: X\n\n**ID:** 235\n**Website:** https://x.de\n\n| URL | Confidence | Grund |\n|-----|------------|-------|\n| ${url} | ${conf} | Allgemeine Seite |\n\n### Vorgeschlagener Wert\n\`\`\`json\n{\n  "events": "${url}"\n}\n\`\`\`\n`;
const cissue = (url, labels = []) => ({ number: 235, title: 'Kalenderlink: X', body: CBODY(url), labels: labels.map(name => ({ name })), html_url: 'https://github.com/o/r/issues/235' });

test('parseCalendarIssue: ID, events-URL, Confidence, ok-Label', () => {
  const p = parseCalendarIssue(cissue('https://x.de/events/', ['data-update', 'ok']));
  assert.equal(p.spaceId, 235); assert.equal(p.events, 'https://x.de/events/'); assert.equal(p.confidence, 'high'); assert.equal(p.ok, true);
  assert.equal(parseCalendarIssue({ ...cissue('https://x.de'), body: '**ID:** 1\nkein Block' }), null);
  assert.equal(parseCalendarIssue({ ...cissue('https://x.de'), title: 'SpaceAPI: x' }), null);
});

test('replaceEvents: Roundtrip, ungültige URL → null', () => {
  const nb = replaceEvents(CBODY('https://alt.de'), 'https://neu.de/kalender');
  assert.equal(parseCalendarIssue({ ...cissue('x'), body: nb }).events, 'https://neu.de/kalender');
  assert.equal(replaceEvents(CBODY('https://alt.de'), 'javascript:alert(1)'), null);
  assert.equal(replaceEvents(CBODY('https://alt.de'), 'https://a.de/"x'), null);
});

test('classifyItem/groupInbox: eigene Reiter ausgenommen, Rest nach Art', () => {
  const gh = (o) => ({ number: 1, html_url: 'https://github.com/o/r/issues/1', labels: [], ...o });
  assert.equal(classifyItem(gh({ title: 'SpaceAPI: X' })), null);
  assert.equal(classifyItem(gh({ title: '[Workshop-Daten] X' })), null);
  assert.equal(classifyItem(cissue('https://x.de')), null);
  assert.equal(classifyItem(gh({ title: 'Kalenderlink: X', body: '**ID:** 1\nkein Fund' })), 'calendar0');
  assert.equal(classifyItem(gh({ title: 'Datenvorschlag: X' })), 'data');
  assert.equal(classifyItem(gh({ title: 'Neuer Space', labels: [{ name: 'add-space' }] })), 'add');
  assert.equal(classifyItem(gh({ title: 'Änderung', labels: [{ name: 'update-space' }] })), 'update');
  assert.equal(classifyItem(gh({ title: 'PR', pull_request: {} })), 'pr');
  assert.equal(classifyItem(gh({ title: 'Irgendwas' })), 'other');
  const g = groupInbox([gh({ title: 'PR', pull_request: {} }), gh({ title: 'x', html_url: 'https://evil.example/x' }), gh({ title: 'SpaceAPI: y' })]);
  assert.deepEqual(Object.keys(g), ['pr']); // fremde Links und eigene Reiter fallen raus
});

import { detectTypesLoose } from '../js/data/workshop-keywords.js';
import { readFileSync } from 'node:fs';

test('detectFromText: Überschriften-Text (Hobbyhimmel-Stil) wird erkannt', () => {
  const text = 'Werkbereichen: [HOLZ](https://x.de/holz) • [METALL](https://x.de/metall) • ELEKTRONIK• [FABLAB](https://x.de/fablab) • [KREATIV](https://x.de/kreativ) • FAHRRAD';
  assert.deepEqual(detectFromText(text), ['electronics', 'wood', 'metal', 'bike']); // FABLAB allein leitet nichts ab
  assert.deepEqual(detectFromText('FABLAB'), []);
});

test('lockere Stichwörter gelten nicht für den Crawler (detectTypes bleibt streng)', () => {
  assert.deepEqual(detectTypes('HOLZ • METALL'), []);
  assert.deepEqual(detectTypesLoose('HOLZ • METALL'), ['wood', 'metal']);
  assert.deepEqual(detectTypesLoose('nichts Passendes'), []);
});

test('detectFromText: CCC-Mannheim-Liste (RepRap, Carvera, ESP8266, WS2812 …)', () => {
  const text = '* [CNC-Fräse](https://x.de/CNC-Fr%C3%A4se)\n* [RepRap](https://x.de/RepRap)\n* [Fräse - Carvera Air (Makera)](https://x.de/Carvera)\n* [Raumuhr basierend auf ESP8266 und WS2812](https://x.de/ws2812-clock)\n* [LED-Strip](https://x.de/LED-Strip)\n* [Platinenfräse](https://x.de/Platinenfr%C3%A4se)';
  assert.deepEqual(detectFromText(text), ['3d', 'cnc', 'electronics', 'metal']);
});

test('RepRap ist streng erkannt (auch für den Crawler), Carvera/ESP8266 nur locker', () => {
  assert.deepEqual(detectTypes('RepRap'), ['3d']);
  assert.deepEqual(detectTypes('Carvera ESP8266'), []);
  assert.deepEqual(detectTypesLoose('Carvera ESP8266'), ['electronics', 'metal', 'cnc']);
});

test('detectFromText: "Code"-Liste (Jabberoid, Time Machine for Android …) → coding; ganzes Wort, kein Teilstring', () => {
  const text = '"Code"\n\n* [Jabberoid](https://x.de/wiki/Jabberoid)\n* [Time_Machine_for_Android](https://x.de/wiki/Time_Machine_for_Android)\n* [Facepalm](https://x.de/wiki/Facepalm)';
  assert.deepEqual(detectFromText(text), ['coding']);
  assert.deepEqual(detectFromText('Unicode und Barcode-Leser'), []); // Teilstring ≠ Wort
  assert.deepEqual(detectFromText('QR-Code lesen'), ['coding']);       // Wort mit Bindestrich zählt (locker, bitte prüfen)
});

import { failedRuns, stuckOk, problemReason, PROBLEM_LABEL } from '../admin/admin-lib.js';

const NOW = Date.parse('2026-11-22T14:00:00Z');
const run = (o) => ({ status: 'completed', event: 'workflow_dispatch', head_branch: 'main', display_title: 't', html_url: 'https://github.com/o/r/actions/runs/1', created_at: '2026-11-22T12:00:00Z', path: '.github/workflows/a.yml', name: 'A', conclusion: 'success', ...o });

test('failedRuns: nur der neueste Lauf je Workflow zählt, späterer grüner Lauf löst auf', () => {
  const runs = [
    run({ name: 'Apply', path: 'apply.yml', conclusion: 'failure', created_at: '2026-11-22T10:00:00Z' }),
    run({ name: 'Apply', path: 'apply.yml', conclusion: 'success', created_at: '2026-11-22T11:00:00Z' }),   // gelöst
    run({ name: 'Deploy', path: 'deploy.yml', conclusion: 'failure', created_at: '2026-11-22T12:00:00Z' }), // offen
    run({ name: 'Scan', path: 'scan.yml', conclusion: 'failure', created_at: '2026-11-20T12:00:00Z' }),     // zu alt
    run({ name: 'Run', path: 'run.yml', status: 'in_progress', conclusion: null }),                          // läuft noch
  ];
  assert.deepEqual(failedRuns(runs, NOW).map(r => r.name), ['Deploy']);
});

test('failedRuns: Bot-PR-Check (bekanntes Rauschen) wird ausgeblendet, normale PR-Checks nicht', () => {
  const runs = [
    run({ name: 'Validate', path: 'v.yml', event: 'pull_request', head_branch: 'update-space-id-133', conclusion: 'failure' }),
    run({ name: 'Validate2', path: 'v2.yml', event: 'pull_request', head_branch: 'feat/x', conclusion: 'failure' }),
  ];
  assert.deepEqual(failedRuns(runs, NOW).map(r => r.name), ['Validate2']);
});

test('stuckOk: ok-Label, offen, älter als 2 h; keine PRs, keine frischen', () => {
  const issue = (n, labels, updated, extra = {}) => ({ number: n, title: 'T' + n, html_url: 'https://github.com/o/r/issues/' + n, labels: labels.map(name => ({ name })), updated_at: updated, ...extra });
  const items = [
    issue(1, ['ok'], '2026-11-22T10:00:00Z'),            // 4 h → hängt
    issue(2, ['ok'], '2026-11-22T13:30:00Z'),            // frisch
    issue(3, ['data-update'], '2026-11-22T09:00:00Z'),   // kein ok
    issue(4, ['ok'], '2026-11-22T09:00:00Z', { pull_request: {} }),
  ];
  assert.deepEqual(stuckOk(items, NOW).map(s => [s.number, s.hours]), [[1, 4]]);
});

test('problemReason: letzter Bot-Kommentar mit bekanntem Anfang; Menschen-Kommentare zählen nicht', () => {
  const c = (body, login, type = 'User') => ({ body, user: { login, type } });
  const comments = [
    c('Endpoint nicht erreichbar / kein gueltiges SpaceAPI-JSON (HTTP 404).', 'github-actions[bot]', 'Bot'),
    c('Nicht übernommen — die Daten wären ungültig:\n\n- ID 5: "events" ist keine gültige http(s)-URL', 'github-actions[bot]', 'Bot'),
    c('Nicht übernommen — ich bin ein Mensch', '01msmr'),
  ];
  assert.match(problemReason(comments), /ID 5/);
  assert.equal(problemReason([c('hallo', 'github-actions[bot]', 'Bot')]), '');
  assert.equal(problemReason(undefined), '');
});

test('Parser setzen das problem-Flag aus dem Label', () => {
  const body = '**ID:** 7\n\n```json\n{"spaceapi":{"endpoint":"https://x.de/s"}}\n```';
  const base = { number: 1, title: 'SpaceAPI: X', body };
  assert.equal(parseSpaceapiIssue({ ...base, labels: [{ name: PROBLEM_LABEL }] }).problem, true);
  assert.equal(parseSpaceapiIssue({ ...base, labels: [] }).problem, false);
});

test('replaceWorkshops: Modus „ersetzen“ — leere Liste (entfernen) nur mit Modus, Marker idempotent und rücknehmbar', () => {
  const body = WBODY(['3d']);
  assert.equal(replaceWorkshops(body, []), null);                      // leer ohne Modus: ungültig
  const rm = replaceWorkshops(body, [], true);
  assert.match(rm, /\*\*ID:\*\* 122\n\*\*Modus:\*\* ersetzen/);
  assert.match(rm, /"workshops": \[\]/);
  const p = parseWorkshopIssue({ ...wissue(['3d']), body: rm });
  assert.deepEqual(p.workshops, []); assert.equal(p.replace, true);   // Admin liest „entfernen“ wieder ein
  assert.equal(replaceWorkshops(rm, ['wood'], true).match(/Modus/g).length, 1);          // kein Doppel-Marker
  assert.doesNotMatch(replaceWorkshops(rm, ['wood'], false), /Modus/);                   // zurück auf „nur Lücken füllen“
  assert.equal(parseWorkshopIssue({ ...wissue(['3d']), body: WBODY([]) }), null);        // leer ohne Modus bleibt ungültig
});

test('Apply-Skript: Modus „ersetzen“ erlaubt leere Liste (entfernen), sonst nicht', () => {
  const body = WBODY([]);
  assert.equal(parseWorkshopForApply({ ...wissue([], ['ok']), body }), null);
  const rm = parseWorkshopForApply({ ...wissue([], ['ok']), body: replaceWorkshops(WBODY(['3d']), [], true) });
  assert.deepEqual([rm.workshops, rm.replace, rm.spaceId], [[], true, 122]);
  const rep = parseWorkshopForApply({ ...wissue(['3d'], ['ok']), body: replaceWorkshops(WBODY(['3d']), ['wood', 'metal'], true) });
  assert.deepEqual([rep.workshops, rep.replace], [['wood', 'metal'], true]);
  assert.equal(parseWorkshopForApply({ ...wissue(['3d'], ['ok']) }).replace, false); // normaler Vorschlag: Lücken füllen
});

import { calendarProposal as parseCalendarForApply } from '../tools/apply-calendar-issues.js';
import { setModeMarker } from '../admin/admin-lib.js';

test('Kalender: Modus „ersetzen“ — gleiche Marker-Logik wie bei Workshops, leere URL = entfernen nur mit Modus', () => {
  const body = CBODY('https://alt.de/e');
  assert.equal(replaceEvents(body, ''), null);                                   // leer ohne Modus: ungültig
  const rep = replaceEvents(body, 'https://neu.de/k', true);
  assert.match(rep, /\*\*ID:\*\* 235\n\*\*Modus:\*\* ersetzen/);
  assert.deepEqual([parseCalendarIssue({ ...cissue('x'), body: rep }).events, parseCalendarIssue({ ...cissue('x'), body: rep }).replace], ['https://neu.de/k', true]);
  const rm = replaceEvents(body, '', true);
  assert.match(rm, /"events": ""/);
  const p = parseCalendarIssue({ ...cissue('x'), body: rm });
  assert.deepEqual([p.events, p.replace], ['', true]);                           // Admin liest „entfernen“ wieder ein
  assert.equal(rm.match(/Modus/g).length, 1);
  assert.equal(replaceEvents(rm, 'https://neu.de/k', true).match(/Modus/g).length, 1);   // kein Doppel-Marker
  assert.doesNotMatch(replaceEvents(rm, 'https://neu.de/k', false), /Modus/);            // zurück auf „nur Lücken füllen“
  assert.equal(parseCalendarIssue({ ...cissue('x'), body: CBODY('') }), null);            // leer ohne Modus bleibt ungültig
  assert.equal(setModeMarker(setModeMarker(body, true), true).match(/Modus/g).length, 1); // idempotent
});

test('Apply-Skript Kalender: Modus „ersetzen“ erlaubt leere URL (entfernen), sonst nicht', () => {
  assert.equal(parseCalendarForApply({ ...cissue('x'), body: CBODY('') }), null);
  const rm = parseCalendarForApply({ ...cissue('x'), body: replaceEvents(CBODY('https://alt.de'), '', true) });
  assert.deepEqual([rm.eventsUrl, rm.replace, rm.spaceId], ['', true, 235]);
  const rep = parseCalendarForApply({ ...cissue('x'), body: replaceEvents(CBODY('https://alt.de'), 'https://neu.de/k', true) });
  assert.deepEqual([rep.eventsUrl, rep.replace], ['https://neu.de/k', true]);
  assert.equal(parseCalendarForApply(cissue('https://x.de/e')).replace, false);            // normaler Vorschlag: Lücken füllen
});

import { formatEditDate } from '../admin/admin-lib.js';

test('formatEditDate: YYYYMMDD → YYYY-MM-DD, sonst „–“', () => {
  assert.equal(formatEditDate(20251115), '2025-11-15');
  assert.equal(formatEditDate('20260320'), '2026-03-20');
  assert.equal(formatEditDate(undefined), '–');
  assert.equal(formatEditDate(2025111), '–');
});

test('Vergleich zeigt „Zuletzt bearbeitet“ aus dates.space.edited.latest (bei uns)', () => {
  const loc = { name: 'X', link: { url: 'https://x.de' }, loc: { lat: 1, long: 1, city: 'Z' }, dates: { 'space.edited.latest': 20251115 } };
  const find = rows => rows.find(r => r.label === 'Zuletzt bearbeitet');
  const rows = buildComparison(loc, undefined, null, 'https://e.de');
  assert.deepEqual([find(rows).ours, find(rows).differs], ['2025-11-15', false]);
  assert.equal(find(buildComparison(undefined, undefined, null, 'https://e.de')).ours, '–');   // Space unbekannt
});

import { parseWeeklyIssue, parseWeeklyInput, weeklyEvidence, replaceWeekly, formatWeekly } from '../admin/admin-lib.js';

const WKBODY = d => `## Treffen-Vorschlag: X\n\n**ID:** 7\n**Website:** https://x.de\n\n\`\`\`json\n${JSON.stringify(d, null, 2)}\n\`\`\``;
const wkissue = (d, labels = []) => ({ number: 4, title: 'Treffen-Daten: X', body: WKBODY(d), labels: labels.map(name => ({ name })), html_url: 'u', updated_at: '2026-01-01T00:00:00Z' });

test('Treffen: parseWeeklyIssue liest weekly + space.init, ok-Label, Website', () => {
  const p = parseWeeklyIssue(wkissue({ weekly: { weekday: 2, time: 1900 }, 'space.init': 20150501 }, ['ok']));
  assert.deepEqual([p.spaceId, p.weekly, p.init, p.ok, p.website], [7, { weekday: 2, time: 1900 }, 20150501, true, 'https://x.de']);
  assert.equal(formatWeekly(p.weekly), 'Di 19:00');
  assert.equal(formatWeekly({ weekday: 9, time: 0 }), '–');
  assert.equal(parseWeeklyIssue(wkissue({})), null);
  assert.equal(parseWeeklyIssue({ ...wkissue({ weekly: { weekday: 2, time: 1900 } }), title: 'Andere' }), null);
});

test('Treffen: parseWeeklyInput — Kurz-/Langform, Sonntag=0, Jahr/Monat/Datum, Ungültiges → null', () => {
  assert.deepEqual(parseWeeklyInput('Di 19:00, 2015'), { weekly: { weekday: 2, time: 1900 }, init: 20150101 });
  assert.deepEqual(parseWeeklyInput('Sonntag 11.30'), { weekly: { weekday: 0, time: 1130 } });
  assert.deepEqual(parseWeeklyInput('2015-05'), { init: 20150501 });
  assert.deepEqual(parseWeeklyInput('20150625'), { init: 20150625 });
  for (const bad of ['', 'Xx 19:00', 'Di 25:00', '2015-13', 'irgendwas']) assert.equal(parseWeeklyInput(bad), null, bad);
});

test('Treffen: replaceWeekly schreibt den JSON-Block neu (Apply liest ihn wieder); ungültig → null', () => {
  const nb = replaceWeekly(WKBODY({ weekly: { weekday: 2, time: 1900 } }), 'Mi 18:30, 2016-06-25');
  const p = parseWeeklyIssue({ ...wkissue({}), body: nb });
  assert.deepEqual([p.weekly, p.init], [{ weekday: 3, time: 1830 }, 20160625]);
  assert.equal(replaceWeekly(WKBODY({ weekly: { weekday: 2, time: 1900 } }), 'kaputt'), null);
});

test('classifyItem: Treffen-Daten hat eigenen Reiter (parsebar), sonst Liste „data“', () => {
  assert.equal(classifyItem(wkissue({ weekly: { weekday: 2, time: 1900 } })), null);
  assert.equal(classifyItem(wkissue({})), 'data');
});

test('Treffen: Evidenz (Textstelle der Website) wird aus der Gefunden-Tabelle gelesen', () => {
  const body = '**ID:** 7\n\n### Gefunden\n| Was | Wert | Confidence | Quelle |\n|-----|------|------------|--------|\n| Weekly | Dienstag 19:00 | high | Offener Abend: jeden Dienstag ab 19 Uhr. |\n| Gründung | 20150501 | high | Gegründet: Mai 2015 |\n\n```json\n{"weekly":{"weekday":2,"time":1900}}\n```';
  assert.deepEqual(weeklyEvidence(body).map(e => [e.what, e.source]), [['Weekly', 'Offener Abend: jeden Dienstag ab 19 Uhr.'], ['Gründung', 'Gegründet: Mai 2015']]);
  assert.equal(parseWeeklyIssue({ number: 1, title: 'Treffen-Daten: X', body }).evidence.length, 2);
});

test('liveCompareRows: nur gemeldete Werte, ohne die Adresse selbst (ein „–“ sah aus wie „wird gelöscht“)', async () => {
  const { liveCompareRows } = await import('../admin/admin-lib.js');
  const loc = { name: 'A', link: { url: 'https://a.de' }, loc: { lat: 54, long: 12, city: 'Rostock' } };
  assert.deepEqual(liveCompareRows(loc, undefined, null, 'https://neu.de'), []);
  assert.deepEqual(liveCompareRows(loc, undefined, { space: 'A', url: 'https://a.de' }, 'https://neu.de').map(r => r.label), ['Name', 'Website']);
});

test('weakEvidence: Vortragsliste oder alter Einzeltermin ist kein Werkstatt-Beleg; Ausstattungsseiten und Kurse schon', async () => {
  const { weakEvidence: w, sourceLinks } = await import('../admin/admin-lib.js');
  const now = Date.UTC(2026, 11, 23);
  assert.match(w({ sources: '/doku.php?id=vortraege' }, '…Virtual Reality…', now), /Vortrags/);
  assert.match(w({ sources: 'homepage' }, '…2023-03-09 Do 1830 - repair cafe 2022-03-26…', now), /2023/);
  assert.match(w({ sources: '/x' }, '…14.05.13 Virtual Reality…', now), /2013/);
  assert.equal(w({ sources: '/doku.php?id=vortraege, /doku.php?id=infrastruktur:start' }, '…09.01.18 Löten…', now), '');
  assert.equal(w({ sources: 'homepage' }, '…2026-02-14 Löten…', now), '');
  assert.equal(w({ sources: '/kurse-veranstaltungen/' }, '…Töpfern…', now), '');
  assert.equal(w({}, '', now), '');
  assert.deepEqual(sourceLinks('homepage, /a?id=b:c, wiki.x.de/y', 'https://x.de/z').map(l => l.url), ['https://x.de/z', 'https://x.de/a?id=b:c', 'https://wiki.x.de/y']);
  assert.deepEqual(sourceLinks('/a', ''), []);
});

import { senderOf, formEdits, externalUpdate, rewriteFormBody } from '../admin/admin-lib.js';
import { buildQueue } from '../admin/spaces-lib.js';
import { buildIssueBody } from '../js/overlay/space-submit.js';

test('Von außen: Änderungen stehen beim Space, neue Spaces im Formular-Reiter, nie unter den eigenen Vorschlägen', () => {
  const gh = o => ({ number: 1, html_url: 'https://github.com/o/r/issues/1', labels: [], ...o });
  const anon = gh({ title: 'SpaceAPI: getarnt', labels: [{ name: 'anonym' }], author_association: 'OWNER' });
  const stranger = gh({ title: 'update makerspace: X (ID 7)', author_association: 'NONE', user: { login: 'jemand' } });
  assert.equal(classifyItem(anon), 'add');
  assert.equal(classifyItem(stranger), null);
  assert.equal(externalUpdate(stranger), 7);
  assert.equal(externalUpdate({ ...stranger, labels: [{ name: 'update-space' }] }), null);
  assert.equal(senderOf(anon), 'Fremd: ohne Konto');
  assert.equal(senderOf(stranger), 'Fremd: jemand');
  assert.equal(senderOf(gh({ title: 'x', author_association: 'OWNER' })), null);
  assert.equal(senderOf(gh({ title: 'x', author_association: 'NONE', user: { type: 'Bot' } })), null);
  assert.deepEqual(buildQueue(new Map([[2, { spaceId: 2, proposals: { calendar: {} } }], [7, { spaceId: 7, proposals: {}, extern: [stranger] }]])), [7, 2]);
});

test('rewriteFormBody: korrigierte Werte landen im Issue, abgewählte verschwinden', () => {
  const body = buildIssueBody({ id: 7, workshopsSubmitted: true, workshops: [{ name: 'Laser', checked: true }, { name: 'Wood', checked: false }],
    fields: [{ label: 'Name', value: 'Neu', old: 'Alt' }, { label: 'City', value: 'Wien', old: 'Graz' }] });
  const out = rewriteFormBody(body, new Map([['Name', 'Besser **x**'], ['City', null], ['Workshops', new Set(['Wood'])]]));
  assert.deepEqual(formEdits(out), [{ label: 'Name', old: 'Alt', value: 'Besser x' }, { label: 'Workshops', old: null, value: 'Wood' }]);
  assert.match(out, /^### Existing ID\n\n7/);
});

test('formEdits liest, was das Formular schreibt: alt → neu, neue Angaben, angehakte Werkstätten', () => {
  const body = buildIssueBody({ id: 7, workshopsSubmitted: true, workshops: [{ name: 'Laser', checked: true }, { name: 'Wood', checked: false }],
    fields: [{ label: 'Name', value: 'Neu', old: 'Alt' }, { label: 'City', value: 'Wien', old: 'Wien' }, { label: 'SpaceAPI Endpoint (optional)', value: '', old: 'https://a.de' }] });
  assert.deepEqual(formEdits(body), [
    { label: 'Name', old: 'Alt', value: 'Neu' },
    { label: 'SpaceAPI Endpoint', old: 'https://a.de', value: '(leer)' },
    { label: 'Workshops', old: null, value: 'Laser' },
  ]);
  assert.deepEqual(formEdits(buildIssueBody({ id: null, workshops: null, workshopsSubmitted: false, fields: [{ label: 'Name', value: 'A' }, { label: 'City', value: '' }] })),
    [{ label: 'Name', old: null, value: 'A' }]);
});
