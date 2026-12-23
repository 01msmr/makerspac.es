// tests/push-send-php.test.js — push/send.php: Verschlüsselung (RFC 8291), VAPID, Regel wie push-due.js, Versandlauf gegen einen lokalen Push-Dienst
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createDecipheriv, createECDH, createHash, createPublicKey, hkdfSync, randomBytes, verify } from 'node:crypto';
import { createServer } from 'node:http';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPushPlan } from '../tools/build-push-plan.js';
import { buildPayload, dueSpaces } from '../tools/lib/push-due.js';
import { generateVapidKeys } from '../tools/push-keygen.js';

const skip = spawnSync('php', ['-r', 'exit(function_exists("curl_init") && function_exists("openssl_pkey_derive") ? 0 : 1);']).status !== 0;
const ROOT = new URL('../', import.meta.url), SRC = new URL('push/send.php', ROOT).pathname;
const read = f => readFileSync(new URL(f, ROOT), 'utf8');
const LANGS = Object.keys(JSON.parse(read('lang.json')).push);
const SPACES = [
  { ID: 1, name: 'Abendlab „Süd“', loc: { country: 'Germany' }, weekly: { weekday: 3, time: 1900 } },
  { ID: 2, name: 'Frühlab', loc: { country: 'Germany' }, weekly: { weekday: 3, time: 730 } },
  { ID: 3, name: 'Kyiv Hub', loc: { country: 'Ukraine' }, weekly: { weekday: 3, time: 1900 } },
  { ID: 4, name: 'Ohne Termin', loc: { country: 'Germany' } },
  { ID: 5, name: 'Platzhalter', loc: { country: 'Germany' }, weekly: { weekday: 9, time: 1900 } },
  { ID: 6, name: 'Spätlab', loc: { country: 'Austria' }, weekly: { weekday: 0, time: 2330 } },
];
const VAPID = generateVapidKeys();
const plan = { ...buildPushPlan(SPACES, LANGS), publicKey: VAPID.publicKey };
const WED17 = Date.parse('2026-07-01T17:00:00+02:00') / 1000;
let dir, service, got, answer;

/** Browser-Seite: Schlüsselpaar + Entschlüsseln nach RFC 8291 */
function browser(n, favorites, lang = 'de') {
  const ecdh = createECDH('prime256v1'); ecdh.generateKeys();
  const auth = randomBytes(16), endpoint = `https://push.example/${n}`;
  const id = createHash('sha256').update(endpoint).digest('hex');
  writeFileSync(join(dir, 'push/data', `${id}.json`), JSON.stringify({ endpoint, keys: { p256dh: ecdh.getPublicKey('base64url'), auth: auth.toString('base64url') }, favorites, lang }));
  return { id, sent: join(dir, 'push/data', `${id}.sent.json`), file: join(dir, 'push/data', `${id}.json`), decrypt: buf => decrypt(buf, ecdh, auth) };
}
function decrypt(buf, ecdh, auth) {
  const salt = buf.subarray(0, 16), as = buf.subarray(21, 86), ct = buf.subarray(86);
  assert.equal(buf.readUInt32BE(16), 4096); assert.equal(buf[20], 65);
  const ikm = hkdfSync('sha256', ecdh.computeSecret(as), auth, Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), as]), 32);
  const k = (info, len) => Buffer.from(hkdfSync('sha256', Buffer.from(ikm), salt, Buffer.from(info), len));
  const d = createDecipheriv('aes-128-gcm', k('Content-Encoding: aes128gcm\0', 16), k('Content-Encoding: nonce\0', 12));
  d.setAuthTag(ct.subarray(-16));
  const plain = Buffer.concat([d.update(ct.subarray(0, -16)), d.final()]);
  assert.equal(plain.at(-1), 2);
  return JSON.parse(plain.subarray(0, -1).toString('utf8'));
}
const run = (args = [], now = WED17) => new Promise(ok => {
  got = [];
  const p = spawn('php', [join(dir, 'push/send.php'), ...args], { env: { ...process.env, PUSH_TEST_URL: `http://127.0.0.1:${service.address().port}/`, PUSH_TEST_NOW: String(now), NO_PROXY: '*', no_proxy: '*' } });
  let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  p.on('close', () => ok(out.trim()));
});
const lib = (code, input) => { const r = spawnSync('php', ['-r', `require $argv[1]; $in = json_decode(stream_get_contents(STDIN), true); ${code}`, SRC], { input: JSON.stringify(input), env: { ...process.env, PUSH_TEST_LIB: '1' }, encoding: 'utf8', maxBuffer: 1e8 }); assert.equal(r.stderr, ''); return r.stdout; };
const setKey = k => writeFileSync(join(dir, 'push/data/vapid.php'), k);

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'pushsend-'));
  mkdirSync(join(dir, 'push')); mkdirSync(join(dir, 'data'));
  copyFileSync(SRC, join(dir, 'push/send.php'));
  service = createServer((q, r) => { const c = []; q.on('data', d => c.push(d)); q.on('end', () => { got.push({ h: q.headers, body: Buffer.concat(c) }); r.statusCode = answer(got.length); r.end(); }); });
  await new Promise(r => service.listen(0, '127.0.0.1', r));
});
beforeEach(() => {
  rmSync(join(dir, 'push/data'), { recursive: true, force: true }); mkdirSync(join(dir, 'push/data'));
  writeFileSync(join(dir, 'data/push-plan.json'), JSON.stringify(plan));
  setKey(`<?php return '${VAPID.privateKey}';`);
  answer = () => 201;
});
after(() => { service?.close(); rmSync(dir, { recursive: true, force: true }); });

test('RFC 8291, Anhang A: gleiche Eingaben ergeben genau die Bytes der Norm', { skip }, () => {
  const out = lib('$p = unb64($in["asPub"]); echo b64(encrypt($in["plain"], unb64($in["ua"]), unb64($in["auth"]), privatePem(unb64($in["asPriv"]), $p), unb64($in["salt"])));', {
    plain: 'When I grow up, I want to be a watermelon', asPriv: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
    asPub: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
    ua: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg', salt: 'DGv6ra1nlYgDCS1FRnbzlw' });
  assert.equal(out, 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('Regel „fällig“ ist dieselbe wie in push-due.js (alle 7 Min. über Sommer- und Winterwoche samt Zeitumstellung)', { skip }, () => {
  const times = [];
  for (const day of ['2026-06-28', '2026-03-28', '2026-10-24', '2026-12-29']) for (let m = 0; m < 5 * 1440; m += 7) times.push(Date.parse(`${day}T00:00:00Z`) / 1000 + m * 60);
  const map = new Map(SPACES.map(s => [s.ID, s])), favs = [1, 2, 3, 4, 5, 6, 99], sent = { 1: '2026-07-01', 6: '2026-10-25' };
  const js = times.map(t => dueSpaces(favs, map, sent, new Date(t * 1000)).map(d => [d.id, d.inMinutes, d.date]));
  const php = JSON.parse(lib('echo json_encode(array_map(function ($t) use ($in) { return array_map("array_values", due($in["favs"], $in["plan"], $in["sent"], $t)); }, $in["times"]));', { times, favs, sent, plan }));
  assert.ok(js.filter(d => d.length).length > 50);
  assert.deepEqual(php, js);
});

test('Versand: richtig verschlüsselt, richtiger Text je Sprache, gültiger VAPID-Nachweis; kein zweites Mal am selben Tag', { skip }, async () => {
  const a = browser('a', [1, 4], 'de'), b = browser('b', [1], 'xx'), c = browser('c', [2]);
  assert.equal(await run(), 'Abos 3, gesendet 2, fehlgeschlagen 0, abgelaufen 0');
  const due = { id: 1, name: SPACES[0].name, startMinutes: 1140 };
  const texts = got.map(g => { for (const s of [a, b]) try { return s.decrypt(g.body); } catch { /* anderes Abo */ } });
  assert.deepEqual(new Set(texts.map(t => JSON.stringify(t))), new Set([buildPayload(due, 'de'), buildPayload(due, 'en')].map(t => JSON.stringify(t))));
  const { h } = got[0], [, jwt, k] = h.authorization.match(/^vapid t=([^,]+), k=(.+)$/), [head, body, sig] = jwt.split('.');
  assert.equal(k, VAPID.publicKey);
  const raw = Buffer.from(VAPID.publicKey, 'base64url');
  const pub = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } });
  assert.ok(verify('sha256', Buffer.from(`${head}.${body}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
  const claims = JSON.parse(Buffer.from(body, 'base64url'));
  assert.equal(claims.aud, 'https://push.example');
  assert.ok(claims.exp > Date.now() / 1000 && claims.exp < Date.now() / 1000 + 86400);
  assert.deepEqual([h['content-encoding'], h.ttl, h.urgency], ['aes128gcm', '10800', 'normal']);
  assert.deepEqual(JSON.parse(readFileSync(a.sent, 'utf8')), { 1: '2026-07-01' });
  assert.equal(existsSync(c.sent), false);
  assert.match(await run(), /gesendet 0/);
  assert.equal(got.length, 0);
  assert.match(await run([], WED17 + 7 * 86400), /gesendet 2/, 'nächste Woche wieder');
});

test('VAPID-Signatur ist immer 64 Byte (auch wenn r oder s führende Nullen hat)', { skip }, () => {
  const out = JSON.parse(lib('$p = privatePem(unb64($in["d"]), unb64($in["q"])); $r = []; for ($i = 0; $i < 700; $i++) { preg_match("/t=([^,]+)/", vapid("https://x$i.example", $p, $in["q"]), $m); $r[] = $m[1]; } echo json_encode($r);', { d: VAPID.privateKey, q: VAPID.publicKey }));
  const raw = Buffer.from(VAPID.publicKey, 'base64url');
  const pub = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } });
  for (const jwt of out) { const i = jwt.lastIndexOf('.'), s = Buffer.from(jwt.slice(i + 1), 'base64url'); assert.equal(s.length, 64); assert.ok(verify('sha256', Buffer.from(jwt.slice(0, i)), { key: pub, dsaEncoding: 'ieee-p1363' }, s)); }
});

test('410 löscht Abo und Merkliste; 500 wird im nächsten Lauf wiederholt; kaputte Abos stören die anderen nicht', { skip }, async () => {
  const a = browser('a', [1]);
  writeFileSync(a.sent, '{"9":"2026-06-01"}');
  answer = () => 410;
  assert.match(await run(), /abgelaufen 1/);
  assert.deepEqual([existsSync(a.file), existsSync(a.sent)], [false, false]);
  const b = browser('b', [1]);
  writeFileSync(join(dir, 'push/data', `${'0'.repeat(64)}.json`), '{ kaputt');
  writeFileSync(join(dir, 'push/data', `${'1'.repeat(64)}.json`), JSON.stringify({ endpoint: 'https://push.example/z', keys: { p256dh: 'AAAA', auth: 'AAAA' }, favorites: [1], lang: 'de' }));
  answer = () => 500;
  assert.match(await run(), /push\.example: HTTP 500[\s\S]*gesendet 0, fehlgeschlagen 2/);
  assert.equal(existsSync(b.sent), false);
  answer = () => 201;
  assert.match(await run(), /gesendet 1/);
});

test('von Hand: --space zählt nur; erst --send verschickt, mit eigenem Tag und ohne Merkliste', { skip }, async () => {
  const a = browser('a', [2]); browser('b', [1]);
  assert.match(await run(['--space', '2']), /Probelauf Space 2, nichts gesendet: Abos 2, gesendet 1/);
  assert.equal(got.length, 0);
  assert.match(await run(['--space', '2', '--send']), /gesendet 1/);
  assert.match(a.decrypt(got[0].body).tag, /^space-2-manuell-\d+$/);
  assert.equal(existsSync(a.sent), false);
  assert.match(await run(['--space', '4', '--send']), /keinen Wochentermin/);
});

test('ohne oder mit falschem Schlüssel wird nichts gesendet und der Schlüssel nie ausgegeben', { skip }, async () => {
  browser('a', [1]);
  for (const k of [VAPID.privateKey, `<?php return '${generateVapidKeys().privateKey}';`, "<?php return 'kurz';"]) {
    setKey(k);
    const out = await run();
    assert.match(out, /ungültig oder passt nicht/);
    assert.ok(!out.includes(VAPID.privateKey));
  }
  rmSync(join(dir, 'push/data/vapid.php'));
  assert.match(await run(), /nichts zu tun/);
  assert.equal(got.length, 0);
  assert.ok(!readdirSync(join(dir, 'push/data')).some(f => f.includes('.tmp')));
});

test('Repo: im Web gesperrt, Schlüssel nicht im Git, Plan wird im Deploy erzeugt und ausgeliefert', () => {
  assert.match(read('push/send.php'), /if \(isset\(\$_SERVER\['REQUEST_METHOD'\]\)\) \{ http_response_code\(404\); exit; \}/);
  assert.match(read('.gitignore'), /^push\/data\/vapid\.php$/m);
  assert.match(read('.gitignore'), /^data\/push-plan\.json$/m);
  assert.match(read('.github/workflows/deploy.yml'), /run: node tools\/build-push-plan\.js/);
  assert.match(read('tools/publish-live.sh'), /GENERATED=\([^)]*data\/push-plan\.json/);
});
