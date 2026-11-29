import { json, fail } from '../../_lib/util.js';

export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare('SELECT id, slug, name, description, max_guests, price_myr, total_rooms, active FROM room_types ORDER BY sort_order, id').all();
  return json({ ok: true, rooms: results });
}

// body: { slug, price_myr?, total_rooms?, active?, name?, description?, max_guests? }
export async function onRequestPut({ request, env }) {
  const b = await request.json().catch(() => ({}));
  const sets = [], args = [];
  const int = (k, min, max) => { if (b[k] === undefined) return null; const n = Number(b[k]); if (!Number.isInteger(n) || n < min || n > max) return `Invalid ${k}.`; sets.push(`${k} = ?`); args.push(n); return null; };
  const err = int('price_myr', 0, 100000) || int('total_rooms', 0, 500) || int('max_guests', 1, 20) || int('active', 0, 1);
  if (err) return fail(err);
  for (const k of ['name', 'description']) if (b[k] !== undefined) { const v = String(b[k]).trim().slice(0, 300); if (!v && k === 'name') return fail('Name required.'); sets.push(`${k} = ?`); args.push(v); }
  if (!b.slug || !sets.length) return fail('Nothing to update.');
  const r = await env.DB.prepare(`UPDATE room_types SET ${sets.join(', ')} WHERE slug = ?`).bind(...args, b.slug).run();
  return r.meta.changes ? json({ ok: true }) : fail('Room type not found.', 404);
}
