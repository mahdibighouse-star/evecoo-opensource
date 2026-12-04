<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/** Picks the Mailer from config and renders the transactional e-mails. */
final class Mail
{
    private static ?Mailer $override = null;

    /** Driver from config 'mail.driver' ('resend' | 'php' | 'log', default 'log'). */
    public static function mailer(): Mailer
    {
        if (self::$override !== null) return self::$override;
        $driver = Config::get('mail.driver', 'log');
        $from = (string) (Config::get('mail.from') ?? '');
        return match ($driver) {
            'resend' => new ResendMailer((string) (Config::get('mail.resend_key') ?? ''), $from),
            'php' => new PhpMailMailer($from),
            'log', null => LogMailer::fromConfig(),
            default => throw new \RuntimeException('unknown mail.driver'),
        };
    }

    /** Replaces the configured driver (tests); null restores config. */
    public static function setMailer(?Mailer $m): void
    {
        self::$override = $m;
    }

    /** Reset link: config 'app.url' (no trailing slash) + '/reset/?token=<token>'. */
    public static function resetLink(string $token): string
    {
        $base = rtrim((string) (Config::get('app.url') ?? ''), '/');
        if ($base === '' && !(self::mailer() instanceof LogMailer)) throw new \RuntimeException('app.url not configured');
        return $base . '/reset/?token=' . rawurlencode($token);
    }

    /** Password-reset e-mail in $locale (the user's business locale). */
    public static function sendPasswordReset(string $to, string $locale, string $token, int $minutes): void
    {
        $link = self::resetLink($token);
        $vars = ['app' => I18n::t($locale, 'common.appName'), 'email' => $to, 'minutes' => $minutes];
        $subject = I18n::t($locale, 'email.reset.subject', $vars);
        $intro = I18n::t($locale, 'email.reset.intro', $vars);
        $action = I18n::t($locale, 'email.reset.action', $vars);
        $expiry = I18n::t($locale, 'email.reset.expiry', $vars);
        $ignore = I18n::t($locale, 'email.reset.ignore', $vars);

        $text = "$intro\n\n$action\n$link\n\n$expiry\n\n$ignore\n";
        $e = static fn (string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $html = '<!doctype html><html lang="' . $e($locale) . '"><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#1b1b1b">'
            . '<p>' . $e($intro) . '</p>'
            . '<p><a href="' . $e($link) . '" style="display:inline-block;padding:10px 18px;background:#1F6F5B;color:#fff;border-radius:6px;text-decoration:none">'
            . $e($action) . '</a></p>'
            . '<p style="font-size:13px;color:#555">' . $e($link) . '</p>'
            . '<p>' . $e($expiry) . '</p><p>' . $e($ignore) . '</p></body></html>';
        self::mailer()->send($to, $subject, $text, $html);
    }
}
