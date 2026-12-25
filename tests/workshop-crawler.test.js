// tests/workshop-crawler.test.js — Werkstatt-Crawler: Links der Startseite, Umlaute, Bindestriche
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { equipmentLinks, htmlToText, detectWorkshops } from '../tools/workshop-crawler.js';

test('equipmentLinks: folgt Ausstattungs-Links derselben Website (Adresse oder Linktext), sonst nichts', () => {
  const html = `<a href="/wiki/Holzwerkstatt">Holz</a> <a class="x" href='seite-7'>Unsere <b>Maschinen</b></a> <a href="https://www.lab.de/infra/laser#oben">L</a>
    <a href="https://lab.de/infra/laser">nochmal</a> <a href="https://andere.de/werkstatt">fremd</a> <a href="https://wiki.lab.de/geraete">Wiki</a> <a href="https://xlab.de/geraete">fremd</a> <a href="/kontakt">Kontakt</a> <a href="/laser.pdf">Laser</a>
    <a href="mailto:x@lab.de">Werkstatt</a> <a href="/ausstattung/">fester Pfad</a> <a href="http://[kaputt">Labor</a> <a href="/start">Labor</a> <a href="/2024/05/laserkurs">Laser</a> <a href="/news/laser">Laser</a>`;
  assert.deepEqual(equipmentLinks(html, 'https://lab.de/start'), ['https://lab.de/wiki/Holzwerkstatt', 'https://lab.de/seite-7', 'https://www.lab.de/infra/laser', 'https://lab.de/infra/laser', 'https://wiki.lab.de/geraete']);
  assert.deepEqual(equipmentLinks('<a href="/ueber-uns-x">Über uns</a><a href="/geraete-x">G</a>', 'https://lab.de'), ['https://lab.de/geraete-x', 'https://lab.de/ueber-uns-x'], 'deutliche Hinweise zuerst');
  assert.equal(equipmentLinks(Array.from({ length: 40 }, (_, i) => `<a href="/werkstatt/${i}">x</a>`).join(''), 'https://lab.de').length, 12, 'höchstens 12 Seiten je Space');
});

test('Umlaute als HTML-Entity und Bindestrich-Schreibweisen werden erkannt', () => {
  const text = htmlToText('<p>N&auml;hmaschine, CNC-Fr&#228;se und Holz-Werkstatt</p>');
  assert.equal(text, 'Nähmaschine, CNC-Fräse und Holz-Werkstatt');
  const found = detectWorkshops(text, '/raum');
  assert.deepEqual(Object.keys(found).sort(), ['cnc', 'textile', 'wood']);
  assert.match(found.wood.snippets[0], /Holz-Werkstatt/);
  assert.deepEqual(found.cnc.matches, ['cnc-fräse'], 'gleiche Schreibweise mit/ohne Bindestrich zählt einmal');
});

test('kurze Stichwörter nur am Wortanfang (Fehltreffer aus dem Lauf vom 23.12.2026)', () => {
  assert.deepEqual(detectWorkshops('QElectroTech-Kurs, Allianzen werden geschmiedet, Flöten', 'homepage'), {});
  assert.deepEqual(Object.keys(detectWorkshops('Trotec Speedy, SMD-Löten, Schmiede; welding and sewing', 'homepage')).sort(), ['electronics', 'laser', 'metal', 'textile']);
});

test('Weitere Sprachen: eindeutige Wendungen treffen, Behördenportal und E-Mail nicht', () => {
  const found = text => Object.keys(detectWorkshops(text, '/x')).sort();
  assert.deepEqual(found('Impresoras 3D, corte láser y taller de madera'), ['3d', 'laser', 'wood']);
  assert.deepEqual(found('Stampante 3D, taglio laser, macchina da cucire'), ['3d', 'laser', 'textile']);
  assert.deepEqual(found('Imprimante 3D et menuiserie; drukarka 3D i stolarnia'), ['3d', 'wood']);
  assert.deepEqual(found('3D tisk, šicí dílna og vores træværksted med symaskine'), ['3d', 'textile', 'wood']);
  assert.deepEqual(found('Sede electrónica · correo electrónico · posta elettronica certificata · programación cultural'), []);
  assert.deepEqual(equipmentLinks('<a href="/equipamiento">x</a><a href="/vaerkstedet">Værksted</a><a href="/eines-jahres">eines Jahres</a>', 'https://s.example/').sort(),
    ['https://s.example/equipamiento', 'https://s.example/vaerkstedet']);
  assert.equal(htmlToText('<p>impresi&oacute;n 3d</p>'), 'impresión 3d');
  assert.equal(detectWorkshops('We have a 3D printer', '/x')['3d'].matches.length, 1, 'eine Erwähnung zählt nicht doppelt');
});
