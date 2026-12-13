import { json } from '../../_lib/util.js';

// The service worker calls this when a push wakes it, to learn what to show.
export async function onRequestGet({ env }) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'last_event'").first();
  let event = null;
  try { event = row ? JSON.parse(row.value) : null; } catch { /* ignore */ }
  return json({ ok: true, event });
}
