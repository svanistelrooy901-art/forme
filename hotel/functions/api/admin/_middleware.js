import { verifySession } from '../../_lib/auth.js';
import { fail } from '../../_lib/util.js';

export async function onRequest({ request, env, next }) {
  const path = new URL(request.url).pathname;
  if (path === '/api/admin/login') return next();
  if (!(await verifySession(env, request.headers.get('cookie')))) return fail('Please log in.', 401);
  // CSRF defence on top of SameSite=Strict: mutations must be JSON
  if (request.method !== 'GET' && request.method !== 'HEAD' && request.method !== 'DELETE'
      && !(request.headers.get('content-type') || '').includes('application/json')) return fail('Bad request.', 400);
  return next();
}
