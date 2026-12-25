// Plain SQL that SQLite and Postgres both understand, so moving to a hosted database stays a small job.
// Amounts are whole dirhams, dates are "YYYY-MM-DD", moments are ISO strings, lists and translations are JSON text.
export const schema = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Everyone who works with the agency. Commercials and courtiers bring bookings: they have a rate and a link code.
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('admin', 'commercial', 'accueil', 'courtier')),
  password TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  code TEXT UNIQUE,
  rate_type TEXT NOT NULL DEFAULT 'percent' CHECK (rate_type IN ('percent', 'fixed')),
  rate_value REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS apartments (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'online', 'archived')),
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  lat REAL,
  lng REAL,
  capacity INTEGER NOT NULL DEFAULT 2,
  bedrooms INTEGER NOT NULL DEFAULT 1,
  beds_double INTEGER NOT NULL DEFAULT 1,
  beds_single INTEGER NOT NULL DEFAULT 0,
  beds_sofa INTEGER NOT NULL DEFAULT 0,
  bathrooms INTEGER NOT NULL DEFAULT 1,
  floor INTEGER,
  price INTEGER,
  price_weekend INTEGER,
  price_month INTEGER,
  cleaning INTEGER NOT NULL DEFAULT 0,
  min_nights INTEGER NOT NULL DEFAULT 1,
  check_in TEXT NOT NULL DEFAULT '',
  check_out TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '{}',
  amenities TEXT NOT NULL DEFAULT '[]',
  rules TEXT NOT NULL DEFAULT '[]',
  airbnb_id TEXT NOT NULL DEFAULT '',
  ical_url TEXT NOT NULL DEFAULT '',
  ical_token TEXT NOT NULL UNIQUE,
  ical_synced_at TEXT,
  ical_error TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY,
  apartment_id INTEGER NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
  file TEXT NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  blur TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '{}',
  position INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS seasons (
  id INTEGER PRIMARY KEY,
  apartment_id INTEGER NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  first_day TEXT NOT NULL,
  last_day TEXT NOT NULL,
  price INTEGER NOT NULL,
  price_weekend INTEGER
);

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY,
  ref TEXT NOT NULL UNIQUE,
  access_key TEXT NOT NULL,
  apartment_id INTEGER NOT NULL REFERENCES apartments(id),
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  source TEXT NOT NULL CHECK (source IN ('site', 'agence')),
  check_in TEXT NOT NULL,
  check_out TEXT NOT NULL,
  nights INTEGER NOT NULL,
  guests INTEGER NOT NULL,
  guest_name TEXT NOT NULL,
  guest_email TEXT NOT NULL DEFAULT '',
  guest_phone TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'fr',
  stay_amount INTEGER NOT NULL,
  cleaning INTEGER NOT NULL,
  total INTEGER NOT NULL,
  payment TEXT NOT NULL CHECK (payment IN ('transfer', 'cash')),
  paid INTEGER NOT NULL DEFAULT 0,
  referrer_id INTEGER REFERENCES users(id),
  rate_type TEXT,
  rate_value REAL,
  commission INTEGER NOT NULL DEFAULT 0,
  commission_paid_at TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS blocks (
  id INTEGER PRIMARY KEY,
  apartment_id INTEGER NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
  first_night TEXT NOT NULL,
  free_day TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);

-- One row per occupied night. The primary key is what makes a double booking impossible.
CREATE TABLE IF NOT EXISTS nights (
  apartment_id INTEGER NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
  night TEXT NOT NULL,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
  block_id INTEGER REFERENCES blocks(id) ON DELETE CASCADE,
  PRIMARY KEY (apartment_id, night)
);

-- Nights taken on Airbnb, replaced at every synchronisation
CREATE TABLE IF NOT EXISTS ical_nights (
  apartment_id INTEGER NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
  night TEXT NOT NULL,
  PRIMARY KEY (apartment_id, night)
);

CREATE TABLE IF NOT EXISTS apartment_rates (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  apartment_id INTEGER NOT NULL REFERENCES apartments(id) ON DELETE CASCADE,
  rate_type TEXT NOT NULL CHECK (rate_type IN ('percent', 'fixed')),
  rate_value REAL NOT NULL,
  PRIMARY KEY (user_id, apartment_id)
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('arrival', 'departure', 'cleaning', 'other')),
  day TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  apartment_id INTEGER REFERENCES apartments(id) ON DELETE CASCADE,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id),
  done_at TEXT,
  done_by INTEGER REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  body TEXT NOT NULL,
  lang TEXT NOT NULL,
  read_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL,
  user_name TEXT NOT NULL,
  action TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS photos_by_apartment ON photos(apartment_id, position);
CREATE INDEX IF NOT EXISTS bookings_by_date ON bookings(check_in);
CREATE INDEX IF NOT EXISTS bookings_by_referrer ON bookings(referrer_id);
CREATE INDEX IF NOT EXISTS tasks_by_day ON tasks(day);
`;
