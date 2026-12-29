import fs from "node:fs";
import path from "node:path";
import { linkCode } from "./password.js";

// Changes made to the database after the first version of the site, applied once each, in order.
// They only ever add: nothing that exists is deleted. Never edit one that has been released, add another.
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

// The rates and commissions of the first version, copied into the new tables. The old columns stay as they were.
// A personal rate of 0 meant that none had been chosen. What was paid the same day to somebody was one payment.
const commissions = `
INSERT INTO commission_rates (user_id, rate_type, rate_value, updated_at)
  SELECT id, rate_type, CAST(ROUND(rate_value * 100) AS INTEGER), strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM users WHERE role IN ('commercial', 'courtier') AND rate_value > 0;
INSERT INTO commission_rates (user_id, apartment_id, rate_type, rate_value, updated_at)
  SELECT user_id, apartment_id, rate_type, CAST(ROUND(rate_value * 100) AS INTEGER), strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM apartment_rates;

INSERT INTO commission_payments (user_id, paid_on, method, amount, created_at)
  SELECT referrer_id, substr(commission_paid_at, 1, 10), '', SUM(commission) * 100, MIN(commission_paid_at) FROM bookings
  WHERE referrer_id IS NOT NULL AND commission_paid_at IS NOT NULL GROUP BY referrer_id, substr(commission_paid_at, 1, 10);
INSERT INTO commissions (booking_id, user_id, rate_type, rate_value, base, amount, note, payment_id, closed_at, created_at)
  SELECT b.id, b.referrer_id, COALESCE(b.rate_type, 'percent'), CAST(ROUND(COALESCE(b.rate_value, 0) * 100) AS INTEGER), b.stay_amount * 100, b.commission * 100,
    CASE WHEN b.status = 'cancelled' AND p.id IS NULL THEN 'cancelled' ELSE '' END, p.id, CASE WHEN b.status = 'cancelled' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') END, b.created_at
  FROM bookings b LEFT JOIN commission_payments p ON p.user_id = b.referrer_id AND p.paid_on = substr(b.commission_paid_at, 1, 10)
  WHERE b.referrer_id IS NOT NULL ORDER BY b.id;
`;

// The e-mails that were sent or are waiting to be, one line per event, and what a guest is told before arriving.
const mails = `
CREATE TABLE mails (
  id INTEGER PRIMARY KEY,
  event TEXT NOT NULL UNIQUE,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '', -- emptied once it has left
  tries INTEGER NOT NULL DEFAULT 0,
  next_try_at TEXT, -- nothing once it has left, or when nobody tries any more
  until TEXT,
  error TEXT NOT NULL DEFAULT '',
  sent_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX mails_waiting ON mails(next_try_at) WHERE next_try_at IS NOT NULL;
CREATE INDEX mails_by_booking ON mails(booking_id);

-- Kept apart from "apartments", which the public pages read: the way in and the Wi-Fi password must never be shown there
CREATE TABLE stay_info (
  apartment_id INTEGER PRIMARY KEY REFERENCES apartments(id) ON DELETE CASCADE,
  access TEXT NOT NULL DEFAULT '{}',
  leaving TEXT NOT NULL DEFAULT '{}',
  wifi_name TEXT NOT NULL DEFAULT '',
  wifi_password TEXT NOT NULL DEFAULT ''
);
`;

// The affiliation runs by itself: whoever signs up is an affiliate at once, at 15 % unless the owner chose another rate.
// Those who were still waiting for an answer are let in. Those who were refused or suspended are not.
function automatic(raw) {
  const now = new Date().toISOString();
  const log = raw.prepare("INSERT INTO affiliation_log (at, author, kind, user_id, old_value, new_value) VALUES (?, 'Site', ?, ?, ?, ?)");
  raw.exec("ALTER TABLE affiliates ADD COLUMN terms_at TEXT"); // when they accepted the conditions

  if (!raw.prepare("SELECT 1 FROM commission_rates WHERE user_id IS NULL AND apartment_id IS NULL").get()) {
    // A new default rate must not change what the commercials without a rate of their own were earning
    const own = "SELECT 1 FROM commission_rates o WHERE o.user_id = u.id AND o.apartment_id IS";
    raw.prepare(`INSERT INTO commission_rates (user_id, apartment_id, rate_type, rate_value, updated_at)
      SELECT u.id, r.apartment_id, r.rate_type, r.rate_value, ? FROM users u JOIN commission_rates r ON r.user_id IS NULL
      WHERE u.role = 'commercial' AND NOT EXISTS (${own} NULL) AND NOT EXISTS (${own} r.apartment_id)`).run(now);
    raw.prepare(`INSERT INTO commission_rates (user_id, rate_type, rate_value, updated_at)
      SELECT u.id, 'percent', 0, ? FROM users u WHERE u.role = 'commercial' AND NOT EXISTS (${own} NULL)`).run(now);
    raw.prepare("INSERT INTO commission_rates (rate_type, rate_value, updated_at) VALUES ('percent', 1500, ?)").run(now);
    log.run(now, "rate", null, "", "15\u00a0%");
  }

  for (const { id, name, code } of raw.prepare("SELECT u.id, u.name, u.code FROM users u JOIN affiliates a ON a.user_id = u.id WHERE u.role = 'courtier' AND a.status = 'pending'").all()) {
    let own = code;
    while (!own || raw.prepare("SELECT 1 FROM users WHERE code = ? AND id <> ?").get(own, id)) own = linkCode(name);
    raw.prepare("UPDATE users SET active = 1, code = ? WHERE id = ?").run(own, id);
    raw.prepare("UPDATE affiliates SET status = 'active', decided_at = ? WHERE user_id = ?").run(now, id);
    log.run(now, "status", id, "pending", "active");
  }
}

export const migrations = [affiliation, courtiers, commissions, mails, automatic];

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
      if (typeof steps[version] === "function") steps[version](raw);
      else raw.exec(steps[version]);
      raw.exec(`PRAGMA user_version = ${version + 1}`);
    }
    raw.exec("COMMIT");
  } catch (error) {
    raw.exec("ROLLBACK");
    throw error;
  }
}
