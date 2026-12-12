<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/**
 * Google Wallet loyalty cards. Config 'google_wallet' => ['issuer_id' => '338…', 'key_file' => '/abs/path/service-account.json'].
 * One loyalty class per business (issuer.b_<businessId>), one loyalty object per customer (issuer.c_<customerId>).
 * saveUrl(): "Add to Google Wallet" link, a JWT signed with the service-account key that carries class + object inline.
 * sync(): after a stamp/redeem, PATCH the object's stamp count through the REST API (404 = never saved, ignored).
 * The private key is never logged or included in exception messages.
 */
final class GoogleWallet
{
    public const SAVE_BASE = 'https://pay.google.com/gp/v/save/';
    public const API = 'https://walletobjects.googleapis.com/walletobjects/v1';
    public const TOKEN_URL = 'https://oauth2.googleapis.com/token';
    public const SCOPE = 'https://www.googleapis.com/auth/wallet_object.issuer';

    /** @var null|callable(string $method, string $url, array $headers, string $body): array{0:int,1:string} */
    private static $transport = null;

    public static function enabled(): bool
    {
        return (string) Config::get('google_wallet.issuer_id', '') !== ''
            && ((string) Config::get('google_wallet.key_json', '') !== '' || (string) Config::get('google_wallet.key_file', '') !== '');
    }

    /** Replaces the HTTPS transport (tests); null restores curl. */
    public static function setTransport(?callable $t): void
    {
        self::$transport = $t;
    }

    public static function saveUrl(string $customerId): string
    {
        $v = Loyalty::customerView($customerId);
        if ($v === null) throw new ApiError(404, 'not_found', 'errors.notFound');
        $key = self::key();
        $businessId = (string) Db::one('SELECT business_id FROM customers WHERE id = ?', [$customerId])['business_id'];
        $claims = [
            'iss' => $key['client_email'],
            'aud' => 'google',
            'typ' => 'savetowallet',
            'iat' => time(),
            'origins' => [self::appUrl()],
            'payload' => [
                'loyaltyClasses' => [self::classBody($businessId, $v)],
                'loyaltyObjects' => [self::objectBody($businessId, $v)],
            ],
        ];
        return self::SAVE_BASE . self::jwt($claims, $key['private_key']);
    }

    /** Pushes the current stamp count to Google. Never throws for "card not in any wallet" (404). */
    public static function sync(string $customerId): void
    {
        $v = Loyalty::customerView($customerId);
        if ($v === null) return;
        $patch = ['loyaltyPoints' => self::points($v)];
        [$status] = self::call('PATCH', self::API . '/loyaltyObject/' . rawurlencode(self::objectId($customerId)), $patch);
        if ($status === 404) return;
        if ($status < 200 || $status >= 300) throw new \RuntimeException('google wallet: HTTP ' . $status);
    }

    public static function objectId(string $customerId): string
    {
        return self::issuer() . '.c_' . $customerId;
    }

    public static function classId(string $businessId): string
    {
        return self::issuer() . '.b_' . $businessId;
    }

    private static function classBody(string $businessId, array $v): array
    {
        return [
            'id' => self::classId($businessId),
            'issuerName' => $v['businessName'],
            'programName' => $v['cardName'],
            'programLogo' => ['sourceUri' => ['uri' => self::appUrl() . '/wallet-logo.png']],
            'hexBackgroundColor' => $v['color'],
            'reviewStatus' => 'UNDER_REVIEW',
        ];
    }

    private static function objectBody(string $businessId, array $v): array
    {
        return [
            'id' => self::objectId($v['customerId']),
            'classId' => self::classId($businessId),
            'state' => 'ACTIVE',
            'accountId' => $v['customerId'],
            'accountName' => $v['name'],
            'loyaltyPoints' => self::points($v),
            'barcode' => ['type' => 'QR_CODE', 'value' => $v['customerId']],
            'textModulesData' => [['id' => 'reward', 'header' => 'Reward', 'body' => $v['reward']]],
            'linksModuleData' => ['uris' => [['id' => 'card', 'uri' => self::appUrl() . '/card/?id=' . rawurlencode($v['customerId']), 'description' => 'Card']]],
        ];
    }

    private static function points(array $v): array
    {
        return ['label' => 'Stamps', 'balance' => ['string' => $v['stamps'] . ' / ' . $v['stampsRequired']]];
    }

    /** @return array{0:int,1:string} */
    private static function call(string $method, string $url, array $body): array
    {
        $headers = ['Authorization: Bearer ' . self::accessToken(), 'Content-Type: application/json'];
        return self::http($method, $url, $headers, (string) json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }

    private static function accessToken(): string
    {
        $key = self::key();
        $now = time();
        $assertion = self::jwt(['iss' => $key['client_email'], 'scope' => self::SCOPE, 'aud' => self::TOKEN_URL, 'iat' => $now, 'exp' => $now + 3600], $key['private_key']);
        [$status, $res] = self::http('POST', self::TOKEN_URL, ['Content-Type: application/x-www-form-urlencoded'],
            http_build_query(['grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion' => $assertion]));
        $tok = json_decode($res, true);
        if ($status !== 200 || !is_array($tok) || !is_string($tok['access_token'] ?? null)) throw new \RuntimeException('google wallet: token HTTP ' . $status);
        return $tok['access_token'];
    }

    /** RS256 JWT. */
    public static function jwt(array $claims, string $privateKeyPem): string
    {
        $b64 = static fn (string $s): string => rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
        $input = $b64('{"alg":"RS256","typ":"JWT"}') . '.' . $b64((string) json_encode($claims, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        $pk = openssl_pkey_get_private($privateKeyPem);
        if ($pk === false || !openssl_sign($input, $sig, $pk, OPENSSL_ALGO_SHA256)) throw new \RuntimeException('google wallet: bad private key');
        return $input . '.' . $b64($sig);
    }

    /** @return array{client_email:string, private_key:string} */
    private static function key(): array
    {
        // key_json (the JSON key pasted into config.php) is for hosts with no writable folder outside public_html.
        $raw = (string) Config::get('google_wallet.key_json', '');
        if ($raw === '') {
            $file = (string) Config::get('google_wallet.key_file', '');
            $raw = is_file($file) ? file_get_contents($file) : false;
        }
        $k = $raw === false ? null : json_decode($raw, true);
        if (!is_array($k) || !is_string($k['client_email'] ?? null) || !is_string($k['private_key'] ?? null)) {
            throw new \RuntimeException('google wallet: key_file missing or invalid');
        }
        return ['client_email' => $k['client_email'], 'private_key' => $k['private_key']];
    }

    private static function issuer(): string
    {
        return (string) Config::get('google_wallet.issuer_id', '');
    }

    private static function appUrl(): string
    {
        $u = rtrim((string) Config::get('app.url', ''), '/');
        if ($u === '') throw new \RuntimeException('app.url not configured');
        return $u;
    }

    /** @return array{0:int,1:string} */
    private static function http(string $method, string $url, array $headers, string $body): array
    {
        if (self::$transport !== null) return (self::$transport)($method, $url, $headers, $body);
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        ]);
        $res = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $errno = curl_errno($ch);
        curl_close($ch);
        if ($res === false) throw new \RuntimeException('google wallet: transport error ' . $errno);
        return [$status, (string) $res];
    }
}
