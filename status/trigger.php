<?php
// status/trigger.php — startet die GitHub-Läufe für Status und Push-Meldungen (Netcup-Cron statt cron-job.org; ADR-012)
//
// Aufruf NUR durch Plesk „Geplante Aufgaben“ → „PHP-Skript ausführen“, alle 5 Min, Benachrichtigen „Nur Fehler“. Im Web gesperrt (404).
// Status bei jedem Aufruf, Push-Meldungen jede Viertelstunde. (GitHubs eigener Zeitplan startet nur 4–6 von 96 Läufen am Tag.)
// Token: status/private/token.php mit dem Inhalt  <?php return 'github_pat_…';  (von Hand abgelegt, nicht in Git). Fine-grained, nur dieses
// Repo, nur „Actions: Read and write“: kann Läufe starten, aber weder Code noch Daten ändern.

declare(strict_types=1);

if (isset($_SERVER['REQUEST_METHOD'])) { http_response_code(404); exit; }

const TOKEN_FILE = __DIR__ . '/private/token.php';

function dispatch(string $workflow, string $token): string {
    $test = getenv('TRIGGER_API_URL');   // nur Tests
    $c = curl_init(($test ?: 'https://api.github.com') . "/repos/01msmr/makerspac.es/actions/workflows/$workflow/dispatches");
    curl_setopt_array($c, [
        CURLOPT_RETURNTRANSFER => true, CURLOPT_POST => true, CURLOPT_POSTFIELDS => '{"ref":"main"}',
        CURLOPT_PROTOCOLS => $test ? CURLPROTO_HTTP : CURLPROTO_HTTPS, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 20,
        CURLOPT_USERAGENT => 'makerspac.es status',
        CURLOPT_HTTPHEADER => ['Accept: application/vnd.github+json', 'Content-Type: application/json', "Authorization: Bearer $token"],
    ]);
    $body = curl_exec($c);
    $code = curl_getinfo($c, CURLINFO_HTTP_CODE);
    if (!is_string($body)) return 'Fehler: ' . curl_error($c);
    return $code >= 200 && $code < 300 ? 'ok' : "Fehler: HTTP $code";
}

$minute = (int)(getenv('TRIGGER_MINUTE') ?: date('i'));   // Umgebungsvariable nur für Tests
$token = '';
if (is_file(TOKEN_FILE)) {
    ob_start();   // fehlt in der Datei das <?php, darf ihr Text nicht in Ausgabe oder Mail landen
    try { $token = require TOKEN_FILE; } catch (Throwable $e) { $token = ''; } finally { ob_end_clean(); }
}
$token = is_string($token) ? trim($token) : '';

$result = [];
if (preg_match('/^[A-Za-z0-9_]{20,}$/', $token) !== 1) {
    $result['Token'] = 'Fehler: status/private/token.php fehlt oder ist ungültig';
} else {
    $result['update-status.yml'] = dispatch('update-status.yml', $token);
    if ($minute % 15 < 5) $result['send-push.yml'] = dispatch('send-push.yml', $token);
}
foreach ($result as $what => $r) {
    echo "$what: $r\n";
    if ($r !== 'ok' && $minute < 5) file_put_contents('php://stderr', "makerspac.es status/trigger.php, $what: $r\n");   // höchstens eine Mail je Stunde
}
