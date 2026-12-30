import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rewriteFormBody } from '../admin/admin-lib.js';
import { pairIncomplete, submissionProblems, withScheme, isoDate } from '../js/shared/submission-check.js';

test('Vorprüfung: gültige Angaben gehen durch, leere werden nicht geprüft', () => {
  assert.deepEqual(submissionProblems({ country: 'Netherlands', plz: '2312pg', number: '13', lat: '52,1', long: '4.5', url: 'https://a.de', time: '19:00', founded: '2015-03-01' }), []);
  assert.deepEqual(submissionProblems({}), []);
});

test('Vorprüfung: was der Ablauf abweisen oder verfälschen würde', () => {
  const bad = submissionProblems({ country: 'Germany', plz: '123', number: '13a', lat: '5', long: '120', url: 'www.a.de', events: 'https://a', time: '19 Uhr', founded: '15' });
  assert.deepEqual(bad, ['lat', 'long', 'plz', 'number', 'url', 'events', 'time', 'founded']);
});

test('Adressen: fehlendes https:// wird ergänzt, ein vorhandenes Schema bleibt', () => {
  assert.equal(withScheme(' miy.ch '), 'https://miy.ch');
  assert.equal(withScheme('//miy.ch/a'), 'https://miy.ch/a');
  assert.equal(withScheme('http://miy.ch'), 'http://miy.ch');
  assert.equal(withScheme('HTTPS://miy.ch'), 'HTTPS://miy.ch');
  assert.equal(withScheme(''), '');
  assert.equal(withScheme('kalender'), 'kalender');
  assert.equal(withScheme('javascript:alert(1)'), 'javascript:alert(1)');
});

test('Gründung: Jahr und Datumsformen werden zu JJJJ-MM-TT; Zukunft und unmögliche Tage fallen auf', () => {
  assert.equal(isoDate('2015'), '2015-01-01');
  assert.equal(isoDate('20170203'), '2017-02-03');
  assert.equal(isoDate('früher'), 'früher');
  assert.deepEqual(submissionProblems({ founded: '2017-02-30' }), ['founded']);
  assert.deepEqual(submissionProblems({ founded: '2099-01-01' }), ['founded']);
});

test('Admin-Karte: ergänzte Adressteile werden an die Einsendung angehängt', () => {
  const body = '### Existing ID\n\n7\n\n### Name\n\n~~A~~ → **B**';
  const out = rewriteFormBody(body, new Map([['Name', 'B'], ['Street number', '12']]));
  assert.ok(out.endsWith('### Street number\n\n~~_empty_~~ → **12**'), out);
  assert.equal(rewriteFormBody(body, new Map([['Street number', null]])), body);
});

test('Feld-Paare: nur zusammen', () => {
  assert.deepEqual([['', ''], ['Monday', '19:00'], ['Monday', ''], ['', '19:00']].map(([d, t]) => pairIncomplete(d, t)), [false, false, true, true]);
});
