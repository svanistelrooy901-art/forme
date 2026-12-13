(function () {
  const $ = (id) => document.getElementById(id);
  // --- PWA: service worker + install prompt ---
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/' }).catch(() => {});
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('install').style.display = ''; });
  $('install').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('install').style.display = 'none'; });
  const urlB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const el = (tag, attrs = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== null && v !== undefined) e[k] = v; }
    kids.flat().forEach((c) => e.append(c instanceof Node ? c : document.createTextNode(c ?? '')));
    return e;
  };
  const api = async (path, method = 'GET', body) => {
    const res = await fetch('/api/admin/' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 401) { showLogin(); throw new Error('login'); }
    const d = await res.json(); if (!d.ok) throw new Error(d.error || 'Error'); return d;
  };
  const flash = (t, ok = true) => { const m = $('msg'); m.replaceChildren(el('div', { class: 'msg ' + (ok ? 'ok' : 'err') }, t)); setTimeout(() => m.replaceChildren(), 4000); };
  const wrap = (fn) => async (...a) => { try { await fn(...a); } catch (e) { if (e.message !== 'login') flash(e.message, false); } };
  const badge = (t) => el('span', { class: 'badge b-' + t }, t.replace('_', ' '));
  const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const rm = (n) => 'RM ' + n;

  function showLogin() { $('app').classList.add('hidden'); $('login').classList.remove('hidden'); }
  $('lf').addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await fetch('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: $('u').value, password: $('p').value }) });
    const d = await res.json();
    if (!d.ok) { $('lm').replaceChildren(el('div', { class: 'msg err' }, d.error)); return; }
    $('p').value = ''; start();
  });
  $('logout').addEventListener('click', async () => { await fetch('/api/admin/login', { method: 'DELETE' }); showLogin(); });

  const TABS = { Reservations: reservations, 'Rooms & Rates': rooms, 'Block Rooms': blocks, Settings: settings };
  function start() {
    $('login').classList.add('hidden'); $('app').classList.remove('hidden');
    $('tabs').replaceChildren(...Object.keys(TABS).map((n) => el('button', { onclick: () => open(n) }, n)));
    open('Reservations');
  }
  function open(name) {
    [...$('tabs').children].forEach((b) => b.classList.toggle('on', b.textContent === name));
    $('view').replaceChildren(); wrap(TABS[name])();
  }

  async function reservations() {
    const state = { status: 'all', q: '', upcoming: true };
    const box = el('div'); $('view').replaceChildren(box);
    async function load() {
      const p = new URLSearchParams({ status: state.status, q: state.q }); if (state.upcoming) p.set('from', today());
      const { bookings } = await api('bookings?' + p);
      const t = today();
      const stat = (n, v) => el('div', { class: 'stat' }, el('b', {}, String(v)), n);
      const arrivals = bookings.filter((b) => b.check_in === t && b.status !== 'cancelled').length;
      const departures = bookings.filter((b) => b.check_out === t && b.status !== 'cancelled').length;
      const awaiting = bookings.filter((b) => b.status === 'pending').length;
      const inHouse = bookings.filter((b) => b.status === 'checked_in').length;
      const filters = el('div', { class: 'row' },
        el('div', {}, el('label', {}, 'Status'), el('select', { onchange: (e) => { state.status = e.target.value; wrap(load)(); } },
          ['all', 'pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled'].map((s) => el('option', { value: s, selected: s === state.status }, s.replace('_', ' '))))),
        el('div', {}, el('label', {}, 'Search'), el('input', { value: state.q, placeholder: 'ref, name, phone', style: 'width:200px', onchange: (e) => { state.q = e.target.value; wrap(load)(); } })),
        el('label', { style: 'display:flex;gap:6px;align-items:center;text-transform:none' }, el('input', { type: 'checkbox', checked: state.upcoming, style: 'width:auto', onchange: (e) => { state.upcoming = e.target.checked; wrap(load)(); } }), 'Hide past stays'));
      const act = (b, label, patch, cls = '') => el('button', { class: 'btn sm ' + cls, onclick: wrap(async () => {
        if (patch.status === 'cancelled' && b.payment_status === 'paid' && !confirm('This booking is PAID. Cancelling does not refund automatically. Continue?')) return;
        await api('bookings/' + b.ref, 'PATCH', patch); flash(`${b.ref} updated`); await load();
      }) }, label);
      const rows = bookings.map((b) => el('tr', {},
        el('td', {}, el('strong', {}, b.ref), el('br'), el('small', {}, b.created_at)),
        el('td', {}, b.guest_name, el('br'), el('a', { href: 'tel:+' + b.phone }, b.phone), b.email ? el('br') : '', b.email || '', b.notes ? el('div', { style: 'color:var(--muted);font-size:.82rem' }, '“' + b.notes + '”') : ''),
        el('td', {}, b.room, el('br'), `${b.guests} guest(s)`),
        el('td', {}, `${b.check_in} → ${b.check_out}`, el('br'), `${b.nights} night(s)`),
        el('td', {}, rm(b.total_myr), el('br'), badge(b.payment_status)),
        el('td', {}, badge(b.status)),
        el('td', {}, el('div', { class: 'acts' },
          b.status === 'pending' ? act(b, 'Confirm', { status: 'confirmed' }) : '',
          b.payment_status !== 'paid' && b.status !== 'cancelled' ? act(b, 'Mark paid', { markPaid: true }, 'gold') : '',
          b.status === 'confirmed' ? act(b, 'Check in', { status: 'checked_in' }) : '',
          b.status === 'checked_in' ? act(b, 'Check out', { status: 'checked_out' }) : '',
          !['cancelled', 'checked_out'].includes(b.status) ? act(b, 'Cancel', { status: 'cancelled' }, 'ghost') : ''))));
      box.replaceChildren(
        el('div', { class: 'stats' }, stat('Arriving today', arrivals), stat('Departing today', departures), stat('In-house', inHouse), stat('Awaiting confirmation', awaiting)),
        filters,
        el('div', { class: 'wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Ref', 'Guest', 'Room', 'Stay', 'Amount', 'Status', 'Actions'].map((h) => el('th', {}, h)))), el('tbody', {}, rows.length ? rows : el('tr', {}, el('td', { colSpan: 7 }, 'No reservations found.'))))));
      document.querySelectorAll('#view .btn.ghost').forEach((b) => { b.style.color = 'var(--plum)'; b.style.borderColor = 'var(--plum)'; });
    }
    await load();
  }

  async function rooms() {
    const { rooms } = await api('rooms');
    const save = (r, price, total, active) => wrap(async () => {
      await api('rooms', 'PUT', { slug: r.slug, price_myr: Number(price.value), total_rooms: Number(total.value), active: active.checked ? 1 : 0 }); flash(r.name + ' saved');
    });
    $('view').replaceChildren(el('p', { class: 'lead' }, 'Rate is per night (RM). “Rooms” is the number of physical rooms of that type; availability is calculated from it.'),
      el('div', { class: 'wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Room type', 'Max guests', 'Rate (RM)', 'Rooms', 'Active', ''].map((h) => el('th', {}, h)))),
        el('tbody', {}, rooms.map((r) => { const price = el('input', { type: 'number', min: 0, value: r.price_myr }), total = el('input', { type: 'number', min: 0, value: r.total_rooms }), active = el('input', { type: 'checkbox', checked: !!r.active, style: 'width:auto' });
          return el('tr', {}, el('td', {}, el('strong', {}, r.name)), el('td', {}, String(r.max_guests)), el('td', {}, price), el('td', {}, total), el('td', {}, active), el('td', {}, el('button', { class: 'btn sm', onclick: save(r, price, total, active) }, 'Save'))); })))));
  }

  async function blocks() {
    const [{ rooms }, { blocks }] = await Promise.all([api('rooms'), api('blocks')]);
    const sel = el('select', {}, rooms.map((r) => el('option', { value: r.slug }, r.name)));
    const f = el('input', { type: 'date', min: today() }), t = el('input', { type: 'date', min: today() }), q = el('input', { type: 'number', min: 1, value: 1, style: 'width:80px' }), why = el('input', { placeholder: 'e.g. maintenance', maxLength: 200 });
    const add = wrap(async () => { await api('blocks', 'POST', { slug: sel.value, dateFrom: f.value, dateTo: t.value, quantity: Number(q.value), reason: why.value }); flash('Block added'); open('Block Rooms'); });
    $('view').replaceChildren(el('p', { class: 'lead' }, 'Close rooms for maintenance, events or walk-in/phone bookings. “Until” is the first day the room is free again.'),
      el('div', { class: 'row panel' }, el('div', {}, el('label', {}, 'Room type'), sel), el('div', {}, el('label', {}, 'From'), f), el('div', {}, el('label', {}, 'Until'), t), el('div', {}, el('label', {}, 'Rooms'), q), el('div', {}, el('label', {}, 'Reason'), why), el('button', { class: 'btn sm', onclick: add }, 'Add block')),
      el('div', { class: 'wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['Room type', 'From', 'Until', 'Rooms', 'Reason', ''].map((h) => el('th', {}, h)))),
        el('tbody', {}, blocks.length ? blocks.map((b) => el('tr', {}, el('td', {}, b.room), el('td', {}, b.date_from), el('td', {}, b.date_to), el('td', {}, String(b.quantity)), el('td', {}, b.reason || ''),
          el('td', {}, el('button', { class: 'btn sm', onclick: wrap(async () => { await api('blocks?id=' + b.id, 'DELETE'); open('Block Rooms'); }) }, 'Remove')))) : el('tr', {}, el('td', { colSpan: 6 }, 'No active blocks.'))))));
  }

  async function settings() {
    const { settings: s } = await api('settings');
    const chk = (k) => el('input', { type: 'checkbox', checked: s[k] === '1', style: 'width:auto' });
    const open_ = chk('booking_open'), pay = chk('payment_required');
    const nights = el('input', { type: 'number', min: 1, max: 90, value: s.max_nights }), hold = el('input', { type: 'number', min: 5, max: 1440, value: s.hold_minutes });
    const field = (label, input, hint) => el('div', { style: 'margin-bottom:16px' }, el('label', {}, label), input, hint ? el('small', { style: 'color:var(--muted)' }, hint) : '');
    $('view').replaceChildren(el('div', { class: 'panel', style: 'max-width:520px' },
      field('Online booking open', open_, ' Untick to temporarily stop new online bookings.'),
      field('Require online payment', pay, ' Untick for pay-at-hotel mode (staff confirm manually).'),
      field('Maximum nights per booking', nights),
      field('Unpaid booking hold (minutes)', hold, 'Rooms are released if payment is not completed in time.'),
      el('button', { class: 'btn', onclick: wrap(async () => { await api('settings', 'PUT', { booking_open: open_.checked ? '1' : '0', payment_required: pay.checked ? '1' : '0', max_nights: nights.value, hold_minutes: hold.value }); flash('Settings saved'); }) }, 'Save settings')),
      await notifPanel());
  }

  async function notifPanel() {
    const box = el('div', { class: 'panel', style: 'max-width:520px;margin-top:20px' });
    async function draw() {
      const info = await api('push');
      const ios = /iphone|ipad/i.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
      let state = 'unsupported', sub = null;
      if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) {
        const reg = await navigator.serviceWorker.ready; sub = await reg.pushManager.getSubscription();
        state = Notification.permission === 'denied' ? 'blocked' : sub ? 'on' : 'off';
      }
      const msg = { unsupported: ios && !standalone ? 'On iPhone/iPad: tap Share, then “Add to Home Screen”, open the app from the Home Screen, then come back here.' : 'This browser does not support push notifications.',
        blocked: 'Notifications are blocked for this site. Allow them in your browser/phone settings.', on: 'Notifications are ON for this device.', off: 'Notifications are OFF for this device.' }[state];
      const kids = [el('h3', {}, 'Notifications'), el('p', { class: 'lead', style: 'margin:0 0 12px' }, 'Get an alert on this device for every new booking and payment.'), el('p', {}, msg)];
      if (!info.configured) kids.push(el('div', { class: 'msg err' }, 'Server push keys are not set up yet (VAPID_PRIVATE_KEY).'));
      else if (state === 'off') kids.push(el('button', { class: 'btn', onclick: wrap(async () => {
        if ((await Notification.requestPermission()) !== 'granted') return draw();
        const reg = await navigator.serviceWorker.ready;
        const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(info.publicKey) });
        await api('push', 'POST', { action: 'subscribe', subscription: s.toJSON() }); flash('Notifications enabled'); draw();
      }) }, 'Enable notifications'));
      else if (state === 'on') kids.push(el('div', { class: 'acts' },
        el('button', { class: 'btn', onclick: wrap(async () => { await api('push', 'POST', { action: 'test' }); flash('Test sent. It should appear in a few seconds.'); }) }, 'Send test'),
        el('button', { class: 'btn ghost', style: 'color:var(--plum);border-color:var(--plum)', onclick: wrap(async () => { await api('push', 'POST', { action: 'unsubscribe', subscription: { endpoint: sub.endpoint } }); await sub.unsubscribe(); draw(); }) }, 'Turn off')));
      box.replaceChildren(...kids);
    }
    await draw(); return box;
  }

  api('settings').then(start).catch(() => {});
})();
