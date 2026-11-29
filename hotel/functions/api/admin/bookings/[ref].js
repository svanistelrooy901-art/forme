import { json, fail } from '../../../_lib/util.js';
import { getByRef, sendBookingEmails } from '../../../_lib/bookings.js';

const STATUSES = ['pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled'];

// body: { status?: <one of STATUSES>, markPaid?: true }
export async function onRequestPatch({ params, request, env, waitUntil }) {
  const ref = String(params.ref).toUpperCase();
  const body = await request.json().catch(() => ({}));
  const row = await getByRef(env.DB, ref);
  if (!row) return fail('Booking not found.', 404);
  if (body.status !== undefined && !STATUSES.includes(body.status)) return fail('Invalid status.');
  const sets = [], args = [];
  if (body.markPaid) { sets.push("payment_status = 'paid'", 'paid_at = COALESCE(paid_at, ?)'); args.push(new Date().toISOString()); if (row.status === 'pending' && !body.status) { sets.push("status = 'confirmed'"); } }
  if (body.status) { sets.push('status = ?'); args.push(body.status); }
  if (!sets.length) return fail('Nothing to update.');
  await env.DB.prepare(`UPDATE bookings SET ${sets.join(', ')}, updated_at = datetime('now') WHERE ref = ?`).bind(...args, ref).run();
  const updated = await getByRef(env.DB, ref);
  if (updated.status === 'confirmed' && !updated.email_sent_at) waitUntil(sendBookingEmails(env, new URL(request.url).origin, ref));
  return json({ ok: true, status: updated.status, paymentStatus: updated.payment_status });
}
