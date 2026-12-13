import test from 'node:test';
import assert from 'node:assert/strict';
import { vapidHeader, publicKey, notifyAdmins } from '../src/_lib/push.js';

const b64u = (b) => Buffer.from(b).toString('base64url');
async function genEnv() {
  const { privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', privateKey);
  return { VAPID_PRIVATE_KEY: JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }), MAIL_FROM_EMAIL: 'a@b.co' };
}

test('VAPID header: valid ES256 JWT, correct audience, 65-byte public key', async () => {
  const env = await genEnv();
  const h = await vapidHeader(env, 'https://fcm.googleapis.com/fcm/send/abc');
  const [, t, k] = h.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(Buffer.from(k, 'base64url').length, 65);
  assert.equal(k, publicKey(env));
  const [hd, bd, sig] = t.split('.');
  assert.equal(JSON.parse(Buffer.from(bd, 'base64url')).aud, 'https://fcm.googleapis.com');
  const { x, y } = JSON.parse(env.VAPID_PRIVATE_KEY);
  const pub = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, Buffer.from(sig, 'base64url'), new TextEncoder().encode(`${hd}.${bd}`)));
});

test('notifyAdmins is a no-op without keys and prunes gone (410) subscriptions', async () => {
  await notifyAdmins({}, { title: 't' }, async () => { throw new Error('should not send'); });
  const env = await genEnv(); const ran = [];
  env.DB = { prepare: (sql) => ({ bind: (...a) => ({ run: async () => ran.push([sql.slice(0, 20), a]) }), all: async () => ({ results: [{ endpoint: 'https://push.example/1' }] }), run: async () => ran.push([sql.slice(0, 20)]) }) };
  await notifyAdmins(env, { title: 'x' }, async () => ({ status: 410 }));
  assert.ok(ran.some(([s]) => s.startsWith('DELETE FROM push_sub')));
});
