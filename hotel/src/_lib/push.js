// Web Push (RFC 8030 + VAPID RFC 8292) without payloads: the service worker fetches the latest event
// from the (cookie-protected) API when woken, so no payload encryption is needed.
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const pushConfigured = (env) => !!env.VAPID_PRIVATE_KEY;

function parseJwk(env) {
  const jwk = JSON.parse(env.VAPID_PRIVATE_KEY);
  return { ...jwk, ext: true };
}

/** Uncompressed P-256 public key (base64url) derived from the private JWK. */
export function publicKey(env) {
  const { x, y } = parseJwk(env);
  const out = new Uint8Array(65); out[0] = 4; out.set(unb64u(x), 1); out.set(unb64u(y), 33);
  return b64u(out);
}

export async function vapidHeader(env, endpoint, now = Date.now()) {
  const jwk = parseJwk(env);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 12 * 3600,
    sub: env.VAPID_SUBJECT || `mailto:${env.MAIL_FROM_EMAIL || 'admin@example.com'}`,
  })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${publicKey(env)}`;
}

async function sendOne(env, endpoint, fetchImpl) {
  const res = await fetchImpl(endpoint, { method: 'POST', headers: { authorization: await vapidHeader(env, endpoint), ttl: '86400', urgency: 'high', 'content-length': '0' } });
  return res.status;
}

/** Record the event (the service worker reads it) and wake every subscribed admin device. Never throws. */
export async function notifyAdmins(env, event, fetchImpl = fetch) {
  try {
    if (!pushConfigured(env)) return;
    await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('last_event', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(JSON.stringify({ ...event, ts: Date.now() })).run();
    const { results } = await env.DB.prepare('SELECT endpoint FROM push_subscriptions').all();
    await Promise.all(results.map(async ({ endpoint }) => {
      try {
        const status = await sendOne(env, endpoint, fetchImpl);
        if (status === 404 || status === 410) await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(endpoint).run();
        else if (status >= 400) console.warn('push failed', status, new URL(endpoint).host);
      } catch (e) { console.warn('push error', e.message); }
    }));
  } catch (e) { console.error('notifyAdmins', e); }
}
