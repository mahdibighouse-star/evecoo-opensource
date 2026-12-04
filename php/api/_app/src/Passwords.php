<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/** Forgot / reset / change password. Inputs arrive validated by routes/auth.php. */
final class Passwords
{
    public const RESET_MINUTES = 60;

    /**
     * Same observable result whether or not the account exists: rate limits count on both paths, the e-mail is sent
     * after the response (App::defer), the caller always answers 202 {ok:true}.
     * A new token invalidates every earlier token of that user. Only sha256(token) is stored.
     */
    public static function forgot(string $email): void
    {
        $row = Db::one(
            'SELECT u.id AS id, u.email AS email, b.locale AS locale FROM users u JOIN businesses b ON b.id = u.business_id WHERE u.email = ?',
            [$email],
        );
        // Per account, not per spelling (MySQL _ci collation matches accent/width variants), like login_email.
        RateLimit::hit('forgot_email', $row === null ? $email : 'user:' . (string) $row['id']);
        $now = Time::nowMs();
        Db::run('DELETE FROM password_resets WHERE expires_at <= ?', [Time::toIso($now)]);
        $token = Ids::token();
        if ($row === null) return;

        $userId = (string) $row['id'];
        Db::tx(static function () use ($userId, $token, $now): void {
            Db::run('DELETE FROM password_resets WHERE user_id = ?', [$userId]);
            Db::run(
                'INSERT INTO password_resets (token_hash, user_id, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, NULL)',
                [hash('sha256', $token), $userId, Time::toIso($now), Time::toIso($now + self::RESET_MINUTES * 60000)],
            );
        });
        $to = (string) $row['email'];
        $locale = (string) $row['locale'];
        App::defer(static fn () => Mail::sendPasswordReset($to, $locale, $token, self::RESET_MINUTES));
    }

    /**
     * Unknown token => 400 reset_invalid; expired or already used => 410 reset_invalid. On success: new hash,
     * token marked used (atomically, so it works once even under concurrency), every session of the user revoked.
     */
    public static function reset(string $token, string $password): void
    {
        $tokenHash = hash('sha256', $token);
        $row = Db::one('SELECT user_id, expires_at, used_at FROM password_resets WHERE token_hash = ?', [$tokenHash]);
        if ($row === null) throw new ApiError(400, 'reset_invalid', 'errors.resetInvalid');
        $now = Time::nowIso();
        if ($row['used_at'] !== null || (string) $row['expires_at'] <= $now) self::gone();

        $hash = Auth::hashPassword($password);
        $userId = (string) $row['user_id'];
        Db::tx(static function () use ($tokenHash, $userId, $hash, $now): void {
            $claimed = Db::run(
                'UPDATE password_resets SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?',
                [$now, $tokenHash, $now],
            )->rowCount();
            if ($claimed !== 1) self::gone();
            Db::run('UPDATE users SET password_hash = ? WHERE id = ?', [$hash, $userId]);
            Db::run('DELETE FROM password_resets WHERE user_id = ? AND token_hash <> ?', [$userId, $tokenHash]);
            Auth::revokeAllSessions($userId);
        });
        // The owner proved control of the mailbox: lift a login lockout from earlier failed guesses.
        RateLimit::clear('login_email', 'user:' . $userId);
    }

    /** Verifies $current (wrong => 400 invalid_password), stores $new, revokes every other session of the user. */
    public static function change(array $user, string $currentTokenHash, string $current, string $new): void
    {
        $userId = (string) $user['id'];
        $row = Db::one('SELECT password_hash FROM users WHERE id = ?', [$userId]);
        if ($row === null || !Auth::verifyPassword($current, (string) $row['password_hash'])) {
            throw new ApiError(400, 'invalid_password', 'errors.wrongPassword', ['field' => 'current']);
        }
        RateLimit::clear('password_change', 'user:' . $userId);
        $hash = Auth::hashPassword($new);
        Db::tx(static function () use ($userId, $hash, $currentTokenHash): void {
            Db::run('UPDATE users SET password_hash = ? WHERE id = ?', [$hash, $userId]);
            Auth::revokeAllSessions($userId, $currentTokenHash);
            Db::run('DELETE FROM password_resets WHERE user_id = ?', [$userId]);
        });
    }

    private static function gone(): never
    {
        throw new ApiError(410, 'reset_invalid', 'errors.resetInvalid');
    }
}
