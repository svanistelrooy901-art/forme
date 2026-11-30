import { json, fail } from '../../_lib/util.js';

const RULES = {
  booking_open: (v) => v === '0' || v === '1',
  payment_required: (v) => v === '0' || v === '1',
  max_nights: (v) => /^\d+$/.test(v) && +v >= 1 && +v <= 90,
  hold_minutes: (v) => /^\d+$/.test(v) && +v >= 5 && +v <= 1440,
};

export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all();
  return json({ ok: true, settings: Object.fromEntries(results.map((r) => [r.key, r.value])) });
}

export async function onRequestPut({ request, env }) {
  const b = await request.json().catch(() => ({}));
  const entries = Object.entries(b).filter(([k]) => k in RULES);
  if (!entries.length) return fail('Nothing to update.');
  for (const [k, v] of entries) if (!RULES[k](String(v))) return fail(`Invalid value for ${k}.`);
  await env.DB.batch(entries.map(([k, v]) => env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, String(v))));
  return json({ ok: true });
}
