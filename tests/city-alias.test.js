import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { foldText } from '../js/shared/place.js';
import { cityAltOf } from '../tools/lib/city-alt.js';

test('Suche: Akzente zählen nicht; andere Ortsnamen kommen aus der Ortstabelle', () => {
  assert.equal(foldText('Gdańsk'), 'gdansk');
  assert.equal(foldText('Łódź'), 'lodz');
  const { alias } = JSON.parse(readFileSync(new URL('../data/plz.json', import.meta.url), 'utf8'));
  assert.ok(alias['PL Gdańsk'].includes('Danzig') && alias['PL Szczecin'].includes('Stettin') && alias['DE München'].includes('Munich'));
  // die Tabelle führt „Київ“, der Space „Kyiv“; Doppelnamen finden über ihre Teile
  const kyiv = cityAltOf(alias, 'UA', 'Kyiv');
  assert.ok(kyiv.includes('Київ') && kyiv.includes('Kiew') && !kyiv.includes('Kyiv'));
  assert.ok(cityAltOf(alias, 'IT', 'Bolzano-Bozen').length);
  assert.deepEqual(cityAltOf(alias, 'DE', 'Nirgendwo'), []);
});
