import { sendEmail, guestEmail, staffEmail } from './email.js';
import { notifyAdmins } from './push.js';

const SELECT = `SELECT b.*, r.name AS room FROM bookings b JOIN room_types r ON r.id = b.room_type_id`;

export const toView = (r) => ({
  ref: r.ref, status: r.status, paymentStatus: r.payment_status, room: r.room, checkIn: r.check_in, checkOut: r.check_out,
  nights: r.nights, guests: r.guests, total: r.total_myr, name: r.guest_name, phone: r.phone, email: r.email, notes: r.notes,
});

export const statusUrl = (origin, r) => `${origin}/status.html?ref=${r.ref}&t=${r.public_token}`;

/** Send guest + staff emails once per booking. Safe to call repeatedly. */
export async function sendBookingEmails(env, origin, ref) {
  const row = await env.DB.prepare(`${SELECT} WHERE b.ref = ?`).bind(ref).first();
  if (!row || row.email_sent_at) return;
  // Claim first so concurrent callback + redirect don't double-send
  const claim = await env.DB.prepare(`UPDATE bookings SET email_sent_at = ? WHERE ref = ? AND email_sent_at IS NULL`).bind(new Date().toISOString(), ref).run();
  if (!claim.meta.changes) return;
  const v = toView(row);
  const ok = row.email ? await sendEmail(env, { to: row.email, toName: row.guest_name, ...guestEmail(v, statusUrl(origin, row)) }) : false;
  if (env.HOTEL_NOTIFY_EMAIL) await sendEmail(env, { to: env.HOTEL_NOTIFY_EMAIL, ...staffEmail(v) });
  if (row.email && !ok) await env.DB.prepare(`UPDATE bookings SET email_sent_at = NULL WHERE ref = ?`).bind(ref).run(); // allow retry
}

/** Idempotently mark a Billplz bill as paid, confirm the booking, and email. */
export async function markPaid(env, origin, billplzId, ctx) {
  const res = await env.DB.prepare(
    `UPDATE bookings SET payment_status = 'paid', status = 'confirmed', paid_at = ?, updated_at = datetime('now')
     WHERE billplz_id = ? AND payment_status != 'paid' AND status != 'cancelled'`
  ).bind(new Date().toISOString(), billplzId).run();
  const row = await env.DB.prepare(`${SELECT} WHERE b.billplz_id = ?`).bind(billplzId).first();
  if (row && res.meta.changes) {
    const n = notifyAdmins(env, { title: `Payment received ${row.ref}`, body: `${row.guest_name} · ${row.room} · RM ${row.total_myr}`, ref: row.ref });
    ctx?.waitUntil ? ctx.waitUntil(n) : await n;
  }
  if (row && (res.meta.changes || !row.email_sent_at)) {
    const p = sendBookingEmails(env, origin, row.ref);
    ctx?.waitUntil ? ctx.waitUntil(p) : await p;
  }
  return row;
}

export const getByBillplzId = (db, id) => db.prepare(`${SELECT} WHERE b.billplz_id = ?`).bind(id).first();
export const getByRef = (db, ref) => db.prepare(`${SELECT} WHERE b.ref = ?`).bind(ref).first();

/**
 * Shared by Billplz callback (POST) and redirect (GET): verify signature, double-check the bill with
 * Billplz's API (paid + amount), then mark paid. Returns the booking row or null.
 */
export async function handleBillplzEvent(env, origin, ctx, entries, deps = {}) {
  const { verifySignature, getBill } = await import('./billplz.js');
  const verify = deps.verifySignature || verifySignature;
  const fetchBill = deps.getBill || getBill;
  if (!env.BILLPLZ_X_SIGNATURE_KEY || !(await verify(entries, env.BILLPLZ_X_SIGNATURE_KEY))) return null;
  const map = Object.fromEntries(entries.map(([k, v]) => [k.replace(/[\[\]]/g, '').replace(/^billplz/, ''), String(v)]));
  const id = map.id;
  if (!id) return null;
  const row = await getByBillplzId(env.DB, id);
  if (!row) return null;
  if (map.paid === 'true') {
    const bill = await fetchBill(env, id);
    if (bill.paid === true && Number(bill.paid_amount ?? bill.amount) >= row.total_myr * 100) return markPaid(env, origin, id, ctx);
  }
  return row;
}
