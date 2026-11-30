// Billplz integration. Sandbox: https://www.billplz-sandbox.com/api  Production: https://www.billplz.com/api
const basic = (key) => 'Basic ' + btoa(key + ':');

/** Malaysian mobile digits -> 60xxxxxxxxx */
export function toMsisdn(digits) {
  const d = String(digits).replace(/\D/g, '');
  if (d.startsWith('60')) return d;
  if (d.startsWith('0')) return '6' + d;
  return '60' + d;
}

export async function createBill(env, b, fetchImpl = fetch) {
  const body = new URLSearchParams({
    collection_id: env.BILLPLZ_COLLECTION_ID,
    email: b.email,
    mobile: toMsisdn(b.phone),
    name: b.name,
    amount: String(b.totalMyr * 100), // sen
    callback_url: b.callbackUrl,
    redirect_url: b.redirectUrl,
    description: `Room booking ${b.ref}`.slice(0, 200),
    reference_1_label: 'Booking Ref',
    reference_1: b.ref,
  });
  const res = await fetchImpl(`${env.BILLPLZ_BASE_URL}/v3/bills`, {
    method: 'POST',
    headers: { authorization: basic(env.BILLPLZ_API_KEY), 'content-type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id || !data.url) throw new Error('Billplz create bill failed: ' + res.status + ' ' + JSON.stringify(data).slice(0, 300));
  return { id: data.id, url: data.url };
}

export async function getBill(env, id, fetchImpl = fetch) {
  const res = await fetchImpl(`${env.BILLPLZ_BASE_URL}/v3/bills/${encodeURIComponent(id)}`, {
    headers: { authorization: basic(env.BILLPLZ_API_KEY) },
  });
  if (!res.ok) throw new Error('Billplz get bill failed: ' + res.status);
  return res.json();
}

/**
 * X-Signature check. Source string = every field except x_signature as `key+value` (brackets removed
 * from keys, e.g. billplz[id] -> billplzid), sorted case-insensitively, joined with '|', HMAC-SHA256 hex.
 */
export async function verifySignature(entries, secret) {
  let given = '';
  const parts = [];
  for (const [k, v] of entries) {
    if (k === 'x_signature' || k === 'billplz[x_signature]') { given = String(v); continue; }
    parts.push(k.replace(/[\[\]]/g, '') + v);
  }
  parts.sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(parts.join('|')));
  const expected = Array.from(new Uint8Array(mac), (x) => x.toString(16).padStart(2, '0')).join('');
  if (!given || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}
