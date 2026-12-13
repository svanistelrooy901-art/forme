import { json, fail } from '../../_lib/util.js';
import { pushConfigured, publicKey, notifyAdmins } from '../../_lib/push.js';

// GET /api/admin/push            -> { configured, publicKey }
export async function onRequestGet({ env }) {
  return json({ ok: true, configured: pushConfigured(env), publicKey: pushConfigured(env) ? publicKey(env) : null });
}

// POST /api/admin/push  body: { action: 'subscribe'|'unsubscribe'|'test', subscription? }
export async function onRequestPost({ request, env, waitUntil }) {
  const b = await request.json().catch(() => ({}));
  if (b.action === 'test') {
    if (!pushConfigured(env)) return fail('Push is not configured on the server (VAPID_PRIVATE_KEY missing).', 503);
    waitUntil(notifyAdmins(env, { title: 'Test notification', body: 'Notifications are working on this device.', ref: 'test' }));
    return json({ ok: true });
  }
  const sub = b.subscription || {};
  let host;
  try { const u = new URL(sub.endpoint); if (u.protocol !== 'https:') throw 0; host = u.host; } catch { return fail('Invalid subscription.'); }
  if (b.action === 'unsubscribe') {
    await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(sub.endpoint).run();
    return json({ ok: true });
  }
  if (b.action === 'subscribe') {
    if (!pushConfigured(env)) return fail('Push is not configured on the server (VAPID_PRIVATE_KEY missing).', 503);
    await env.DB.prepare('INSERT INTO push_subscriptions (endpoint, p256dh, auth) VALUES (?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth')
      .bind(sub.endpoint, sub.keys?.p256dh || null, sub.keys?.auth || null).run();
    return json({ ok: true, host });
  }
  return fail('Unknown action.');
}
