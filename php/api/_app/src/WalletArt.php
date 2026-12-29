<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/**
 * PNGs for Google Wallet, drawn from the shop's own card: "logo.png" (square; Google crops it to a circle) and
 * "hero.png" (1032x336 banner: wallpaper on the card colour, or the owner's photo).
 * Null when the shop has nothing to draw or the server has no GD; the wallet card then goes without that image.
 */
final class WalletArt
{
    private const HERO_W = 1032;
    private const HERO_H = 336;
    private const LOGO = 660;

    public static function render(array $card, string $file): ?string
    {
        if (!self::available($card, $file)) return null;
        return $file === 'logo.png' ? self::logo((string) $card['logo']) : self::hero($card);
    }

    public static function available(array $card, string $file): bool
    {
        if (!function_exists('imagecreatefromstring')) return false;
        return match ($file) {
            'logo.png' => $card['logo'] !== null,
            'hero.png' => $card['wallpaper'] !== 'none',
            default => false,
        };
    }

    private static function logo(string $dataUrl): ?string
    {
        $src = self::decode($dataUrl);
        if ($src === null) return null;
        $im = self::canvas(self::LOGO, self::LOGO, '#FFFFFF');
        // The logo's corners must stay inside the circle Google cuts out.
        $w = imagesx($src);
        $h = imagesy($src);
        $k = self::LOGO * 0.94 / hypot($w, $h);
        self::place($im, $src, $w * $k, $h * $k);
        return self::png($im);
    }

    private static function hero(array $card): ?string
    {
        $im = self::canvas(self::HERO_W, self::HERO_H, (string) $card['color']);
        $src = null;
        if ($card['wallpaper'] === CardAssets::CUSTOM) {
            $src = $card['wallpaperImage'] === null ? null : self::decode((string) $card['wallpaperImage']);
        } else {
            $name = in_array($card['wallpaper'], CardAssets::WALLPAPERS, true) ? $card['wallpaper'] : CardAssets::DEFAULT_WALLPAPER;
            $bytes = @file_get_contents(dirname(__DIR__) . '/wallpapers/' . $name . '.png');
            $src = $bytes === false ? null : (@imagecreatefromstring($bytes) ?: null);
        }
        if ($src === null) return null;
        $k = max(self::HERO_W / imagesx($src), self::HERO_H / imagesy($src));
        self::place($im, $src, imagesx($src) * $k, imagesy($src) * $k);
        return self::png($im);
    }

    private static function decode(string $dataUrl): ?\GdImage
    {
        $bytes = base64_decode((string) substr($dataUrl, (int) strpos($dataUrl, ',') + 1), true);
        if ($bytes === false) return null;
        // A tiny file can declare huge dimensions; refuse before GD allocates the pixels.
        $size = @getimagesizefromstring($bytes);
        if ($size === false || $size[0] < 1 || $size[1] < 1 || $size[0] * $size[1] > 4_000_000) return null;
        return @imagecreatefromstring($bytes) ?: null;
    }

    private static function canvas(int $w, int $h, string $hex): \GdImage
    {
        $im = imagecreatetruecolor($w, $h);
        $rgb = (int) hexdec(substr($hex, 1));
        imagefilledrectangle($im, 0, 0, $w, $h, (int) imagecolorallocate($im, ($rgb >> 16) & 255, ($rgb >> 8) & 255, $rgb & 255));
        return $im;
    }

    /** Draws $src centred at the given size, blending transparency. */
    private static function place(\GdImage $im, \GdImage $src, float $w, float $h): void
    {
        imagepalettetotruecolor($src);
        $w = max(1, (int) round($w));
        $h = max(1, (int) round($h));
        imagecopyresampled($im, $src, intdiv(imagesx($im) - $w, 2), intdiv(imagesy($im) - $h, 2), 0, 0, $w, $h, imagesx($src), imagesy($src));
    }

    private static function png(\GdImage $im): string
    {
        ob_start();
        imagepng($im, null, 6);
        return (string) ob_get_clean();
    }
}
