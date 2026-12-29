import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { foldText } from '../js/shared/place.js';

test('Suche: Akzente zählen nicht; andere Ortsnamen kommen aus der Ortstabelle', () => {
  assert.equal(foldText('Gdańsk'), 'gdansk');
  assert.equal(foldText('Łódź'), 'lodz');
  const { alias } = JSON.parse(readFileSync(new URL('../data/plz.json', import.meta.url), 'utf8'));
  assert.ok(alias['PL Gdańsk'].includes('Danzig') && alias['PL Szczecin'].includes('Stettin') && alias['DE München'].includes('Munich'));
});
