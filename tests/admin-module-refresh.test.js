// tests/admin-module-refresh.test.js — admin/index.html fragt vor dem Start JEDES Admin-Modul beim Server nach (keine Mischung alter/neuer Dateien nach einem Deploy)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Liste in admin/index.html = Import-Graph von admin.js', () => {
  const root = new URL('../', import.meta.url), base = new URL('admin/', root), seen = new Set();
  const walk = url => {
    if (seen.has(url.href)) return;
    seen.add(url.href);
    for (const m of readFileSync(url, 'utf8').matchAll(/^\s*(?:import|export)\b[^;]*?from\s*'(\.[^']+)'|^\s*import\s*'(\.[^']+)'/gm)) walk(new URL(m[1] ?? m[2], url));
  };
  walk(new URL('admin.js', base));
  const list = readFileSync(new URL('index.html', base), 'utf8').match(/const files = \[([^\]]+)\]/)[1].match(/'([^']+)'/g).map(s => new URL(s.slice(1, -1), base).href);
  assert.deepEqual([...list].sort(), [...seen].sort());
});
