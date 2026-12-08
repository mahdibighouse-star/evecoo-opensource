# Card branding + join QR Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Owners add a logo, pick or upload a stamp icon, and print a join QR; customers see the branded card.

**Architecture:** Pictures live in a new `card_assets` table as validated small data URLs (resized in the browser),
returned inside the existing card / pass JSON and rendered only via `<img src>`. QR uses the existing `qrcode` dep.

**Tech Stack:** PHP 8.2 (PDO, MySQL + SQLite), PHPUnit; Next.js static export, React 19, vitest; `qrcode`.

**Spec:** `docs/superpowers/specs/2026-12-08-card-branding-qr-design.md`

## Global Constraints
- Allowed upload types: `data:image/png|jpeg|webp;base64,` only; decoded ≤ 45 000 bytes; magic bytes must match.
- Browser resize: logo longest side 400 px, stamp 128 px, WebP (PNG fallback).
- Icon values: one of `STAMP_NAMES` (16), `"custom"` (only if a stamp image exists), or null.
- Every user-visible string in `messages/en.json` + `messages/fr.json` (key parity enforced by `npm test`).
- Commits authored as the repo's configured user; no Claude/co-author trailers.

## Review Focus
1. Image whose header says PNG but bytes are JPEG/HTML → 400 (Task 1 test `testRejectsMismatchedMagic`).
2. Staff or another shop's owner uploading/deleting → 403 / scoped to own shop (Task 2 test).
3. `icon: "custom"` without an uploaded stamp image → 400 (Task 2 test).
4. Existing shops with no `card_assets` row → card JSON has nulls, card renders as before (Task 2 test).
5. Live MySQL with marker `schema-1.ok` → schema re-applied once via version 2 (Task 1, checked on deploy).

---

### Task 1: Storage + image validation
**Files:** Modify `php/api/_app/schema/{mysql,sqlite}.sql`, `php/api/_app/src/Db.php` (SCHEMA_VERSION=2);
Create `php/api/_app/src/CardAssets.php`; Test `php/tests/Loyalty/CardAssetsTest.php`.
**Produces:** `CardAssets::validateImage(string $dataUrl): string` (400 `validation_error` on bad input, returns
normalised URL); `CardAssets::get(string $businessId): array{icon:?string,logo:?string,stampImage:?string}`;
`CardAssets::setImage(string $businessId, 'logo'|'stamp', ?string $dataUrl): void`;
`CardAssets::setIcon(string $businessId, ?string $icon): void`; `CardAssets::ICONS` (16 names).
- [ ] Tests: valid tiny PNG/JPEG/WebP accepted; `image/svg+xml`, `text/html`, non-base64, >45 000 bytes, mismatched
  magic → ApiError 400; get() of a shop with no row → all null.
- [ ] Implement; run `vendor/bin/phpunit --filter CardAssets` → PASS. Commit.

### Task 2: API
**Files:** Modify `src/Card.php`, `src/routes/loyalty.php`, `src/Loyalty.php` (customerView), `src/Pass.php`;
Test `php/tests/Loyalty/LoyaltyTest.php` (update exact key lists), `CardAssetsTest.php`.
**Consumes:** Task 1. **Produces:** card JSON `{name,reward,stampsRequired,color,icon,logo,stampImage}` (public adds
businessId, businessName); routes `PUT|DELETE /api/card/image/{kind}`; pass JSON adds `icon,logo,stampImage`.
- [ ] Tests: owner upload logo → GET card returns it, public card returns it; staff → 403; kind `banner` → 404;
  stamp upload sets icon `custom`; delete stamp resets icon to null; `PUT /api/card` with `icon:"custom"` and no image
  → 400; `icon:"pizza"` → saved; omitted icon → unchanged; pass JSON carries icon/logo/stampImage.
- [ ] Implement; full `vendor/bin/phpunit` → only the pre-existing htaccess failure. Commit.

### Task 3: Card rendering (StampGrid, StampCard, WalletPass, card + join pages)
**Files:** Modify `components/illustration/StampGrid.tsx` (prop `image?: string`), `components/StampCard.tsx`
(props `logo?`, `stampImage?`), `components/landing/WalletPass.tsx` + `passes.ts` (`PassLike.logo?`,
`stampImage?`), `app/card/page.tsx`, `app/join/page.tsx`, `lib/types.ts`; Test `tests/stampgrid.test.tsx`.
- [ ] Test: `StampGrid` with `image` renders n `<img>` with that src, filled ones without the faded class.
- [ ] Implement: logo `<img>` replaces the monogram / `wp-mark`; `stamp` = icon if in STAMP_NAMES else 'star'.
- [ ] `npm test` → PASS. Commit.

### Task 4: Card editor (logo, icon picker, own icon)
**Files:** Modify `components/dashboard/CardEditor.tsx`, `dashboard.module.css`; Create `lib/resize-image.ts`
(`resizeToDataUrl(file: File, maxSide: number): Promise<string>`); messages en/fr `dashboard.card.logo*`,
`dashboard.card.icon*`.
- [ ] Logo: file input (accept png/jpeg/webp) → resize 400 → `PUT /api/card/image/logo`; Remove button → DELETE.
- [ ] Icon picker: radio grid of 16 (accessible names), "Your own" tile → upload (128) ; Save sends `icon`.
- [ ] Preview shows logo + icon live. `npm test` + `npm run typecheck` → PASS. Commit.

### Task 5: Join QR + poster
**Files:** Modify `components/dashboard/JoinLink.tsx` (+ logo/cardName props from dashboard page),
`dashboard.module.css`, messages `dashboard.join.qr*`, `dashboard.join.poster*`.
- [ ] QR SVG of the join URL; Download PNG (`QRCode.toDataURL`, 1024 px, `<a download="biome-qr.png">`);
  Print poster: A5 print-only block (logo, card name, QR, `dashboard.join.posterCta`) + `window.print()`.
- [ ] `npm test` + typecheck → PASS. Commit.

### Task 6: Acceptance + ship
**Files:** Modify `scripts/accept.py` (+4 checks → 37), README API table.
- [ ] Local: `php -S 127.0.0.1:8080 php/router.php` + `python3 scripts/accept.py http://127.0.0.1:8080 --plain` → 37/37.
- [ ] PR → merge to main; `npm run bundle`; upload (never `config.php`); clear cache; live accept → 37/37.
