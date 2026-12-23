<?php
// status/pull.php — holt status.json bei GitHub ab und überwacht ihr Alter (ADR-012 C/F; Netcup-Webspace, kein Framework)
//
// Quelle: Anhang status.json am Release `status-data` (legt update-status.yml in jedem Lauf ab). Abholen statt Hochladen, weil Netcup
// einzelne GitHub-Runner gar nicht durchlässt (auch nicht per HTTPS); in Gegenrichtung klappt es immer.
// Aufruf: Plesk „Geplante Aufgaben“ → „PHP-Skript ausführen“, alle 5 Min, Benachrichtigen „Nur Fehler“ (Adresse steht nur in Plesk).
//         Auch per Web erlaubt (Prüfung von außen): holt höchstens einmal je Minute und kann nichts anderes als der Cron.
// Fehlerausgabe (= Mail) gibt es nur vom Cron, einmal je Ausfall und nur, wenn der Status INSGESAMT ausfällt: Datei älter als ALERT_MIN
// oder seit ALERT_OK_MIN keine einzige gelungene Abfrage. Einzelne Spaces, Läufe oder Abrufe lösen nie eine Mail aus.

declare(strict_types=1);

// PHP-Mindestversion 7.1 (Webspace), wie push/subscribe.php — Wächter: tests/status-pull-php.test.js

const SOURCE      = 'https://github.com/01msmr/makerspac.es/releases/download/status-data/status.json';
const STATE_FILE  = __DIR__ . '/private/pull.json';   // Ordner per .htaccess gesperrt; zugleich Sperrdatei
define('TARGET', dirname(__DIR__) . '/status.json');
const MAX_BYTES   = 200000;
const MAX_FUTURE  = 600;    // Sekunden, die lastUpdate höchstens in der Zukunft liegen darf
const ALERT_MIN   = 45;     // älter → eine Mail je Ausfall
const ALERT_OK_MIN = 90;    // so lange kein einziger Space erreichbar → ebenso (nachts sind bis zu 60 Min ohne fällige Abfrage normal)
const UNKNOWN_MIN = 120;    // älter → alle „offen“ werden „unbekannt“
const ISO_TIME    = '/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/';

// lastUpdate als vergleichbarer Text (immer dasselbe ISO-Format in UTC) oder null, wenn unbrauchbar bzw. in der Zukunft
function stamp($data, string $field = 'lastUpdate') {
    $t = is_array($data) && isset($data['stats']) && is_array($data['stats']) ? ($data['stats'][$field] ?? null) : null;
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

function download(): string {
    $test = getenv('STATUS_SOURCE_URL');   // nur Tests; über HTTP nicht setzbar
    $proto = $test ? CURLPROTO_HTTP : CURLPROTO_HTTPS;
    $c = curl_init($test ?: SOURCE);
    curl_setopt_array($c, [
        CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 5,
        CURLOPT_PROTOCOLS => $proto, CURLOPT_REDIR_PROTOCOLS => $proto,
        CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 25, CURLOPT_USERAGENT => 'makerspac.es status',
        CURLOPT_NOPROGRESS => false,
        CURLOPT_PROGRESSFUNCTION => function ($c, $total, $loaded) { return $loaded > MAX_BYTES ? 1 : 0; },
    ]);
    $raw = curl_exec($c);
    $code = curl_getinfo($c, CURLINFO_HTTP_CODE);
    if (!is_string($raw)) throw new RuntimeException('Abruf: ' . curl_error($c));
    if ($code !== 200) throw new RuntimeException("Abruf: HTTP $code");
    return $raw;
}

function replaceTarget(string $raw): void {
    $tmp = dirname(TARGET) . '/.status-' . bin2hex(random_bytes(6)) . '.tmp';
    try {
        if (file_put_contents($tmp, $raw) !== strlen($raw)) throw new RuntimeException('Schreiben unvollständig');
        chmod($tmp, 0644);
        rename($tmp, TARGET);   // im selben Ordner: Leser sehen immer eine vollständige Datei
    } catch (Throwable $e) {
        if (is_file($tmp)) unlink($tmp);
        throw $e;
    }
}

function readTarget() {
    return is_file(TARGET) ? json_decode((string)file_get_contents(TARGET), true) : null;
}

// Holt und ersetzt; Rückgabe 'neu' oder 'unverändert', sonst Ausnahme (Bestand bleibt)
function pull(): string {
    $raw = download();
    $new = json_decode($raw, true);
    $stamp = stamp($new);
    if ($stamp === null || !validSpaces($new)) throw new RuntimeException('Inhalt ungültig');
    $old = readTarget();
    $oldStamp = stamp($old);
    if ($oldStamp !== null && strcmp($stamp, $oldStamp) <= 0) return 'unverändert';
    if (validSpaces($old) && count($new['spaces']) * 2 < count($old['spaces'])) throw new RuntimeException('weniger als halb so viele Spaces wie bisher');
    replaceTarget($raw);
    return 'neu';
}

function run(bool $cli): array {
    $h = fopen(STATE_FILE, 'c+');
    if (!flock($h, LOCK_EX | LOCK_NB)) return ['result' => 'läuft bereits'];
    $state = json_decode((string)stream_get_contents($h), true);
    if (!is_array($state)) $state = [];
    if (!$cli && time() - (int)($state['tried'] ?? 0) < 60) return ['result' => 'gerade erst geholt', 'last' => $state['result'] ?? null];
    $state['tried'] = time();

    try {
        $state['result'] = pull();
    } catch (Throwable $e) {
        $state['result'] = 'Fehler: ' . preg_replace('#(?<![:/\w])/[^\s:()]+#', '…', $e->getMessage());   // ohne Serverpfade
    }

    $data = readTarget();
    $stamp = stamp($data);
    $age = $stamp === null ? null : (int)floor((time() - strtotime($stamp)) / 60);
    if ($age !== null && $age > UNKNOWN_MIN && validSpaces($data) && in_array(true, array_column($data['spaces'], 'status'), true)) {
        foreach ($data['spaces'] as $url => $s) if ($s['status'] === true) $data['spaces'][$url]['status'] = null;
        $data['stats']['open'] = 0;
        $data['stats']['unknown'] = count(array_filter($data['spaces'], function ($s) { return $s['status'] === null; }));
        replaceTarget((string)json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));   // lastUpdate bleibt: der nächste echte Stand ist neuer
    }
    $ok = stamp($data, 'lastOk');
    $okAge = $ok === null ? null : (int)floor((time() - strtotime($ok)) / 60);
    $why = '';
    if ($age === null) $why = 'status.json ist unlesbar';
    elseif ($age > ALERT_MIN) $why = "status.json ist $age Min alt";
    elseif ($okAge !== null && $okAge > ALERT_OK_MIN) $why = "seit $okAge Min war kein einziger Space erreichbar";
    $stale = $why !== '';
    if ($cli) {   // nur der Cron meldet und merkt sich die Meldung
        if ($stale && empty($state['alerted'])) {
            fwrite(STDERR, "makerspac.es: $why. Letztes Abholen: {$state['result']}.\nPrüfen: GitHub Actions „push status.json 2 srv“ und den Plesk-Cron status/trigger.php. Bis zur Behebung kommt keine weitere Mail.\n");
        }
        $state['alerted'] = $stale;
    }
    ftruncate($h, 0);
    rewind($h);
    fwrite($h, (string)json_encode($state, JSON_UNESCAPED_UNICODE));
    return ['result' => $state['result'], 'lastUpdate' => $stamp, 'ageMin' => $age, 'cronAlert' => !empty($state['alerted'])];
}

set_error_handler(function (int $no, string $msg, string $file, int $line): bool {
    if (!(error_reporting() & $no)) return false;
    throw new ErrorException($msg, 0, $no, $file, $line);
});
$cli = PHP_SAPI === 'cli' || !isset($_SERVER['REQUEST_METHOD']);
if (!defined('STDERR')) define('STDERR', fopen('php://stderr', 'w'));
if (!$cli) {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
}
try {
    $out = run($cli);
} catch (Throwable $e) {
    error_log('status/pull.php: ' . $e);
    if ($cli && (int)date('i') < 5) fwrite(STDERR, 'makerspac.es status/pull.php: ' . $e->getMessage() . "\n");   // höchstens eine Mail je Stunde
    if (!$cli) http_response_code(500);
    $out = ['result' => 'interner Fehler: ' . get_class($e)];
}
echo json_encode($out, JSON_UNESCAPED_UNICODE), "\n";
