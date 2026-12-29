<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/**
 * Card branding: logo, stamp icon (library name or "custom") and the owner's own stamp image.
 * Images are small data URLs (resized in the browser) stored in the database, never as files: Hostinger Agency
 * ignores .htaccess, so an uploaded file in public_html could be executed. They are only ever rendered via <img src>.
 */
final class CardAssets
{
    /** Mirrors STAMP_NAMES in components/illustration/stamps.ts. */
    public const ICONS = [
        'kebab', 'coffee', 'croissant', 'bread', 'pizza', 'burger', 'sushi', 'boba', 'icecream',
        'scissors', 'nail', 'lipstick', 'flower', 'carwash', 'paw', 'star',
    ];
    public const CUSTOM = 'custom';
    /** Mirrors WALLPAPERS in lib/card-look.ts; art from scripts/gen-wallpapers.mjs. 'none' = plain colour. */
    public const WALLPAPERS = [
        'waves', 'silk', 'marble', 'leather', 'coffee', 'flowers', 'leaves', 'zellige', 'wood',
        'foil', 'dunes', 'lights', 'none',
    ];
    public const DEFAULT_WALLPAPER = 'waves';
    /** Decoded bytes; base64 of this fits the 64 KB JSON body limit. */
    public const MAX_BYTES = 45000;

    private const COLUMNS = ['logo' => 'logo', 'stamp' => 'stamp_image'];

    /** Returns the data URL unchanged when it is a real PNG/JPEG/WebP within MAX_BYTES; 400 otherwise. */
    public static function validateImage(mixed $dataUrl, string $field = 'data'): string
    {
        $bad = static fn (): ApiError => new ApiError(400, 'validation_error', 'errors.validation.image', ['field' => $field]);
        if (!is_string($dataUrl) || strlen($dataUrl) > 70000
            || preg_match('#^data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$#D', $dataUrl, $m) !== 1) {
            throw $bad();
        }
        $bytes = base64_decode($m[2], true);
        if ($bytes === false || $bytes === '' || strlen($bytes) > self::MAX_BYTES) throw $bad();
        $ok = match ($m[1]) {
            'png' => str_starts_with($bytes, "\x89PNG\r\n\x1a\n"),
            'jpeg' => str_starts_with($bytes, "\xff\xd8\xff"),
            'webp' => str_starts_with($bytes, 'RIFF') && substr($bytes, 8, 4) === 'WEBP',
        };
        if (!$ok) throw $bad();
        return $dataUrl;
    }

    /** @return array{icon:?string,logo:?string,stampImage:?string,wallpaper:?string,wallpaperImage:?string} */
    public static function get(string $businessId): array
    {
        $r = Db::one('SELECT stamp_icon, logo, stamp_image FROM card_assets WHERE business_id = ?', [$businessId]);
        $w = Db::one('SELECT wallpaper, image FROM card_wallpapers WHERE business_id = ?', [$businessId]);
        return [
            'icon' => $r['stamp_icon'] ?? null,
            'logo' => $r['logo'] ?? null,
            'stampImage' => $r['stamp_image'] ?? null,
            // A retired library name reads as the default, so the owner can still save the card.
            'wallpaper' => in_array($w['wallpaper'] ?? null, [...self::WALLPAPERS, self::CUSTOM], true) ? $w['wallpaper'] : null,
            'wallpaperImage' => $w['image'] ?? null,
        ];
    }

    /** $kind: 'logo' | 'stamp' | 'wallpaper'; null removes it. Caller validates the image. */
    public static function setImage(string $businessId, string $kind, ?string $dataUrl): void
    {
        if ($kind === 'wallpaper') {
            Db::insertIgnore('card_wallpapers', ['business_id' => $businessId]);
            Db::run('UPDATE card_wallpapers SET image = ? WHERE business_id = ?', [$dataUrl, $businessId]);
            return;
        }
        $col = self::COLUMNS[$kind] ?? throw new \InvalidArgumentException('bad kind');
        self::ensureRow($businessId);
        Db::run("UPDATE card_assets SET $col = ?, updated_at = ? WHERE business_id = ?", [$dataUrl, Time::nowIso(), $businessId]);
    }

    public static function setIcon(string $businessId, ?string $icon): void
    {
        self::ensureRow($businessId);
        Db::run('UPDATE card_assets SET stamp_icon = ?, updated_at = ? WHERE business_id = ?', [$icon, Time::nowIso(), $businessId]);
    }

    public static function setWallpaper(string $businessId, ?string $name): void
    {
        Db::insertIgnore('card_wallpapers', ['business_id' => $businessId]);
        Db::run('UPDATE card_wallpapers SET wallpaper = ? WHERE business_id = ?', [$name, $businessId]);
    }

    private static function ensureRow(string $businessId): void
    {
        Db::insertIgnore('card_assets', ['business_id' => $businessId, 'updated_at' => Time::nowIso()]);
    }
}
