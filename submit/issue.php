<?php
// submit/issue.php — Einsendungen aus dem Formular OHNE GitHub-Konto: legt daraus ein Issue an (Netcup-Webspace, kein Framework).
//
// GET   → {"waiting": n}   reicht dabei Wartende nach (nur hier: ein Absender wartet nie auf Älteres); n = was noch nicht bei GitHub ist (Admin, Reiter „Probleme“)
// POST  (JSON) {"id": 12|null, "fields": [{"label","value","old"?}], "workshops": [{"name","checked"}]|null,
//               "workshopsSubmitted": bool, "elapsed": ms, "hp": ""}
//
// Antwort: 201 = Issue angelegt, 202 = angenommen und vorgemerkt (Schlüssel fehlt/abgelaufen oder GitHub gestört): private/queue/*.json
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
const MAX_WORKSHOP    = 40;
const MAX_TITLE       = 200;   // GitHub lehnt über 256 ab: der Eintrag bliebe für immer vorgemerkt
const MIN_FILL_MS     = 3000;
const PER_IP_HOUR     = 5;
const PER_DAY         = 40;
const QUEUE_DIR       = PRIVATE_DIR . '/queue';
const MAX_QUEUE       = 200;
const FLUSH_AT_ONCE   = 3;
const ALLOWED_ORIGINS = ['https://makerspac.es', 'https://www.makerspac.es'];
const LABELS = ['Style', 'Name', 'Website (URL)', 'Link display text', 'Country', 'City', 'Postal code', 'Street', 'Street number', 'Address addition', 'Latitude', 'Longitude',
    'Weekly open day (optional)', 'Weekly open time (optional)',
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

/**
 * DIE Regel für jeden eingesendeten Text (Werte, Werkstatt-Namen, Titel): eine Zeile, Buchstaben aller Sprachen,
 * kein HTML, keine Diff-Zeichen, keine @-Erwähnung; nur die Länge unterscheidet sich. null = ungültig
 */
function clean($v, int $max = MAX_VALUE) {
    if (!is_string($v) || strlen($v) > MAX_VALUE * 4) return null;
    $v = preg_replace('/[\x00-\x1F\x7F]+/', ' ', $v);
    $v = str_replace(['<', '>', '~~', '**', '`', '→'], '', $v);
    $v = preg_replace('/@(?=[A-Za-z0-9])/', "@\u{200B}", $v);
    if (preg_match('//u', $v) !== 1) return null;
    $v = trim($v);
    preg_match('/^.{0,' . $max . '}/u', $v, $m);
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
            $label = is_array($w) ? clean($w['name'] ?? null, MAX_WORKSHOP) : null;
            if ($label === null || $label === '') return null;
            $lines[] = '- [' . (!empty($w['checked']) ? 'x' : ' ') . '] ' . $label;
        }
        if ($lines) $parts[] = "### Workshop types (optional)\n\n" . implode("\n", $lines);
    }
    if ($id === null) {
        if ($name === '') return null;
        $parts[] = "### Workshops submitted\n\n" . (!empty($in['workshopsSubmitted']) ? 'yes' : 'no');
        return [clean("neuer Makerspace: $name", MAX_TITLE), implode("\n\n", $parts)];
    }
    if (count($parts) < 3) return null;   // nur Hinweis und ID: nichts geändert
    $title = clean($in['name'] ?? '');
    return [clean("update makerspace: " . ($title !== null && $title !== '' ? $title : $name), MAX_TITLE) . " (ID $id)", implode("\n\n", $parts)];
}

/** @return array{number:int,url:string}|int angelegtes Issue, sonst der HTTP-Code von GitHub (0 = nicht erreicht) */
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
    if ($code !== 201 || !is_int($j['number'] ?? null)) { error_log("submit/issue.php: GitHub HTTP $code"); return (int)$code; }
    return ['number' => $j['number'], 'url' => (string)($j['html_url'] ?? '')];
}

/** @return string[] Dateien der Wartenden, älteste zuerst */
function waiting(): array {
    $files = glob(QUEUE_DIR . '/*.json') ?: [];
    sort($files);
    return $files;
}

/** Vormerken, bis GitHub wieder annimmt; false = nicht gespeichert */
function enqueue(string $title, string $body): bool {
    if (!is_dir(QUEUE_DIR) && !mkdir(QUEUE_DIR, 0700, true)) return false;
    if (count(waiting()) >= MAX_QUEUE) return false;
    $file = QUEUE_DIR . '/' . gmdate('YmdHis') . '-' . bin2hex(random_bytes(4));
    return file_put_contents("$file.tmp", json_encode([$title, $body])) !== false && rename("$file.tmp", "$file.json");
}

/**
 * Wartende nachreichen (wenige je Aufruf; die Sperre verhindert doppelte Issues). Lehnt GitHub einen Eintrag selbst ab (422),
 * rückt er ans Ende („z-“ sortiert hinter den Daten) und hält die anderen nicht auf; sonst ist beim ersten Fehlschlag Schluss
 */
function flush_queue(string $token) {
    if ($token === '' || !waiting()) return;
    $lock = fopen(PRIVATE_DIR . '/queue.lock', 'c');
    if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) return;
    foreach (array_slice(waiting(), 0, FLUSH_AT_ONCE) as $file) {
        $entry = json_decode((string)file_get_contents($file), true);
        $res = isset($entry[0], $entry[1]) ? create($token, $entry[0], $entry[1]) : 422;   // unlesbar: ebenfalls ans Ende
        if (is_array($res)) { unlink($file); continue; }
        if ($res !== 422) break;
        if (strpos(basename($file), 'z-') !== 0) rename($file, QUEUE_DIR . '/z-' . basename($file));
    }
    fclose($lock);
}

function handle() {
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    $token = token();
    if ($method === 'GET') {
        flush_queue($token);
        reply(200, ['waiting' => count(waiting())]);
    }
    if ($method !== 'POST') reply(405, ['error' => 'method']);
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && !in_array($origin, ALLOWED_ORIGINS, true)) reply(403, ['error' => 'origin']);
    if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) reply(415, ['error' => 'type']);
    $raw = file_get_contents('php://input', false, null, 0, MAX_BODY + 1);
    if ($raw === false || strlen($raw) > MAX_BODY) reply(413, ['error' => 'too large']);
    $in = json_decode($raw, true);
    if (!is_array($in) || ($in['hp'] ?? '') !== '' || !is_int($in['elapsed'] ?? null) || $in['elapsed'] < MIN_FILL_MS) reply(400, ['error' => 'rejected']);
    $issue = issue($in);
    if ($issue === null) reply(400, ['error' => 'fields']);
    if (!allowed($_SERVER['REMOTE_ADDR'] ?? '', time())) reply(429, ['error' => 'limit']);
    $created = $token === '' ? null : create($token, $issue[0], $issue[1]);
    if (is_array($created)) reply(201, ['ok' => true, 'number' => $created['number']]);
    if (!enqueue($issue[0], $issue[1])) reply(502, ['error' => 'github']);
    reply(202, ['ok' => true, 'queued' => true]);
}

set_error_handler(function (int $no, string $msg, string $file, int $line): bool { throw new ErrorException($msg, 0, $no, $file, $line); });
try {
    handle();
} catch (Throwable $e) {
    error_log('submit/issue.php: ' . $e);
    reply(500, ['error' => 'internal']);
}
