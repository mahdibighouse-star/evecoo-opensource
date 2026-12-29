<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

// Ports of main:app/api/{auth/signup,auth/login,auth/me,staff,health}/route.ts, plus logout and password flows.
return [
    App::route('POST', '/api/auth/signup', static function (Request $r, array $params): Response {
        RateLimit::hit('signup_ip', $r->ip);
        $b = Http::readJson($r);
        $input = [
            'email' => Validate::email($b, 'email'),
            'password' => Validate::newPassword($b),
            'businessName' => Validate::str($b, 'businessName', 1, 100),
        ];
        return Http::json(Accounts::signup($input, I18n::fromRequest($r)), 201);
    }),

    App::route('POST', '/api/auth/login', static function (Request $r, array $params): Response {
        RateLimit::hit('login_ip', $r->ip);
        $b = Http::readJson($r);
        $input = ['email' => Validate::str($b, 'email', 1, 254), 'password' => Validate::anyPassword($b)];
        return Http::json(Accounts::login($input));
    }),

    App::route('GET', '/api/auth/google', static fn (Request $r, array $params): Response
        => Http::json(['clientId' => GoogleLogin::clientId()])),

    // 409 google_password_required / google_business_required: repeat the call with that field added.
    App::route('POST', '/api/auth/google', static function (Request $r, array $params): Response {
        RateLimit::hit('login_ip', $r->ip);
        $b = Http::readJson($r);
        return Http::json(GoogleLogin::login(
            Validate::str($b, 'credential', 1, 4096),
            Validate::str($b, 'nonce', 16, 200),
            isset($b['password']) ? Validate::anyPassword($b) : null,
            isset($b['businessName']) ? Validate::str($b, 'businessName', 1, 100) : null,
            $r,
        ));
    }),

    App::route('GET', '/api/auth/me', static function (Request $r, array $params): Response {
        $u = Auth::requireUser($r);
        return Http::json([
            'email' => $u['email'], 'role' => $u['role'], 'businessId' => $u['businessId'], 'businessName' => $u['businessName'],
        ] + (Admin::is($u) ? ['admin' => true] : []));
    }),

    App::route('POST', '/api/staff', static function (Request $r, array $params): Response {
        $u = Auth::requireUser($r, 'owner');
        $b = Http::readJson($r);
        $input = ['email' => Validate::email($b, 'email'), 'password' => Validate::newPassword($b)];
        return Http::json(Accounts::createStaff($u, $input), 201);
    }),

    App::route('GET', '/api/staff', static function (Request $r, array $params): Response {
        $u = Auth::requireUser($r, 'owner');
        return Http::json(Accounts::listStaff($u['businessId']));
    }),

    App::route('POST', '/api/auth/logout', static function (Request $r, array $params): Response {
        Auth::requireUser($r);
        Auth::revokeSession((string) Auth::bearerHash($r));
        return new Response(204, null);
    }),

    App::route('POST', '/api/auth/logout-all', static function (Request $r, array $params): Response {
        $u = Auth::requireUser($r);
        Auth::revokeAllSessions($u['id']);
        return new Response(204, null);
    }),

    // Always 202 for a well-formed email, whether or not an account exists (no enumeration).
    App::route('POST', '/api/auth/password/forgot', static function (Request $r, array $params): Response {
        RateLimit::hit('forgot_ip', $r->ip);
        $b = Http::readJson($r);
        Passwords::forgot(Validate::email($b, 'email'));
        return Http::json(['ok' => true], 202);
    }),

    App::route('POST', '/api/auth/password/reset', static function (Request $r, array $params): Response {
        RateLimit::hit('reset_ip', $r->ip);
        $b = Http::readJson($r);
        $token = Validate::str($b, 'token', 1, 200);
        $password = Validate::newPassword($b);
        Passwords::reset($token, $password);
        return Http::json(['ok' => true]);
    }),

    App::route('POST', '/api/auth/password/change', static function (Request $r, array $params): Response {
        $u = Auth::requireUser($r);
        RateLimit::hit('password_change', 'user:' . $u['id']);
        $b = Http::readJson($r);
        $current = Validate::anyPassword($b, 'current');
        $password = Validate::newPassword($b);
        Passwords::change($u, (string) Auth::bearerHash($r), $current, $password);
        return Http::json(['ok' => true]);
    }),

    App::route('GET', '/api/health', static fn (Request $r, array $params): Response => Http::json(['ok' => true])),
];
