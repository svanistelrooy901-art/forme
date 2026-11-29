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

## Before going live
- `room_types.total_rooms` are placeholders: set the real inventory.
- Replace `https://darulamangardenhotel.com` (canonical/OG/sitemap/robots/JSON-LD) with the real domain.
- Add the street address to the JSON-LD in `public/index.html`.
- Room photos: only one room photo exists in the brochure; landmark photos are low-res crops. Replace in `public/img/`.

## Next: admin (planned)
Dashboard behind Cloudflare Access: reservations (confirm/cancel), room inventory and rates (`room_types`), blocks (`room_blocks`), settings (`booking_open`, `max_nights`).
