<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/**
 * Connect API: another app (e.g. an ordering app) acts for one business with a secret key "biome_<token>".
 * Only sha256(key) is stored. The app's own customer id (external_id) maps to one BIOME customer;
 * an order_id stamps at most once, so retries are safe.
 */
final class Connect
{
    public const PREFIX = 'biome_';

    /** @return array{id:string,key:string,label:string,createdAt:string} the raw key is returned only here */
    public static function createKey(string $businessId, string $label): array
    {
        $id = Ids::new();
        $key = self::PREFIX . Ids::token();
        $now = Time::nowIso();
        Db::run(
            'INSERT INTO api_keys (id, business_id, key_hash, label, created_at) VALUES (?, ?, ?, ?, ?)',
            [$id, $businessId, hash('sha256', $key), $label, $now],
        );
        return ['id' => $id, 'key' => $key, 'label' => $label, 'createdAt' => $now];
    }

    public static function listKeys(string $businessId): array
    {
        $rows = Db::all('SELECT id, label, created_at, revoked_at FROM api_keys WHERE business_id = ? ORDER BY created_at', [$businessId]);
        return array_map(static fn (array $r): array => [
            'id' => (string) $r['id'], 'label' => (string) $r['label'],
            'createdAt' => (string) $r['created_at'], 'revokedAt' => $r['revoked_at'] === null ? null : (string) $r['revoked_at'],
        ], $rows);
    }

    public static function revokeKey(string $businessId, string $id): void
    {
        $n = Db::run('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND business_id = ? AND revoked_at IS NULL',
            [Time::nowIso(), $id, $businessId])->rowCount();
        if ($n === 0 && Db::one('SELECT id FROM api_keys WHERE id = ? AND business_id = ?', [$id, $businessId]) === null) {
            throw new ApiError(404, 'not_found', 'errors.notFound');
        }
    }

    /** Business id for the request's "Authorization: Bearer biome_…" key; 401 when missing, unknown or revoked. */
    public static function requireKey(Request $r): string
    {
        $hash = Auth::bearerHash($r);
        $row = $hash === null ? null : Db::one('SELECT business_id FROM api_keys WHERE key_hash = ? AND revoked_at IS NULL', [$hash]);
        if ($row === null) throw new ApiError(401, 'unauthorized', 'errors.unauthorized');
        RateLimit::hit('connect_key', $hash);
        return (string) $row['business_id'];
    }

    /** Finds or creates the customer for $externalId. */
    public static function customer(string $businessId, string $externalId, string $name): array
    {
        $id = self::customerId($businessId, $externalId);
        if ($id === null) {
            $id = Loyalty::createCustomer(['businessId' => $businessId, 'name' => $name])['customerId'];
            if (Db::insertIgnore('connect_customers', ['business_id' => $businessId, 'external_id' => $externalId, 'customer_id' => $id]) === 0) {
                // ponytail: a parallel first call won the race; the extra customer row stays unused.
                $id = (string) self::customerId($businessId, $externalId);
            }
        }
        return self::view($id);
    }

    /** One stamp per order id; a repeated order id returns the card unchanged. */
    public static function stamp(string $businessId, string $externalId, string $orderId): array
    {
        $id = self::customerId($businessId, $externalId);
        if ($id === null) throw new ApiError(404, 'not_found', 'errors.notFound');
        $added = Db::tx(static function () use ($businessId, $id, $orderId): bool {
            if (Db::insertIgnore('connect_orders', ['business_id' => $businessId, 'order_id' => $orderId, 'created_at' => Time::nowIso()]) === 0) return false;
            Loyalty::addStamp($businessId, $id);
            return true;
        });
        if ($added && GoogleWallet::enabled()) App::defer(static fn () => GoogleWallet::sync($id));
        return self::view($id) + ['added' => $added];
    }

    public static function get(string $businessId, string $externalId): array
    {
        $id = self::customerId($businessId, $externalId);
        if ($id === null) throw new ApiError(404, 'not_found', 'errors.notFound');
        return self::view($id);
    }

    private static function customerId(string $businessId, string $externalId): ?string
    {
        $r = Db::one('SELECT customer_id FROM connect_customers WHERE business_id = ? AND external_id = ?', [$businessId, $externalId]);
        return $r === null ? null : (string) $r['customer_id'];
    }

    private static function view(string $customerId): array
    {
        $v = (array) Loyalty::customerView($customerId);
        $base = rtrim((string) Config::get('app.url', ''), '/');
        return [
            'customerId' => $customerId,
            'stamps' => $v['stamps'],
            'stampsRequired' => $v['stampsRequired'],
            'redeemable' => $v['redeemable'],
            'reward' => $v['reward'],
            'cardUrl' => $base . '/card/?id=' . rawurlencode($customerId),
            'googleWalletUrl' => GoogleWallet::enabled() ? $base . '/api/index.php/pass/' . rawurlencode($customerId) . '/google/save' : null,
        ];
    }
}
