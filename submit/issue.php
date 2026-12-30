<?php
// submit/issue.php — Einsendungen aus dem Formular OHNE GitHub-Konto: legt daraus ein Issue an (Netcup-Webspace, kein Framework).
//
// GET   → {"ready": true|false}   ob ein Schlüssel hinterlegt ist; sonst bleibt das Formular beim GitHub-Tab
// POST  (JSON) {"id": 12|null, "fields": [{"label","value","old"?}], "workshops": [{"name","checked"}]|null,
//               "workshopsSubmitted": bool, "elapsed": ms, "hp": ""}
//
// Der Aufrufer liefert nie freien Text für Titel oder Aufbau: beides entsteht hier. Das Issue bekommt NUR das Label „anonym“ —
// add-space/update-space (starten den PR-Workflow) setzt erst ein Mensch nach der Prüfung.
// Schlüssel: submit/private/token.php mit  <?php return 'github_pat_…';  (von Hand abgelegt, nicht in Git). Fine-grained,
// nur dieses Repository, nur „Issues: Read and write“.

declare(strict_types=1);

// PHP-Mindestversion 7.1 (Webspace), wie push/subscribe.php

const PRIVATE_DIR     = __DIR__ . '/private';
const MAX_BODY        = 8192;
const MAX_VALUE       = 300;
const MIN_FILL_MS     = 3000;
const PER_IP_HOUR     = 5;
const PER_DAY         = 40;
const ALLOWED_ORIGINS = ['https://makerspac.es', 'https://www.makerspac.es'];
const LABELS = ['Name', 'Country', 'City', 'Postal code', 'Street', 'Street number', 'Address addition', 'Latitude', 'Longitude',
    'Style', 'Website (URL)', 'Link display text', 'Weekly open day (optional)', 'Weekly open time (optional)',
    'SpaceAPI Endpoint (optional)', 'Event calendar URL (optional)', 'Founded (optional)', 'Space closed (optional)'];

function reply(int $status, array $body) {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body);
    exit;
}

function token(): string {
    $file = PRIVATE_DIR . '/token.php';
    if (!is_file($file)) return '';
    ob_start();
    try { $t = require $file; } catch (Throwable $e) { $t = ''; } finally { ob_end_clean(); }
    return is_string($t) && preg_match('/^[A-Za-z0-9_]{20,}$/', trim($t)) === 1 ? trim($t) : '';
}

/** Eine Zeile reiner Text: kein HTML, keine Diff-Zeichen, keine @-Erwähnung. null = ungültig */
function clean($v) {
    if (!is_string($v) || strlen($v) > MAX_VALUE * 4) return null;
    $v = preg_replace('/[\x00-\x1F\x7F]+/', ' ', $v);
    $v = str_replace(['<', '>', '~~', '**', '`', '→'], '', $v);
    $v = preg_replace('/@(?=[A-Za-z0-9])/', "@\u{200B}", $v);
    if (preg_match('//u', $v) !== 1) return null;
    $v = trim($v);
    preg_match('/^.{0,' . MAX_VALUE . '}/u', $v, $m);
    return $m[0];
}

/** Zähler je Absender (nur Prüfsumme der IP, Stunde) und je Tag; false = Grenze erreicht */
function allowed(string $ip, int $now): bool {
    $h = fopen(PRIVATE_DIR . '/rate.json', 'c+');
    if (!$h || !flock($h, LOCK_EX)) return false;
    $all = json_decode((string)stream_get_contents($h), true);
    $all = array_values(array_filter(is_array($all) ? $all : [], function ($e) use ($now) { return $e['t'] > $now - 86400; }));
    $who = substr(hash('sha256', $ip . '|' . gmdate('Y-m-d', $now)), 0, 16);
    $mine = array_filter($all, function ($e) use ($who, $now) { return $e['w'] === $who && $e['t'] > $now - 3600; });
    $ok = count($all) < PER_DAY && count($mine) < PER_IP_HOUR;
    if ($ok) $all[] = ['w' => $who, 't' => $now];
    ftruncate($h, 0); rewind($h); fwrite($h, json_encode($all)); fclose($h);
    return $ok;
}

/** @return array{0:string,1:string}|null Titel und Text des Issues */
function issue(array $in) {
    $id = $in['id'] ?? null;
    if ($id !== null && (!is_int($id) || $id < 1 || $id > 999999)) return null;
    $fields = $in['fields'] ?? null;
    if (!is_array($fields) || count($fields) > count(LABELS)) return null;
    $parts = ["> ⚠️ Anonyme Einsendung über das Formular (ohne GitHub-Konto) – Angaben ungeprüft."];
    if ($id !== null) $parts[] = "### Existing ID\n\n$id";
    $seen = [];
    $name = '';
    foreach ($fields as $f) {
        $label = is_array($f) ? ($f['label'] ?? null) : null;
        if (!in_array($label, LABELS, true) || isset($seen[$label])) return null;
        $value = clean($f['value'] ?? '');
        $old = clean($f['old'] ?? '');
        if ($value === null || $old === null) return null;
        if ($label === 'Name') $name = $value;
        $seen[$label] = true;
        if ($id === null) $parts[] = "### $label\n\n" . ($value !== '' ? $value : '_No response_');
        elseif ($value !== $old) $parts[] = "### $label\n\n~~" . ($old !== '' ? $old : '_empty_') . '~~ → **' . ($value !== '' ? $value : '_empty_') . '**';
    }
    $workshops = $in['workshops'] ?? null;
    if (is_array($workshops)) {
        if (count($workshops) > 60) return null;
        $lines = [];
        foreach ($workshops as $w) {
            if (!is_array($w) || !is_string($w['name'] ?? null) || preg_match('#^[A-Za-z0-9 .&/()+-]{1,40}$#', $w['name']) !== 1) return null;
            $lines[] = '- [' . (!empty($w['checked']) ? 'x' : ' ') . '] ' . $w['name'];
        }
        if ($lines) $parts[] = "### Workshop types (optional)\n\n" . implode("\n", $lines);
    }
    if ($id === null) {
        if ($name === '') return null;
        $parts[] = "### Workshops submitted\n\n" . (!empty($in['workshopsSubmitted']) ? 'yes' : 'no');
        return ["neuer Makerspace: $name", implode("\n\n", $parts)];
    }
    if (count($parts) < 3) return null;   // nur Hinweis und ID: nichts geändert
    $title = clean($in['name'] ?? '');
    return ["update makerspace: " . ($title !== null && $title !== '' ? $title : $name) . " (ID $id)", implode("\n\n", $parts)];
}

/** @return array{number:int,url:string}|null */
function create(string $token, string $title, string $body) {
    $test = getenv('SUBMIT_API_URL');   // nur Tests
    $c = curl_init(($test ?: 'https://api.github.com') . '/repos/01msmr/makerspac.es/issues');
    curl_setopt_array($c, [
        CURLOPT_RETURNTRANSFER => true, CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode(['title' => $title, 'body' => $body, 'labels' => ['anonym']]),
        CURLOPT_PROTOCOLS => $test ? CURLPROTO_HTTP : CURLPROTO_HTTPS, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 20,
        CURLOPT_USERAGENT => 'makerspac.es submit',
        CURLOPT_HTTPHEADER => ['Accept: application/vnd.github+json', 'Content-Type: application/json', "Authorization: Bearer $token"],
    ]);
    $res = curl_exec($c);
    $code = curl_getinfo($c, CURLINFO_HTTP_CODE);
    $j = is_string($res) ? json_decode($res, true) : null;
    if ($code !== 201 || !is_int($j['number'] ?? null)) { error_log("submit/issue.php: GitHub HTTP $code"); return null; }
    return ['number' => $j['number'], 'url' => (string)($j['html_url'] ?? '')];
}

function handle() {
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    $token = token();
    if ($method === 'GET') reply(200, ['ready' => $token !== '']);
    if ($method !== 'POST') reply(405, ['error' => 'method']);
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && !in_array($origin, ALLOWED_ORIGINS, true)) reply(403, ['error' => 'origin']);
    if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) reply(415, ['error' => 'type']);
    if ($token === '') reply(503, ['error' => 'off']);
    $raw = file_get_contents('php://input', false, null, 0, MAX_BODY + 1);
    if ($raw === false || strlen($raw) > MAX_BODY) reply(413, ['error' => 'too large']);
    $in = json_decode($raw, true);
    if (!is_array($in) || ($in['hp'] ?? '') !== '' || !is_int($in['elapsed'] ?? null) || $in['elapsed'] < MIN_FILL_MS) reply(400, ['error' => 'rejected']);
    $issue = issue($in);
    if ($issue === null) reply(400, ['error' => 'fields']);
    if (!allowed($_SERVER['REMOTE_ADDR'] ?? '', time())) reply(429, ['error' => 'limit']);
    $created = create($token, $issue[0], $issue[1]);
    if ($created === null) reply(502, ['error' => 'github']);
    reply(201, ['ok' => true, 'number' => $created['number']]);
}

set_error_handler(function (int $no, string $msg, string $file, int $line): bool { throw new ErrorException($msg, 0, $no, $file, $line); });
try {
    handle();
} catch (Throwable $e) {
    error_log('submit/issue.php: ' . $e);
    reply(500, ['error' => 'internal']);
}
