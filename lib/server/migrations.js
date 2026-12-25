import fs from "node:fs";
import path from "node:path";

// Changes made to the database after the first version of the site, applied once each, in order.
// They only ever add: nothing that exists is changed or deleted. Never edit one that has been released, add another.
// Commissions are kept in centimes and rates in hundredths (1050 is 10.50 % or 10.50 DH), so nothing is computed with floats.
const affiliation = `
-- Guests who chose to have an account. Kept apart from "users", so a guest can never become a member of the team.
CREATE TABLE clients (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL DEFAULT '',
  password TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'fr',
  email_verified_at TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE client_sessions (
  token TEXT PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

-- Links sent by e-mail, to confirm an address or to choose a new password. Only the fingerprint of the secret is kept.
CREATE TABLE account_tokens (
  token TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('email', 'password')),
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  CHECK ((user_id IS NULL) <> (client_id IS NULL))
);

ALTER TABLE bookings ADD COLUMN client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL;

-- What an affiliate has more than the other people in "users", where their name, e-mail, code and password are
CREATE TABLE affiliates (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'refused', 'suspended')),
  city TEXT NOT NULL DEFAULT '',
  bank TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'fr',
  email_verified_at TEXT,
  decided_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE affiliate_clicks (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

-- The four levels in one table. No person: everybody. No apartment: all of them. Neither: the default rate.
CREATE TABLE commission_rates (
  id INTEGER PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  apartment_id INTEGER REFERENCES apartments(id) ON DELETE CASCADE,
  rate_type TEXT NOT NULL CHECK (rate_type IN ('percent', 'fixed')),
  rate_value INTEGER NOT NULL CHECK (rate_value >= 0 AND (rate_type = 'fixed' OR rate_value <= 10000)),
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX commission_rates_once ON commission_rates (COALESCE(user_id, 0), COALESCE(apartment_id, 0));

CREATE TABLE commission_payments (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  paid_on TEXT NOT NULL,
  method TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL
);

-- One line per booking brought, with the rate of that day, plus the adjustments made after a payment.
-- Paid: it has a payment. Closed: cancelled, or replaced by an adjustment. Else due once the stay is over, and pending until then.
CREATE TABLE commissions (
  id INTEGER PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL DEFAULT 'booking' CHECK (kind IN ('booking', 'adjustment')),
  rate_type TEXT NOT NULL CHECK (rate_type IN ('percent', 'fixed')),
  rate_value INTEGER NOT NULL,
  base INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  payment_id INTEGER REFERENCES commission_payments(id),
  closed_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX commissions_by_user ON commissions(user_id);
CREATE UNIQUE INDEX commissions_one_open ON commissions(booking_id) WHERE kind = 'booking' AND closed_at IS NULL;

-- Who changed what in the affiliation: status, rate, attribution, payment
CREATE TABLE affiliation_log (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL,
  author TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('status', 'rate', 'attribution', 'payment')),
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  apartment_id INTEGER REFERENCES apartments(id) ON DELETE SET NULL,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
  old_value TEXT NOT NULL DEFAULT '',
  new_value TEXT NOT NULL DEFAULT ''
);
CREATE INDEX affiliation_log_by_booking ON affiliation_log(booking_id);
`;

// The courtiers there were before become affiliates, already accepted by the owner. They keep their login, code, rates and commissions.
const courtiers = `
INSERT INTO affiliates (user_id, status, email_verified_at, decided_at, created_at)
  SELECT id, CASE WHEN active = 1 THEN 'active' ELSE 'suspended' END, CASE WHEN email IS NOT NULL THEN created_at END, created_at, created_at
  FROM users WHERE role = 'courtier' AND id NOT IN (SELECT user_id FROM affiliates);
`;

export const migrations = [affiliation, courtiers];

const versionOf = (raw) => raw.prepare("PRAGMA user_version").get().user_version;

// A full copy of the database is made next to it before the first change. If a change fails, none of it is kept.
export function migrate(raw, dataDir, steps = migrations) {
  if (versionOf(raw) >= steps.length) return;
  if (raw.prepare("SELECT 1 FROM settings WHERE key = 'seeded'").get()) {
    const folder = path.join(dataDir, "sauvegardes");
    fs.mkdirSync(folder, { recursive: true });
    const copy = path.join(folder, `hellorabat-v${versionOf(raw)}-${new Date().toISOString().replace(/[:.]/g, "-")}-${process.pid}.db`);
    raw.prepare("VACUUM INTO ?").run(copy);
  }
  raw.exec("BEGIN IMMEDIATE");
  try {
    // Read again: another process may have done the work while this one was waiting
    for (let version = versionOf(raw); version < steps.length; version++) {
      raw.exec(steps[version]);
      raw.exec(`PRAGMA user_version = ${version + 1}`);
    }
    raw.exec("COMMIT");
  } catch (error) {
    raw.exec("ROLLBACK");
    throw error;
  }
}
