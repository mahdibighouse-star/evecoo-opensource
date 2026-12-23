<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/**
 * "Continue with Google". The browser gets an OpenID Connect ID token from Google (response_type=id_token, no client
 * secret) and posts it here with the nonce it generated. Accounts are matched on Google's stable 'sub'.
 * An existing e-mail account is only linked after its password was given once: sign-up does not verify addresses, so
 * linking on e-mail alone would let whoever registered an address first keep a password to its real owner's account.
 */
final class GoogleLogin
{
    /** key id => PEM certificate */
    public const CERTS_URL = 'https://www.googleapis.com/oauth2/v1/certs';
    /** Public identifier (not a secret). Config 'google_login.client_id' overrides it; '' disables the feature. */
    public const CLIENT_ID = '277098815902-ln1je7lnfr48aa87nebau6d3lr53d6lo.apps.googleusercontent.com';

    /** @var null|callable(): string */
    private static $certs = null;

    public static function clientId(): string
    {
        return (string) Config::get('google_login.client_id', self::CLIENT_ID);
    }

    /** Replaces the certificate download (tests); null restores it. */
    public static function setCerts(?callable $c): void
    {
        self::$certs = $c;
    }

    /** @return array{token:string,role:string} */
    public static function login(string $credential, string $nonce, ?string $password, ?string $businessName, Request $r): array
    {
        $g = self::verify($credential, $nonce);
        $linked = Db::one(
            'SELECT u.id AS id, u.role AS role FROM google_accounts g JOIN users u ON u.id = g.user_id WHERE g.google_sub = ?',
            [$g['sub']],
        );
        if ($linked !== null) {
            return ['token' => Auth::createSession((string) $linked['id']), 'role' => (string) $linked['role']];
        }

        $user = Db::one('SELECT id FROM users WHERE email = ?', [$g['email']]);
        if ($user !== null) {
            if ($password === null) {
                throw new ApiError(409, 'google_password_required', 'errors.googlePassword', ['email' => $g['email']]);
            }
            $session = Accounts::login(['email' => $g['email'], 'password' => $password]);
            Db::tx(static function () use ($user, $g): void {
                Db::run('DELETE FROM google_accounts WHERE user_id = ?', [(string) $user['id']]);
                self::link($g['sub'], (string) $user['id']);
            });
            return $session;
        }

        if ($businessName === null) {
            throw new ApiError(409, 'google_business_required', 'errors.googleBusiness', ['email' => $g['email']]);
        }
        RateLimit::hit('signup_ip', $r->ip);
        // Random password: the owner can set a real one later through "forgot password".
        $created = Accounts::signup(
            ['email' => $g['email'], 'password' => Ids::token(), 'businessName' => $businessName],
            I18n::fromRequest($r),
            $g['sub'],
        );
        return ['token' => $created['token'], 'role' => 'owner'];
    }

    public static function link(string $sub, string $userId): void
    {
        Db::run('INSERT INTO google_accounts (google_sub, user_id, created_at) VALUES (?, ?, ?)', [$sub, $userId, Time::nowIso()]);
    }

    /** @return array{sub:string,email:string} */
    private static function verify(string $jwt, string $nonce): array
    {
        $clientId = self::clientId();
        if ($clientId === '') throw new ApiError(503, 'google_login_disabled', 'errors.googleInvalid');
        $parts = explode('.', $jwt);
        if (count($parts) !== 3) self::invalid();
        [$h, $p, $s] = array_map(self::decode(...), $parts);
        $head = json_decode($h, true);
        $claims = json_decode($p, true);
        if (!is_array($head) || !is_array($claims)) self::invalid();
        if (($head['alg'] ?? null) !== 'RS256' || !is_string($head['kid'] ?? null)) self::invalid();

        // Cheap claim checks first, so junk never triggers the certificate download.
        $now = time();
        if (($claims['aud'] ?? null) !== $clientId) self::invalid();
        if (!in_array($claims['iss'] ?? null, ['https://accounts.google.com', 'accounts.google.com'], true)) self::invalid();
        if (!is_int($claims['exp'] ?? null) || $claims['exp'] <= $now) self::invalid();
        if (!is_string($claims['nonce'] ?? null) || !hash_equals($claims['nonce'], $nonce)) self::invalid();
        if (($claims['email_verified'] ?? null) !== true) self::invalid();
        $sub = $claims['sub'] ?? null;
        if (!is_string($sub) || $sub === '' || strlen($sub) > 255) self::invalid();

        $certs = json_decode(self::$certs !== null ? (self::$certs)() : self::download(), true);
        $pem = is_array($certs) ? ($certs[$head['kid']] ?? null) : null;
        if (!is_string($pem)) self::invalid();
        $key = openssl_pkey_get_public($pem);
        if ($key === false || openssl_verify($parts[0] . '.' . $parts[1], $s, $key, OPENSSL_ALGO_SHA256) !== 1) self::invalid();

        return ['sub' => $sub, 'email' => Validate::email($claims, 'email')];
    }

    private static function decode(string $s): string
    {
        $d = base64_decode(strtr($s, '-_', '+/'), true);
        if ($d === false) self::invalid();
        return $d;
    }

    // ponytail: one small download per Google sign-in; cache by Cache-Control max-age if sign-ins get frequent.
    private static function download(): string
    {
        $ch = curl_init(self::CERTS_URL);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        ]);
        $res = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        if (!is_string($res) || $status !== 200) throw new \RuntimeException('google login: certificates HTTP ' . $status);
        return $res;
    }

    private static function invalid(): never
    {
        throw new ApiError(401, 'google_invalid', 'errors.googleInvalid');
    }
}
