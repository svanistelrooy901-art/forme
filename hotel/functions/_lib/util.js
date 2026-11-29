export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

export const fail = (message, status = 400) => json({ ok: false, error: message }, status);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return null;
  const d = new Date(s + 'T00:00:00Z');
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : d;
}

export const fmtDate = (d) => d.toISOString().slice(0, 10);

/** Today's date in Malaysia (UTC+8) as YYYY-MM-DD. */
export const todayMY = (now = Date.now()) => fmtDate(new Date(now + 8 * 3600 * 1000));

/** Validate a stay. Returns { error } or { checkIn, checkOut, nights, dates }. */
export function validateStay(checkIn, checkOut, { maxNights = 30, today = todayMY() } = {}) {
  const a = parseDate(checkIn);
  const b = parseDate(checkOut);
  if (!a || !b) return { error: 'Please choose valid check-in and check-out dates.' };
  if (checkIn < today) return { error: 'Check-in date cannot be in the past.' };
  const nights = Math.round((b - a) / 86400000);
  if (nights < 1) return { error: 'Check-out must be after check-in.' };
  if (nights > maxNights) return { error: `Online bookings are limited to ${maxNights} nights. Please contact us for longer stays.` };
  const dates = [];
  for (let i = 0; i < nights; i++) dates.push(fmtDate(new Date(a.getTime() + i * 86400000)));
  return { checkIn, checkOut, nights, dates };
}

export async function getSetting(db, key, fallback) {
  const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  return row ? row.value : fallback;
}

const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newRef() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return 'DA' + Array.from(bytes, (b) => REF_CHARS[b % REF_CHARS.length]).join('');
}
