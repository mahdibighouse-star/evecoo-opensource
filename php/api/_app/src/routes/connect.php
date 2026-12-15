<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

// Owner manages keys with a session; other apps use a key ("Authorization: Bearer biome_…").
return [
    App::route('POST', '/api/connect/keys', function (Request $r, array $params): Response {
        $u = Auth::requireUser($r, 'owner');
        return Http::json(Connect::createKey($u['businessId'], Validate::str(Http::readJson($r), 'label', 1, 60)), 201);
    }),
    App::route('GET', '/api/connect/keys', function (Request $r, array $params): Response {
        $u = Auth::requireUser($r, 'owner');
        return Http::json(['keys' => Connect::listKeys($u['businessId'])]);
    }),
    App::route('DELETE', '/api/connect/keys/{id}', function (Request $r, array $params): Response {
        $u = Auth::requireUser($r, 'owner');
        Connect::revokeKey($u['businessId'], (string) $params['id']);
        return new Response(204, null);
    }),
    App::route('POST', '/api/connect/customers', function (Request $r, array $params): Response {
        $biz = Connect::requireKey($r);
        $b = Http::readJson($r);
        return Http::json(Connect::customer($biz, Validate::str($b, 'externalId', 1, 100), Validate::str($b, 'name', 1, 80)));
    }),
    App::route('GET', '/api/connect/customers/{externalId}', function (Request $r, array $params): Response {
        $biz = Connect::requireKey($r);
        return Http::json(Connect::get($biz, (string) $params['externalId']));
    }),
    App::route('POST', '/api/connect/stamps', function (Request $r, array $params): Response {
        $biz = Connect::requireKey($r);
        $b = Http::readJson($r);
        return Http::json(Connect::stamp($biz, Validate::str($b, 'externalId', 1, 100), Validate::str($b, 'orderId', 1, 100)));
    }),
];
