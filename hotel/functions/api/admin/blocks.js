import { json, fail, parseDate } from '../../_lib/util.js';

export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare(
    `SELECT k.id, k.date_from, k.date_to, k.quantity, k.reason, r.name AS room FROM room_blocks k JOIN room_types r ON r.id = k.room_type_id
     WHERE k.date_to >= date('now') ORDER BY k.date_from`).all();
  return json({ ok: true, blocks: results });
}

// body: { slug, dateFrom, dateTo (exclusive), quantity, reason }
export async function onRequestPost({ request, env }) {
  const b = await request.json().catch(() => ({}));
  const a = parseDate(b.dateFrom), z = parseDate(b.dateTo), qty = Number(b.quantity);
  if (!a || !z || z <= a) return fail('Choose a valid date range (end date is the first free day).');
  if (!Number.isInteger(qty) || qty < 1 || qty > 500) return fail('Invalid quantity.');
  const room = await env.DB.prepare('SELECT id FROM room_types WHERE slug = ?').bind(b.slug).first();
  if (!room) return fail('Room type not found.', 404);
  await env.DB.prepare('INSERT INTO room_blocks (room_type_id, date_from, date_to, quantity, reason) VALUES (?, ?, ?, ?, ?)')
    .bind(room.id, b.dateFrom, b.dateTo, qty, String(b.reason || '').slice(0, 200) || null).run();
  return json({ ok: true }, 201);
}

export async function onRequestDelete({ request, env }) {
  const id = Number(new URL(request.url).searchParams.get('id'));
  if (!Number.isInteger(id)) return fail('Invalid id.');
  await env.DB.prepare('DELETE FROM room_blocks WHERE id = ?').bind(id).run();
  return json({ ok: true });
}
