<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

// URL-cron fallback for hosts without a CLI cron. Prefer bin/run-automations.php where a CLI cron exists.
return [
    App::route('POST', '/api/cron/automations', static function (Request $r, array $params): Response {
        $secret = Config::get('cron.secret');
        // Not configured (or too short to be a real secret): the endpoint does not exist.
        if (!is_string($secret) || strlen($secret) < 16) throw new ApiError(404, 'not_found', 'errors.notFound');
        RateLimit::hit('cron_ip', $r->ip);
        $given = $r->header('x-cron-secret');
        if ($given === null || !hash_equals($secret, $given)) throw new ApiError(401, 'unauthorized', 'errors.unauthorized');
        return Http::json(Automations::runAll(Time::nowMs()));
    }),
];
