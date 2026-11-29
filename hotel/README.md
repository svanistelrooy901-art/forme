# Darul Aman Garden Hotel, Alor Setar

Hotel website + booking system on **Cloudflare Pages + Pages Functions + D1**. No build step.

- `public/` static site (home, `book.html`, SEO: meta/OG, JSON-LD `Hotel`, sitemap, robots)
- `functions/api/` `GET /api/rooms`, `GET /api/availability`, `POST /api/bookings`, `GET /api/bookings/:ref?phone=`
- `migrations/` D1 schema + seed (room types, rates from the 2026 brochure)

## Local dev
    npm install
    npm run db:migrate:local
    npm run dev        # http://localhost:8788

## Deploy to Cloudflare
    npx wrangler login
    npm run db:create                # paste database_id into wrangler.toml
    npm run db:migrate:remote
    npx wrangler pages project create darul-aman-garden-hotel --production-branch main
    npm run deploy
Or connect the GitHub repo in the Cloudflare dashboard (root directory `hotel`, output `public`) and add the D1 binding `DB` in Pages settings.

## Payments (Billplz) and email (Brevo)
Flow: guest submits details -> booking saved as `pending` (room held 30 min) -> Billplz bill created -> guest pays ->
Billplz callback/redirect (X-Signature verified, bill re-checked via API, amount verified) -> booking `confirmed` -> Brevo emails guest + front desk.
`PAYMENT_PROVIDER` in `wrangler.toml` is `"mock"` by default: after booking the guest lands on a demo page (`mock-pay.html`) with a "Complete payment" button (no real money; `/api/mock/pay` is disabled unless it is `"mock"`). Set it to `"billplz"` for the real gateway.
Set `payment_required` to `0` in the `settings` table for pay-at-hotel mode (emails only, staff confirm).

Secrets (never commit): `BILLPLZ_API_KEY`, `BILLPLZ_COLLECTION_ID`, `BILLPLZ_X_SIGNATURE_KEY`, `BREVO_API_KEY`.
- Local: copy `.dev.vars.example` to `.dev.vars`. Production: `npx wrangler pages secret put NAME --project-name darul-aman-garden-hotel`.
- Sandbox: `BILLPLZ_BASE_URL=https://www.billplz-sandbox.com/api` (default in `wrangler.toml`). Production: `https://www.billplz.com/api` + live keys.
- Billplz must reach `/api/billplz/callback`, so test the callback on a deployed preview URL; the browser redirect (`/api/billplz/return`) also confirms payment, so localhost works for the redirect flow.
- Brevo: `MAIL_FROM_EMAIL` must be a verified sender/domain in Brevo. Set `HOTEL_NOTIFY_EMAIL` for staff copies.

## Before going live
- `room_types.total_rooms` are placeholders: set the real inventory.
- Replace `https://darulamangardenhotel.com` (canonical/OG/sitemap/robots/JSON-LD) with the real domain.
- Add the street address to the JSON-LD in `public/index.html`.
- Room photos: only one room photo exists in the brochure; landmark photos are low-res crops. Replace in `public/img/`.

## Admin (`/admin/`)
Single staff account. Tabs: Reservations (confirm / mark paid / check-in / check-out / cancel, search, daily stats), Rooms & Rates, Block Rooms, Settings (booking open, payment required, max nights, hold minutes).
Secrets: `ADMIN_USERNAME` (var, default `admin`), `ADMIN_PASSWORD`, `SESSION_SECRET`. Login is rate-limited (5 failures = 15 min lock) and uses an HttpOnly signed cookie (12 h).
Cancelling a paid booking does not refund automatically.

## Cloudflare resources
D1 database `darul-aman-hotel` (id in `wrangler.toml`, APAC) has migrations 0001-0003 applied.
