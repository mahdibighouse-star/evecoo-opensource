<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/**
 * 'free' or 'pro' per shop. Pro unlocks the client list and client e-mails.
 * ponytail: an administrator switches plans by hand after payment; call set() from a payment webhook once one exists.
 */
final class Plan
{
    /** @return array{plan:string,requestedAt:?string,clients:int} */
    public static function get(string $businessId): array
    {
        $r = Db::one('SELECT plan, requested_at FROM business_plans WHERE business_id = ?', [$businessId]);
        return [
            'plan' => (string) ($r['plan'] ?? 'free'),
            'requestedAt' => $r['requested_at'] ?? null,
            'clients' => (int) (Db::one('SELECT COUNT(*) AS n FROM customers WHERE business_id = ?', [$businessId])['n'] ?? 0),
        ];
    }

    public static function requirePro(string $businessId): void
    {
        if (self::get($businessId)['plan'] !== 'pro') throw new ApiError(403, 'upgrade_required', 'errors.upgradeRequired');
    }

    public static function set(string $businessId, string $plan): void
    {
        if (Db::one('SELECT id FROM businesses WHERE id = ?', [$businessId]) === null) throw new ApiError(404, 'not_found', 'errors.notFound');
        Db::insertIgnore('business_plans', ['business_id' => $businessId, 'plan' => 'free', 'updated_at' => Time::nowIso()]);
        Db::run('UPDATE business_plans SET plan = ?, requested_at = NULL, updated_at = ? WHERE business_id = ?', [$plan, Time::nowIso(), $businessId]);
    }

    /** Records the wish to upgrade; administrators get one e-mail per open request. */
    public static function request(array $owner): array
    {
        $id = $owner['businessId'];
        $now = Time::nowIso();
        Db::insertIgnore('business_plans', ['business_id' => $id, 'plan' => 'free', 'updated_at' => $now]);
        $new = Db::run("UPDATE business_plans SET requested_at = ? WHERE business_id = ? AND plan = 'free' AND requested_at IS NULL", [$now, $id])->rowCount();
        if ($new > 0) App::defer(static fn () => Mail::sendUpgradeRequest($owner['businessName'], $owner['email']));
        return self::get($id);
    }
}
