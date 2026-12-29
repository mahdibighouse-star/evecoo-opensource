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

    /** "Shop name <configured address>" when fromName is given, else the configured From. */
    public static function fromHeader(string $from, array $opts): string
    {
        if (!isset($opts['fromName'])) return $from;
        $addr = preg_match('/<([^<>]+)>\s*$/', $from, $m) === 1 ? $m[1] : $from;
        $name = trim((string) preg_replace('/[\x00-\x1F\x7F"\\\\<>@,;:]+/', ' ', $opts['fromName']));
        return '"' . $name . '" <' . $addr . '>';
    }

    /** @return array<string,string> RFC 8058 one-click unsubscribe */
    public static function unsubscribeHeaders(string $url): array
    {
        return ['List-Unsubscribe' => '<' . $url . '>', 'List-Unsubscribe-Post' => 'List-Unsubscribe=One-Click'];
    }

    /** @return list<string> From / Reply-To / List-Unsubscribe lines for mail(); display names are RFC 2047 encoded. */
    public static function headerLines(string $from, array $opts): array
    {
        $f = self::fromHeader($from, $opts);
        if (isset($opts['fromName']) && preg_match('/^"(.*)" (<.*>)$/Du', $f, $m) === 1) $f = '=?UTF-8?B?' . base64_encode($m[1]) . '?= ' . $m[2];
        $out = ['From: ' . $f];
        if (isset($opts['replyTo'])) $out[] = 'Reply-To: ' . $opts['replyTo'];
        if (isset($opts['unsubscribe'])) foreach (self::unsubscribeHeaders($opts['unsubscribe']) as $k => $v) $out[] = "$k: $v";
        return $out;
    }

    /** One personal e-mail from a shop to a client who agreed to it. Replies go to the shop's owner. */
    public static function sendToClient(string $to, string $locale, string $business, string $replyTo, string $subject, string $body, string $unsubToken): void
    {
        $base = rtrim((string) (Config::get('app.url') ?? ''), '/');
        $page = $base . '/unsubscribe/?t=' . rawurlencode($unsubToken);
        $why = I18n::t($locale, 'email.client.why', ['business' => $business]);
        $by = I18n::t($locale, 'email.client.sentBy');
        $stop = I18n::t($locale, 'email.client.unsubscribe');
        $e = static fn (string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $html = '<!doctype html><html lang="' . $e($locale) . '"><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#1b1b1b">'
            . '<div style="max-width:560px;margin:0 auto"><p>' . nl2br($e($body)) . '</p><p>' . $e($business) . '</p>'
            . '<hr style="border:0;border-top:1px solid #ddd"><p style="font-size:12px;color:#555">' . $e($why) . ' <a href="' . $e($page) . '">' . $e($stop) . '</a><br>' . $e($by) . '</p></div></body></html>';
        self::mailer()->send($to, $subject, "$body\n\n$business\n\n--\n$why\n$stop: $page\n$by\n", $html, [
            'fromName' => $business, 'replyTo' => $replyTo,
            'unsubscribe' => $base . '/api/index.php/public/unsubscribe/' . rawurlencode($unsubToken),
        ]);
    }

    /** Tells the platform administrators that a shop wants the Pro plan. */
    public static function sendUpgradeRequest(string $business, string $ownerEmail): void
    {
        $l = I18n::DEFAULT_LOCALE;
        $vars = ['business' => $business, 'email' => $ownerEmail];
        $subject = I18n::t($l, 'email.upgrade.subject', $vars);
        $text = I18n::t($l, 'email.upgrade.body', $vars);
        $link = rtrim((string) (Config::get('app.url') ?? ''), '/') . '/admin/';
        $e = static fn (string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        foreach (Admin::emails() as $to) {
            self::mailer()->send($to, $subject, "$text\n\n$link\n", '<p>' . $e($text) . '</p><p><a href="' . $e($link) . '">' . $e($link) . '</a></p>', ['replyTo' => $ownerEmail]);
        }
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
