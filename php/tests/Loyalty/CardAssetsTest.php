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
        $this->assertSame(['icon' => null, 'logo' => null, 'stampImage' => null, 'wallpaper' => null, 'wallpaperImage' => null], CardAssets::get($b['businessId']));
    }

    public function testStoresIconAndImages(): void
    {
        $b = $this->seedBusiness();
        $logo = self::url('image/png', self::PNG);
        CardAssets::setImage($b['businessId'], 'logo', $logo);
        CardAssets::setIcon($b['businessId'], 'pizza');
        $this->assertSame(['icon' => 'pizza', 'logo' => $logo, 'stampImage' => null, 'wallpaper' => null, 'wallpaperImage' => null], CardAssets::get($b['businessId']));
        CardAssets::setImage($b['businessId'], 'logo', null);
        $this->assertNull(CardAssets::get($b['businessId'])['logo']);
        $this->assertCount(16, CardAssets::ICONS);
    }

    public function testLogoUploadRoutes(): void
    {
        $b = $this->seedBusiness();
        $s = $this->seedStaff($b['businessId']);
        $other = $this->seedBusiness();
        $logo = self::url('image/png', self::PNG);
        $path = '/api/card/image/logo';

        $this->assertSame(401, $this->req('PUT', $path, ['data' => $logo])->status);
        $this->assertSame(403, $this->req('PUT', $path, ['data' => $logo], $s['token'])->status);
        $this->assertSame(400, $this->req('PUT', $path, ['data' => self::url('image/svg+xml', '<svg/>')], $b['token'])->status);
        $this->assertSame(404, $this->req('PUT', '/api/card/image/banner', ['data' => $logo], $b['token'])->status);

        $r = $this->req('PUT', $path, ['data' => $logo], $b['token']);
        $this->assertSame(200, $r->status);
        $this->assertSame($logo, self::body($r)['logo']);
        $this->assertSame($logo, self::body($this->req('GET', '/api/public/card/' . $b['businessId']))['logo']);
        $this->assertNull(self::body($this->req('GET', '/api/public/card/' . $other['businessId']))['logo']);

        $this->assertSame(403, $this->req('DELETE', $path, null, $s['token'])->status);
        $d = $this->req('DELETE', $path, null, $b['token']);
        $this->assertSame(200, $d->status);
        $this->assertNull(self::body($d)['logo']);
    }

    public function testStampImageAndIcon(): void
    {
        $b = $this->seedBusiness();
        $card = ['name' => 'Club', 'reward' => 'Free tea', 'stampsRequired' => 6, 'color' => '#AABBCC'];
        $put = fn (array $extra) => $this->req('PUT', '/api/card', $card + $extra, $b['token']);

        $this->assertSame(400, $put(['icon' => 'custom'])->status, 'custom needs an uploaded image');
        $this->assertSame(400, $put(['icon' => 'unicorn'])->status);
        $this->assertSame(400, $put(['icon' => 5])->status);
        $this->assertSame('pizza', self::body($put(['icon' => 'pizza']))['icon']);
        $this->assertSame('pizza', self::body($put([]))['icon'], 'omitted icon keeps the current one');

        $img = self::url('image/webp', self::WEBP);
        $u = self::body($this->req('PUT', '/api/card/image/stamp', ['data' => $img], $b['token']));
        $this->assertSame('custom', $u['icon']);
        $this->assertSame($img, $u['stampImage']);

        $c = $this->seedCustomer($b['businessId']);
        $pass = self::body($this->req('GET', "/api/pass/$c/apple"));
        $this->assertSame(['custom', null, $img], [$pass['icon'], $pass['logo'], $pass['stampImage']]);

        $d = self::body($this->req('DELETE', '/api/card/image/stamp', null, $b['token']));
        $this->assertNull($d['icon']);
        $this->assertNull($d['stampImage']);
        $this->assertNull(self::body($put(['icon' => null]))['icon']);
    }

    public function testWallpaperChoicePhotoAndFallback(): void
    {
        $b = $this->seedBusiness();
        $card = ['name' => 'N', 'reward' => 'R', 'stampsRequired' => 5, 'color' => '#112233'];
        $put = fn (mixed $w): int => $this->req('PUT', '/api/card', $card + ['wallpaper' => $w], $b['token'])->status;
        $this->assertSame(200, $put('zellige'));
        $this->assertSame(400, $put('../../config'));
        $this->assertSame(400, $put('custom'), 'custom needs a photo');
        $this->req('PUT', '/api/card', $card, $b['token']);
        $this->assertSame('zellige', $this->req('GET', '/api/public/card/' . $b['businessId'])->data['wallpaper'], 'kept when not sent');
        CardAssets::setWallpaper($b['businessId'], 'confetti');
        $this->assertNull(CardAssets::get($b['businessId'])['wallpaper'], 'retired name reads as the default');
        $photo = self::url('image/png', self::PNG);
        $r = $this->req('PUT', '/api/card/image/wallpaper', ['data' => $photo], $b['token']);
        $this->assertSame(['custom', $photo], [$r->data['wallpaper'], $r->data['wallpaperImage']]);
        $r = $this->req('DELETE', '/api/card/image/wallpaper', null, $b['token']);
        $this->assertSame([null, null], [$r->data['wallpaper'], $r->data['wallpaperImage']]);
    }

    public function testWalletImagesAreDrawnFromTheShopsOwnCard(): void
    {
        $b = $this->seedBusiness();
        $url = '/api/public/card/' . $b['businessId'];
        $this->assertSame(404, $this->req('GET', $url . '/logo.png')->status, 'no logo yet');
        $this->assertSame(404, $this->req('GET', $url . '/config.php')->status);
        $im = imagecreatetruecolor(40, 20);
        imagefilledrectangle($im, 0, 0, 40, 20, 0xFF0000);
        ob_start();
        imagepng($im);
        CardAssets::setImage($b['businessId'], 'logo', self::url('image/png', (string) ob_get_clean()));
        $r = $this->req('GET', $url . '/logo.png');
        $this->assertSame('image/png', $r->headers['Content-Type']);
        $logo = imagecreatefromstring((string) $r->raw);
        $this->assertSame([660, 660], [imagesx($logo), imagesy($logo)]);
        $this->assertSame([0xFF0000, 0xFFFFFF], [imagecolorat($logo, 330, 330), imagecolorat($logo, 5, 5)]);
        foreach (CardAssets::WALLPAPERS as $w) {
            CardAssets::setWallpaper($b['businessId'], $w);
            $hero = $this->req('GET', $url . '/hero.png');
            if ($w === 'none') { $this->assertSame(404, $hero->status); continue; }
            $this->assertSame([1032, 336], array_slice(getimagesizefromstring((string) $hero->raw), 0, 2), $w);
        }
    }
}
