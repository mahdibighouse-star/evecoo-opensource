# BIOME

**BigHouse Intelligent Operations Management Enterprise**: digital stamp cards and customer retention for local shops (cafés, bakeries, barbers…).

Customers keep their loyalty card on their phone (Apple Wallet / Google Wallet passes are in progress), staff stamp it with a QR scan, and owners see who comes back and send offers, win-backs and birthday greetings automatically.

Live demo: https://velvety-salmon-emu-39.hostingersite.com

![BIOME landing page](screenshots/biome-1440-top.png)

## Features
- Digital stamp card with live progress, tiers and a flip-side QR
- Card branding: owner logo and chosen or uploaded stamp icon
- Staff scanner: stamp and redeem in one tap
- Owner dashboard: returning customers, busiest hours and days
- Push messages and automations (welcome, win-back after 30 days, birthday)
- Join QR with PNG download and a printable A5 counter poster
- French by default, English toggle
- Secure by design: hashed passwords and tokens, rate limiting, tenant isolation

## Tech
Next.js static export (TypeScript) + PHP 8.2+ API with MySQL/MariaDB (SQLite for local dev). Built for Hostinger Agency hosting.

_Code identifiers, folders, env vars (`EVECOO_*`) and config keys keep the original `evecoo` name on purpose._

## Run locally

Needs Node >= 22.13, PHP 8.2+ (with `pdo_sqlite`) and `zip`. No Docker, no database server.

```
npm ci
npm run build                 # static export -> out/
scripts/build-bundle.sh       # -> dist/public_html/ and dist/evecoo-hostinger.zip
EVECOO_CONFIG=$PWD/php/config.local.php php -S 127.0.0.1:8080 -t dist/public_html php/router.php
python3 scripts/accept.py http://127.0.0.1:8080 --plain  # optional end-to-end acceptance check
```

`npm run bundle` does build + bundle in one step. `php/router.php` is a dev-only stand-in for `deploy/htaccess.root`; `php/config.local.php` uses a SQLite file in the system temp dir and effectively disables rate limits.

## Tests

```
npm run typecheck && npm test                 # frontend (vitest: i18n)
cd php && composer install && vendor/bin/phpunit   # API, SQLite
EVECOO_TEST_DSN='mysql:host=127.0.0.1;dbname=evecoo;charset=utf8mb4' EVECOO_TEST_USER=u EVECOO_TEST_PASS=p vendor/bin/phpunit   # same suite on MariaDB/MySQL
```

Pages: `/` landing, `/login`, `/signup`, `/dashboard` (owner), `/staff` (stamp desk), `/join/<businessId>` (customer sign-up), `/card/<customerId>` (stamp card + QR).

## API


Errors: `{"error":"<code>","message":"<localized>"}`. Auth is `Authorization: Bearer <token>`. Check order: 401, 403, 400, 404, 409. Bodies over 64 KiB are rejected with 400.

| Route | Auth | Request | Success |
|---|---|---|---|
| POST `/api/auth/signup` | none | `{email,password(8-200),businessName}` | 201 `{token,businessId}` |
| POST `/api/auth/login` | none | `{email,password}` | 200 `{token,role}` |
| GET `/api/auth/me` | any | | `{email,role,businessId,businessName}` |
| POST `/api/auth/logout` | any | | 204 (deletes this session) |
| POST `/api/auth/logout-all` | any | | 204 (deletes every session of the user) |
| POST `/api/auth/password/forgot` | none | `{email}` | always 202 `{ok:true}` for a well-formed email; e-mails a 60-min single-use link `<app.url>/reset/?token=…` if the account exists |
| POST `/api/auth/password/reset` | none | `{token,password(8-200)}` | `{ok:true}`; revokes all sessions. 400 `reset_invalid` unknown token, 410 `reset_invalid` expired/used |
| POST `/api/auth/password/change` | any | `{current,password(8-200)}` | `{ok:true}`; revokes the user's other sessions. 400 `invalid_password` if `current` is wrong |
| POST `/api/cron/automations` | header `X-Cron-Secret` | | `{businesses,sent,errors}` (404 unless `cron.secret` is set, 401 wrong secret) |
| GET / PUT `/api/card` | any / owner | `{name,reward,stampsRequired(2-20),color(#rrggbb),icon?}` (`icon`: one of the 16 stamp names, `custom` once an own stamp image exists, or null; omitted = unchanged) | `Card` (+ `icon`, `logo`, `stampImage`) |
| PUT / DELETE `/api/card/image/:kind` | owner | `kind` = `logo` or `stamp`; PUT `{data}` = `data:image/png\|jpeg\|webp;base64,…` ≤ 45 000 bytes, magic bytes checked (the dashboard resizes in the browser) | `Card` |
| GET `/api/public/card/:businessId` | none | | `PublicCard` |
| POST / GET `/api/staff` | owner | `{email,password}` | 201 `{id}` / `[{id,email}]` |
| POST `/api/customers` | none | `{businessId,name,birthday?}` | 201 `{customerId,passUrl}` |
| GET `/api/pass/:customerId/apple` and `/google` | none | | pass JSON (mock) |
| POST `/api/stamps` | any | `{customerId}` | `{stamps,redeemable}` |
| POST `/api/redeem` | any | `{customerId}` | `{stamps:0}` (409 if not redeemable) |
| POST / GET `/api/messages` | owner | `{title,body}` | `{recipients}` / list |
| GET `/api/customers/:id/messages` | none | | message array |
| POST `/api/automations/run` | owner | optional `{now}` | `{sent}` (welcome, 30-day win-back, birthday) |
| GET `/api/stats` | owner | | `{customers,returning,returningPercent,visitsByHour[24],visitsByWeekday[7]}` |

Customer ids are unguessable (128-bit) and act as capabilities; a customer of another business is always 404.

## Architecture

- Frontend: Next.js 15 App Router, React 19, TypeScript, `output: 'export'`. No ORM, no i18n library, no CSS framework. Pages are static; `/card/<id>` and `/join/<id>` are served by the one prerendered `card/` and `join/` pages via a rewrite in the root `.htaccess`, and read the id from the URL in the browser.
- Backend: `php/api/` (PHP 8.2+, no Composer dependencies at runtime). `api/index.php` is the front controller; code lives in `api/_app/` (denied from the web, every file also exits unless `EVECOO` is defined). All SQL uses prepared statements and every tenant query is bound to `business_id`. One SQL dialect layer (`Db`) covers MySQL/MariaDB and SQLite.
- Passwords: Argon2id (or bcrypt over a SHA-256 pre-hash). Session tokens: 32 random bytes, only the SHA-256 is stored, 30-day expiry.
- Auth is client-side for pages (`/dashboard`, `/staff` redirect in the browser); the API enforces everything.
- i18n: flat catalog `messages/<locale>.json`, copied to `public/i18n/` at build (served to the browser) and into `api/_app/messages/` in the bundle (for API errors and automation texts). `en` is default and per-key fallback.

## Configuration

`config.php` is never committed or bundled. The API looks for, first readable wins: env `EVECOO_CONFIG`; `<parent of public_html>/evecoo-config.php` (preferred on Hostinger); `api/_app/config.php`. Copy `php/api/_app/config.sample.php` and set the database credentials.

### Rate limits

MySQL-backed fixed windows, `[limit, windowSeconds]`, overridable under `rate_limit` in the config (`enabled => false` only for tests). Exceeding a limit returns 429 `rate_limited` with `Retry-After`.

| Key | Default | Applies to |
|---|---|---|
| `login_ip` | 20 / 15 min | every login attempt per IP |
| `login_email` | 10 / 15 min | failed logins per email (cleared on success) |
| `signup_ip` | 10 / 1 h | signups per IP |
| `customer_ip` | 60 / 1 h | `POST /api/customers` per IP |
| `customer_business` | 500 / 24 h | `POST /api/customers` per business |
| `forgot_ip` | 10 / 1 h | `POST /api/auth/password/forgot` per IP |
| `forgot_email` | 3 / 1 h | ... per account / email (known and unknown addresses alike) |
| `reset_ip` | 20 / 15 min | `POST /api/auth/password/reset` per IP |
| `password_change` | 10 / 15 min | `POST /api/auth/password/change` per user (cleared on success) |
| `cron_ip` | 30 / 1 h | `POST /api/cron/automations` per IP |

### E-mail (password reset)

| Key | Meaning |
|---|---|
| `app.url` | Public base URL, e.g. `https://example.com` (reset links: `<app.url>/reset/?token=…`). Required for `resend`/`php`. |
| `mail.driver` | `log` (default: appends to `api/_app/var/mail.log`, full text only under the CLI / PHP dev server; nobody receives anything), `resend`, or `php` (`mail()`). |
| `mail.from` | Sender, e.g. `Biome <no-reply@example.com>` (a domain verified in Resend, or a mailbox on the site's domain for `php`). |
| `mail.resend_key` | Resend API key (`re_…`), only for `resend`. Never commit it; it lives only in the config file. |

The e-mail is sent after the HTTP response is flushed (`fastcgi_finish_request` / `litespeed_finish_request`), so `forgot` answers in the same time whether or not the account exists. Delivery errors go to the PHP error log only.

The client IP is `REMOTE_ADDR`; set `ip_header` (for example `HTTP_CF_CONNECTING_IP`) only behind a trusted proxy.

## Deploy to Hostinger Agency

1. Build the bundle: `npm ci && npm run bundle` (produces `dist/evecoo-hostinger.zip`; its root is the content of `public_html`).
2. In hPanel create a MySQL database and user (the app connects to `localhost`) and select PHP 8.2 or newer for the site.
3. Upload and extract the zip into the site's `public_html` (File Manager or `hostinger up dist/public_html --domain <domain>`).
4. Create `evecoo-config.php` in the directory above `public_html` from `config.sample.php` with the database name, user and a generated password. The schema is created automatically on the first request (marker `api/_app/var/schema-4.ok`; make `api/_app/var` writable). Upgrading from an earlier bundle needs nothing: a new marker version re-applies the idempotent schema once and adds the new tables (`card_assets`, `password_resets`, `api_keys`, `connect_customers`, `connect_orders`).
5. Check `https://<domain>/api/health`, then run `python3 scripts/accept.py https://<domain>` against the live site (it creates test businesses).

Requirements: Apache or LiteSpeed with `mod_rewrite` and `.htaccess` enabled, PHP extensions `pdo_mysql` and `mbstring`.

### Automations scheduler (cron)

Welcome, win-back and birthday messages are sent by `Automations::runAll()` for every business; it is idempotent (one message per customer, kind and day), so running it hourly is safe. Two ways to trigger it:

1. **CLI cron (preferred)** — hPanel → Advanced → Cron Jobs, "Custom", every hour (`0 * * * *`):
   ```
   /usr/bin/php /home/<user>/domains/<domain>/public_html/api/_app/bin/run-automations.php
   ```
   (use the absolute `public_html` path shown in the File Manager; on Agency sites it can differ from the shared-hosting layout). It prints `automations <time>: businesses=N sent=N errors=N` and exits 0, 1 if a business failed (the others still run), 2 on a fatal error. The script refuses to run over HTTP (404, no output). It finds the config the same way as the API (`api/_app/config.php`, or `evecoo-config.php` above `public_html`). `--now=<ISO>` runs it for another instant (testing).
2. **URL cron (fallback)** — set `cron.secret` in the config to 32+ random characters (`php -r 'echo bin2hex(random_bytes(24));'`), then have an external scheduler that supports custom headers (e.g. cron-job.org) send hourly:
   ```
   curl -fsS -X POST -H 'X-Cron-Secret: <secret>' https://<domain>/api/index.php/cron/automations
   ```
   Without a configured secret (or one shorter than 16 characters) the endpoint answers 404. Never put the secret in the URL.

`POST /api/automations/run` (owner, dashboard button) still runs a single business on demand.

## Adding a language


Drop `messages/<locale>.json` with exactly the keys and `{variables}` of `messages/en.json` (plural keys `.one`/`.other`). Nothing else changes: locales are discovered at runtime, the switcher appears, resolution is cookie `locale`, then `Accept-Language`, then `en`. `npm test` enforces key parity.

## Known limits

- Staff accounts cannot be removed. Logout / logout-all revoke sessions on the server; there is no session list UI.
- Tokens live 30 days in `localStorage` (readable by any XSS), not in httpOnly cookies.
- Wallet pass issuance is a mock: the pass routes return plain JSON. Real Apple Wallet needs an Apple Developer Pass Type ID certificate and signed `.pkpass` files; Google Wallet needs an issuer account and a service account.
- Messages are only shown on the customer's card page; no email/push. Automations run hourly only once the cron above is set up.
- Rate limiting is per IP and per email/business; there is no account lockout.
- This is an independent rebuild from a spec; the original Next/Vercel product's code is not copied.

## Hostinger Agency: verified deploy notes (first live deploy)
Found on the live Agency (h5g) site and handled in code:
- `.htaccess` is **not applied** (Hostinger CDN/web server in front). Unknown paths fall back to `index.html`, so:
  - the frontend calls the API as `/api/index.php/<route>` (the PHP router maps it to `/api/<route>`; plain `/api/...` still works locally and in tests);
  - card and join links use the query form `/card/?id=<id>` and `/join/?id=<id>`.
  - Security headers from `deploy/htaccess.root` (CSP, HSTS, X-Frame-Options) are therefore **not sent** on HTML; PHP JSON responses still carry their own headers.
- The writable file area is `public_html/` only, so the config lives at `public_html/api/_app/config.php`. PHP files there print nothing over HTTP; `.sql`, `.htaccess` and directory listings return 403.
- The real MySQL database **and** user name are `u<account>_<siteUid>_<name>` (e.g. `u966322207_bjE7Ylw3N_evecoo`), even though the API lists them as `<name>`. Host `localhost`.
- Upload with the file-browser TUS endpoint (`agency-hosting_files_generate-upload-url`), one file per path under `public_html/`, then clear the website cache. Errors go to `.h5g/php_error.log`.

## License
MIT. See [LICENSE](LICENSE).
