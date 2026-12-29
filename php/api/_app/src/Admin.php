<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/**
 * Platform administrator (runs Biome itself, sees every shop). The address list lives only on the server: config
 * 'admin_emails' or api/_app/admins.php. Sign-up does not verify addresses, so the account must also be linked with
 * "Continue with Google", which does.
 */
final class Admin
{
    /** @return list<string> */
    public static function emails(): array
    {
        $list = Config::get('admin_emails');
        if ($list === null) {
            $file = dirname(__DIR__) . '/admins.php';
            $list = is_file($file) ? (static fn (string $f): mixed => require $f)($file) : [];
        }
        return is_array($list) ? array_values(array_map(static fn ($e): string => mb_strtolower((string) $e, 'UTF-8'), $list)) : [];
    }

    public static function is(array $user): bool
    {
        return $user['role'] === 'owner'
            && in_array(mb_strtolower($user['email'], 'UTF-8'), self::emails(), true)
            && Db::one('SELECT 1 AS x FROM google_accounts WHERE user_id = ?', [$user['id']]) !== null;
    }

    /** 404 for everyone else: the endpoints do not advertise themselves. */
    public static function require(Request $r): array
    {
        $u = Auth::requireUser($r);
        if (!self::is($u)) throw new ApiError(404, 'not_found', 'errors.notFound');
        return $u;
    }

    public static function shops(): array
    {
        $rows = Db::all(
            "SELECT b.id, b.name, b.created_at, p.plan, p.requested_at,
                (SELECT MIN(u.email) FROM users u WHERE u.business_id = b.id AND u.role = 'owner') AS email,
                (SELECT COUNT(*) FROM customers c WHERE c.business_id = b.id) AS clients
             FROM businesses b LEFT JOIN business_plans p ON p.business_id = b.id ORDER BY b.created_at DESC, b.id",
        );
        return array_map(static fn (array $r): array => [
            'id' => (string) $r['id'], 'name' => (string) $r['name'], 'email' => (string) $r['email'],
            'createdAt' => (string) $r['created_at'], 'clients' => (int) $r['clients'],
            'plan' => (string) ($r['plan'] ?? 'free'), 'requestedAt' => $r['requested_at'],
        ], $rows);
    }
}
