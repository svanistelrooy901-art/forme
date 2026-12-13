// Cloudflare Worker entry: serves /api/* here, everything else from static assets (./public).
import * as rooms from './api/rooms.js';
import * as availability from './api/availability.js';
import * as bookings from './api/bookings.js';
import * as bookingRef from './api/bookings/ref.js';
import * as billplzCallback from './api/billplz/callback.js';
import * as billplzReturn from './api/billplz/return.js';
import * as mockPay from './api/mock/pay.js';
import * as adminMiddleware from './api/admin/_middleware.js';
import * as adminLogin from './api/admin/login.js';
import * as adminBookings from './api/admin/bookings.js';
import * as adminBookingRef from './api/admin/bookings/ref.js';
import * as adminRooms from './api/admin/rooms.js';
import * as adminBlocks from './api/admin/blocks.js';
import * as adminSettings from './api/admin/settings.js';
import * as adminPush from './api/admin/push.js';
import * as adminLatest from './api/admin/latest.js';
import { json, fail } from './_lib/util.js';

// path pattern -> module exporting onRequestGet / onRequestPost / ...
const ROUTES = [
  ['/api/rooms', rooms],
  ['/api/availability', availability],
  ['/api/bookings', bookings],
  ['/api/bookings/:ref', bookingRef],
  ['/api/billplz/callback', billplzCallback],
  ['/api/billplz/return', billplzReturn],
  ['/api/mock/pay', mockPay],
  ['/api/admin/login', adminLogin],
  ['/api/admin/bookings', adminBookings],
  ['/api/admin/bookings/:ref', adminBookingRef],
  ['/api/admin/rooms', adminRooms],
  ['/api/admin/blocks', adminBlocks],
  ['/api/admin/settings', adminSettings],
  ['/api/admin/push', adminPush],
  ['/api/admin/latest', adminLatest],
];

function match(pattern, pathname) {
  const a = pattern.split('/'), b = pathname.replace(/\/+$/, '').split('/');
  if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      for (const [pattern, mod] of ROUTES) {
        const params = match(pattern, url.pathname);
        if (!params) continue;
        const handler = mod['onRequest' + request.method.charAt(0) + request.method.slice(1).toLowerCase()];
        if (!handler) return fail('Method not allowed.', 405);
        const context = { request, env, params, waitUntil: (p) => ctx.waitUntil(p) };
        if (url.pathname.startsWith('/api/admin')) return await adminMiddleware.onRequest({ ...context, next: () => handler(context) });
        return await handler(context);
      }
      if (url.pathname.startsWith('/api/')) return fail('Not found.', 404);
      return env.ASSETS.fetch(request);
    } catch (err) {
      console.error(err);
      return json({ ok: false, error: 'Something went wrong. Please try again.' }, 500);
    }
  },
};
