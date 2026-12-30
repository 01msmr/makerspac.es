import { test } from 'node:test';
import assert from 'node:assert';

test('Hausnummer mit Zusatz: Buchstabe und Strich hängen an, eigene Begriffe nach Komma', async () => {
  const { houseNumber } = await import('../js/shared/place.js');
  const cases = [
    ['3', '', '3'], ['30', 'a', '30a'], ['1', 'B', '1B'], ['15', '-17', '15-17'], ['12', '/1', '12/1'],
    ['3', 'Etage 1', '3, Etage 1'], ['3', ', Etage 1', '3, Etage 1'], ['12', ' , Halle 20', '12, Halle 20'],
    ['9', ' (Hinterhof)', '9 (Hinterhof)'], ['1', '/ Kirchhoffbau', '1 / Kirchhoffbau'], ['', 'W', 'W'],
  ];
  for (const [number, ext, out] of cases) assert.equal(houseNumber(number, ext), out, `${number} + ${ext}`);
});
