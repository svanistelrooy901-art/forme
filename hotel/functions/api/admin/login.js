import { json, fail } from '../../_lib/util.js';
import { makeSession, sessionCookie, safeEqual } from '../../_lib/auth.js';

const MAX_FAILS = 5, LOCK_MIN = 15;

export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return fail('Admin login is not configured.', 503);
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const now = new Date();
  const rec = await env.DB.prepare('SELECT fails, locked_until FROM login_attempts WHERE ip = ?').bind(ip).first();
  if (rec?.locked_until && rec.locked_until > now.toISOString()) return fail('Too many attempts. Try again in a few minutes.', 429);

  const body = await request.json().catch(() => ({}));
  const ok = safeEqual(body.username || '', env.ADMIN_USERNAME || 'admin') & safeEqual(body.password || '', env.ADMIN_PASSWORD);
  if (!ok) {
    const fails = (rec?.fails || 0) + 1;
    const lock = fails >= MAX_FAILS ? new Date(now.getTime() + LOCK_MIN * 60000).toISOString() : null;
    await env.DB.prepare('INSERT INTO login_attempts (ip, fails, locked_until) VALUES (?, ?, ?) ON CONFLICT(ip) DO UPDATE SET fails = ?, locked_until = ?')
      .bind(ip, lock ? 0 : fails, lock, lock ? 0 : fails, lock).run();
    return fail('Incorrect username or password.', 401);
  }
  await env.DB.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();
  const secure = new URL(request.url).protocol === 'https:';
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(await makeSession(env), secure) });
}

export async function onRequestDelete({ request }) {
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', new URL(request.url).protocol === 'https:') });
}
