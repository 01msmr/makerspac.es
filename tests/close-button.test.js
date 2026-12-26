// tests/close-button.test.js — Ein Schließen-× für alle Fenster: eine Definition (closeButtonHtml + css/close-button.css), niemand baut ihn nach
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const sources = readdirSync(new URL('js/', root), { recursive: true }).filter(f => f.endsWith('.js'));

test('Schließen-Knöpfe kommen aus closeButtonHtml, nicht aus eigenem HTML', () => {
  const own = sources.filter(f => f !== 'shared/close-button.js' && /<button[^>]*class="[^"]*close/.test(read(`js/${f}`)));
  assert.deepEqual(own, []);
  for (const file of ['settings/settings-view.js', 'overlay/embed-overlay.js', 'nearby/nearby-popover.js', 'nearby/nearby-panel.js']) {
    assert.match(read(`js/${file}`), /closeButtonHtml\(/, file);
  }
});
