import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAdminCommand, openAdminTab, ADMIN_URL } from '../js/search/commands.js';

test('isAdminCommand: „/admin“ (auch /admin/, Groß-/Kleinschreibung, Leerraum) — nichts anderes', () => {
  for (const ok of ['/admin', '/admin/', ' /admin ', '/ADMIN', '/Admin/']) assert.equal(isAdminCommand(ok), true, ok);
  for (const no of ['admin', '/administration', '/admin/x', 'x/admin', '/adm', '', '  ', null, undefined, 'Aachen']) assert.equal(isAdminCommand(no), false, String(no));
});

test('openAdminTab: window.open(/admin/, _blank), opener wird gekappt, true bei Erfolg', () => {
  const calls = [];
  const tab = { opener: 'main' };
  assert.equal(openAdminTab({ open: (...a) => { calls.push(a); return tab; } }), true);
  assert.deepEqual(calls, [[ADMIN_URL, '_blank']]);
  assert.equal(tab.opener, null);
});

test('openAdminTab: vom Browser geblockt (open liefert null) → false', () => {
  assert.equal(openAdminTab({ open: () => null }), false);
});

test('Befehlsliste: „/“ zeigt alle, ein Anfang filtert, Text ohne „/“ ist keine Befehlseingabe', async () => {
  const { COMMANDS, matchCommands } = await import('../js/search/commands.js');
  assert.deepEqual(matchCommands('/'), COMMANDS);
  assert.deepEqual(matchCommands(' /R'), ['/regio']);
  assert.deepEqual(matchCommands('/x'), []);
  assert.deepEqual(matchCommands('berlin'), []);
  const lang = JSON.parse((await import('node:fs')).readFileSync('lang.json', 'utf8'));
  for (const name of COMMANDS) assert.ok(lang.commands[name.slice(1)]?.de, `${name}: Beschreibung fehlt`);
});
