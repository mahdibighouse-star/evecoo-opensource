<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

$pro = static function (Request $r): array {
    $u = Auth::requireUser($r, 'owner');
    Plan::requirePro($u['businessId']);
    return $u;
};

return [
    App::route('GET', '/api/plan', static fn (Request $r, array $params): Response
        => Http::json(Plan::get(Auth::requireUser($r, 'owner')['businessId']))),
    App::route('POST', '/api/plan/request', static fn (Request $r, array $params): Response
        => Http::json(Plan::request(Auth::requireUser($r, 'owner')))),

    // Pro plan only: 403 upgrade_required.
    App::route('GET', '/api/clients', static fn (Request $r, array $params): Response
        => Http::json(Clients::list($pro($r)['businessId']))),
    App::route('PUT', '/api/clients/{id}', static function (Request $r, array $params) use ($pro): Response {
        $u = $pro($r);
        $b = Http::readJson($r);
        Clients::update($u['businessId'], (string) $params['id'], [
            'name' => Validate::str($b, 'name', 1, 80),
            'birthday' => Validate::isoDate($b, 'birthday'),
            'email' => ($b['email'] ?? null) === null ? null : Clients::email($b),
            'marketing' => ($b['marketing'] ?? false) === true,
        ]);
        return new Response(204, null);
    }),
    App::route('DELETE', '/api/clients/{id}', static function (Request $r, array $params) use ($pro): Response {
        Clients::delete($pro($r)['businessId'], (string) $params['id']);
        return new Response(204, null);
    }),
    App::route('POST', '/api/clients/email', static function (Request $r, array $params) use ($pro): Response {
        $u = $pro($r);
        $b = Http::readJson($r);
        $ids = $b['ids'] ?? null;
        if (!is_array($ids) || !array_is_list($ids) || $ids === [] || count($ids) > Clients::MAX_RECIPIENTS || array_filter($ids, 'is_string') !== $ids) {
            throw new ApiError(400, 'validation_error', 'errors.validation.int', ['field' => 'ids', 'min' => 1, 'max' => Clients::MAX_RECIPIENTS]);
        }
        return Http::json(Clients::sendEmail($u, $ids, Validate::str($b, 'subject', 1, 120), Validate::str($b, 'body', 1, 3000)));
    }),

    // From the e-mail footer page and the mail app's one-click button. Same answer for unknown tokens.
    App::route('POST', '/api/public/unsubscribe/{token}', static function (Request $r, array $params): Response {
        RateLimit::hit('unsubscribe_ip', $r->ip);
        Clients::unsubscribe((string) $params['token']);
        return Http::json(['ok' => true]);
    }),

    App::route('GET', '/api/admin/shops', static function (Request $r, array $params): Response {
        Admin::require($r);
        return Http::json(Admin::shops());
    }),
    App::route('GET', '/api/admin/shops/{id}/clients', static function (Request $r, array $params): Response {
        Admin::require($r);
        return Http::json(Clients::list((string) $params['id']));
    }),
    App::route('PUT', '/api/admin/shops/{id}/plan', static function (Request $r, array $params): Response {
        Admin::require($r);
        $plan = Http::readJson($r)['plan'] ?? null;
        if (!in_array($plan, ['free', 'pro'], true)) throw new ApiError(400, 'validation_error', 'errors.validation.string', ['field' => 'plan', 'min' => 1, 'max' => 16]);
        Plan::set((string) $params['id'], $plan);
        return new Response(204, null);
    }),
];
