import { json, fail, validateStay, getSetting, newRef } from '../_lib/util.js';
import { getAvailability } from '../_lib/availability.js';

const clean = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return fail('Invalid request.');
  }

  // Honeypot: real users never fill this hidden field.
  if (body.website) return json({ ok: true, ref: 'DAXXXXXXXX' });

  if ((await getSetting(env.DB, 'booking_open', '1')) !== '1') {
    return fail('Online booking is temporarily closed. Please call or WhatsApp us.', 503);
  }

  const maxNights = Number(await getSetting(env.DB, 'max_nights', '30'));
  const stay = validateStay(body.checkIn, body.checkOut, { maxNights });
  if (stay.error) return fail(stay.error);

  const name = clean(body.name, 100);
  const phone = String(body.phone || '').replace(/\D/g, '');
  const email = clean(body.email, 120);
  const notes = clean(body.notes, 500);
  const guests = parseInt(body.guests, 10);

  if (name.length < 2) return fail('Please enter your full name.');
  if (phone.length < 9 || phone.length > 14) return fail('Please enter a valid phone number.');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Please enter a valid email address.');
  if (!Number.isInteger(guests) || guests < 1) return fail('Please enter the number of guests.');

  const rooms = await getAvailability(env.DB, stay);
  const room = rooms.find((r) => r.slug === body.roomSlug);
  if (!room) return fail('Please choose a room type.');
  if (guests > room.maxGuests) return fail(`${room.name} sleeps up to ${room.maxGuests} guest(s).`);
  if (room.available < 1) return fail(`Sorry, ${room.name} is fully booked for those dates.`, 409);

  const ref = newRef();
  await env.DB.prepare(
    `INSERT INTO bookings (ref, room_type_id, check_in, check_out, nights, guests, guest_name, phone, email, notes, total_myr)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(ref, room.id, stay.checkIn, stay.checkOut, stay.nights, guests, name, phone, email || null, notes || null, room.total)
    .run();

  return json({
    ok: true,
    booking: {
      ref, status: 'pending', room: room.name, checkIn: stay.checkIn, checkOut: stay.checkOut,
      nights: stay.nights, guests, total: room.total, name,
    },
  }, 201);
}
