<?php
// status/receive.php — nimmt status.json per HTTPS an (ADR-012 C; Netcup-Webspace, kein Framework). Sender: tools/send-status.js (update-status.yml)
//
// POST, Inhalt = status.json, Header X-Status-Time (Unix-Sekunden) und X-Status-Signature = HMAC-SHA-256("status\n<Zeit>\n<Inhalt>") als Hex.
// Schreibt ausschließlich ../status.json, und nur wenn Signatur, Zeitfenster, Aufbau und Alter stimmen; sonst bleibt der Bestand unberührt.
// Schlüssel: status/private/key.php mit dem Inhalt  <?php return '…';  (von Hand abgelegt, nicht in Git), derselbe Wert wie das GitHub-Secret
// STATUS_UPLOAD_KEY. Doppelt geschützt: Ordner per .htaccess gesperrt, und die Datei gäbe beim Aufruf nichts aus. Außerhalb von httpdocs geht nicht (open_basedir).

declare(strict_types=1);

// PHP-Mindestversion 7.1 (Webspace), wie push/subscribe.php — Wächter: tests/status-receive-php.test.js

const KEY_FILE   = __DIR__ . '/private/key.php';
define('TARGET', dirname(__DIR__) . '/status.json');
const MAX_BODY   = 200000;
const MAX_SKEW   = 300;   // Sekunden zwischen Senden und Empfang
const MAX_FUTURE = 600;   // lastUpdate höchstens so weit in der Zukunft
const ISO_TIME   = '/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/';

function reply(int $status, array $body) {   // beendet das Skript
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body);
    exit;
}

// lastUpdate als vergleichbarer Text (immer dasselbe ISO-Format in UTC) oder null, wenn unbrauchbar bzw. in der Zukunft
function stamp($data) {
    $t = is_array($data) && isset($data['stats']) && is_array($data['stats']) ? ($data['stats']['lastUpdate'] ?? null) : null;
    if (!is_string($t) || preg_match(ISO_TIME, $t) !== 1) return null;
    $unix = strtotime($t);
    return $unix === false || $unix > time() + MAX_FUTURE ? null : $t;
}

function validSpaces($data): bool {
    if (!is_array($data) || !isset($data['spaces']) || !is_array($data['spaces']) || count($data['spaces']) === 0) return false;
    foreach ($data['spaces'] as $url => $s) {
        if (preg_match('#^https?://#', (string)$url) !== 1 || !is_array($s) || !array_key_exists('status', $s)) return false;
        if (!is_bool($s['status']) && $s['status'] !== null) return false;
        if (!isset($s['name']) || !is_string($s['name'])) return false;
    }
    return true;
}

set_error_handler(function (int $no, string $msg, string $file, int $line): bool { throw new ErrorException($msg, 0, $no, $file, $line); });

function handle(): void {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') reply(405, ['error' => 'POST only']);
    if (!is_file(KEY_FILE)) reply(503, ['error' => 'no key']);
    ob_start();   // fehlt in der Datei das <?php, darf ihr Text nie in der Antwort landen
    try { $key = require KEY_FILE; } finally { ob_end_clean(); }
    $key = is_string($key) ? trim($key) : '';
    if (strlen($key) < 32) reply(503, ['error' => 'key invalid']);

    $raw = file_get_contents('php://input', false, null, 0, MAX_BODY + 1);
    if ($raw === false || strlen($raw) > MAX_BODY) reply(413, ['error' => 'too large']);

    $time = $_SERVER['HTTP_X_STATUS_TIME'] ?? '';
    $sig  = $_SERVER['HTTP_X_STATUS_SIGNATURE'] ?? '';
    if (preg_match('/^\d{10}$/', $time) !== 1 || !hash_equals(hash_hmac('sha256', "status\n$time\n$raw", $key), $sig)) reply(401, ['error' => 'signature']);
    if (abs(time() - (int)$time) > MAX_SKEW) reply(401, ['error' => 'time']);

    $new = json_decode($raw, true);
    $stamp = stamp($new);
    if ($stamp === null || !validSpaces($new)) reply(422, ['error' => 'content']);

    $lock = fopen(KEY_FILE, 'r');
    flock($lock, LOCK_EX);   // Sperre auf der Schlüsseldatei: keine zusätzliche Datei nötig; endet mit dem Skript
    $oldRaw = is_file(TARGET) ? (string)file_get_contents(TARGET) : '';
    if ($oldRaw === $raw) reply(200, ['ok' => true, 'written' => false]);   // Wiederholung nach verlorener Antwort
    $old = json_decode($oldRaw, true);
    $oldStamp = stamp($old);
    if ($oldStamp !== null && strcmp($stamp, $oldStamp) <= 0) reply(409, ['error' => 'older']);
    if (validSpaces($old) && count($new['spaces']) * 2 < count($old['spaces'])) reply(422, ['error' => 'too few spaces']);

    $tmp = dirname(TARGET) . '/.status-' . bin2hex(random_bytes(6)) . '.tmp';
    try {
        if (file_put_contents($tmp, $raw) !== strlen($raw)) throw new RuntimeException('write');
        chmod($tmp, 0644);
        rename($tmp, TARGET);
    } catch (Throwable $e) {
        if (is_file($tmp)) unlink($tmp);
        throw $e;
    }
    reply(200, ['ok' => true, 'written' => true, 'spaces' => count($new['spaces'])]);
}

try {
    handle();
} catch (Throwable $e) {
    error_log('status/receive.php: ' . $e);
    reply(500, ['error' => 'internal', 'detail' => get_class($e) . ': ' . preg_replace('#/[^\s:()]+#', '…', $e->getMessage())]);   // ohne Serverpfade
}
