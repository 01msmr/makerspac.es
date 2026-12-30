import { test } from 'node:test';
import assert from 'node:assert/strict';
import { submissionProblems } from '../js/shared/submission-check.js';

test('Vorprüfung: gültige Angaben gehen durch, leere werden nicht geprüft', () => {
  assert.deepEqual(submissionProblems({ country: 'Netherlands', plz: '2312pg', number: '13', lat: '52,1', long: '4.5', url: 'https://a.de', time: '19:00', founded: '2015' }), []);
  assert.deepEqual(submissionProblems({}), []);
});

test('Vorprüfung: was der Ablauf abweisen oder verfälschen würde', () => {
  const bad = submissionProblems({ country: 'Germany', plz: '123', number: '13a', lat: '5', long: '120', url: 'www.a.de', events: 'https://a', time: '19 Uhr', founded: '15' });
  assert.deepEqual(bad, ['lat', 'long', 'plz', 'number', 'url', 'events', 'time', 'founded']);
});
