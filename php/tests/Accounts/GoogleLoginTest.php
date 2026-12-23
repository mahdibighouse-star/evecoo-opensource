<?php
declare(strict_types=1);

namespace Evecoo\Tests\Accounts;

use Evecoo\Db;
use Evecoo\GoogleLogin;
use Evecoo\Response;
use Evecoo\Tests\Support\TestCase;

final class GoogleLoginTest extends TestCase
{
    private const NONCE = 'nonce-1234567890abcdef';
    private static string $pem = '';
    private static string $public = '';

    public static function setUpBeforeClass(): void
    {
        parent::setUpBeforeClass();
        $pk = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        openssl_pkey_export($pk, $pem);
        self::$pem = $pem;
        self::$public = openssl_pkey_get_details($pk)['key'];
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->setConfig('google_login', ['client_id' => 'cid']);
        GoogleLogin::setCerts(static fn (): string => (string) json_encode(['k1' => self::$public]));
    }

    public static function tearDownAfterClass(): void
    {
        GoogleLogin::setCerts(null);
        parent::tearDownAfterClass();
    }

    private static function token(array $over = [], array $head = []): string
    {
        $claims = $over + ['iss' => 'https://accounts.google.com', 'aud' => 'cid', 'sub' => 'g-1', 'email' => 'Nora@Example.com',
            'email_verified' => true, 'nonce' => self::NONCE, 'iat' => time(), 'exp' => time() + 3600];
        $b64 = static fn (string $s): string => rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
        $in = $b64((string) json_encode($head + ['alg' => 'RS256', 'kid' => 'k1'])) . '.' . $b64((string) json_encode($claims));
        openssl_sign($in, $sig, self::$pem, OPENSSL_ALGO_SHA256);
        return $in . '.' . $b64($sig);
    }

    private function google(string $token, array $more = []): Response
    {
        return $this->req('POST', '/api/auth/google', ['credential' => $token, 'nonce' => self::NONCE] + $more);
    }

    public function testNewOwnerGivesBusinessNameThenSignsInDirectly(): void
    {
        $r = $this->google(self::token());
        self::assertSame([409, 'google_business_required'], [$r->status, self::body($r)['error']]);
        self::assertNull(Db::one('SELECT id FROM users'));

        $r = $this->google(self::token(), ['businessName' => 'Chez Nora']);
        self::assertSame([200, 'owner'], [$r->status, self::body($r)['role']]);
        $me = self::body($this->req('GET', '/api/auth/me', null, self::body($r)['token']));
        self::assertSame(['nora@example.com', 'Chez Nora'], [$me['email'], $me['businessName']]);

        // Matched on sub, so a changed Google address still opens the same account.
        $r = $this->google(self::token(['email' => 'new@example.com']));
        self::assertSame(200, $r->status);
        self::assertSame(1, (int) Db::one('SELECT COUNT(*) AS n FROM users')['n']);
    }

    public function testExistingAccountIsLinkedOnlyWithItsPassword(): void
    {
        $b = $this->seedBusiness();
        $staff = $this->seedStaff($b['businessId'], 'nora@example.com');
        self::assertSame('google_password_required', self::body($this->google(self::token()))['error']);
        self::assertSame(401, $this->google(self::token(), ['password' => 'wrong-password'])->status);
        self::assertSame(409, $this->google(self::token(), ['businessName' => 'X'])->status);
        self::assertNull(Db::one('SELECT user_id FROM google_accounts'));

        self::assertSame(200, $this->google(self::token(), ['password' => 'password123'])->status);
        self::assertSame($staff['user']['id'], Db::one('SELECT user_id FROM google_accounts')['user_id']);
        $r = $this->google(self::token());
        self::assertSame([200, 'staff'], [$r->status, self::body($r)['role']]);
    }

    public function testRejectsBadTokens(): void
    {
        $good = self::token();
        [$h, $p, $s] = explode('.', $good);
        [, $otherPayload] = explode('.', self::token(['sub' => 'g-2']));
        $bad = [
            'audience' => self::token(['aud' => 'other']),
            'issuer' => self::token(['iss' => 'https://evil.example']),
            'expired' => self::token(['exp' => time() - 1]),
            'nonce' => self::token(['nonce' => 'another-nonce-value']),
            'unverified e-mail' => self::token(['email_verified' => false]),
            'unknown key' => self::token([], ['kid' => 'k2']),
            'alg none' => self::token([], ['alg' => 'none']),
            'tampered payload' => "$h.$otherPayload.$s",
            'no signature' => "$h.$p.",
            'garbage' => 'abc',
        ];
        foreach ($bad as $why => $t) {
            self::assertSame(401, $this->google($t, ['businessName' => 'X'])->status, $why);
        }
        self::assertNull(Db::one('SELECT id FROM users'));
    }

    public function testDisabledWithoutClientId(): void
    {
        $this->setConfig('google_login', ['client_id' => '']);
        self::assertSame(['clientId' => ''], self::body($this->req('GET', '/api/auth/google')));
        self::assertSame(503, $this->google(self::token())->status);
    }
}
