<?php
// push/send.php — verschickt die Push-Meldungen „Favorit öffnet bald“ direkt vom Webspace (ADR-011; kein Framework, keine Abhängigkeiten)
//
// Aufruf NUR durch Plesk „Geplante Aufgaben“ → „PHP-Skript ausführen“ (PHP ≥ 7.3), alle 5 Min. Im Web gesperrt (404).
//   Argumente für den Test von Hand: --space <ID> [--send]   ohne --send nur zählen; mit --send sofort an ALLE Abos mit diesem Favoriten
// Liest data/<id>.json (Abos, von subscribe.php), ../data/push-plan.json (Termine + Texte, aus dem Deploy: tools/build-push-plan.js) und
// data/vapid.php mit dem Inhalt  <?php return '…';  (privater VAPID-Schlüssel, base64url; nicht in Git). Ohne den Schlüssel passiert nichts.
// Schreibt data/<id>.sent.json („schon gemeldet“: Space-ID → Datum) sofort nach jeder Meldung; löscht Abos, die der Push-Dienst mit 404/410 ablehnt.
// Verschlüsselung: RFC 8291 (aes128gcm), Absender-Nachweis: RFC 8292 (VAPID). Regel „fällig“: wie push-due.js, abgeglichen in tests/push-send-php.test.js.

declare(strict_types=1);

if (isset($_SERVER['REQUEST_METHOD'])) { http_response_code(404); exit; }

const DATA_DIR  = __DIR__ . '/data';
const KEY_FILE  = DATA_DIR . '/vapid.php';
define('PLAN_FILE', dirname(__DIR__) . '/data/push-plan.json');
const MAX_RUN   = 240;         // Sekunden; der Rest folgt im nächsten Lauf
const TTL       = 3 * 3600;    // so lange versucht der Push-Dienst zuzustellen
const P256_SPKI = '3059301306072a8648ce3d020106082a8648ce3d030107034200';   // ASN.1-Vorspann eines öffentlichen P-256-Schlüssels

function b64(string $bin): string { return rtrim(strtr(base64_encode($bin), '+/', '-_'), '='); }
function unb64(string $s): string { return (string)base64_decode(strtr($s, '-_', '+/')); }
function pem(string $type, string $der): string { return "-----BEGIN $type-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END $type-----\n"; }
function publicPem(string $point): string { return pem('PUBLIC KEY', hex2bin(P256_SPKI) . $point); }
/** SEC1-Schlüssel aus Skalar (32 Byte) und Punkt (65 Byte) */
function privatePem(string $d, string $point): string {
    return pem('EC PRIVATE KEY', hex2bin('30770201010420') . $d . hex2bin('a00a06082a8648ce3d030107a144034200') . $point);
}
function hkdf(string $salt, string $ikm, string $info, int $len): string {
    return substr(hash_hmac('sha256', $info . "\x01", hash_hmac('sha256', $ikm, $salt, true), true), 0, $len);
}

/** RFC 8291: Nachricht für genau einen Browser verschlüsseln. $localPem/$salt nur für den Test mit festen Werten */
function encrypt(string $plain, string $uaPublic, string $auth, $localPem = null, $salt = null): string {
    $local = $localPem === null ? openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']) : openssl_pkey_get_private($localPem);
    if ($local === false) throw new RuntimeException('Schlüsselerzeugung: ' . openssl_error_string());
    $ec = openssl_pkey_get_details($local)['ec'];
    $asPublic = "\x04" . str_pad($ec['x'], 32, "\0", STR_PAD_LEFT) . str_pad($ec['y'], 32, "\0", STR_PAD_LEFT);
    $peer = openssl_pkey_get_public(publicPem($uaPublic));
    $shared = $peer === false ? false : openssl_pkey_derive($peer, $local, 32);
    if ($shared === false) throw new RuntimeException('Abo-Schlüssel ungültig');
    $shared = str_pad($shared, 32, "\0", STR_PAD_LEFT);
    $salt = $salt === null ? random_bytes(16) : $salt;
    $ikm = hkdf($auth, $shared, "WebPush: info\0" . $uaPublic . $asPublic, 32);
    $tag = '';
    $ct = openssl_encrypt($plain . "\x02", 'aes-128-gcm', hkdf($salt, $ikm, "Content-Encoding: aes128gcm\0", 16), OPENSSL_RAW_DATA, hkdf($salt, $ikm, "Content-Encoding: nonce\0", 12), $tag);
    if ($ct === false) throw new RuntimeException('Verschlüsselung');
    return $salt . pack('N', 4096) . chr(65) . $asPublic . $ct . $tag;
}

/** RFC 8292: signierter Absender-Nachweis für einen Push-Dienst */
function vapid(string $origin, string $privatePem, string $publicKey): string {
    $head = b64('{"typ":"JWT","alg":"ES256"}') . '.' . b64((string)json_encode(['aud' => $origin, 'exp' => time() + 12 * 3600, 'sub' => 'https://makerspac.es'], JSON_UNESCAPED_SLASHES));
    $der = '';
    if (!openssl_sign($head, $der, $privatePem, OPENSSL_ALGO_SHA256)) throw new RuntimeException('Signatur');
    // DER (zwei ASN.1-Ganzzahlen) → r und s zu je 32 Byte
    $rLen = ord($der[3]);
    $parts = [substr($der, 4, $rLen), substr($der, 6 + $rLen, ord($der[5 + $rLen]))];
    $sig = '';
    foreach ($parts as $p) $sig .= str_pad(ltrim($p, "\0"), 32, "\0", STR_PAD_LEFT);
    return "vapid t=$head." . b64($sig) . ", k=$publicKey";
}

/** Fällige Favoriten: Termin heute (Ortszeit des Space), Beginn in ≤ leadMinutes, keine Ruhezeit, heute noch nicht gemeldet; früheste zuerst */
function due(array $favorites, array $plan, array $sent, int $now): array {
    $out = [];
    foreach ($favorites as $id) {
        if (!is_int($id) || !isset($plan['spaces'][$id])) continue;
        $s = $plan['spaces'][$id];
        $t = (new DateTime("@$now"))->setTimezone(new DateTimeZone($s['tz']));
        $minutes = (int)$t->format('G') * 60 + (int)$t->format('i');
        $in = $s['start'] - $minutes;
        if ((int)$t->format('w') !== $s['weekday'] || $minutes < $plan['quietBeforeHour'] * 60 || $minutes >= $plan['quietFromHour'] * 60) continue;
        if ($in < 0 || $in > $plan['leadMinutes'] || ($sent[$id] ?? null) === $t->format('Y-m-d')) continue;
        $out[] = ['id' => $id, 'in' => $in, 'date' => $t->format('Y-m-d')];
    }
    usort($out, function ($a, $b) { return $a['in'] - $b['in']; });
    return $out;
}

function message(array $plan, int $id, string $lang, string $tagSuffix = ''): string {
    $s = $plan['spaces'][$id];
    return (string)json_encode(['title' => $s['title'], 'body' => $s['body'][$lang] ?? $s['body']['en'], 'tag' => $s['tag'] . $tagSuffix, 'url' => $s['url']], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

/** Sendet an ein Abo; Rückgabe HTTP-Status (0 = keine Verbindung) */
function push(array $sub, string $text, string $privatePem, string $publicKey): int {
    $test = getenv('PUSH_TEST_URL');   // nur Tests: alles an einen lokalen Server
    $u = parse_url($sub['endpoint']);
    $body = encrypt($text, unb64($sub['keys']['p256dh']), unb64($sub['keys']['auth']));
    $c = curl_init($test ?: $sub['endpoint']);
    curl_setopt_array($c, [
        CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => $test ? CURLPROTO_HTTP : CURLPROTO_HTTPS, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => ['Content-Type: application/octet-stream', 'Content-Encoding: aes128gcm', 'TTL: ' . TTL, 'Urgency: normal', 'Expect:',
            'Authorization: ' . vapid("https://{$u['host']}" . (isset($u['port']) ? ":{$u['port']}" : ''), $privatePem, $publicKey)],
    ]);
    curl_exec($c);
    return (int)curl_getinfo($c, CURLINFO_HTTP_CODE);
}

function readJson(string $file): array {
    $d = is_file($file) ? json_decode((string)file_get_contents($file), true) : null;
    return is_array($d) ? $d : [];
}

function saveSent(string $file, array $sent): void {
    $tmp = "$file.tmp" . bin2hex(random_bytes(4));
    file_put_contents($tmp, json_encode((object)$sent));
    rename($tmp, $file);
}

function main(array $argv): string {
    $i = array_search('--space', $argv, true);
    $only = $i === false ? null : (int)($argv[$i + 1] ?? 0);
    $really = in_array('--send', $argv, true);
    if (!is_file(KEY_FILE)) return 'data/vapid.php fehlt, nichts zu tun';
    $lock = fopen(KEY_FILE, 'r');
    if (!flock($lock, LOCK_EX | LOCK_NB)) return 'läuft bereits';
    ob_start();   // fehlt in der Datei das <?php, darf ihr Text nicht in Ausgabe oder Mail landen
    try { $key = require KEY_FILE; } catch (Throwable $e) { $key = ''; } finally { ob_end_clean(); }

    $plan = readJson(PLAN_FILE);
    if (empty($plan['spaces'])) throw new RuntimeException('data/push-plan.json fehlt oder ist leer');
    if ($only !== null && !isset($plan['spaces'][$only])) return "Space $only hat keinen Wochentermin";
    $d = is_string($key) ? unb64(trim($key)) : '';
    $public = unb64($plan['publicKey']);
    $privatePem = strlen($d) === 32 ? privatePem($d, $public) : '';
    // passt der private zum öffentlichen Schlüssel? Sonst lehnen die Push-Dienste alles ab
    $sig = '';
    if ($privatePem === '' || !openssl_sign('x', $sig, $privatePem, OPENSSL_ALGO_SHA256) || openssl_verify('x', $sig, publicPem($public), OPENSSL_ALGO_SHA256) !== 1) {
        throw new RuntimeException('data/vapid.php ist ungültig oder passt nicht zum öffentlichen Schlüssel');
    }

    $start = time();
    $now = (int)(getenv('PUSH_TEST_NOW') ?: $start);
    $n = ['Abos' => 0, 'gesendet' => 0, 'fehlgeschlagen' => 0, 'abgelaufen' => 0];
    foreach (scandir(DATA_DIR) ?: [] as $f) {
        if (preg_match('/^([0-9a-f]{64})\.json$/', $f, $m) !== 1) continue;
        if (time() - $start > MAX_RUN) break;
        $file = DATA_DIR . "/$f";
        $sentFile = DATA_DIR . "/{$m[1]}.sent.json";
        $sub = readJson($file);
        if (!is_string($sub['endpoint'] ?? null) || strpos($sub['endpoint'], 'https://') !== 0 || !is_array($sub['favorites'] ?? null)) continue;
        if (!is_string($sub['keys']['p256dh'] ?? null) || !is_string($sub['keys']['auth'] ?? null)) continue;
        $n['Abos']++;
        $sent = readJson($sentFile);
        $lang = is_string($sub['lang'] ?? null) ? $sub['lang'] : 'en';
        if ($only !== null) $list = in_array($only, $sub['favorites'], true) ? [['id' => $only, 'date' => null]] : [];
        else $list = due($sub['favorites'], $plan, $sent, $now);
        foreach ($list as $x) {
            if ($only !== null && !$really) { $n['gesendet']++; continue; }
            // Test von Hand: eigenes Tag, sonst ersetzt iOS eine noch sichtbare Meldung still
            try { $code = push($sub, message($plan, $x['id'], $lang, $only === null ? '' : "-manuell-$start"), $privatePem, $plan['publicKey']); }
            catch (Throwable $e) { $code = -1; }
            if ($code >= 200 && $code < 300) {
                $n['gesendet']++;
                if ($x['date'] !== null && is_file($file)) {   // Abo inzwischen abgemeldet → keine Merkliste mehr anlegen
                    $sent = array_filter($sent, function ($day) use ($x) { return $day === $x['date']; });   // alte Tage aufräumen
                    $sent[$x['id']] = $x['date'];
                    saveSent($sentFile, $sent);
                }
            } elseif ($code === 404 || $code === 410) {
                foreach ([$file, $sentFile] as $gone) if (is_file($gone)) unlink($gone);
                $n['abgelaufen']++;
                break;
            } else {   // nächster Lauf versucht es wieder, bis der Termin beginnt
                $n['fehlgeschlagen']++;
                echo substr($m[1], 0, 8) . ' ' . parse_url($sub['endpoint'], PHP_URL_HOST) . ": HTTP $code\n";
            }
        }
    }
    $text = $only !== null && !$really ? "Probelauf Space $only, nichts gesendet: " : '';
    foreach ($n as $k => $v) $text .= "$k $v, ";
    return rtrim($text, ', ');
}

if (getenv('PUSH_TEST_LIB') === false) {   // Tests laden nur die Funktionen
    set_error_handler(function (int $no, string $msg, string $file, int $line): bool {
        if (!(error_reporting() & $no)) return false;
        throw new ErrorException($msg, 0, $no, $file, $line);
    }, E_ALL & ~E_DEPRECATED);
    try {
        echo main($argv ?? []), "\n";
    } catch (Throwable $e) {   // Versand insgesamt unmöglich: höchstens eine Mail am Tag
        $what = 'push/send.php: ' . $e->getMessage() . "\n";
        echo $what;
        if (date('Hi') >= '1200' && date('Hi') < '1205') file_put_contents('php://stderr', "makerspac.es $what");
    }
}
