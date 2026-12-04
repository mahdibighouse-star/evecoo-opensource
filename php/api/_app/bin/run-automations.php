<?php
// Hourly scheduler for welcome / win-back / birthday automations of ALL businesses.
//   php /home/<user>/.../public_html/api/_app/bin/run-automations.php [--now=2026-01-31T09:00:00Z]
// Prints a one-line summary; exit code 0 on success, 1 if any business failed, 2 on a fatal error.
// CLI only: over HTTP it answers 404 and does nothing (Hostinger Agency does not honour .htaccess).
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    if (!headers_sent()) http_response_code(404);
    exit;
}

define('EVECOO', true);
require dirname(__DIR__) . '/src/bootstrap.php';

use Evecoo\ApiError;
use Evecoo\Automations;
use Evecoo\Time;

try {
    $now = Time::nowMs();
    foreach (array_slice($argv ?? [], 1) as $arg) {
        if (str_starts_with($arg, '--now=')) {
            $now = Time::parseNow(substr($arg, 6));
        } else {
            fwrite(STDERR, "usage: run-automations.php [--now=ISO-8601]\n");
            exit(2);
        }
    }
    $r = Automations::runAll($now);
    fwrite(STDOUT, sprintf(
        "automations %s: businesses=%d sent=%d errors=%d\n",
        Time::toIso($now), $r['businesses'], $r['sent'], $r['errors'],
    ));
    exit($r['errors'] > 0 ? 1 : 0);
} catch (ApiError $e) {
    fwrite(STDERR, "error: invalid --now\n");
    exit(2);
} catch (\Throwable $e) {
    error_log('evecoo: ' . get_class($e) . ': ' . $e->getMessage());
    fwrite(STDERR, 'error: ' . get_class($e) . "\n");
    exit(2);
}
