<?php
declare(strict_types=1);

namespace Evecoo\Tests\Clients;

use Evecoo\Db;
use Evecoo\GoogleLogin;
use Evecoo\Mail;
use Evecoo\Mailer;
use Evecoo\Plan;
use Evecoo\Tests\Support\TestCase;

final class ClientsTest extends TestCase
{
    /** @var \ArrayObject<int,array> */
    private \ArrayObject $sent;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setConfig('app', ['url' => 'https://biome.test']);
        $this->setConfig('admin_emails', ['Boss@biome.test']);
        $this->sent = $sent = new \ArrayObject();
        Mail::setMailer(new class($sent) implements Mailer {
            public function __construct(private \ArrayObject $sent) {}
            public function send(string $to, string $subject, string $text, string $html, array $opts = []): void
            {
                if (str_starts_with($to, 'fail')) throw new \RuntimeException('refused');
                $this->sent[] = compact('to', 'subject', 'text', 'html', 'opts');
            }
        });
    }

    private function join(string $biz, string $name, ?string $email, bool $marketing): string
    {
        $r = $this->req('POST', '/api/customers', ['businessId' => $biz, 'name' => $name, 'email' => $email, 'marketing' => $marketing]);
        self::assertSame(201, $r->status);
        return $r->data['customerId'];
    }

    public function testFreeShopIsLockedAndAsksForProOnce(): void
    {
        $b = $this->seedBusiness();
        $id = $this->join($b['businessId'], 'Anna', 'Anna@Mail.lu', true);
        foreach ([['GET', '/api/clients', null], ['PUT', "/api/clients/$id", ['name' => 'x']], ['DELETE', "/api/clients/$id", null], ['POST', '/api/clients/email', ['ids' => [$id], 'subject' => 'a', 'body' => 'b']]] as [$m, $p, $body]) {
            $r = $this->req($m, $p, $body, $b['token']);
            self::assertSame([403, 'upgrade_required'], [$r->status, $r->data['error']], "$m $p");
        }
        self::assertSame(['plan' => 'free', 'requestedAt' => null, 'clients' => 1], self::body($this->req('GET', '/api/plan', null, $b['token'])));
        $this->req('POST', '/api/plan/request', null, $b['token']);
        $r = $this->req('POST', '/api/plan/request', null, $b['token']);
        self::assertNotNull($r->data['requestedAt']);
        self::assertSame('free', $r->data['plan']);
        self::assertCount(1, $this->sent);
        self::assertSame('boss@biome.test', $this->sent[0]['to']);
        self::assertStringNotContainsString('mail.lu', (string) json_encode($this->req('GET', "/api/pass/$id/google")->data));
    }

    public function testProShopListsEditsAndErasesOnlyItsOwnClients(): void
    {
        $a = $this->seedBusiness();
        $b = $this->seedBusiness();
        Plan::set($a['businessId'], 'pro');
        Plan::set($b['businessId'], 'pro');
        $id = $this->join($a['businessId'], 'Anna', 'Anna@Mail.lu', false);
        $keep = $this->join($a['businessId'], 'Ben', null, false);
        $this->req('POST', '/api/stamps', ['customerId' => $id], $a['token']);
        $this->req('POST', '/api/automations/run', [], $a['token']); // welcome message for Anna
        $this->req('POST', '/api/messages', ['title' => 'Hi', 'body' => 'All'], $a['token']);
        $list = array_column(self::body($this->req('GET', '/api/clients', null, $a['token'])), null, 'id');
        self::assertSame(['anna@mail.lu', 1, false], [$list[$id]['email'], $list[$id]['stamps'], $list[$id]['canEmail']]);
        self::assertNotNull($list[$id]['lastVisit']);
        self::assertSame([], self::body($this->req('GET', '/api/clients', null, $b['token'])));
        self::assertSame(403, $this->req('GET', '/api/clients', null, $this->seedStaff($a['businessId'])['token'])->status);

        $edit = ['name' => 'Anna B', 'email' => 'new@mail.lu', 'birthday' => '1990-02-03', 'marketing' => true];
        self::assertSame(404, $this->req('PUT', "/api/clients/$id", $edit, $b['token'])->status);
        self::assertSame(404, $this->req('DELETE', "/api/clients/$id", null, $b['token'])->status);
        self::assertSame(400, $this->req('PUT', "/api/clients/$id", ['email' => 'no'] + $edit, $a['token'])->status);
        self::assertSame(204, $this->req('PUT', "/api/clients/$id", $edit, $a['token'])->status);
        $list = array_column(self::body($this->req('GET', '/api/clients', null, $a['token'])), null, 'id');
        self::assertSame(['Anna B', 'new@mail.lu', '1990-02-03', true], [$list[$id]['name'], $list[$id]['email'], $list[$id]['birthday'], $list[$id]['canEmail']]);

        self::assertSame(204, $this->req('DELETE', "/api/clients/$id", null, $a['token'])->status);
        self::assertSame([$keep], array_column(self::body($this->req('GET', '/api/clients', null, $a['token'])), 'id'));
        self::assertSame(404, $this->req('GET', "/api/pass/$id/google")->status);
        self::assertSame(['Hi'], array_column(self::body($this->req('GET', '/api/messages', null, $a['token'])), 'title'));
    }

    public function testEmailIsPersonalAndRespectsConsentAndUnsubscribe(): void
    {
        $a = $this->seedBusiness(['name' => "Chez\r\n\"Lina\""]);
        $other = $this->seedBusiness();
        Plan::set($a['businessId'], 'pro');
        $yes = $this->join($a['businessId'], 'Anna <b>', 'anna@mail.lu', true);
        $no = $this->join($a['businessId'], 'Ben', 'ben@mail.lu', false);
        $bad = $this->join($a['businessId'], 'Fay', 'fail@mail.lu', true);
        $foreign = $this->join($other['businessId'], 'Zed', 'zed@mail.lu', true);
        $mail = ['ids' => [$yes, $yes, $no, $bad, $foreign], 'subject' => 'Hi {name}', 'body' => "Dear {name}\n<script>"];
        self::assertSame(['sent' => 1, 'skipped' => 2, 'failed' => 1], self::body($this->req('POST', '/api/clients/email', $mail, $a['token'])));
        $m = $this->sent[0];
        self::assertSame(['anna@mail.lu', 'Hi Anna <b>', $a['owner']['email']], [$m['to'], $m['subject'], $m['opts']['replyTo']]);
        self::assertStringContainsString('Dear Anna &lt;b&gt;', $m['html']);
        self::assertStringNotContainsString('<script>', $m['html']);
        self::assertSame('"Chez Lina" <no-reply@x.lu>', Mail::fromHeader('Biome <no-reply@x.lu>', $m['opts']));

        // One-click unsubscribe (form body, no session), then neither the shop nor a new sign-up can undo it.
        self::assertSame(200, $this->req('POST', '/api/public/unsubscribe/unknown')->status);
        $path = substr($m['opts']['unsubscribe'], strlen('https://biome.test/api/index.php'));
        self::assertSame(200, $this->rawReq('POST', "/api$path", 'List-Unsubscribe=One-Click', null, ['Content-Type' => 'application/x-www-form-urlencoded'])->status);
        $this->req('PUT', "/api/clients/$yes", ['name' => 'Anna', 'email' => 'anna@mail.lu', 'marketing' => true], $a['token']);
        $again = $this->join($a['businessId'], 'Anna', 'anna@mail.lu', true);
        self::assertSame(0, $this->req('POST', '/api/clients/email', ['ids' => [$yes, $again]] + $mail, $a['token'])->data['sent']);

        self::assertSame(400, $this->req('POST', '/api/clients/email', ['ids' => array_fill(0, 51, $yes)] + $mail, $a['token'])->status);
        $this->setLimits(['client_email' => [0, 86400]]);
        self::assertSame(429, $this->req('POST', '/api/clients/email', ['ids' => [$bad]] + $mail, $a['token'])->status);
    }

    public function testOnlyTheGoogleVerifiedAdministratorSeesEveryShop(): void
    {
        $boss = $this->seedBusiness(['name' => 'HQ']);
        $shop = $this->seedBusiness(['name' => 'Shop']);
        Db::run('UPDATE users SET email = ? WHERE id = ?', ['boss@biome.test', $boss['owner']['id']]);
        $id = $this->join($shop['businessId'], 'Anna', 'anna@mail.lu', true);
        $base = '/api/admin/shops';
        // Right address, but nobody proved it is theirs yet.
        self::assertSame(404, $this->req('GET', $base, null, $boss['token'])->status);
        self::assertArrayNotHasKey('admin', $this->req('GET', '/api/auth/me', null, $boss['token'])->data);
        GoogleLogin::link('sub-boss', $boss['owner']['id']);
        GoogleLogin::link('sub-shop', $shop['owner']['id']);
        self::assertTrue($this->req('GET', '/api/auth/me', null, $boss['token'])->data['admin']);

        foreach ([['GET', $base, null], ['GET', "$base/{$shop['businessId']}/clients", null], ['PUT', "$base/{$shop['businessId']}/plan", ['plan' => 'pro']]] as [$m, $p, $body]) {
            self::assertSame(404, $this->req($m, $p, $body, $shop['token'])->status, "$m $p");
            self::assertSame(401, $this->req($m, $p, $body)->status, "$m $p");
        }
        $this->req('POST', '/api/plan/request', null, $shop['token']);
        $row = array_column(self::body($this->req('GET', $base, null, $boss['token'])), null, 'id')[$shop['businessId']];
        self::assertSame(['Shop', $shop['owner']['email'], 1, 'free'], [$row['name'], $row['email'], $row['clients'], $row['plan']]);
        self::assertNotNull($row['requestedAt']);
        self::assertSame([$id], array_column(self::body($this->req('GET', "$base/{$shop['businessId']}/clients", null, $boss['token'])), 'id'));
        self::assertSame(400, $this->req('PUT', "$base/{$shop['businessId']}/plan", ['plan' => 'gold'], $boss['token'])->status);
        self::assertSame(204, $this->req('PUT', "$base/{$shop['businessId']}/plan", ['plan' => 'pro'], $boss['token'])->status);
        self::assertSame(200, $this->req('GET', '/api/clients', null, $shop['token'])->status);
    }
}
