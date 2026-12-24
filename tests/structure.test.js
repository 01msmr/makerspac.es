// tests/structure.test.js — Ordnung im Hauptverzeichnis (ADR-015): Quelltext in js/ und css/, alte Adressen bleiben erreichbar
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, ROOT), 'utf8');
const list = (dir, ext) => readdirSync(new URL(dir, ROOT)).filter(f => f.endsWith(ext) && !f.startsWith('__'));   // __*.js: lokale Notizen (.gitignore)

test('Hauptverzeichnis: nur sw.js (Geltungsbereich „/“), sonst kein JS/CSS; die Ordner sind gefüllt (Wächter prüfen nicht ins Leere)', () => {
  assert.deepEqual(list('./', '.js'), ['sw.js']);
  assert.deepEqual(list('./', '.css'), []);
  assert.ok(list('js/', '.js').length > 40 && list('css/', '.css').length > 8);
});

test('jede lokale Adresse in index.html, embed.html, admin/index.html und im SW-Precache gibt es als Datei', () => {
  for (const [page, dir] of [['index.html', ''], ['embed.html', ''], ['admin/index.html', 'admin/']]) {
    for (const [, u] of read(page).matchAll(/(?:href|src)="([^":?#]+\.(?:js|css|png|ico|json|woff2))"/g)) {
      assert.ok(existsSync(new URL(u.startsWith('/') ? u.slice(1) : dir + u, ROOT)), `${page}: ${u}`);
    }
  }
  for (const [, u] of read('sw.js').matchAll(/^\s*'\/([^']+\.(?:js|css|html|woff2))'/gm)) assert.ok(existsSync(new URL(u, ROOT)), `sw.js: ${u}`);
});

test('url(…) in css/ zeigt auf vorhandene Dateien', () => {
  for (const f of list('css/', '.css')) {
    for (const [, u] of read(`css/${f}`).matchAll(/url\(['"]?((?!data:|#|https?:)[^'")]+)/g)) assert.ok(existsSync(new URL(u, new URL(`css/${f}`, ROOT))), `${f}: ${u}`);
  }
});

test('alte Adressen (/embed.js, /embed.css auf fremden Seiten) reicht der Webspace intern weiter, ohne Weiterleitung', () => {
  const rule = read('.htaccess').match(/RewriteCond %\{REQUEST_FILENAME\} !-f\n\s*RewriteRule (\S+) (\S+) \[L\]/);
  assert.ok(rule, 'Regel fehlt in .htaccess');
  const map = u => u.replace(new RegExp(rule[1]), rule[2].replace(/\$(\d)/g, '$$$1'));
  for (const u of ['embed.js', 'embed.css', 'embed-loader.js', 'config.js']) assert.ok(existsSync(new URL(map(u), ROOT)), u);   // standen bis 2026-12 in der Einbett-Anleitung
  assert.equal(map('js/embed.js'), 'js/embed.js', 'neue Adressen bleiben unberührt (keine Schleife)');
});

test('Einbett-Anleitung: nur iframe-Vorlagen (embed.js braucht die eigene Adresse als Seite); je Vorlage ein Kopier-Knopf', () => {
  const o = read('js/embed-overlay.js');
  assert.doesNotMatch(o, /makerspac\.es\/[a-z-]+\.(?:js|css)/);
  assert.equal(o.match(/const snippets = \[([^\]]+)\]/)[1].split(',').length, o.match(/class="embed-copy-btn"/g).length);
});
