// Single-admin session auth: HMAC-signed cookie, no server-side session storage.
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const COOKIE = 'da_admin';
export const SESSION_HOURS = 12;

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

export function safeEqual(a, b) {
  const x = enc.encode(String(a)), y = enc.encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

export async function makeSession(env, now = Date.now()) {
  const payload = b64u(enc.encode(JSON.stringify({ u: env.ADMIN_USERNAME || 'admin', exp: now + SESSION_HOURS * 3600e3 })));
  return `${payload}.${await hmac(env.SESSION_SECRET, payload)}`;
}

export async function verifySession(env, cookieHeader, now = Date.now()) {
  if (!env.SESSION_SECRET) return false;
  const m = (cookieHeader || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  if (!m) return false;
  const [payload, sig] = m.slice(COOKIE.length + 1).split('.');
  if (!payload || !sig || !safeEqual(sig, await hmac(env.SESSION_SECRET, payload))) return false;
  try {
    const data = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return data.exp > now;
  } catch { return false; }
}

export const sessionCookie = (value, secure = true) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${value ? SESSION_HOURS * 3600 : 0}${secure ? '; Secure' : ''}`;
