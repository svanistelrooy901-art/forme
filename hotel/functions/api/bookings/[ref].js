import { json, fail } from '../../_lib/util.js';

// Guest look-up: needs booking reference AND the phone number used to book.
export async function onRequestGet({ params, request, env }) {
  const phone = (new URL(request.url).searchParams.get('phone') || '').replace(/\D/g, '');
  const row = await env.DB.prepare(
    `SELECT b.ref, b.status, b.check_in, b.check_out, b.nights, b.guests, b.total_myr, b.guest_name, r.name AS room
     FROM bookings b JOIN room_types r ON r.id = b.room_type_id
     WHERE b.ref = ? AND b.phone = ?`
  ).bind(String(params.ref).toUpperCase(), phone).first();
  if (!row) return fail('Booking not found. Check your reference and phone number.', 404);
  return json({
    ok: true,
    booking: {
      ref: row.ref, status: row.status, room: row.room, checkIn: row.check_in, checkOut: row.check_out,
      nights: row.nights, guests: row.guests, total: row.total_myr, name: row.guest_name,
    },
  });
}
