<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/**
 * Driver 'resend': HTTPS POST to https://api.resend.com/emails with Bearer config 'mail.resend_key', From config 'mail.from'.
 * The key is never logged or included in exception messages.
 */
final class ResendMailer implements Mailer
{
    public const ENDPOINT = 'https://api.resend.com/emails';

    /** @var callable(string $url, array $headers, string $body): int  returns the HTTP status */
    private $transport;

    public function __construct(private string $key, private string $from, ?callable $transport = null)
    {
        if ($key === '') throw new \RuntimeException('mail.resend_key missing');
        if ($from === '' || preg_match('/[\r\n\0]/', $from)) throw new \RuntimeException('mail.from missing or invalid');
        $this->transport = $transport ?? self::post(...);
    }

    public function send(string $to, string $subject, string $text, string $html, array $opts = []): void
    {
        $payload = (string) json_encode(
            ['from' => Mail::fromHeader($this->from, $opts), 'to' => [$to], 'subject' => $subject, 'text' => $text, 'html' => $html]
                + (isset($opts['replyTo']) ? ['reply_to' => $opts['replyTo']] : [])
                + (isset($opts['unsubscribe']) ? ['headers' => Mail::unsubscribeHeaders($opts['unsubscribe'])] : []),
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
        );
        $status = ($this->transport)(self::ENDPOINT, [
            'Authorization: Bearer ' . $this->key,
            'Content-Type: application/json',
            'User-Agent: evecoo-api',
        ], $payload);
        if ($status < 200 || $status >= 300) throw new \RuntimeException('resend: HTTP ' . $status);
    }

    /** Default transport: curl when available, else an https stream. TLS verification stays on. */
    private static function post(string $url, array $headers, string $body): int
    {
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_HTTPHEADER => $headers,
                CURLOPT_POSTFIELDS => $body,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_CONNECTTIMEOUT => 5,
                CURLOPT_TIMEOUT => 10,
                CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
            ]);
            $ok = curl_exec($ch);
            $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
            $errno = curl_errno($ch);
            curl_close($ch);
            if ($ok === false) throw new \RuntimeException('resend: transport error ' . $errno);
            return $status;
        }
        $ctx = stream_context_create(['http' => [
            'method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => $body,
            'timeout' => 10, 'ignore_errors' => true,
        ]]);
        $res = @file_get_contents($url, false, $ctx);
        if ($res === false) throw new \RuntimeException('resend: transport error');
        $line = $http_response_header[0] ?? '';
        return preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m) === 1 ? (int) $m[1] : 0;
    }
}
