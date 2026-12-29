// Used on the server around each new version (serveur.sh, .github/workflows/site.yml).
//   node scripts/sauvegarde.mjs copier DATA_DIR     a complete copy of the database, read again before it counts
//   node scripts/sauvegarde.mjs comparer DATA_DIR   checks that everything in the latest copy is still in the database
// What it says is public: never a name, a number or an amount.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const [, , command, dataDir] = process.argv;
const database = path.join(dataDir ?? "", "hellorabat.db");
const folder = path.join(dataDir ?? "", "sauvegardes");
const NAME = /^avant-[\dTZ-]+\.db$/;
const DAYS = 30;

const open = (file) => new DatabaseSync(file, { readOnly: true, timeout: 15000 });
const healthy = (db) => db.prepare("PRAGMA integrity_check").get().integrity_check === "ok";
const stop = (message) => {
  console.log(message);
  process.exit(1);
};

// Nobody ever deletes these rows from the site, except a photo or an apartment. The columns are what money depends on.
const kept = { bookings: ["ref", "total", "stay_amount"], users: ["email"], affiliates: [], clients: ["email"], apartments: ["slug"], photos: ["file"], commissions: ["booking_id", "user_id", "amount"], commission_payments: ["user_id", "amount"] };

function copy() {
  if (!fs.existsSync(database)) return console.log("No database yet, nothing to copy");
  fs.mkdirSync(folder, { recursive: true });
  const file = path.join(folder, `avant-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
  const live = open(database);
  live.prepare("VACUUM INTO ?").run(file);
  live.close();
  const made = open(file);
  const good = healthy(made);
  made.close();
  if (!good) {
    fs.rmSync(file, { force: true });
    stop("The copy of the database is damaged, nothing was changed");
  }
  for (const name of fs.readdirSync(folder)) if (NAME.test(name) && Date.now() - fs.statSync(path.join(folder, name)).mtimeMs > DAYS * 86400000) fs.rmSync(path.join(folder, name), { force: true });
  console.log("Database copied and checked");
}

function compare() {
  const last = fs.existsSync(folder) && fs.readdirSync(folder).filter((name) => NAME.test(name)).sort().at(-1);
  if (!last) return console.log("No copy to compare with");
  const [before, now] = [open(path.join(folder, last)), open(database)];
  const tables = (db) => new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name));
  const [old, current] = [tables(before), tables(now)];
  const lost = [...old].filter((name) => !current.has(name));
  for (const [table, columns] of Object.entries(kept)) {
    if (!old.has(table) || !current.has(table)) continue;
    const select = `SELECT ${[table === "affiliates" ? "user_id" : "id", ...columns].join(", ")} FROM ${table}`;
    const rows = new Set(now.prepare(select).all().map((row) => JSON.stringify(row)));
    if (before.prepare(select).all().some((row) => !rows.has(JSON.stringify(row)))) lost.push(table);
  }
  if (current.has("photos") && now.prepare("SELECT file FROM photos").all().some(({ file }) => !fs.existsSync(path.join(dataDir, "photos", file)))) lost.push("the files of the photos");
  if (!healthy(now)) lost.push("the database itself, damaged");
  before.close();
  now.close();
  if (lost.length) stop(`Something changed or disappeared since the copy: ${lost.join(", ")}`);
  console.log("Every booking, account, photo, commission and payment of the copy is still there");
}

if (!dataDir || !["copier", "comparer"].includes(command)) stop("Usage: node scripts/sauvegarde.mjs copier|comparer DATA_DIR");
if (command === "copier") copy();
else compare();
