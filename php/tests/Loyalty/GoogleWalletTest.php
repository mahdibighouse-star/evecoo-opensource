<?php
declare(strict_types=1);

namespace Evecoo\Tests\Loyalty;

use Evecoo\GoogleWallet;
use Evecoo\Tests\Support\TestCase;

final class GoogleWalletTest extends TestCase
{
    private static string $keyFile = '';
    private static string $publicPem = '';

    public static function setUpBeforeClass(): void
    {
        parent::setUpBeforeClass();
        $pk = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        openssl_pkey_export($pk, $pem);
        self::$publicPem = openssl_pkey_get_details($pk)['key'];
        self::$keyFile = tempnam(sys_get_temp_dir(), 'gw-key-');
        file_put_contents(self::$keyFile, json_encode(['client_email' => 'sa@proj.iam.gserviceaccount.com', 'private_key' => $pem]));
    }

    public static function tearDownAfterClass(): void
    {
        @unlink(self::$keyFile);
        GoogleWallet::setTransport(null);
        parent::tearDownAfterClass();
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->setConfig('app', ['url' => 'https://biome.test']);
        $this->setConfig('google_wallet', ['issuer_id' => '3388000000012345678', 'key_file' => self::$keyFile]);
        GoogleWallet::setTransport(null);
    }

    public function testDisabledAnswers503(): void
    {
        $this->setConfig('google_wallet', ['issuer_id' => '', 'key_file' => '']);
        $b = $this->seedBusiness();
        $c = $this->seedCustomer($b['businessId']);
        $this->assertSame(503, $this->req('GET', '/api/pass/' . $c . '/google/save')->status);
    }

    public function testKeyJsonInConfigWorksWithoutAFile(): void
    {
        $this->setConfig('google_wallet', ['issuer_id' => '3388000000012345678', 'key_file' => '',
            'key_json' => (string) file_get_contents(self::$keyFile)]);
        $b = $this->seedBusiness();
        $c = $this->seedCustomer($b['businessId']);
        $this->assertSame(302, $this->req('GET', '/api/pass/' . $c . '/google/save')->status);
    }

    public function testSaveRedirectsToSignedJwt(): void
    {
        $b = $this->seedBusiness(['name' => 'Cafe X']);
        $c = $this->seedCustomer($b['businessId']);
        $this->req('POST', '/api/stamps', ['customerId' => $c], $b['token']);
        $this->assertSame(404, $this->req('GET', '/api/pass/nope/google/save')->status);

        $r = $this->req('GET', '/api/pass/' . $c . '/google/save');
        $this->assertSame(302, $r->status);
        $url = $r->headers['Location'];
        $this->assertStringStartsWith(GoogleWallet::SAVE_BASE, $url);
        [$h, $p, $s] = explode('.', substr($url, strlen(GoogleWallet::SAVE_BASE)));
        $dec = static fn (string $x): string => base64_decode(strtr($x, '-_', '+/'));
        $this->assertSame(1, openssl_verify("$h.$p", $dec($s), self::$publicPem, OPENSSL_ALGO_SHA256));
        $claims = json_decode($dec($p), true);
        $this->assertSame('savetowallet', $claims['typ']);
        $this->assertSame(['https://biome.test'], $claims['origins']);
        $obj = $claims['payload']['loyaltyObjects'][0];
        $this->assertSame('3388000000012345678.c_' . $c, $obj['id']);
        $this->assertSame('3388000000012345678.b_' . $b['businessId'], $obj['classId']);
        $this->assertSame('1 / 10', $obj['loyaltyPoints']['balance']['string']);
        $this->assertSame(['type' => 'QR_CODE', 'value' => $c], $obj['barcode']);
        $this->assertSame('Cafe X', $claims['payload']['loyaltyClasses'][0]['issuerName']);
    }

    public function testStampAndRedeemPatchTheWalletObject(): void
    {
        $calls = [];
        GoogleWallet::setTransport(static function (string $m, string $url, array $h, string $body) use (&$calls): array {
            $calls[] = [$m, $url, $body];
            return str_contains($url, 'oauth2') ? [200, '{"access_token":"tok"}'] : [200, '{}'];
        });
        $b = $this->seedBusiness(['stampsRequired' => 2]);
        $c = $this->seedCustomer($b['businessId']);
        $this->req('POST', '/api/stamps', ['customerId' => $c], $b['token']);
        $this->assertCount(2, $calls);
        $this->assertSame('POST', $calls[0][0]);
        [$m, $url, $body] = $calls[1];
        $this->assertSame('PATCH', $m);
        $this->assertSame(GoogleWallet::API . '/loyaltyObject/' . rawurlencode('3388000000012345678.c_' . $c), $url);
        $this->assertSame('1 / 2', json_decode($body, true)['loyaltyPoints']['balance']['string']);

        $this->req('POST', '/api/stamps', ['customerId' => $c], $b['token']);
        $this->req('POST', '/api/redeem', ['customerId' => $c], $b['token']);
        $this->assertSame('0 / 2', json_decode(end($calls)[2], true)['loyaltyPoints']['balance']['string']);
    }

    public function testSyncIgnoresCardNotInAnyWallet(): void
    {
        GoogleWallet::setTransport(static fn (string $m, string $url): array
            => str_contains($url, 'oauth2') ? [200, '{"access_token":"tok"}'] : [404, '{}']);
        $b = $this->seedBusiness();
        $c = $this->seedCustomer($b['businessId']);
        GoogleWallet::sync($c); // no exception
        $this->assertSame(200, $this->req('POST', '/api/stamps', ['customerId' => $c], $b['token'])->status);
    }

    public function testWalletCardCarriesTheShopsOwnLogoAndWallpaper(): void
    {
        $calls = [];
        GoogleWallet::setTransport(static function (string $m, string $url, array $h, string $body) use (&$calls): array {
            if (!str_contains($url, 'oauth2')) $calls[] = [$m, $url, json_decode($body, true)];
            return str_contains($url, 'oauth2') ? [200, '{"access_token":"tok"}'] : [200, '{}'];
        });
        $b = $this->seedBusiness(['name' => 'Momo']);
        $card = ['name' => 'N', 'reward' => 'R', 'stampsRequired' => 5, 'color' => '#112233'];
        $this->req('PUT', '/api/card', $card, $b['token']);
        [$m, $url, $c] = $calls[0];
        $this->assertSame(['PATCH', GoogleWallet::API . '/loyaltyClass/' . rawurlencode(GoogleWallet::classId($b['businessId']))], [$m, $url]);
        $this->assertSame('https://biome.test/wallet-letter/m.png', $c['programLogo']['sourceUri']['uri'], 'first letter, not our logo');
        $this->assertStringStartsWith('https://biome.test/api/index.php/public/card/' . $b['businessId'] . '/hero.png?v=', $c['heroImage']['sourceUri']['uri']);
        $this->assertSame('#112233', $c['hexBackgroundColor']);

        $this->req('PUT', '/api/card/image/logo', ['data' => CardAssetsTest::url('image/png', CardAssetsTest::PNG)], $b['token']);
        $this->assertStringContainsString('/public/card/' . $b['businessId'] . '/logo.png?v=', end($calls)[2]['programLogo']['sourceUri']['uri']);
        $this->req('PUT', '/api/card', $card + ['wallpaper' => 'none'], $b['token']);
        $this->assertNull(end($calls)[2]['heroImage'], 'plain colour clears the banner');
    }

    public function testRenamingTheShopReachesGoogleAndStays(): void
    {
        $class = null;
        GoogleWallet::setTransport(static function (string $m, string $url, array $h, string $body) use (&$class): array {
            if (str_contains($url, '/loyaltyClass/')) $class = json_decode($body, true);
            return str_contains($url, 'oauth2') ? [200, '{"access_token":"tok"}'] : [200, '{}'];
        });
        $b = $this->seedBusiness(['name' => 'Mortis']);
        $other = $this->seedBusiness(['name' => 'Other']);
        $card = ['name' => 'Club VIP', 'reward' => 'R', 'stampsRequired' => 5, 'color' => '#112233'];
        $this->assertSame(200, $this->req('PUT', '/api/card', $card + ['businessName' => ' Chez Lina '], $b['token'])->status);
        $this->assertSame(['Chez Lina', 'Club VIP'], [$class['issuerName'], $class['programName']]);
        $this->assertSame(400, $this->req('PUT', '/api/card', $card + ['businessName' => '  '], $b['token'])->status);
        $this->req('PUT', '/api/card', $card, $b['token']); // not sent: kept
        $this->assertSame('Chez Lina', $this->req('GET', '/api/public/card/' . $b['businessId'])->data['businessName']);
        $this->assertSame('Chez Lina', $this->req('GET', '/api/auth/me', null, $b['token'])->data['businessName']);
        $this->assertSame('Other', $this->req('GET', '/api/public/card/' . $other['businessId'])->data['businessName']);
    }
}
