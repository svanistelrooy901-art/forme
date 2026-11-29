import { json, fail } from '../../_lib/util.js';
import { getByRef, toView } from '../../_lib/bookings.js';

// Guest look-up: booking reference + (emailed token OR the phone number used to book).
export async function onRequestGet({ params, request, env }) {
  const q = new URL(request.url).searchParams;
  const row = await getByRef(env.DB, String(params.ref).toUpperCase());
  const phone = (q.get('phone') || '').replace(/\D/g, '');
  const tokenOk = row && q.get('t') && row.public_token === q.get('t');
  const phoneOk = row && phone && row.phone === phone;
  if (!tokenOk && !phoneOk) return fail('Booking not found. Check your reference and phone number.', 404);
  const v = toView(row);
  const expired = row.status === 'pending' && row.payment_status === 'unpaid' && row.hold_expires_at && row.hold_expires_at < new Date().toISOString();
  return json({ ok: true, booking: { ...v, phone: undefined, email: undefined, notes: undefined, expired: !!expired, paymentUrl: row.payment_status === 'unpaid' && !expired ? row.billplz_url : null } });
}
