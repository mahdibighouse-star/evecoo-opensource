<?php
// Copy to one of (first readable wins):
//   1. the file named by env EVECOO_CONFIG
//   2. <parent of the web root>/evecoo-config.php   (preferred on Hostinger)
//   3. api/_app/config.php                          (fallback, protected directory)
// This file must only return an array; it is never committed with real values.
return [
    'db' => [
        'dsn' => 'mysql:host=localhost;dbname=uXXX_evecoo;charset=utf8mb4',
        'user' => 'uXXX_evecoo',
        'pass' => 'CHANGE-ME',
    ],
    // Only set this when a trusted reverse proxy sits in front AND the origin is not reachable directly, e.g.
    // 'HTTP_CF_CONNECTING_IP'. For 'HTTP_X_FORWARDED_FOR' the last (proxy-appended) entry is used. Otherwise any
    // client can forge the header and get a fresh rate-limit bucket per request. Default: REMOTE_ADDR.
    'ip_header' => null,
    // Public base URL of the site, no trailing slash. Password-reset e-mails link to <url>/reset/?token=...
    'app' => [
        'url' => 'https://example.com',
    ],
    // Outbound e-mail (password reset).
    //   'log'    (default) appends to api/_app/var/mail.log; full text only under the CLI / PHP dev server, so in
    //            production nobody receives the e-mail. Dev and tests only.
    //   'resend' HTTPS API of resend.com: set resend_key (an API key from resend.com, starts with 're_') and a 'from'
    //            address on a domain verified in Resend.
    //   'php'    PHP mail() via the host's sendmail; 'from' should be a mailbox on the site's domain (SPF/DKIM).
    'mail' => [
        'driver' => 'log',
        'from' => 'Biome <no-reply@example.com>',
        'resend_key' => '',
    ],
    // URL-cron fallback POST /api/cron/automations with header 'X-Cron-Secret: <secret>'. Leave empty to disable the
    // endpoint (404); prefer the CLI cron api/_app/bin/run-automations.php. Use 32+ random characters, e.g.
    // `php -r 'echo bin2hex(random_bytes(24));'` (values shorter than 16 characters count as not configured).
    'cron' => [
        'secret' => '',
    ],
    // Platform administrators (/admin/). Each needs an existing account linked with "Continue with Google", which
    // proves the address is theirs. Alternatively api/_app/admins.php returning the same list.
    'admin_emails' => [],
    // Google Wallet "Add to Google Wallet" + live stamp updates. Leave empty to disable (the button answers 503).
    // issuer_id: Google Pay & Wallet Console -> Google Wallet API. key_file: service-account JSON key, kept OUTSIDE
    // public_html. No folder outside public_html (Hostinger Agency)? Paste the JSON key's text into key_json instead:
    // this file runs as PHP, so it is never served. Needs app.url (the save link and logo use it).
    'google_wallet' => [
        'issuer_id' => '',
        'key_file' => '',
        'key_json' => '',
    ],
    // "Continue with Google": OAuth client ID (type Web, public, no secret needed) whose authorized redirect URI is
    // <site>/login/. Remove the key to use the ID built into GoogleLogin.php; '' hides the button.
    'google_login' => [
        'client_id' => '',
    ],
    // [limit, windowSeconds]; these are the production defaults when a key is absent.
    'rate_limit' => [
        'enabled' => true,
        'login_ip' => [20, 900],
        'login_email' => [10, 900],
        'signup_ip' => [10, 3600],
        'customer_ip' => [60, 3600],
        'customer_business' => [500, 86400],
        'forgot_ip' => [10, 3600],        // POST /api/auth/password/forgot per IP
        'forgot_email' => [3, 3600],      // ... per account / email address
        'reset_ip' => [20, 900],          // POST /api/auth/password/reset per IP
        'password_change' => [10, 900],   // POST /api/auth/password/change per user (cleared on success)
        'cron_ip' => [30, 3600],          // POST /api/cron/automations per IP
        'client_email' => [500, 86400],   // e-mails to clients per shop
        'unsubscribe_ip' => [60, 3600],
    ],
];
