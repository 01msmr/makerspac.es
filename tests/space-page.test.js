// Wächter: eine Bearbeiten-Seite für alle Reiter (admin/space-page.js) — kein Reiter baut Abschnitte selbst.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = name => readFileSync(new URL(`../admin/${name}`, import.meta.url), 'utf8');
const others = readdirSync(new URL('../admin/', import.meta.url)).filter(f => f.endsWith('.js') && f !== 'space-page.js');

test('Spaces, „Neu“ und Kandidaten benutzen die gemeinsame Seite', () => {
  for (const name of ['spaces.js', 'admin.js', 'candidates.js']) assert.match(read(name), /spacePage\(/, name);
});

test('Abschnitte der Seite (Freitext, Spalten, Karte) baut nur space-page.js', () => {
  for (const name of others) {
    const code = read(name).split('\n').filter(l => !/^\s*(\/\/|\*|\/\*|export function|import )/.test(l)).join('\n');
    for (const part of [/\bfreeText\(/, /\bcolumns\(/, /\bwithMap\(/]) assert.ok(!part.test(code), `${name}: ${part}`);
  }
});
