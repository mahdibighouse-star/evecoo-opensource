# Card branding (logo, stamp icon, own icon) + join QR — design

Approved by the owner on 2026-12-08.

## Why
Shop owners want the loyalty card to look like *their* shop (logo, a stamp that fits their trade) and a way for
customers to join instantly by scanning a QR at the counter instead of typing a link.

## Goals
1. Owner uploads a **logo** (PNG/JPG/WebP); it shows on the card instead of the first-letter monogram.
2. Owner picks a **stamp icon** from the existing library of 16 (`public/illustrations/stamps`, `STAMP_NAMES`).
3. Owner can **upload their own stamp icon** when none fits; filled stamps show it in full, empty ones faded.
4. Dashboard → Join section shows a **QR of the join link** with **Download (PNG)** and **Print poster** (A5:
   logo, card name, QR, "Scannez pour rejoindre" / "Scan to join").
5. Dashboard editor preview, the customer card page and the join page all show logo + chosen icon. FR + EN copy.

## Non-goals
Real Apple/Google Wallet images (passes are still mocked, issue #4), image cropping UI, multiple logos, SVG uploads.

## Anti-goals
- Any path where an uploaded file can run as code or script (no files on disk, no SVG, no HTML).
- One shop seeing or changing another shop's pictures.

## Approaches considered
| | Trade-off | Verdict |
|---|---|---|
| **Pictures in the database as small data URLs, shrunk in the browser** | No disk writes, survives redeploys, same backup as the data; needs a size cap | **Picked** |
| Files under `public_html/uploads` | Hostinger Agency ignores `.htaccess`, so a planted `.php` could run; deploys may wipe it | Rejected (security) |
| Binary image endpoint (`/api/.../logo.webp`) | Smaller JSON, cacheable; needs a non-JSON response path in `App::emit` | Not needed at this size |

## Design
**Storage.** New table `card_assets (business_id PK/FK, stamp_icon VARCHAR(32) NULL, logo MEDIUMTEXT NULL,
stamp_image MEDIUMTEXT NULL, updated_at)` in both `schema/mysql.sql` and `schema/sqlite.sql`
(`CREATE TABLE IF NOT EXISTS`); `Db::SCHEMA_VERSION` 1 → 2 so live MySQL re-applies the schema once.

**Images.** Browser: canvas-resize (logo longest side 400 px, stamp 128 px, aspect kept) → WebP (PNG fallback
when the browser cannot encode WebP), as a `data:` URL. Server (`CardAssets` class): accepts only
`data:image/(png|jpeg|webp);base64,`, strict base64 decode, decoded ≤ 45 000 bytes (fits the 64 KB JSON body
limit), magic bytes must match the declared type; otherwise 400 `validation_error`. Stored as the normalised data URL.
Rendered only through `<img src>` (never innerHTML), so it cannot execute.

**API** (all JSON, tenant-scoped by the token's business):
- `GET /api/card`, `GET /api/public/card/{id}`: add `icon` (library name | `"custom"` | null), `logo`, `stampImage`
  (data URL | null).
- `PUT /api/card`: optional `icon` (null, a library name, or `"custom"` — only when a stamp image exists); absent = unchanged.
- `PUT /api/card/image/{kind}` (owner, kind = `logo` | `stamp`) body `{data}` → card. Uploading a stamp sets icon `custom`.
- `DELETE /api/card/image/{kind}` (owner) → card. Deleting the stamp image resets icon `custom` → null.
- Pass JSON (`/api/pass/{id}/…`) gains `icon`, `logo`, `stampImage` so the customer card page can render them.

**Frontend.** `StampGrid` gets an optional `image` (data URL) that replaces the library glyph (empty = faded).
`StampCard` / `WalletPass` get `logo` and `icon`/`stampImage`. `CardEditor`: logo upload + remove, icon picker
(grid of 16 + "Your own" upload), live preview. `JoinLink`: QR (existing `qrcode` dep) + Download PNG + Print poster
(print-only CSS block, `window.print()`).

**Tests.** PHPUnit for `CardAssets` validation and the routes; `accept.py` +4 checks (upload logo, reject
non-image, other shop cannot change it / staff 403, public card returns it) → 37/37.

## Left to the builder
Exact layout/spacing of picker and poster within the existing dashboard styles; message key names.
