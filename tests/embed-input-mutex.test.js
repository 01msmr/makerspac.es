// tests/embed-input-mutex.test.js — Embed: Maus und Cursortasten markieren nie gleichzeitig (letztes Gerät gewinnt, wie in der Hauptkarte)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const js = readFileSync(new URL('../js/embed.js', import.meta.url), 'utf8');

test('Tastatur übernimmt: Pfeiltasten setzen die Eingabemethode (pointer-events: none auf den Einträgen = kein :hover) und die Markierung liegt auf dem gewählten Space', () => {
  assert.match(js, /e\.preventDefault\(\);\s*this\.setInputMethod\('keyboard'\);/);
  assert.match(js, /i\.style\.pointerEvents = method === 'keyboard' \? 'none' : ''/);
  assert.match(js, /if \(method === 'keyboard'\) this\.syncActiveItem\(\);/);
});

test('Maus übernimmt: echte Mausbewegung schaltet zurück, der überfahrene Eintrag trägt die Markierung, beim Verlassen kehrt sie zum gewählten Space zurück', () => {
  assert.match(js, /if \(last && last\.x === e\.clientX && last\.y === e\.clientY\) return;/, 'Scrollen unter ruhender Maus zählt nicht');
  assert.match(js, /if \(this\.lastInputMethod !== 'mouse'\) this\.setInputMethod\('mouse'\);/);
  assert.match(js, /markHovered\(item\) \{\s*document\.querySelectorAll\('#embed-sidebar \.space-item'\)\.forEach\(i => i\.classList\.toggle\('active', i === item\)\);/);
  assert.match(js, /side\.addEventListener\('mouseleave', \(\) => \{ if \(this\.lastInputMethod === 'mouse'\) this\.syncActiveItem\(\); \}\);/);
  assert.match(js, /String\(i\.dataset\.spaceId\) === String\(this\.activeSpaceId\)/);
});

test('Der Mutex wird mit der Tastatur-Navigation eingerichtet (nicht im Embed ohne Navigation)', () => {
  assert.match(js, /setupKeyboardNavigation\(\) \{\s*this\.activeSpaceId = this\.targetId;\s*this\.setupInputMutex\(\);/);
});
