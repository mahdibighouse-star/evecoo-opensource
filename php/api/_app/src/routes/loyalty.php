<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

return [
    App::route('GET', '/api/card', function (Request $r, array $params): Response {
        $u = Auth::requireUser($r);
        return Http::json(Card::get($u['businessId']));
    }),
    App::route('PUT', '/api/card', function (Request $r, array $params): Response {
        $u = Auth::requireUser($r, 'owner');
        $b = Http::readJson($r);
        $card = [
            'name' => Validate::str($b, 'name', 1, 60),
            'reward' => Validate::str($b, 'reward', 1, 100),
            'stampsRequired' => Validate::int($b, 'stampsRequired', 2, 20),
            'color' => Validate::hexColor($b, 'color'),
        ];
        if (array_key_exists('icon', $b)) {
            $icon = $b['icon'];
            $ok = $icon === null || (is_string($icon) && in_array($icon, CardAssets::ICONS, true))
                || ($icon === CardAssets::CUSTOM && CardAssets::get($u['businessId'])['stampImage'] !== null);
            if (!$ok) throw new ApiError(400, 'validation_error', 'errors.validation.icon', ['field' => 'icon']);
            $card['icon'] = $icon;
        }
        return Http::json(Card::update($u['businessId'], $card));
    }),
    App::route('PUT', '/api/card/image/{kind}', function (Request $r, array $params): Response {
        $u = Auth::requireUser($r, 'owner');
        $kind = (string) $params['kind'];
        if ($kind !== 'logo' && $kind !== 'stamp') throw new ApiError(404, 'not_found', 'errors.notFound');
        $data = CardAssets::validateImage(Http::readJson($r)['data'] ?? null);
        CardAssets::setImage($u['businessId'], $kind, $data);
        if ($kind === 'stamp') CardAssets::setIcon($u['businessId'], CardAssets::CUSTOM);
        return Http::json(Card::get($u['businessId']));
    }),
    App::route('DELETE', '/api/card/image/{kind}', function (Request $r, array $params): Response {
        $u = Auth::requireUser($r, 'owner');
        $kind = (string) $params['kind'];
        if ($kind !== 'logo' && $kind !== 'stamp') throw new ApiError(404, 'not_found', 'errors.notFound');
        CardAssets::setImage($u['businessId'], $kind, null);
        if ($kind === 'stamp' && CardAssets::get($u['businessId'])['icon'] === CardAssets::CUSTOM) {
            CardAssets::setIcon($u['businessId'], null);
        }
        return Http::json(Card::get($u['businessId']));
    }),
    App::route('GET', '/api/public/card/{businessId}', fn (Request $r, array $params): Response
        => Http::json(Card::getPublic((string) $params['businessId']))),
    App::route('POST', '/api/customers', function (Request $r, array $params): Response {
        RateLimit::hit('customer_ip', $r->ip);
        $b = Http::readJson($r);
        $businessId = Validate::str($b, 'businessId', 1, 200);
        $name = Validate::str($b, 'name', 1, 80);
        $birthday = Validate::isoDate($b, 'birthday');
        RateLimit::hit('customer_business', $businessId);
        return Http::json(Loyalty::createCustomer(['businessId' => $businessId, 'name' => $name, 'birthday' => $birthday]), 201);
    }),
    App::route('POST', '/api/stamps', function (Request $r, array $params): Response {
        $u = Auth::requireUser($r);
        $b = Http::readJson($r);
        $id = Validate::str($b, 'customerId', 1, 200);
        $res = Loyalty::addStamp($u['businessId'], $id);
        if (GoogleWallet::enabled()) App::defer(static fn () => GoogleWallet::sync($id));
        return Http::json($res);
    }),
    App::route('POST', '/api/redeem', function (Request $r, array $params): Response {
        $u = Auth::requireUser($r);
        $b = Http::readJson($r);
        $id = Validate::str($b, 'customerId', 1, 200);
        $res = Loyalty::redeem($u['businessId'], $id);
        if (GoogleWallet::enabled()) App::defer(static fn () => GoogleWallet::sync($id));
        return Http::json($res);
    }),
    App::route('GET', '/api/pass/{customerId}/apple', fn (Request $r, array $params): Response
        => Http::json(Pass::build((string) $params['customerId'], 'apple'))),
    App::route('GET', '/api/pass/{customerId}/google', fn (Request $r, array $params): Response
        => Http::json(Pass::build((string) $params['customerId'], 'google'))),
    // ponytail: card design edits (name/colour) don't reach cards already saved; PATCH loyaltyClass on PUT /api/card if needed.
    App::route('GET', '/api/pass/{customerId}/google/save', function (Request $r, array $params): Response {
        if (!GoogleWallet::enabled()) throw new ApiError(503, 'wallet_unavailable', 'errors.internal');
        $url = GoogleWallet::saveUrl((string) $params['customerId']);
        return new Response(302, ['url' => $url], ['Location' => $url]);
    }),
];
