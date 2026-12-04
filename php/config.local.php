<?php
// Local development config (SQLite, no secrets). Use with EVECOO_CONFIG=$PWD/php/config.local.php.
return [
    'db' => ['dsn' => 'sqlite:' . sys_get_temp_dir() . '/evecoo-dev.sqlite', 'user' => null, 'pass' => null],
    'ip_header' => null,
    'app' => ['url' => 'http://127.0.0.1:8170'],
    'mail' => ['driver' => 'log'],               // writes to api/_app/var/mail.log of the served tree
    'cron' => ['secret' => 'dev-only-cron-secret-not-for-production'],
    'rate_limit' => [
        'enabled' => true,
        'login_ip' => [100000, 60],
        'login_email' => [100000, 60],
        'signup_ip' => [100000, 60],
        'customer_ip' => [100000, 60],
        'customer_business' => [100000, 60],
        'forgot_ip' => [100000, 60],
        'forgot_email' => [100000, 60],
        'reset_ip' => [100000, 60],
        'password_change' => [100000, 60],
        'cron_ip' => [100000, 60],
    ],
];
