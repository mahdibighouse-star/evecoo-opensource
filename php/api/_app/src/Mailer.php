<?php
declare(strict_types=1);

namespace Evecoo;

defined('EVECOO') || exit;

/**
 * Outbound e-mail. Drivers (config 'mail.driver', see Mail::mailer()): 'resend' (ResendMailer), 'php' (PhpMailMailer),
 * 'log' (LogMailer, default; dev/tests). Implementations throw on failure; callers run them via App::defer().
 */
interface Mailer
{
    /**
     * $to is a validated address; $text and $html carry the same content.
     * @param array{fromName?:string,replyTo?:string,unsubscribe?:string} $opts unsubscribe = one-click POST URL
     */
    public function send(string $to, string $subject, string $text, string $html, array $opts = []): void;
}
