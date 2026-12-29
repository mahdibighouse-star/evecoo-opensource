<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/** A shop's client list: contact details, edits, removal and personal e-mails. */
final class Clients
{
    public const MAX_RECIPIENTS = 50;

    /** Validated address that mail servers accept (Validate::email alone is looser). */
    public static function email(array $b): string
    {
        $e = Validate::email($b, 'email');
        if (filter_var($e, FILTER_VALIDATE_EMAIL) === false) throw new ApiError(400, 'validation_error', 'errors.validation.email', ['field' => 'email']);
        return $e;
    }

    public static function list(string $businessId): array
    {
        // ponytail: whole list in one response; page it when a shop passes a few thousand clients.
        $rows = Db::all(
            "SELECT c.id, c.name, c.birthday, c.stamps, c.created_at, k.email, k.consent_at,
                (SELECT MAX(e.created_at) FROM stamp_events e WHERE e.customer_id = c.id AND e.kind = 'stamp') AS last_visit
             FROM customers c LEFT JOIN customer_contacts k ON k.customer_id = c.id
             WHERE c.business_id = ? ORDER BY c.created_at DESC, c.id",
            [$businessId],
        );
        return array_map(static function (array $r) use ($businessId): array {
            $email = $r['email'] === null ? null : (string) $r['email'];
            $out = $email !== null && self::optedOut($businessId, $email);
            return [
                'id' => (string) $r['id'], 'name' => (string) $r['name'], 'email' => $email,
                'birthday' => $r['birthday'], 'stamps' => (int) $r['stamps'], 'createdAt' => (string) $r['created_at'],
                'lastVisit' => $r['last_visit'], 'canEmail' => $email !== null && $r['consent_at'] !== null && !$out, 'optedOut' => $out,
            ];
        }, $rows);
    }

    /** Stores, changes or (null) removes the address. Consent belongs to the address it was given for. */
    public static function setContact(string $customerId, ?string $email, bool $consent): void
    {
        if ($email === null) {
            Db::run('DELETE FROM customer_contacts WHERE customer_id = ?', [$customerId]);
            return;
        }
        $old = Db::one('SELECT email, consent_at FROM customer_contacts WHERE customer_id = ?', [$customerId]);
        $at = $consent ? (($old['email'] ?? null) === $email ? ($old['consent_at'] ?? Time::nowIso()) : Time::nowIso()) : null;
        if ($old === null) {
            Db::run('INSERT INTO customer_contacts (customer_id, email, consent_at, unsub_token) VALUES (?, ?, ?, ?)', [$customerId, $email, $at, Ids::token()]);
        } else {
            Db::run('UPDATE customer_contacts SET email = ?, consent_at = ? WHERE customer_id = ?', [$email, $at, $customerId]);
        }
    }

    /** @param array{name:string,birthday:?string,email:?string,marketing:bool} $i */
    public static function update(string $businessId, string $id, array $i): void
    {
        self::owned($businessId, $id);
        Db::tx(static function () use ($id, $i): void {
            Db::run('UPDATE customers SET name = ?, birthday = ? WHERE id = ?', [$i['name'], $i['birthday'], $id]);
            self::setContact($id, $i['email'], $i['marketing']);
        });
        if (GoogleWallet::enabled()) App::defer(static fn () => GoogleWallet::sync($id));
    }

    /** Erases the client: card, visits, contact details and the messages addressed only to them. */
    public static function delete(string $businessId, string $id): void
    {
        self::owned($businessId, $id);
        Db::tx(static function () use ($id): void {
            $own = Db::all("SELECT m.id FROM messages m JOIN message_recipients r ON r.message_id = m.id WHERE r.customer_id = ? AND m.kind <> 'broadcast'", [$id]);
            foreach (['message_recipients', 'automation_log', 'stamp_events', 'connect_customers', 'customer_contacts'] as $t) {
                Db::run("DELETE FROM $t WHERE customer_id = ?", [$id]);
            }
            foreach ($own as $m) Db::run('DELETE FROM messages WHERE id = ?', [(string) $m['id']]);
            Db::run('DELETE FROM customers WHERE id = ?', [$id]);
        });
        if (GoogleWallet::enabled()) App::defer(static fn () => GoogleWallet::expire($id));
    }

    /**
     * One separate e-mail per client; "{name}" becomes the client's name. Clients without consent, or who
     * unsubscribed, are skipped.
     * @param list<string> $ids
     * @return array{sent:int,skipped:int,failed:int}
     */
    public static function sendEmail(array $owner, array $ids, string $subject, string $body): array
    {
        $ids = array_values(array_unique($ids));
        $biz = Db::one('SELECT name, locale FROM businesses WHERE id = ?', [$owner['businessId']]);
        $marks = implode(',', array_fill(0, count($ids), '?'));
        $rows = Db::all(
            "SELECT c.name, k.email, k.unsub_token FROM customers c JOIN customer_contacts k ON k.customer_id = c.id
             WHERE c.business_id = ? AND k.consent_at IS NOT NULL AND c.id IN ($marks)",
            [$owner['businessId'], ...$ids],
        );
        $rows = array_values(array_filter($rows, static fn (array $r): bool => !self::optedOut($owner['businessId'], (string) $r['email'])));
        foreach ($rows as $_) RateLimit::hit('client_email', $owner['businessId']);
        @set_time_limit(0);
        ignore_user_abort(true);
        $failed = 0;
        foreach ($rows as $r) {
            $fill = static fn (string $s): string => str_replace('{name}', (string) $r['name'], $s);
            try {
                Mail::sendToClient((string) $r['email'], (string) $biz['locale'], (string) $biz['name'], $owner['email'],
                    (string) preg_replace('/\s+/u', ' ', $fill($subject)), $fill($body), (string) $r['unsub_token']);
            } catch (\Throwable $e) {
                $failed++;
                App::log($e);
            }
        }
        return ['sent' => count($rows) - $failed, 'skipped' => count($ids) - count($rows), 'failed' => $failed];
    }

    /** Permanent for this shop and address: neither the shop nor a new sign-up can switch it back on. */
    public static function unsubscribe(string $token): void
    {
        $r = Db::one('SELECT c.business_id, k.email FROM customer_contacts k JOIN customers c ON c.id = k.customer_id WHERE k.unsub_token = ?', [$token]);
        if ($r === null) return; // removed meanwhile: nothing left to e-mail
        Db::insertIgnore('email_optouts', ['hash' => self::hash((string) $r['business_id'], (string) $r['email']), 'created_at' => Time::nowIso()]);
    }

    private static function optedOut(string $businessId, string $email): bool
    {
        return Db::one('SELECT 1 AS x FROM email_optouts WHERE hash = ?', [self::hash($businessId, $email)]) !== null;
    }

    private static function hash(string $businessId, string $email): string
    {
        return hash('sha256', $businessId . '|' . $email);
    }

    private static function owned(string $businessId, string $id): void
    {
        if (Db::one('SELECT id FROM customers WHERE id = ? AND business_id = ?', [$id, $businessId]) === null) {
            throw new ApiError(404, 'not_found', 'errors.notFound');
        }
    }
}
