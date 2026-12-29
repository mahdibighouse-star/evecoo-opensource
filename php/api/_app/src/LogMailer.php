<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/**
 * Dev/test driver: appends each message to api/_app/var/mail.log (or config 'mail.log_path').
 * The full text (including reset links) is written only under the CLI and the PHP dev server; under a production SAPI
 * (php-fpm, LiteSpeed) only recipient and subject are logged, because hosts that ignore .htaccess (Hostinger Agency)
 * might serve the file, and a reset link in it would be an account takeover.
 */
final class LogMailer implements Mailer
{
    public function __construct(private string $path, private bool $full = false)
    {
    }

    public static function fromConfig(): self
    {
        $path = Config::get('mail.log_path');
        if (!is_string($path) || $path === '') $path = dirname(__DIR__) . '/var/mail.log';
        return new self($path, in_array(PHP_SAPI, ['cli', 'cli-server', 'phpdbg'], true));
    }

    public function send(string $to, string $subject, string $text, string $html, array $opts = []): void
    {
        $entry = '--- ' . Time::nowIso() . "\nTo: $to\nSubject: $subject\n\n"
            . ($this->full ? $text : "[body withheld outside the dev server; set mail.driver to 'resend' or 'php']") . "\n\n";
        $dir = dirname($this->path);
        if (!is_dir($dir)) @mkdir($dir, 0700, true);
        if (@file_put_contents($this->path, $entry, FILE_APPEND | LOCK_EX) === false) {
            throw new \RuntimeException('mail log not writable');
        }
        @chmod($this->path, 0600);
    }
}
