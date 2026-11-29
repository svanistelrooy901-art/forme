-- Payments (Billplz), unpaid-booking holds, guest status token, email tracking
ALTER TABLE bookings ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'unpaid';  -- unpaid | paid | failed
ALTER TABLE bookings ADD COLUMN billplz_id TEXT;
ALTER TABLE bookings ADD COLUMN billplz_url TEXT;
ALTER TABLE bookings ADD COLUMN paid_at TEXT;
ALTER TABLE bookings ADD COLUMN hold_expires_at TEXT;   -- unpaid bookings stop blocking rooms after this (ISO UTC)
ALTER TABLE bookings ADD COLUMN public_token TEXT;      -- lets the guest open their status page
ALTER TABLE bookings ADD COLUMN email_sent_at TEXT;
CREATE INDEX idx_bookings_billplz ON bookings (billplz_id);

INSERT INTO settings (key, value) VALUES ('payment_required', '1'), ('hold_minutes', '30');
