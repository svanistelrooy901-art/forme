import { json, fail } from '../../_lib/util.js';
import { getByRef, markPaid } from '../../_lib/bookings.js';

// DEMO ONLY: marks a booking paid without any real payment. Disabled unless PAYMENT_PROVIDER=mock.
export async function onRequestPost({ request, env, waitUntil }) {
  if (env.PAYMENT_PROVIDER !== 'mock') return fail('Not available.', 404);
  const body = await request.json().catch(() => ({}));
  const row = await getByRef(env.DB, String(body.ref || '').toUpperCase());
  if (!row || !body.t || row.public_token !== body.t || !row.billplz_id?.startsWith('MOCK-')) return fail('Booking not found.', 404);
  if (row.status === 'cancelled') return fail('This booking has expired. Please book again.', 410);
  if (body.action === 'cancel') return json({ ok: true, cancelled: true });
  await markPaid(env, new URL(request.url).origin, row.billplz_id, { waitUntil });
  return json({ ok: true, next: `/status.html?ref=${row.ref}&t=${row.public_token}` });
}
