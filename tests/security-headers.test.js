// tests/security-headers.test.js — Sicherheits-Header in .htaccess (und was bewusst NICHT gesetzt wird)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const htaccess = readFileSync(new URL('../.htaccess', import.meta.url), 'utf8');
const rules = htaccess.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');   // ohne Kommentare

test('Sicherheits-Header stehen in .htaccess (Header always set, nur mit mod_headers)', () => {
  for (const h of ['X-Content-Type-Options "nosniff"', 'Referrer-Policy "strict-origin-when-cross-origin"', 'Strict-Transport-Security "max-age=']) {
    assert.ok(rules.includes(`Header always set ${h}`), `fehlt: ${h}`);
  }
  assert.match(rules, /Header always set Permissions-Policy "[^"]*geolocation=\(self\)[^"]*camera=\(\)[^"]*microphone=\(\)/);
  const block = rules.match(/<IfModule mod_headers\.c>[\s\S]*?X-Content-Type-Options[\s\S]*?<\/IfModule>/);
  assert.ok(block, 'Sicherheits-Header gehören in <IfModule mod_headers.c>');
});

test('Bewusst NICHT gesetzt: X-Frame-Options/frame-ancestors (embed.html wird fremd eingebettet), HSTS ohne includeSubDomains/preload', () => {
  assert.doesNotMatch(rules, /X-Frame-Options|frame-ancestors/i);
  assert.doesNotMatch(rules, /Strict-Transport-Security[^\n]*(includeSubDomains|preload)/i);
  assert.doesNotMatch(rules, /Content-Security-Policy/i);   // Inline-Skripte in index.html/embed.html; siehe Kommentar in .htaccess
});

test('Die Seite wird tatsächlich eingebettet: .in-iframe-Weiche in index.html, embed.html vorhanden', () => {
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /window !== window\.top/);
  assert.ok(readFileSync(new URL('../embed.html', import.meta.url), 'utf8').length > 0);
});
