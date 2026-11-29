import { json } from '../../_lib/util.js';

export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams;
  const where = [], args = [];
  const status = q.get('status');
  if (status && status !== 'all') { where.push('b.status = ?'); args.push(status); }
  if (q.get('from')) { where.push('b.check_out > ?'); args.push(q.get('from')); }
  const s = (q.get('q') || '').trim();
  if (s) { where.push('(b.ref LIKE ? OR b.guest_name LIKE ? OR b.phone LIKE ? OR b.email LIKE ?)'); args.push(...Array(4).fill(`%${s}%`)); }
  const { results } = await env.DB.prepare(
    `SELECT b.ref, b.status, b.payment_status, b.check_in, b.check_out, b.nights, b.guests, b.guest_name, b.phone, b.email, b.notes, b.total_myr, b.created_at, r.name AS room
     FROM bookings b JOIN room_types r ON r.id = b.room_type_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY b.check_in ASC, b.id DESC LIMIT 300`
  ).bind(...args).all();
  return json({ ok: true, bookings: results });
}
