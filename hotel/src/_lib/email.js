// Transactional email via Brevo (https://developers.brevo.com/reference/sendtransacemail)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (s) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export async function sendEmail(env, { to, toName, subject, html, text }, fetchImpl = fetch) {
  if (!env.BREVO_API_KEY || !env.MAIL_FROM_EMAIL) { console.warn('Email skipped: BREVO_API_KEY / MAIL_FROM_EMAIL not set'); return false; }
  const res = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { email: env.MAIL_FROM_EMAIL, name: env.MAIL_FROM_NAME || 'Darul Aman Garden Hotel' },
      to: [{ email: to, name: toName || undefined }],
      subject, htmlContent: html, textContent: text,
      ...(env.MAIL_REPLY_TO ? { replyTo: { email: env.MAIL_REPLY_TO } } : {}),
    }),
  });
  if (!res.ok) { console.error('Brevo error', res.status, (await res.text()).slice(0, 300)); return false; }
  return true;
}

/** Build guest confirmation email. b: booking row-like object (camelCase). */
export function guestEmail(b, statusUrl) {
  const paid = b.paymentStatus === 'paid';
  const rows = [['Booking reference', b.ref], ['Room', b.room], ['Check-in', fmtDate(b.checkIn) + ' (from 2:00 PM)'], ['Check-out', fmtDate(b.checkOut) + ' (by 12:00 PM)'],
    ['Nights', b.nights], ['Guests', b.guests], ['Total', 'RM ' + b.total], ['Payment', paid ? 'Paid in full' : 'Pay at hotel']];
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#2b1a24">
<div style="background:#5a0f3f;color:#fff;padding:22px;text-align:center;border-radius:12px 12px 0 0"><h2 style="margin:0;font-family:Georgia,serif">Darul Aman Garden Hotel</h2><div style="color:#d9b48a;font-size:12px;letter-spacing:3px">ALOR SETAR</div></div>
<div style="border:1px solid #e8dccd;border-top:0;padding:24px;border-radius:0 0 12px 12px">
<p>Dear ${esc(b.name)},</p><p>${paid ? 'Thank you! Your payment was received and your booking is <strong>confirmed</strong>.' : 'We have received your booking request. Our team will confirm it shortly.'}</p>
<table style="width:100%;border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:8px 0;border-bottom:1px solid #eee;color:#6f5b67">${k}</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;font-weight:bold">${esc(v)}</td></tr>`).join('')}</table>
${statusUrl ? `<p style="text-align:center;margin:22px 0"><a href="${esc(statusUrl)}" style="background:#5a0f3f;color:#fff;padding:12px 24px;border-radius:99px;text-decoration:none">View booking</a></p>` : ''}
<p style="font-size:13px;color:#6f5b67">Questions? Call or WhatsApp 014-3961619 or call 04-734 1773.</p></div></div>`;
  const text = `Dear ${b.name},\n\n${paid ? 'Your booking is confirmed.' : 'We received your booking request.'}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nQuestions? 014-3961619 / 04-734 1773\nDarul Aman Garden Hotel, Alor Setar`;
  return { subject: `${paid ? 'Booking confirmed' : 'Booking received'} - ${b.ref} | Darul Aman Garden Hotel`, html, text };
}

export function staffEmail(b) {
  const lines = [`Ref: ${b.ref}`, `Guest: ${b.name} (${b.phone}${b.email ? ', ' + b.email : ''})`, `Room: ${b.room}`, `Stay: ${b.checkIn} to ${b.checkOut} (${b.nights} nights), ${b.guests} guest(s)`, `Total: RM ${b.total}`, `Payment: ${b.paymentStatus}`, b.notes ? `Notes: ${b.notes}` : ''].filter(Boolean);
  return { subject: `[${b.paymentStatus === 'paid' ? 'PAID' : 'NEW'}] Booking ${b.ref} - ${b.room}`, text: lines.join('\n'), html: `<pre style="font:14px monospace">${esc(lines.join('\n'))}</pre>` };
}
