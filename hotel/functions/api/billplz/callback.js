import { handleBillplzEvent } from '../../_lib/bookings.js';

// Server-to-server notification from Billplz (POST, form-encoded)
export async function onRequestPost({ request, env, waitUntil }) {
  const form = await request.formData();
  const origin = new URL(request.url).origin;
  const row = await handleBillplzEvent(env, origin, { waitUntil }, [...form.entries()]);
  return new Response(row ? 'OK' : 'Invalid', { status: row ? 200 : 400 });
}
