// tests/error-page.test.js — Fehlerseite 404.html: Adressen ohne Endung führen zur Karte, fehlende Dateien nicht
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const script = read('404.html').match(/<script>([\s\S]*?)<\/script>/)[1];
function open(pathname, search) {
  let target = null;
  new Function('location', script)({ pathname, search, replace: url => { target = url; } });
  return target;
}

test('.htaccess liefert 404.html aus (Status bleibt 404)', () => {
  assert.match(read('.htaccess'), /^ErrorDocument 404 \/404\.html$/m);   // lokaler Pfad: mit https:// würde Apache 302 statt 404 senden
});

test('Unbekannte Adressen führen zur Karte', () => {
  assert.equal(open('/germany'), '/#/germany');
  assert.equal(open('/Germany/Berlin/'), '/#/germany/berlin');
  assert.equal(open('/open'), '/#/open');
  assert.equal(open('/germany', '?open&laser'), '/#/germany?open&laser');
  assert.equal(open('/makerspaces/germany/berlin/12-alter-name/'), '/#/germany/berlin/12-alter-name');   // erzeugte Seite, die es nicht mehr gibt (ADR-017)
  assert.equal(open('/en/makerspaces/germany/markdorf/'), '/#/germany/markdorf');
  assert.equal(open('//evil.example'), null);
  assert.equal(open('//evil/x'), '/#/evil/x');   // bleibt immer auf der eigenen Seite
});

test('Keine Weiterleitung: fehlende Dateien, interne Ordner, Startseite (sonst Schleife)', () => {
  for (const p of ['/', '/data/x.json', '/alt.html', '/.well-known/x.txt', '/admin/quatsch', '/push/x', '/status/x']) assert.equal(open(p), null, p);
});
