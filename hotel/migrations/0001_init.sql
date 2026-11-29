-- Darul Aman Garden Hotel: initial schema

CREATE TABLE room_types (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  slug         TEXT NOT NULL UNIQUE,
  name         TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  max_guests   INTEGER NOT NULL,
  price_myr    INTEGER NOT NULL,            -- per night, whole ringgit
  total_rooms  INTEGER NOT NULL,            -- physical rooms of this type
  active       INTEGER NOT NULL DEFAULT 1,
  sort_order   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE bookings (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  ref          TEXT NOT NULL UNIQUE,
  room_type_id INTEGER NOT NULL REFERENCES room_types(id),
  check_in     TEXT NOT NULL,               -- YYYY-MM-DD
  check_out    TEXT NOT NULL,               -- YYYY-MM-DD (exclusive)
  nights       INTEGER NOT NULL,
  guests       INTEGER NOT NULL,
  guest_name   TEXT NOT NULL,
  phone        TEXT NOT NULL,               -- digits only
  email        TEXT,
  notes        TEXT,
  total_myr    INTEGER NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending','confirmed','checked_in','checked_out','cancelled')),
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_bookings_dates ON bookings (check_in, check_out);
CREATE INDEX idx_bookings_status ON bookings (status);

-- Admin can close rooms for maintenance / events / walk-ins.
CREATE TABLE room_blocks (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  room_type_id INTEGER NOT NULL REFERENCES room_types(id),
  date_from    TEXT NOT NULL,               -- inclusive
  date_to      TEXT NOT NULL,               -- exclusive
  quantity     INTEGER NOT NULL DEFAULT 1,
  reason       TEXT
);

CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Rates are the 2026 school-holiday promotion from the brochure.
-- total_rooms are PLACEHOLDERS: set the real inventory before going live.
INSERT INTO room_types (slug, name, description, max_guests, price_myr, total_rooms, sort_order) VALUES
 ('single',        'Single Room',     'A cosy room for the solo traveller or business guest.',                1,  78, 6, 1),
 ('standard-queen','Standard Queen',  'One queen bed, air-conditioned, ideal for couples.',                  2,  98, 10, 2),
 ('standard-twin', 'Standard Twin',   'Two comfortable single beds with crisp white linen.',                 2,  98, 10, 3),
 ('family-room',   'Family Room',     'Spacious room for families of three to four.',                        4, 128, 6, 4),
 ('family-deluxe', 'Family Deluxe',   'Our largest room, comfortably sleeping four guests.',                 4, 138, 4, 5);

INSERT INTO settings (key, value) VALUES
 ('max_nights', '30'),
 ('contact_phone', '014-3961619'),
 ('contact_whatsapp', '047341773'),
 ('booking_open', '1');
