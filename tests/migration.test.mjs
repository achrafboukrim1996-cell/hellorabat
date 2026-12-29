// The database of the existing site gains the new tables without losing or changing a single value.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { flats, oldDatabase, people, root, tempDir } from "./setup.mjs";

const { migrate, migrations } = await import("../lib/server/migrations.js");
const { schema } = await import("../lib/server/schema.js");

const tables = (db) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((t) => t.name);
const version = (db) => db.prepare("PRAGMA user_version").get().user_version;
const content = (db, names, columns) => Object.fromEntries(names.map((t) => [t, db.prepare(`SELECT ${columns?.[t] ?? "*"} FROM ${t} ORDER BY 1, 2`).all().map((r) => ({ ...r }))]));

// Every table of the site, with at least one row
async function filled() {
  const dir = tempDir();
  const db = await oldDatabase(dir);
  db.exec(`
    INSERT INTO sessions VALUES ('t', ${people.admin}, '2999-01-01');
    INSERT INTO seasons (apartment_id, name, first_day, last_day, price) VALUES (${flats.agdal}, 'Été', '2027-07-01', '2027-08-31', 900);
    INSERT INTO bookings (id, ref, access_key, apartment_id, source, check_in, check_out, nights, guests, guest_name, stay_amount, cleaning, total, payment, referrer_id, rate_type, rate_value, commission, commission_paid_at, created_at)
      VALUES (1, 'HR-UN', 'k', ${flats.agdal}, 'site', '2026-05-01', '2026-05-03', 2, 2, 'Client É', 1200, 150, 1350, 'cash', ${people.carim}, 'percent', 12.5, 150, '2026-06-01T10:00:00.000Z', '2026-04-01'),
             (2, 'HR-DEUX', 'k', ${flats.ocean}, 'site', '2027-05-01', '2027-05-03', 2, 2, 'Sans affilié', 1800, 200, 2000, 'transfer', NULL, NULL, NULL, 0, NULL, '2026-04-02');
    INSERT INTO blocks (id, apartment_id, first_night, free_day) VALUES (1, ${flats.agdal}, '2027-01-01', '2027-01-02');
    INSERT INTO nights VALUES (${flats.agdal}, '2026-05-01', 1, NULL), (${flats.agdal}, '2027-01-01', NULL, 1);
    INSERT INTO ical_nights VALUES (${flats.agdal}, '2027-02-01');
    INSERT INTO apartment_rates VALUES (${people.carim}, ${flats.agdal}, 'percent', 7.5);
    INSERT INTO tasks (kind, day, booking_id) VALUES ('arrival', '2026-05-01', 1);
    INSERT INTO messages (name, contact, body, lang, created_at) VALUES ('A', 'a@test.local', 'Bonjour', 'fr', '2026-01-01');
    INSERT INTO history (at, user_name, action) VALUES ('2026-01-01', 'Admin Test', 'Essai');
  `);
  return { dir, db };
}

test("aucune donnée existante perdue ni modifiée", async () => {
  const { dir, db } = await filled();
  const names = tables(db);
  const columns = Object.fromEntries(names.map((t) => [t, db.prepare(`SELECT name FROM pragma_table_info('${t}')`).all().map((c) => c.name).join(", ")]));
  const before = content(db, names);
  for (const t of names) assert.ok(before[t].length, `${t} doit avoir des lignes pour que le test soit utile`);
  migrate(db, dir);
  assert.deepEqual(content(db, names, columns), before);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
  assert.equal(version(db), migrations.length);
  db.close();
});

test("les courtiers deviennent des affiliés, avec leur code et leurs taux", async () => {
  const { dir, db } = await filled();
  db.exec("INSERT INTO users (id, name, role, active, code, created_at) VALUES (9, 'Ancien Courtier', 'courtier', 0, 'ANCIEN222', '2026-02-02')");
  migrate(db, dir, migrations.slice(0, 1)); // a site that already had the first migration, like the one in service
  const before = content(db, ["users", "apartment_rates", "bookings"]);
  migrate(db, dir);
  assert.deepEqual(db.prepare("SELECT user_id, status, email_verified_at IS NOT NULL AS confirmed FROM affiliates ORDER BY user_id").all().map((r) => ({ ...r })), [
    { user_id: people.omar, status: "active", confirmed: 1 },
    { user_id: 9, status: "suspended", confirmed: 0 },
  ]);
  assert.deepEqual(content(db, ["users", "apartment_rates", "bookings"]), before);
  assert.equal(fs.readdirSync(path.join(dir, "sauvegardes")).length, 2, "une sauvegarde avant chacune");
  db.close();
});

test("les taux et les commissions d’avant sont copiés, sans arrondi ni oubli", async () => {
  const { dir, db } = await filled();
  const booking = db.prepare(`INSERT INTO bookings (ref, access_key, apartment_id, status, source, check_in, check_out, nights, guests, guest_name, stay_amount, cleaning, total, payment, referrer_id, rate_type, rate_value, commission, commission_paid_at, created_at)
    VALUES (?, 'k', 1, ?, 'site', '2027-01-01', '2027-01-03', 2, 2, 'Client', 999, 150, 1149, 'cash', ?, 'percent', 7.15, 71, ?, '2026-04-03')`);
  booking.run("HR-DU", "confirmed", people.carim, null);
  booking.run("HR-MEME-JOUR", "confirmed", people.carim, "2026-06-01T18:30:00.000Z");
  booking.run("HR-ANNULEE", "cancelled", people.carim, null);
  booking.run("HR-ANNULEE-PAYEE", "cancelled", people.omar, "2026-06-01T10:00:00.000Z");
  const before = content(db, ["users", "apartment_rates", "bookings"]);
  migrate(db, dir, migrations.slice(0, 2));
  const old = content(db, ["users", "apartment_rates", "bookings"]);
  migrate(db, dir);
  assert.deepEqual(content(db, ["users", "apartment_rates", "bookings"]), old, "les anciennes colonnes restent telles quelles");
  assert.equal(before.bookings.length, old.bookings.length);
  const rows = (sql) => db.prepare(sql).all().map((r) => Object.values(r));
  assert.deepEqual(rows("SELECT user_id, apartment_id, rate_type, rate_value FROM commission_rates ORDER BY id"), [
    [people.carim, null, "percent", 1000], [people.omar, null, "fixed", 20000], [people.carim, flats.agdal, "percent", 750],
    [null, null, "percent", 1500],
  ], "un taux de 0 n’en était pas un, et 15 % par défaut");
  assert.deepEqual(rows("SELECT user_id, paid_on, method, amount, created_at FROM commission_payments ORDER BY user_id"), [
    [people.carim, "2026-06-01", "", 22100, "2026-06-01T10:00:00.000Z"], [people.omar, "2026-06-01", "", 7100, "2026-06-01T10:00:00.000Z"],
  ], "payées le même jour à la même personne : un seul paiement");
  assert.deepEqual(rows("SELECT b.ref, c.user_id, c.kind, c.rate_type, c.rate_value, c.base, c.amount, c.payment_id IS NOT NULL, c.closed_at IS NOT NULL, c.note FROM commissions c JOIN bookings b ON b.id = c.booking_id ORDER BY b.id"), [
    ["HR-UN", people.carim, "booking", "percent", 1250, 120000, 15000, 1, 0, ""],
    ["HR-DU", people.carim, "booking", "percent", 715, 99900, 7100, 0, 0, ""],
    ["HR-MEME-JOUR", people.carim, "booking", "percent", 715, 99900, 7100, 1, 0, ""],
    ["HR-ANNULEE", people.carim, "booking", "percent", 715, 99900, 7100, 0, 1, "cancelled"],
    ["HR-ANNULEE-PAYEE", people.omar, "booking", "percent", 715, 99900, 7100, 1, 1, ""],
  ]);
  assert.deepEqual(rows("SELECT p.id FROM commission_payments p WHERE amount <> (SELECT SUM(amount) FROM commissions WHERE payment_id = p.id)"), []);
  assert.deepEqual(rows("PRAGMA foreign_key_check"), []);
  db.close();
});

// The site as it is online just before the affiliation becomes automatic
async function beforeAutomatic(sql = "") {
  const { dir, db } = await filled();
  migrate(db, dir, migrations.slice(0, 4));
  const add = (id, name, status, code = null) => {
    db.prepare("INSERT INTO users (id, name, email, role, active, code, password, created_at) VALUES (?, ?, ?, 'courtier', ?, ?, 'x', '2026-12-27')").run(id, name, `${id}@test.local`, status === "active" ? 1 : 0, code);
    db.prepare("INSERT INTO affiliates (user_id, status, bank, decided_at, created_at) VALUES (?, ?, 'RIB', '2026-12-27', '2026-12-27')").run(id, status);
  };
  add(20, "Inès Attente", "pending");
  add(21, "Refusé", "refused");
  add(22, "Suspendu", "suspended", "SUSPENDU222");
  add(23, "Actif", "active", "ACTIF222");
  db.prepare("INSERT INTO users (id, name, role, code, created_at) VALUES (30, 'Commercial Sans Taux', 'commercial', 'SANS222', '2026-01-01')").run();
  db.exec(sql);
  return { dir, db };
}
const rows = (db, sql) => db.prepare(sql).all().map((r) => Object.values(r));

test("affiliation automatique : ceux qui attendaient sont activés, pas les refusés ni les suspendus, et rien n’est perdu", async () => {
  const { dir, db } = await beforeAutomatic();
  const names = tables(db);
  const old = content(db, names);
  migrate(db, dir);
  assert.deepEqual(rows(db, "SELECT u.id, a.status, u.active FROM users u JOIN affiliates a ON a.user_id = u.id WHERE u.id >= 20 ORDER BY u.id"), [[20, "active", 1], [21, "refused", 0], [22, "suspended", 0], [23, "active", 1]]);
  const codes = Object.fromEntries(rows(db, "SELECT id, code FROM users WHERE id >= 20"));
  assert.match(codes[20], /^INES\d{3}$/);
  assert.deepEqual([codes[21], codes[22], codes[23]], [null, "SUSPENDU222", "ACTIF222"]);

  // Everything else is still there, value for value
  const now = content(db, names);
  const others = (list) => list.filter((r) => r.id !== 20 && r.user_id !== 20);
  for (const t of names) {
    if (t === "affiliates") assert.deepEqual(others(now[t]).map(({ terms_at, ...r }) => r), others(old[t]));
    else if (t === "users") assert.deepEqual(others(now[t]), others(old[t]));
    else assert.deepEqual(now[t].slice(0, old[t].length), old[t], t);
    if (!["commission_rates", "affiliation_log"].includes(t)) assert.equal(now[t].length, old[t].length, t);
  }
  assert.deepEqual(rows(db, "SELECT author, kind, user_id, old_value, new_value FROM affiliation_log ORDER BY id DESC LIMIT 2"), [["Site", "status", 20, "pending", "active"], ["Site", "rate", null, "", "15\u00a0%"]]);
  assert.deepEqual(rows(db, "PRAGMA foreign_key_check"), []);
  db.close();
});

test("affiliation automatique : 15 % pour les affiliés, mais les commerciaux gagnent comme avant", async () => {
  const { dir, db } = await beforeAutomatic(`INSERT INTO commission_rates (apartment_id, rate_type, rate_value, updated_at) VALUES (${flats.ocean}, 'percent', 700, '2026-12-27')`);
  const { pickRate } = await import("../lib/pricing.js");
  const earns = (id, flat) => pickRate(db.prepare("SELECT * FROM commission_rates").all(), id, flat).rate_value ?? 0;
  const people30 = [30, people.carim].flatMap((id) => [flats.agdal, flats.ocean, flats.sale].map((flat) => [id, flat]));
  const old = people30.map((p) => earns(...p));
  migrate(db, dir);
  assert.deepEqual(people30.map((p) => earns(...p)), old);
  assert.deepEqual([earns(23, flats.agdal), earns(20, flats.sale), earns(23, flats.ocean), earns(people.omar, flats.agdal)], [1500, 1500, 700, 20000], "un taux déjà choisi reste");
  db.close();
});

test("affiliation automatique : le taux par défaut que le propriétaire avait choisi reste le sien", async () => {
  const { dir, db } = await beforeAutomatic("INSERT INTO commission_rates (rate_type, rate_value, updated_at) VALUES ('percent', 800, '2026-12-27')");
  const old = rows(db, "SELECT * FROM commission_rates ORDER BY id");
  migrate(db, dir);
  assert.deepEqual(rows(db, "SELECT * FROM commission_rates ORDER BY id"), old);
  db.close();
});

test("la sauvegarde faite avant contient l’ancienne base complète", async () => {
  const { dir, db } = await filled();
  const names = tables(db);
  const before = content(db, names);
  migrate(db, dir);
  db.close();
  const files = fs.readdirSync(path.join(dir, "sauvegardes"));
  assert.equal(files.length, 1);
  const copy = new DatabaseSync(path.join(dir, "sauvegardes", files[0]));
  assert.deepEqual(tables(copy), names);
  assert.deepEqual(content(copy, names), before);
  copy.close();
});

test("relancer ne refait rien", async () => {
  const { dir, db } = await filled();
  migrate(db, dir);
  const names = tables(db);
  migrate(db, dir);
  assert.deepEqual(tables(db), names);
  assert.equal(fs.readdirSync(path.join(dir, "sauvegardes")).length, 1);
  db.close();
});

test("une migration qui échoue ne laisse aucune trace", async () => {
  const { dir, db } = await filled();
  const names = tables(db);
  const before = content(db, names);
  assert.throws(() => migrate(db, dir, ["CREATE TABLE essai (id INTEGER); DELETE FROM users WHERE id = 4; CREATE TABLE users (id INTEGER);"]));
  assert.deepEqual(tables(db), names);
  assert.deepEqual(content(db, names), before);
  assert.equal(version(db), 0);
  db.close();
});

test("trois démarrages en même temps : une seule migration", async () => {
  const { dir, db } = await filled();
  db.close();
  const code = `import("./lib/server/db.js").then(async (d) => { const r = await d.get("SELECT COUNT(*) AS n FROM bookings"); if (r.n !== 2) process.exit(3); }).catch((e) => { console.error(e.message); process.exit(2); });`;
  const { spawn } = await import("node:child_process");
  const exits = await Promise.all([1, 2, 3].map(() => new Promise((resolve) => {
    const p = spawn(process.execPath, ["--no-warnings", "-e", code], { cwd: root, env: { ...process.env, DATA_DIR: dir } });
    let said = "";
    p.stderr.on("data", (d) => (said += d));
    p.on("exit", (exit) => resolve(`${exit}${said}`));
  })));
  assert.deepEqual(exits, ["0", "0", "0"]);
  const after = new DatabaseSync(path.join(dir, "hellorabat.db"));
  assert.equal(version(after), migrations.length);
  after.close();
});

test("l’ancien code du site marche encore sur la base migrée", async () => {
  const { dir, db } = await filled();
  migrate(db, dir);
  db.exec(schema);
  db.prepare(`INSERT INTO bookings (ref, access_key, apartment_id, source, check_in, check_out, nights, guests, guest_name, stay_amount, cleaning, total, payment, created_at)
    VALUES ('HR-TROIS', 'k', ?, 'site', '2027-06-01', '2027-06-03', 2, 2, 'Après', 1200, 150, 1350, 'cash', '2026-12-25')`).run(flats.agdal);
  assert.equal(db.prepare("SELECT client_id FROM bookings WHERE ref = 'HR-TROIS'").get().client_id, null);
  db.close();
});

test("les règles des nouvelles tables tiennent", async () => {
  const { dir, db } = await filled();
  migrate(db, dir, migrations.slice(0, 2)); // the tables, still empty
  db.exec("PRAGMA foreign_keys = ON");
  const now = "2026-12-25";
  const rate = db.prepare("INSERT INTO commission_rates (user_id, apartment_id, rate_type, rate_value, updated_at) VALUES (?, ?, ?, ?, ?)");
  rate.run(null, null, "percent", 1000, now);
  assert.throws(() => rate.run(null, null, "percent", 500, now), /UNIQUE/, "un seul taux par défaut");
  rate.run(null, flats.agdal, "fixed", 20000, now);
  rate.run(people.carim, null, "percent", 1250, now);
  assert.throws(() => rate.run(people.omar, null, "percent", 10001, now), /CHECK/, "pas plus de 100 %");
  assert.throws(() => rate.run(people.omar, null, "fixed", -1, now), /CHECK/);
  const line = db.prepare("INSERT INTO commissions (booking_id, user_id, kind, rate_type, rate_value, base, amount, closed_at, created_at) VALUES (1, ?, ?, 'percent', 1000, 120000, ?, ?, ?)");
  line.run(people.carim, "booking", 12000, null, now);
  assert.throws(() => line.run(people.omar, "booking", 12000, null, now), /UNIQUE/, "un seul affilié par réservation");
  line.run(people.carim, "adjustment", -12000, null, now);
  line.run(people.omar, "booking", 12000, now, now);
  assert.throws(() => db.prepare("INSERT INTO affiliates (user_id, status, created_at) VALUES (?, 'admin', ?)").run(people.omar, now), /CHECK/);
  assert.throws(() => db.prepare("INSERT INTO account_tokens (token, kind, expires_at) VALUES ('x', 'email', ?)").run(now), /CHECK/, "un lien appartient à un compte");
  db.close();
});

test("npm run demo:retirer marche toujours", async () => {
  const { dir, db } = await filled();
  db.exec("UPDATE apartments SET slug = 'demo-atlas', name = 'L’Atlas' WHERE id = 1");
  db.close();
  const run = spawnSync(process.execPath, ["--no-warnings", "scripts/demo.mjs", "retirer"], { cwd: root, env: { ...process.env, DATA_DIR: dir }, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Retiré : L’Atlas, avec 1 réservation/);
});
