import test from 'node:test';
import assert from 'node:assert/strict';
import { verifySignature, toMsisdn, createBill } from '../functions/_lib/billplz.js';
import { guestEmail, sendEmail } from '../functions/_lib/email.js';

const hmac = async (str, secret) => {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(str))), (x) => x.toString(16).padStart(2, '0')).join('');
};

test('redirect signature verifies and tampering fails', async () => {
  const sig = await hmac('billplzid:abc|billplzpaid:true|billplzpaid_at:2026-01-01', 'S3CRET'.toString());
  // keys sorted: id, paid, paid_at (values contain no brackets)
  const ok = [['billplz[id]', ':abc'], ['billplz[paid]', ':true'], ['billplz[paid_at]', ':2026-01-01'], ['billplz[x_signature]', sig]];
  assert.equal(await verifySignature(ok, 'S3CRET'), true);
  assert.equal(await verifySignature(ok.map(([k, v]) => (k === 'billplz[paid]' ? [k, ':false'] : [k, v])), 'S3CRET'), false);
  assert.equal(await verifySignature(ok, 'WRONG'), false);
});
test('msisdn normalisation', () => {
  assert.equal(toMsisdn('0123456789'), '60123456789');
  assert.equal(toMsisdn('+60 12-345 6789'), '60123456789');
});
test('createBill sends sen and basic auth', async () => {
  let seen;
  const f = async (url, init) => { seen = { url, init }; return { ok: true, status: 200, json: async () => ({ id: 'b1', url: 'https://pay/b1' }) }; };
  const r = await createBill({ BILLPLZ_BASE_URL: 'https://x/api', BILLPLZ_API_KEY: 'key', BILLPLZ_COLLECTION_ID: 'c' },
    { ref: 'DA1', email: 'a@b.co', phone: '0123456789', name: 'A', totalMyr: 196, callbackUrl: 'cb', redirectUrl: 'rd' }, f);
  assert.equal(r.id, 'b1');
  assert.equal(seen.init.body.get('amount'), '19600');
  assert.equal(seen.init.headers.authorization, 'Basic ' + btoa('key:'));
});
test('guest email escapes html and Brevo payload shape', async () => {
  const m = guestEmail({ ref: 'DA1', name: '<b>X</b>', room: 'Single', checkIn: '2026-12-01', checkOut: '2026-12-02', nights: 1, guests: 1, total: 78, paymentStatus: 'paid' }, 'https://s');
  assert.ok(!m.html.includes('<b>X</b>'));
  let body, hdr;
  await sendEmail({ BREVO_API_KEY: 'k', MAIL_FROM_EMAIL: 'f@x.co' }, { to: 'g@x.co', ...m }, async (u, i) => { hdr = i.headers; body = JSON.parse(i.body); return { ok: true }; });
  assert.equal(hdr['api-key'], 'k'); assert.equal(body.to[0].email, 'g@x.co'); assert.equal(body.sender.email, 'f@x.co');
});
