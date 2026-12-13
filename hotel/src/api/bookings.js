import { json, fail, validateStay, getSetting, newRef } from '../_lib/util.js';
import { getAvailability } from '../_lib/availability.js';
import { createBill } from '../_lib/billplz.js';
import { sendBookingEmails, statusUrl } from '../_lib/bookings.js';
import { notifyAdmins } from '../_lib/push.js';

const clean = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

export async function onRequestPost({ request, env, waitUntil }) {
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
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Please enter a valid email address.');
  if (!Number.isInteger(guests) || guests < 1) return fail('Please enter the number of guests.');

  const rooms = await getAvailability(env.DB, stay);
  const room = rooms.find((r) => r.slug === body.roomSlug);
  if (!room) return fail('Please choose a room type.');
  if (guests > room.maxGuests) return fail(`${room.name} sleeps up to ${room.maxGuests} guest(s).`);
  if (room.available < 1) return fail(`Sorry, ${room.name} is fully booked for those dates.`, 409);

  const origin = new URL(request.url).origin;
  const payRequired = (await getSetting(env.DB, 'payment_required', '1')) === '1';
  const holdMin = Number(await getSetting(env.DB, 'hold_minutes', '30'));
  const ref = newRef();
  const token = newRef() + newRef();
  const holdExpires = payRequired ? new Date(Date.now() + holdMin * 60000).toISOString() : null;
  await env.DB.prepare(
    `INSERT INTO bookings (ref, room_type_id, check_in, check_out, nights, guests, guest_name, phone, email, notes, total_myr, public_token, hold_expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(ref, room.id, stay.checkIn, stay.checkOut, stay.nights, guests, name, phone, email, notes || null, room.total, token, holdExpires)
    .run();

  waitUntil(notifyAdmins(env, { title: `New booking ${ref}`, body: `${name} · ${room.name} · ${stay.checkIn} → ${stay.checkOut} · RM ${room.total}`, ref }));
  const booking = { ref, status: 'pending', room: room.name, checkIn: stay.checkIn, checkOut: stay.checkOut, nights: stay.nights, guests, total: room.total, name };

  if (!payRequired) {
    // Pay-at-hotel mode: just email and wait for staff confirmation
    waitUntil(sendBookingEmails(env, origin, ref));
    return json({ ok: true, booking, paymentUrl: null }, 201);
  }

  if (env.PAYMENT_PROVIDER === 'mock') {
    // Demo gateway: no real money. Guest completes payment on /mock-pay.html
    const mockId = 'MOCK-' + ref;
    const url = `${origin}/mock-pay.html?ref=${ref}&t=${token}`;
    await env.DB.prepare('UPDATE bookings SET billplz_id = ?, billplz_url = ? WHERE ref = ?').bind(mockId, url, ref).run();
    return json({ ok: true, booking, paymentUrl: url }, 201);
  }

  try {
    const bill = await createBill(env, {
      ref, email, phone, name, totalMyr: room.total,
      callbackUrl: `${origin}/api/billplz/callback`, redirectUrl: `${origin}/api/billplz/return`,
    });
    await env.DB.prepare('UPDATE bookings SET billplz_id = ?, billplz_url = ? WHERE ref = ?').bind(bill.id, bill.url, ref).run();
    return json({ ok: true, booking, paymentUrl: bill.url }, 201);
  } catch (err) {
    console.error(err);
    await env.DB.prepare(`UPDATE bookings SET status = 'cancelled' WHERE ref = ?`).bind(ref).run();
    return fail('Payment could not be started. Please try again or call us on 014-3961619.', 502);
  }
}
