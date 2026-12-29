<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/** Port of main:lib/card.ts. */
final class Card
{
    public static function getPublic(string $businessId): array
    {
        $r = Db::one(
            'SELECT id, name, card_name, card_reward, stamps_required, card_color FROM businesses WHERE id = ?',
            [$businessId],
        );
        if ($r === null) throw new ApiError(404, 'not_found', 'errors.notFound');
        return [
            'businessId' => (string) $r['id'],
            'businessName' => (string) $r['name'],
            'name' => (string) $r['card_name'],
            'reward' => (string) $r['card_reward'],
            'stampsRequired' => (int) $r['stamps_required'],
            'color' => (string) $r['card_color'],
        ] + CardAssets::get($businessId);
    }

    public static function get(string $businessId): array
    {
        $p = self::getPublic($businessId);
        unset($p['businessId'], $p['businessName']);
        return $p;
    }

    public static function update(string $businessId, array $card): array
    {
        // Existence is checked first: MySQL reports 0 affected rows for an UPDATE that changes nothing.
        self::getPublic($businessId);
        Db::run(
            'UPDATE businesses SET card_name = ?, card_reward = ?, stamps_required = ?, card_color = ? WHERE id = ?',
            [$card['name'], $card['reward'], $card['stampsRequired'], $card['color'], $businessId],
        );
        if (array_key_exists('businessName', $card)) Db::run('UPDATE businesses SET name = ? WHERE id = ?', [$card['businessName'], $businessId]);
        if (array_key_exists('icon', $card)) CardAssets::setIcon($businessId, $card['icon']);
        if (array_key_exists('wallpaper', $card)) CardAssets::setWallpaper($businessId, $card['wallpaper']);
        return self::get($businessId);
    }
}
