(function () {
  const $ = (id) => document.getElementById(id);
  const fmt = (n) => 'RM ' + Number(n).toLocaleString('en-MY');
  const params = new URLSearchParams(location.search);
  const state = { stay: null, room: null };
  const preselect = params.get('room');

  if (params.get('checkIn')) $('ci').value = params.get('checkIn');
  if (params.get('checkOut')) $('co').value = params.get('checkOut');
  if (params.get('guests')) $('gu').value = params.get('guests');

  const show = (el, text, cls) => { el.innerHTML = ''; if (!text) return; const d = document.createElement('div'); d.className = 'msg ' + cls; d.textContent = text; el.appendChild(d); };
  const dt = (s) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

  function renderSummary() {
    const l = $('sum-list'); l.innerHTML = '';
    const add = (k, v) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; l.append(a, b); };
    if (!state.stay) { add('Dates', '-'); $('sum-total').textContent = 'RM 0'; return; }
    add('Check-in', dt(state.stay.checkIn)); add('Check-out', dt(state.stay.checkOut)); add('Nights', state.stay.nights); add('Guests', state.stay.guests);
    if (state.room) { add('Room', state.room.name); add('Rate', fmt(state.room.pricePerNight) + ' / night'); }
    $('sum-total').textContent = state.room ? fmt(state.room.total) : 'RM 0';
  }

  function renderRooms(rooms) {
    const box = $('rooms-list'); box.innerHTML = '';
    if (!rooms.length) { show($('dates-msg'), 'No rooms match those dates and guest count. Please try other dates or call us.', 'err'); return; }
    rooms.forEach((r) => {
      const full = r.available < 1;
      const lab = document.createElement('label'); lab.className = 'room-opt' + (full ? ' full' : '');
      const radio = document.createElement('input'); radio.type = 'radio'; radio.name = 'room'; radio.disabled = full;
      const info = document.createElement('div'); info.className = 'info';
      const t = document.createElement('div'); t.className = 't'; t.textContent = r.name;
      const s = document.createElement('div'); s.className = 'sub'; s.textContent = `${r.description} Up to ${r.maxGuests} guest${r.maxGuests > 1 ? 's' : ''}.`;
      info.append(t, s);
      if (full) { const f = document.createElement('div'); f.className = 'low'; f.textContent = 'Fully booked'; info.append(f); }
      else if (r.available <= 3) { const f = document.createElement('div'); f.className = 'low'; f.textContent = `Only ${r.available} left`; info.append(f); }
      const tot = document.createElement('div'); tot.className = 'tot'; tot.textContent = fmt(r.total);
      const sm = document.createElement('small'); sm.textContent = `${fmt(r.pricePerNight)} × ${r.nights} night${r.nights > 1 ? 's' : ''}`; tot.append(sm);
      lab.append(radio, info, tot);
      radio.addEventListener('change', () => {
        state.room = r; document.querySelectorAll('.room-opt').forEach((e) => e.classList.remove('sel')); lab.classList.add('sel');
        $('step-guest').classList.remove('hidden'); renderSummary();
        $('step-guest').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
      box.appendChild(lab);
      if (preselect === r.slug && !full) { radio.checked = true; radio.dispatchEvent(new Event('change')); }
    });
  }

  async function check(e) {
    if (e) e.preventDefault();
    show($('dates-msg'), ''); $('rooms-list').innerHTML = ''; state.room = null; $('step-guest').classList.add('hidden');
    const q = new URLSearchParams({ checkIn: $('ci').value, checkOut: $('co').value, guests: $('gu').value });
    try {
      const res = await fetch('/api/availability?' + q); const d = await res.json();
      if (!d.ok) { state.stay = null; renderSummary(); return show($('dates-msg'), d.error, 'err'); }
      state.stay = d; renderSummary(); renderRooms(d.rooms);
    } catch { show($('dates-msg'), 'Network error. Please try again.', 'err'); }
  }
  $('dates-form').addEventListener('submit', check);
  if (params.get('checkIn') && params.get('checkOut')) check();

  $('guest-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.stay || !state.room) return show($('guest-msg'), 'Please choose a room first.', 'err');
    const btn = $('submit-btn'); btn.disabled = true; show($('guest-msg'), '');
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ roomSlug: state.room.slug, checkIn: state.stay.checkIn, checkOut: state.stay.checkOut, guests: Number($('gu').value),
          name: $('nm').value, phone: $('ph').value, email: $('em').value, notes: $('nt').value, website: $('website').value }),
      });
      const d = await res.json();
      if (!d.ok) { btn.disabled = false; return show($('guest-msg'), d.error, 'err'); }
      if (d.paymentUrl) { location.href = d.paymentUrl; return; }
      const b = d.booking;
      $('d-name').textContent = b.name; $('d-ref').textContent = b.ref;
      const text = `Hi, I just booked on your website. Ref ${b.ref}: ${b.room}, ${b.checkIn} to ${b.checkOut} (${b.nights} night${b.nights > 1 ? 's' : ''}), total RM${b.total}.`;
      $('d-wa').href = 'https://wa.me/60143961619?text=' + encodeURIComponent(text);
      ['step-dates', 'step-guest'].forEach((id) => $(id).classList.add('hidden'));
      $('step-done').classList.remove('hidden'); window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch { btn.disabled = false; show($('guest-msg'), 'Network error. Please try again or call us.', 'err'); }
  });
  renderSummary();
})();
