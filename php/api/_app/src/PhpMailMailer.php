<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/** Driver 'php': PHP's mail() (the host's sendmail). multipart/alternative, UTF-8, From = config 'mail.from'. */
final class PhpMailMailer implements Mailer
{
    public function __construct(private string $from)
    {
        if (!self::headerSafe($from) || $from === '') throw new \RuntimeException('mail.from missing or invalid');
    }

    public function send(string $to, string $subject, string $text, string $html, array $opts = []): void
    {
        if (!self::headerSafe($to)) throw new \RuntimeException('invalid recipient');
        foreach ($opts as $o) if (!self::headerSafe($o)) throw new \RuntimeException('invalid header');
        $boundary = 'evecoo-' . bin2hex(random_bytes(12));
        $headers = implode("\r\n", [
            ...Mail::headerLines($this->from, $opts),
            'MIME-Version: 1.0',
            'Content-Type: multipart/alternative; boundary="' . $boundary . '"',
        ]);
        $body = "--$boundary\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
            . chunk_split(base64_encode($text))
            . "--$boundary\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n"
            . chunk_split(base64_encode($html))
            . "--$boundary--\r\n";
        $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
        if (!mail($to, $encodedSubject, $body, $headers)) throw new \RuntimeException('mail() returned false');
    }

    private static function headerSafe(string $v): bool
    {
        return !preg_match('/[\r\n\0]/', $v);
    }
}
