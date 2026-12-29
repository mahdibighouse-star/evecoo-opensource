<?php
declare(strict_types=1);

namespace Evecoo\Tests\Accounts;

use Evecoo\App;
use Evecoo\Auth;
use Evecoo\Db;
use Evecoo\LogMailer;
use Evecoo\Mail;
use Evecoo\Mailer;
use Evecoo\PhpMailMailer;
use Evecoo\ResendMailer;
use Evecoo\Response;
use Evecoo\Tests\Support\TestCase;
use Evecoo\Time;

/** Logout, logout-all, password forgot / reset / change, and the Mailer drivers. */
final class PasswordFlowsTest extends TestCase
{
    /** @var list<array{to:string,subject:string,text:string,html:string}> */
    private array $sent = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->sent = [];
        $sent = &$this->sent;
        Mail::setMailer(new class ($sent) implements Mailer {
            public function __construct(private array &$box)
            {
            }

            public function send(string $to, string $subject, string $text, string $html, array $opts = []): void
            {
                $this->box[] = compact('to', 'subject', 'text', 'html');
            }
        });
        $this->setConfig('app', ['url' => 'https://biome.test/']);
    }

    protected function tearDown(): void
    {
        Mail::setMailer(null);
        parent::tearDown();
    }

    private function forgot(string $email, string $ip = '127.0.0.1'): Response
    {
        return $this->req('POST', '/api/auth/password/forgot', ['email' => $email], null, ['X-Test-Ip' => $ip]);
    }

    private function login(string $email, string $password): Response
    {
        return $this->req('POST', '/api/auth/login', ['email' => $email, 'password' => $password]);
    }

    private function tokenFromMail(int $i = -1): string
    {
        $m = $this->sent[$i < 0 ? count($this->sent) + $i : $i];
        self::assertSame(1, preg_match('#https://biome\.test/reset/\?token=([A-Za-z0-9_-]{43})#', $m['text'], $mm), $m['text']);
        return $mm[1];
    }

    private static function sessionsOf(string $userId): int
    {
        return (int) Db::one('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?', [$userId])['n'];
    }

    // --- logout ---

    public function testLogoutDeletesOnlyTheCurrentSession(): void
    {
        $s = $this->seedBusiness();
        $other = Auth::createSession($s['owner']['id']);
        $r = $this->req('POST', '/api/auth/logout', null, $s['token']);
        self::assertSame(204, $r->status);
        self::assertSame(401, $this->req('GET', '/api/auth/me', null, $s['token'])->status);
        self::assertSame(200, $this->req('GET', '/api/auth/me', null, $other)->status);
        // Repeating it is harmless: the token is gone, so it is simply unauthenticated.
        self::assertSame(401, $this->req('POST', '/api/auth/logout', null, $s['token'])->status);
    }

    public function testLogoutRequiresAValidToken(): void
    {
        self::assertSame(401, $this->req('POST', '/api/auth/logout')->status);
        self::assertSame(401, $this->req('POST', '/api/auth/logout', null, 'nope')->status);
        self::assertSame('unauthorized', self::body($this->req('POST', '/api/auth/logout'))['error']);
        self::assertSame(405, $this->req('GET', '/api/auth/logout')->status);
    }

    public function testLogout204HasNoBody(): void
    {
        $s = $this->seedBusiness();
        $r = $this->req('POST', '/api/auth/logout', null, $s['token']);
        ob_start();
        App::emit($r);
        self::assertSame('', ob_get_clean());
    }

    public function testLogoutAllDeletesEverySessionOfThatUserOnly(): void
    {
        $s = $this->seedBusiness();
        $other = Auth::createSession($s['owner']['id']);
        $staff = $this->seedStaff($s['businessId']);
        self::assertSame(204, $this->req('POST', '/api/auth/logout-all', null, $s['token'])->status);
        self::assertSame(0, self::sessionsOf($s['owner']['id']));
        self::assertSame(401, $this->req('GET', '/api/auth/me', null, $other)->status);
        self::assertSame(200, $this->req('GET', '/api/auth/me', null, $staff['token'])->status);
        // staff may do it for themselves
        self::assertSame(204, $this->req('POST', '/api/auth/logout-all', null, $staff['token'])->status);
        self::assertSame(401, $this->req('GET', '/api/auth/me', null, $staff['token'])->status);
        self::assertSame(401, $this->req('POST', '/api/auth/logout-all')->status);
    }

    // --- forgot ---

    public function testForgotKnownAndUnknownLookIdentical(): void
    {
        $s = $this->seedBusiness();
        $known = $this->forgot(strtoupper($s['owner']['email']));
        $unknown = $this->forgot('nobody@example.com');
        self::assertSame(202, $known->status);
        self::assertSame(202, $unknown->status);
        self::assertSame(['ok' => true], self::body($known));
        self::assertSame(self::body($known), self::body($unknown));
        self::assertSame($known->headers, $unknown->headers);
        self::assertCount(1, $this->sent);
        self::assertSame($s['owner']['email'], $this->sent[0]['to']);
        self::assertSame(1, (int) Db::one('SELECT COUNT(*) AS n FROM password_resets')['n']);
    }

    public function testForgotStoresOnlyTheHashWithSixtyMinuteExpiry(): void
    {
        $s = $this->seedBusiness();
        $before = Time::nowMs();
        $this->forgot($s['owner']['email']);
        $token = $this->tokenFromMail();
        $row = Db::one('SELECT * FROM password_resets');
        self::assertSame(hash('sha256', $token), $row['token_hash']);
        self::assertSame($s['owner']['id'], $row['user_id']);
        self::assertNull($row['used_at']);
        $exp = (int) Time::isoToMs((string) $row['expires_at']);
        self::assertGreaterThanOrEqual($before + 3600000, $exp);
        self::assertLessThanOrEqual(Time::nowMs() + 3600000, $exp);
        $dump = json_encode(Db::all('SELECT * FROM password_resets'));
        self::assertStringNotContainsString($token, (string) $dump);
    }

    public function testNewForgotInvalidatesEarlierTokens(): void
    {
        $s = $this->seedBusiness();
        $this->forgot($s['owner']['email']);
        $first = $this->tokenFromMail();
        $this->forgot($s['owner']['email']);
        $second = $this->tokenFromMail();
        self::assertNotSame($first, $second);
        self::assertSame(1, (int) Db::one('SELECT COUNT(*) AS n FROM password_resets')['n']);
        $r = $this->req('POST', '/api/auth/password/reset', ['token' => $first, 'password' => 'newpassword1']);
        self::assertSame(400, $r->status);
        self::assertSame('reset_invalid', self::body($r)['error']);
        self::assertSame(200, $this->req('POST', '/api/auth/password/reset', ['token' => $second, 'password' => 'newpassword1'])->status);
    }

    public function testForgotValidation(): void
    {
        $r = $this->forgot('not-an-email');
        self::assertSame(400, $r->status);
        self::assertSame('validation_error', self::body($r)['error']);
        self::assertSame(400, $this->req('POST', '/api/auth/password/forgot', [])->status);
        self::assertSame(400, $this->rawReq('POST', '/api/auth/password/forgot', '[1]')->status);
        self::assertSame([], $this->sent);
    }

    public function testResetEmailUsesTheBusinessLocale(): void
    {
        $fr = $this->seedBusiness(['locale' => 'fr']);
        $en = $this->seedBusiness(['locale' => 'en']);
        $this->forgot($fr['owner']['email']);
        $this->forgot($en['owner']['email']);
        self::assertSame('Réinitialisez votre mot de passe Biome', $this->sent[0]['subject']);
        self::assertStringContainsString('60 minutes', $this->sent[0]['text']);
        self::assertStringContainsString('Choisir un nouveau mot de passe', $this->sent[0]['html']);
        self::assertSame('Reset your Biome password', $this->sent[1]['subject']);
        self::assertStringContainsString('https://biome.test/reset/?token=', $this->sent[1]['html']);
    }

    public function testForgotRateLimitsPerEmailAndPerIpForKnownAndUnknown(): void
    {
        $s = $this->seedBusiness();
        $this->setLimits(['forgot_email' => [2, 3600], 'forgot_ip' => [100, 3600]]);
        foreach ([$s['owner']['email'], 'ghost@example.com'] as $email) {
            $codes = [];
            for ($i = 0; $i < 3; $i++) $codes[] = $this->forgot($email, "10.0.0.$i")->status;
            self::assertSame([202, 202, 429], $codes, $email);
        }
        self::assertCount(2, $this->sent);

        $this->setLimits(['forgot_email' => [100, 3600], 'forgot_ip' => [2, 3600]]);
        $codes = [];
        for ($i = 0; $i < 3; $i++) $codes[] = $this->forgot("x$i@example.com", '10.9.9.9')->status;
        self::assertSame([202, 202, 429], $codes);
        $r = $this->forgot('y@example.com', '10.9.9.9');
        self::assertSame('rate_limited', self::body($r)['error']);
        self::assertGreaterThan(0, (int) $r->headers['Retry-After']);
    }

    public function testMailFailureDoesNotChangeTheResponse(): void
    {
        $s = $this->seedBusiness();
        Mail::setMailer(new class implements Mailer {
            public function send(string $to, string $subject, string $text, string $html, array $opts = []): void
            {
                throw new \RuntimeException('smtp down');
            }
        });
        $r = $this->forgot($s['owner']['email']);
        self::assertSame(202, $r->status);
        self::assertSame(['ok' => true], self::body($r));
    }

    // --- reset ---

    public function testResetChangesPasswordRevokesAllSessionsAndIsSingleUse(): void
    {
        $s = $this->seedBusiness();
        $email = $s['owner']['email'];
        $other = Auth::createSession($s['owner']['id']);
        $this->forgot($email);
        $token = $this->tokenFromMail();

        $r = $this->req('POST', '/api/auth/password/reset', ['token' => $token, 'password' => 'brand-new-pass']);
        self::assertSame(200, $r->status);
        self::assertSame(['ok' => true], self::body($r));
        self::assertSame(0, self::sessionsOf($s['owner']['id']));
        self::assertSame(401, $this->req('GET', '/api/auth/me', null, $s['token'])->status);
        self::assertSame(401, $this->req('GET', '/api/auth/me', null, $other)->status);
        self::assertSame(401, $this->login($email, 'password123')->status);
        self::assertSame(200, $this->login($email, 'brand-new-pass')->status);
        self::assertNotNull(Db::one('SELECT used_at FROM password_resets')['used_at']);

        $again = $this->req('POST', '/api/auth/password/reset', ['token' => $token, 'password' => 'another-pass']);
        self::assertSame(410, $again->status);
        self::assertSame('reset_invalid', self::body($again)['error']);
        self::assertSame(200, $this->login($email, 'brand-new-pass')->status);
    }

    public function testExpiredTokenIs410AndUnknownIs400(): void
    {
        $s = $this->seedBusiness();
        $this->forgot($s['owner']['email']);
        $token = $this->tokenFromMail();
        Db::run('UPDATE password_resets SET expires_at = ?', [Time::toIso(Time::nowMs() - 1000)]);
        $r = $this->req('POST', '/api/auth/password/reset', ['token' => $token, 'password' => 'brand-new-pass']);
        self::assertSame(410, $r->status);
        self::assertSame('reset_invalid', self::body($r)['error']);
        $en = $this->req('POST', '/api/auth/password/reset', ['token' => $token, 'password' => 'brand-new-pass'], null, ['Cookie' => 'locale=en']);
        self::assertSame('This reset link is invalid or has expired. Please request a new one.', self::body($en)['message']);
        self::assertSame(200, $this->login($s['owner']['email'], 'password123')->status);

        $u = $this->req('POST', '/api/auth/password/reset', ['token' => str_repeat('A', 43), 'password' => 'brand-new-pass']);
        self::assertSame(400, $u->status);
        self::assertSame('reset_invalid', self::body($u)['error']);
        self::assertStringContainsString('lien', self::body($u)['message']); // fr default
    }

    public function testResetValidationKeepsTheToken(): void
    {
        $s = $this->seedBusiness();
        $this->forgot($s['owner']['email']);
        $token = $this->tokenFromMail();
        $short = $this->req('POST', '/api/auth/password/reset', ['token' => $token, 'password' => 'short']);
        self::assertSame(400, $short->status);
        self::assertSame('validation_error', self::body($short)['error']);
        self::assertSame(400, $this->req('POST', '/api/auth/password/reset', ['password' => 'brand-new-pass'])->status);
        self::assertSame(400, $this->req('POST', '/api/auth/password/reset', ['token' => 5, 'password' => 'brand-new-pass'])->status);
        self::assertSame(400, $this->req('POST', '/api/auth/password/reset', ['token' => $token, 'password' => str_repeat('x', 201)])->status);
        self::assertNull(Db::one('SELECT used_at FROM password_resets')['used_at']);
        self::assertSame(200, $this->req('POST', '/api/auth/password/reset', ['token' => $token, 'password' => 'brand-new-pass'])->status);
    }

    public function testResetClearsLoginLockout(): void
    {
        $s = $this->seedBusiness();
        $email = $s['owner']['email'];
        $this->setLimits(['login_email' => [2, 900]]);
        $this->login($email, 'bad1');
        $this->login($email, 'bad2');
        self::assertSame(429, $this->login($email, 'password123')->status);
        $this->forgot($email);
        $this->req('POST', '/api/auth/password/reset', ['token' => $this->tokenFromMail(), 'password' => 'brand-new-pass']);
        self::assertSame(200, $this->login($email, 'brand-new-pass')->status);
    }

    public function testResetRateLimitedPerIp(): void
    {
        $this->setLimits(['reset_ip' => [2, 900]]);
        $codes = [];
        for ($i = 0; $i < 3; $i++) {
            $codes[] = $this->req('POST', '/api/auth/password/reset', ['token' => "t$i", 'password' => 'brand-new-pass'])->status;
        }
        self::assertSame([400, 400, 429], $codes);
    }

    // --- change ---

    public function testChangeKeepsCurrentSessionAndRevokesOthers(): void
    {
        $s = $this->seedBusiness();
        $other = Auth::createSession($s['owner']['id']);
        $this->forgot($s['owner']['email']);
        $resetToken = $this->tokenFromMail();
        $r = $this->req('POST', '/api/auth/password/change', ['current' => 'password123', 'password' => 'changed-pass1'], $s['token']);
        self::assertSame(200, $r->status);
        self::assertSame(['ok' => true], self::body($r));
        self::assertSame(200, $this->req('GET', '/api/auth/me', null, $s['token'])->status);
        self::assertSame(401, $this->req('GET', '/api/auth/me', null, $other)->status);
        self::assertSame(1, self::sessionsOf($s['owner']['id']));
        self::assertSame(200, $this->login($s['owner']['email'], 'changed-pass1')->status);
        self::assertSame(401, $this->login($s['owner']['email'], 'password123')->status);
        // outstanding reset links die with a password change
        self::assertSame(400, $this->req('POST', '/api/auth/password/reset', ['token' => $resetToken, 'password' => 'brand-new-pass'])->status);
    }

    public function testChangeErrors(): void
    {
        $s = $this->seedBusiness();
        self::assertSame(401, $this->req('POST', '/api/auth/password/change', ['current' => 'password123', 'password' => 'changed-pass1'])->status);
        $wrong = $this->req('POST', '/api/auth/password/change', ['current' => 'nope', 'password' => 'changed-pass1'], $s['token']);
        self::assertSame(400, $wrong->status);
        self::assertSame('invalid_password', self::body($wrong)['error']);
        $short = $this->req('POST', '/api/auth/password/change', ['current' => 'password123', 'password' => 'short'], $s['token']);
        self::assertSame(400, $short->status);
        self::assertSame('validation_error', self::body($short)['error']);
        self::assertSame(400, $this->req('POST', '/api/auth/password/change', ['password' => 'changed-pass1'], $s['token'])->status);
        self::assertSame(200, $this->login($s['owner']['email'], 'password123')->status);
        // staff can change their own password
        $staff = $this->seedStaff($s['businessId']);
        self::assertSame(200, $this->req('POST', '/api/auth/password/change', ['current' => 'password123', 'password' => 'staff-new-pw'], $staff['token'])->status);
    }

    public function testChangeIsRateLimitedPerUserAndClearedOnSuccess(): void
    {
        $s = $this->seedBusiness();
        $this->setLimits(['password_change' => [2, 900]]);
        $try = fn (string $cur): int => $this->req('POST', '/api/auth/password/change', ['current' => $cur, 'password' => 'changed-pass1'], $s['token'])->status;
        self::assertSame(200, $try('password123'));
        self::assertSame([400, 400, 429], [$try('x'), $try('y'), $try('changed-pass1')]);
    }

    // --- drivers ---

    public function testMailerIsChosenByConfig(): void
    {
        Mail::setMailer(null);
        $this->setConfig('mail', ['driver' => 'resend', 'resend_key' => 're_test', 'from' => 'Biome <a@b.co>']);
        self::assertInstanceOf(ResendMailer::class, Mail::mailer());
        $this->setConfig('mail', ['driver' => 'php', 'from' => 'a@b.co']);
        self::assertInstanceOf(PhpMailMailer::class, Mail::mailer());
        $this->setConfig('mail', []);
        self::assertInstanceOf(LogMailer::class, Mail::mailer());
        $this->setConfig('mail', ['driver' => 'resend', 'from' => 'a@b.co']);
        try {
            Mail::mailer();
            self::fail('missing key must throw');
        } catch (\RuntimeException $e) {
            self::assertSame('mail.resend_key missing', $e->getMessage());
        }
        $this->setConfig('mail', ['driver' => 'smtp']);
        $this->expectException(\RuntimeException::class);
        Mail::mailer();
    }

    public function testResendDriverRequest(): void
    {
        $calls = [];
        $m = new ResendMailer('re_secret_key', 'Biome <no-reply@b.co>', static function (string $url, array $h, string $body) use (&$calls): int {
            $calls[] = [$url, $h, json_decode($body, true)];
            return 200;
        });
        $m->send('x@y.co', 'Sujet é', 'text', '<p>html</p>');
        self::assertSame('https://api.resend.com/emails', $calls[0][0]);
        self::assertContains('Authorization: Bearer re_secret_key', $calls[0][1]);
        self::assertSame(['from' => 'Biome <no-reply@b.co>', 'to' => ['x@y.co'], 'subject' => 'Sujet é', 'text' => 'text', 'html' => '<p>html</p>'], $calls[0][2]);

        $fail = new ResendMailer('re_secret_key', 'a@b.co', static fn (): int => 422);
        try {
            $fail->send('x@y.co', 's', 't', 'h');
            self::fail('non-2xx must throw');
        } catch (\RuntimeException $e) {
            self::assertSame('resend: HTTP 422', $e->getMessage());
            self::assertStringNotContainsString('re_secret', $e->getMessage());
        }
    }

    public function testLogDriverWritesFullTextOnlyInDevMode(): void
    {
        $f = tempnam(sys_get_temp_dir(), 'evecoo-mail-');
        try {
            (new LogMailer($f, true))->send('a@b.co', 'Subj', "link https://x/reset/?token=SECRET\n", '<p></p>');
            (new LogMailer($f, false))->send('c@d.co', 'Subj2', "link https://x/reset/?token=HIDDEN\n", '<p></p>');
            $log = (string) file_get_contents($f);
            self::assertStringContainsString('To: a@b.co', $log);
            self::assertStringContainsString('token=SECRET', $log);
            self::assertStringContainsString('To: c@d.co', $log);
            self::assertStringNotContainsString('HIDDEN', $log);
        } finally {
            @unlink($f);
        }
    }

    public function testForgotThroughConfiguredLogDriver(): void
    {
        $f = tempnam(sys_get_temp_dir(), 'evecoo-mail-');
        try {
            Mail::setMailer(null);
            $this->setConfig('mail', ['driver' => 'log', 'log_path' => $f]);
            $s = $this->seedBusiness();
            $this->forgot($s['owner']['email']);
            self::assertMatchesRegularExpression('#https://biome\.test/reset/\?token=[A-Za-z0-9_-]{43}#', (string) file_get_contents($f));
        } finally {
            @unlink($f);
        }
    }

    public function testNonLogDriverNeedsAppUrl(): void
    {
        Mail::setMailer(null);
        $this->setConfig('app', []);
        $this->setConfig('mail', ['driver' => 'resend', 'resend_key' => 're_x', 'from' => 'a@b.co']);
        $this->expectExceptionMessage('app.url not configured');
        Mail::resetLink('tok');
    }

    public function testPhpDriverRejectsHeaderInjection(): void
    {
        $this->expectException(\RuntimeException::class);
        new PhpMailMailer("a@b.co\r\nBcc: evil@x.co");
    }

    public function testHtmlIsEscaped(): void
    {
        $s = $this->seedBusiness();
        Db::run('UPDATE users SET email = ? WHERE id = ?', ['a<b>"@x.co', $s['owner']['id']]);
        $this->forgot('a<b>"@x.co');
        self::assertCount(1, $this->sent);
        self::assertStringNotContainsString('a<b>', $this->sent[0]['html']);
        self::assertStringContainsString('a&lt;b&gt;', $this->sent[0]['html']);
    }
}
