<?php
declare(strict_types=1);

namespace Evecoo\Tests\Loyalty;

use Evecoo\ApiError;
use Evecoo\CardAssets;
use Evecoo\Tests\Support\TestCase;

final class CardAssetsTest extends TestCase
{
    /** Smallest valid files: magic bytes + a little padding (the server checks signatures, not full decoding). */
    public const PNG = "\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0\x01\0\0\0\x01\x08\x06\0\0\0\x1f\x15\xc4\x89";
    public const JPEG = "\xff\xd8\xff\xe0\0\x10JFIF\0\x01\x01\0\0\x01\0\x01\0\0\xff\xd9";
    public const WEBP = "RIFF\x1a\0\0\0WEBPVP8L\x0d\0\0\0\x2f\0\0\0\x10\x07\x10\x11\x11\x88\x88\xfe\x07\0";

    public static function url(string $mime, string $bytes): string
    {
        return 'data:' . $mime . ';base64,' . base64_encode($bytes);
    }

    private static function rejects(string $dataUrl): bool
    {
        try {
            CardAssets::validateImage($dataUrl);
            return false;
        } catch (ApiError $e) {
            return $e->status === 400;
        }
    }

    public function testAcceptsPngJpegWebp(): void
    {
        foreach (['image/png' => self::PNG, 'image/jpeg' => self::JPEG, 'image/webp' => self::WEBP] as $mime => $bytes) {
            $u = self::url($mime, $bytes);
            $this->assertSame($u, CardAssets::validateImage($u), $mime);
        }
    }

    public function testRejectsBadInput(): void
    {
        $this->assertTrue(self::rejects(self::url('image/svg+xml', '<svg onload="alert(1)"/>')));
        $this->assertTrue(self::rejects(self::url('text/html', '<script>x</script>')));
        $this->assertTrue(self::rejects('data:image/png;base64,***not base64***'));
        $this->assertTrue(self::rejects('https://example.com/logo.png'));
        $this->assertTrue(self::rejects(self::url('image/png', self::PNG . str_repeat("\0", 45001))));
    }

    public function testRejectsMismatchedMagic(): void
    {
        $this->assertTrue(self::rejects(self::url('image/png', self::JPEG)));
        $this->assertTrue(self::rejects(self::url('image/jpeg', '<html><script>x</script></html>')));
        $this->assertTrue(self::rejects(self::url('image/webp', self::PNG)));
    }

    public function testEmptyForShopWithoutAssets(): void
    {
        $b = $this->seedBusiness();
        $this->assertSame(['icon' => null, 'logo' => null, 'stampImage' => null], CardAssets::get($b['businessId']));
    }

    public function testStoresIconAndImages(): void
    {
        $b = $this->seedBusiness();
        $logo = self::url('image/png', self::PNG);
        CardAssets::setImage($b['businessId'], 'logo', $logo);
        CardAssets::setIcon($b['businessId'], 'pizza');
        $this->assertSame(['icon' => 'pizza', 'logo' => $logo, 'stampImage' => null], CardAssets::get($b['businessId']));
        CardAssets::setImage($b['businessId'], 'logo', null);
        $this->assertNull(CardAssets::get($b['businessId'])['logo']);
        $this->assertCount(16, CardAssets::ICONS);
    }
}
