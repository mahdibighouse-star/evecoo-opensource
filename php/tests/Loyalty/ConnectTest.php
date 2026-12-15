<?php
declare(strict_types=1);

namespace Evecoo\Tests\Loyalty;

use Evecoo\Tests\Support\TestCase;

final class ConnectTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->setConfig('app', ['url' => 'https://biome.test']);
        $this->setConfig('google_wallet', ['issuer_id' => '', 'key_file' => '']);
    }

    private function key(array $b): string
    {
        $r = $this->req('POST', '/api/connect/keys', ['label' => 'A Tavola'], $b['token']);
        $this->assertSame(201, $r->status);
        return self::body($r)['key'];
    }

    public function testOnlyOwnerManagesKeysAndKeyIsShownOnce(): void
    {
        $b = $this->seedBusiness();
        $staff = $this->seedStaff($b['businessId']);
        $this->assertSame(403, $this->req('POST', '/api/connect/keys', ['label' => 'x'], $staff['token'])->status);
        $key = $this->key($b);
        $this->assertStringStartsWith('biome_', $key);
        $list = self::body($this->req('GET', '/api/connect/keys', null, $b['token']))['keys'];
        $this->assertCount(1, $list);
        $this->assertStringNotContainsString($key, (string) json_encode($list));
    }

    public function testCustomerStampAndIdempotentOrder(): void
    {
        $b = $this->seedBusiness(['stampsRequired' => 3]);
        $key = $this->key($b);
        $c = self::body($this->req('POST', '/api/connect/customers', ['externalId' => 'u1', 'name' => 'Ana'], $key));
        $again = self::body($this->req('POST', '/api/connect/customers', ['externalId' => 'u1', 'name' => 'Ana'], $key));
        $this->assertSame($c['customerId'], $again['customerId']);
        $this->assertSame(0, $c['stamps']);
        $this->assertNull($c['googleWalletUrl']);

        $s1 = self::body($this->req('POST', '/api/connect/stamps', ['externalId' => 'u1', 'orderId' => 'o1'], $key));
        $s2 = self::body($this->req('POST', '/api/connect/stamps', ['externalId' => 'u1', 'orderId' => 'o1'], $key));
        $this->assertSame([1, true], [$s1['stamps'], $s1['added']]);
        $this->assertSame([1, false], [$s2['stamps'], $s2['added']]);
        $this->assertSame(1, self::body($this->req('GET', '/api/connect/customers/u1', null, $key))['stamps']);
        $this->assertSame(404, $this->req('POST', '/api/connect/stamps', ['externalId' => 'nobody', 'orderId' => 'o2'], $key)->status);
    }

    public function testBadRevokedAndOtherBusinessKeys(): void
    {
        $a = $this->seedBusiness();
        $other = $this->seedBusiness();
        $key = $this->key($a);
        $otherKey = $this->key($other);
        $this->req('POST', '/api/connect/customers', ['externalId' => 'u1', 'name' => 'Ana'], $key);

        $this->assertSame(401, $this->req('GET', '/api/connect/customers/u1', null, 'biome_wrong')->status);
        $this->assertSame(401, $this->req('GET', '/api/connect/customers/u1', null, $a['token'])->status);
        $this->assertSame(404, $this->req('GET', '/api/connect/customers/u1', null, $otherKey)->status);

        $id = self::body($this->req('GET', '/api/connect/keys', null, $a['token']))['keys'][0]['id'];
        $this->assertSame(404, $this->req('DELETE', '/api/connect/keys/' . $id, null, $other['token'])->status);
        $this->assertSame(204, $this->req('DELETE', '/api/connect/keys/' . $id, null, $a['token'])->status);
        $this->assertSame(401, $this->req('GET', '/api/connect/customers/u1', null, $key)->status);
    }
}
