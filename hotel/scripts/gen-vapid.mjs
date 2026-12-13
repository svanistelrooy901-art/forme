// Generates a VAPID key pair for web push. Run locally:  node scripts/gen-vapid.mjs
// Store the printed JSON as the Worker secret VAPID_PRIVATE_KEY (npx wrangler secret put VAPID_PRIVATE_KEY).
// The public key is derived from it automatically. Never commit or share the output.
const { privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', privateKey);
console.log(JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }));
