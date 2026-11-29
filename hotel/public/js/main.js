(function () {
  const y = document.getElementById('yr'); if (y) y.textContent = new Date().getFullYear();
  // Local date (YYYY-MM-DD) in Malaysia time
  const myDate = (offset = 0) => new Date(Date.now() + 8 * 3600e3 + offset * 864e5).toISOString().slice(0, 10);
  window.myDate = myDate;
  const ci = document.getElementById('ci'), co = document.getElementById('co');
  if (ci && co) {
    ci.min = myDate(0); co.min = myDate(1);
    ci.addEventListener('change', () => {
      if (!ci.value) return;
      const next = new Date(ci.value + 'T00:00:00Z'); next.setUTCDate(next.getUTCDate() + 1);
      const n = next.toISOString().slice(0, 10);
      co.min = n; if (!co.value || co.value <= ci.value) co.value = n;
    });
  }
  // Keep displayed rates in sync with the database (static values are the SEO/no-JS fallback)
  if (document.querySelector('[data-slug]')) {
    fetch('/api/rooms').then(r => r.ok ? r.json() : null).then(d => {
      if (!d || !d.ok) return;
      d.rooms.forEach(room => {
        const el = document.querySelector(`[data-slug="${room.slug}"] [data-price]`);
        if (el) el.textContent = room.pricePerNight;
      });
    }).catch(() => {});
  }
})();
