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
        if (array_key_exists('businessName', $b)) $card['businessName'] = Validate::str($b, 'businessName', 1, 100);
        if (array_key_exists('icon', $b)) {
            $icon = $b['icon'];
            $ok = $icon === null || (is_string($icon) && in_array($icon, CardAssets::ICONS, true))
                || ($icon === CardAssets::CUSTOM && CardAssets::get($u['businessId'])['stampImage'] !== null);
            if (!$ok) throw new ApiError(400, 'validation_error', 'errors.validation.icon', ['field' => 'icon']);
            $card['icon'] = $icon;
        }
        if (array_key_exists('wallpaper', $b)) {
            $w = $b['wallpaper'];
            $ok = $w === null || (is_string($w) && in_array($w, CardAssets::WALLPAPERS, true))
                || ($w === CardAssets::CUSTOM && CardAssets::get($u['businessId'])['wallpaperImage'] !== null);
            if (!$ok) throw new ApiError(400, 'validation_error', 'errors.validation.wallpaper', ['field' => 'wallpaper']);
            $card['wallpaper'] = $w;
        }
        $res = Card::update($u['businessId'], $card);
        GoogleWallet::deferClassSync($u['businessId']);
        return Http::json($res);
    }),
    App::route('PUT', '/api/card/image/{kind}', function (Request $r, array $params): Response {
        $u = Auth::requireUser($r, 'owner');
        $kind = (string) $params['kind'];
        if (!in_array($kind, ['logo', 'stamp', 'wallpaper'], true)) throw new ApiError(404, 'not_found', 'errors.notFound');
        $data = CardAssets::validateImage(Http::readJson($r)['data'] ?? null);
        CardAssets::setImage($u['businessId'], $kind, $data);
        if ($kind === 'stamp') CardAssets::setIcon($u['businessId'], CardAssets::CUSTOM);
        if ($kind === 'wallpaper') CardAssets::setWallpaper($u['businessId'], CardAssets::CUSTOM);
        GoogleWallet::deferClassSync($u['businessId']);
        return Http::json(Card::get($u['businessId']));
    }),
    App::route('DELETE', '/api/card/image/{kind}', function (Request $r, array $params): Response {
        $u = Auth::requireUser($r, 'owner');
        $kind = (string) $params['kind'];
        if (!in_array($kind, ['logo', 'stamp', 'wallpaper'], true)) throw new ApiError(404, 'not_found', 'errors.notFound');
        CardAssets::setImage($u['businessId'], $kind, null);
        $a = CardAssets::get($u['businessId']);
        if ($kind === 'stamp' && $a['icon'] === CardAssets::CUSTOM) CardAssets::setIcon($u['businessId'], null);
        if ($kind === 'wallpaper' && $a['wallpaper'] === CardAssets::CUSTOM) CardAssets::setWallpaper($u['businessId'], null);
        GoogleWallet::deferClassSync($u['businessId']);
        return Http::json(Card::get($u['businessId']));
    }),
    // Images Google Wallet downloads for the shop's card (it needs public URLs, not data URLs).
    App::route('GET', '/api/public/card/{businessId}/{file}', function (Request $r, array $params): Response {
        $bytes = WalletArt::render(Card::getPublic((string) $params['businessId']), (string) $params['file']);
        if ($bytes === null) throw new ApiError(404, 'not_found', 'errors.notFound');
        return new Response(200, null, ['Content-Type' => 'image/png', 'Cache-Control' => 'public, max-age=86400'], $bytes);
    }),
    App::route('GET', '/api/public/card/{businessId}', fn (Request $r, array $params): Response
        => Http::json(Card::getPublic((string) $params['businessId']))),
    App::route('POST', '/api/customers', function (Request $r, array $params): Response {
        RateLimit::hit('customer_ip', $r->ip);
        $b = Http::readJson($r);
        $businessId = Validate::str($b, 'businessId', 1, 200);
        $name = Validate::str($b, 'name', 1, 80);
        $birthday = Validate::isoDate($b, 'birthday');
        $email = ($b['email'] ?? null) === null ? null : Clients::email($b);
        RateLimit::hit('customer_business', $businessId);
        return Http::json(Loyalty::createCustomer([
            'businessId' => $businessId, 'name' => $name, 'birthday' => $birthday, 'email' => $email, 'marketing' => $b['marketing'] ?? false,
        ]), 201);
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
    App::route('GET', '/api/pass/{customerId}/google/save', function (Request $r, array $params): Response {
        if (!GoogleWallet::enabled()) throw new ApiError(503, 'wallet_unavailable', 'errors.internal');
        $url = GoogleWallet::saveUrl((string) $params['customerId']);
        return new Response(302, ['url' => $url], ['Location' => $url]);
    }),
];
