import { json } from '../_lib/util.js';

export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare(
    'SELECT slug, name, description, max_guests, price_myr FROM room_types WHERE active = 1 ORDER BY sort_order, id'
  ).all();
  return json(
    {
      ok: true,
      currency: 'MYR',
      rooms: results.map((r) => ({
        slug: r.slug, name: r.name, description: r.description, maxGuests: r.max_guests, pricePerNight: r.price_myr,
      })),
    },
    200,
    { 'cache-control': 'public, max-age=60' }
  );
}
