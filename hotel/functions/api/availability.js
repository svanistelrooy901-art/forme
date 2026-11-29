import { json, fail, validateStay, getSetting } from '../_lib/util.js';
import { getAvailability } from '../_lib/availability.js';

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const maxNights = Number(await getSetting(env.DB, 'max_nights', '30'));
  const stay = validateStay(url.searchParams.get('checkIn'), url.searchParams.get('checkOut'), { maxNights });
  if (stay.error) return fail(stay.error);

  const guests = Math.max(1, Math.min(20, parseInt(url.searchParams.get('guests') || '1', 10) || 1));
  const rooms = (await getAvailability(env.DB, stay)).filter((r) => r.maxGuests >= guests);
  return json({ ok: true, checkIn: stay.checkIn, checkOut: stay.checkOut, nights: stay.nights, guests, rooms });
}
