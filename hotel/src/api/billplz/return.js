import { handleBillplzEvent, statusUrl } from '../../_lib/bookings.js';

// Browser redirect after the guest finishes on Billplz (GET ?billplz[id]=..&billplz[paid]=..&billplz[x_signature]=..)
export async function onRequestGet({ request, env, waitUntil }) {
  const url = new URL(request.url);
  const row = await handleBillplzEvent(env, url.origin, { waitUntil }, [...url.searchParams.entries()]);
  return Response.redirect(row ? statusUrl(url.origin, row) : `${url.origin}/status.html?error=1`, 302);
}
