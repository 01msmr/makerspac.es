// tests/structure.test.js — Ordnung im Hauptverzeichnis (ADR-015): Quelltext in js/ und css/, das Einbett-Skript bleibt unter der alten Adresse erreichbar
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embedPanel, overlayHtml, snippets } from './_overlay.js';
import { jsFiles } from './_sources.js';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, ROOT), 'utf8');
const list = (dir, ext) => readdirSync(new URL(dir, ROOT)).filter(f => f.endsWith(ext) && !f.startsWith('__'));   // __*.js: lokale Notizen (.gitignore)

test('Hauptverzeichnis: nur sw.js (Geltungsbereich „/“), sonst kein JS/CSS; die Ordner sind gefüllt (Wächter prüfen nicht ins Leere)', () => {
  assert.deepEqual(list('./', '.js'), ['sw.js']);
  assert.deepEqual(list('./', '.css'), []);
  assert.ok(jsFiles().length > 60 && list('css/', '.css').length > 8);
});

test('js/: direkt im Ordner nur die Einstiege, alles andere in einem Themen-Ordner; Dateinamen sind eindeutig', () => {
  assert.deepEqual(jsFiles().filter(f => f.split('/').length === 2), ['js/embed-loader.js', 'js/embed.js', 'js/main.js', 'js/map.js']);
  assert.ok(jsFiles().every(f => f.split('/').length <= 3), 'keine tieferen Ebenen');
  const names = jsFiles().map(f => f.split('/').at(-1));
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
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

test('Einbett-Skript auf fremden Seiten: alte Adresse /embed-loader.js wird intern weitergereicht, ohne Weiterleitung', () => {
  assert.match(read('.htaccess'), /RewriteRule \^embed-loader\\\.js\$ js\/embed-loader\.js \[L\]/);
  assert.ok(existsSync(new URL('js/embed-loader.js', ROOT)));
});

test('Einbett-Anleitung: iframe-Vorlagen und embed-loader.js, nie andere Skripte (embed.js braucht die eigene Adresse als Seite); je Vorlage ein Kopier-Knopf', () => {
  assert.doesNotMatch(overlayHtml(), /makerspac\.es\/(?!embed-loader\.js)[a-z-]+\.(?:js|css)/);
  assert.equal(snippets.length, embedPanel().match(/class="embed-copy-btn"/g).length);
});
