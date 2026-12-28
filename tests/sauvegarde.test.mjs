// The copy of every day, and the file the owner downloads: complete, readable, and enough to start the site again.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { crc32 } from "node:zlib";
import { flats, nextWeekday, root, useTestDatabase } from "./setup.mjs";

const dir = await useTestDatabase();
const elsewhere = path.join(dir, "ailleurs");
const photos = Object.values(flats).map((id) => `${String(id).repeat(24)}.webp`);
for (const [i, file] of photos.entries()) fs.writeFileSync(path.join(dir, "photos", file), Buffer.alloc(5000 + i, i + 1));
fs.writeFileSync(path.join(dir, "photos", "autre-chose.txt"), "x");

const { addDays, today } = await import("../lib/dates.js");
const { createBooking } = await import("../lib/server/bookings.js");
const { get, run } = await import("../lib/server/db.js");
const { backupState, dailyCopy, fullBackup, KEPT } = await import("../lib/server/backup.js");
const { getDict } = await import("../lib/i18n/index.js");

const folder = path.join(dir, "sauvegardes");
const list = () => fs.readdirSync(folder).sort();
const daily = () => list().filter((f) => f.startsWith("jour-"));
const monday = await nextWeekday(0);
const book = (weeks) => createBooking({ apartmentId: flats.agdal, from: addDays(monday, 7 * weeks), to: addDays(monday, 7 * weeks + 2), guests: 2, name: "Zoé d’Été", phone: "0612345678", payment: "cash", source: "site" });
const guests = (file) => {
  const db = new DatabaseSync(file, { readOnly: true });
  const rows = db.prepare("SELECT guest_name FROM bookings ORDER BY id").all().map((r) => r.guest_name);
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
  db.close();
  return rows;
};

// Read from the index at its end, as every unzipping program does
function unzip(file) {
  const end = file.length - 22;
  assert.equal(file.readUInt32LE(end), 0x06054b50);
  const files = new Map();
  let at = file.readUInt32LE(end + 16);
  for (let i = 0; i < file.readUInt16LE(end + 10); i++) {
    assert.equal(file.readUInt32LE(at), 0x02014b50);
    const [crc, size, length, start] = [file.readUInt32LE(at + 16), file.readUInt32LE(at + 24), file.readUInt16LE(at + 28), file.readUInt32LE(at + 42)];
    const name = file.toString("utf8", at + 46, at + 46 + length);
    assert.equal(file.readUInt32LE(start), 0x04034b50);
    assert.equal(file.toString("utf8", start + 30, start + 30 + length), name);
    const body = file.subarray(start + 30 + length, start + 30 + length + size);
    assert.equal(crc32(body), crc, name);
    files.set(name, body);
    at += 46 + length;
  }
  assert.equal(at, end);
  return files;
}
const download = async (done) => Buffer.from(await new Response(await fullBackup(done)).arrayBuffer());

test("une copie par jour, même demandée plusieurs fois à la fois", async () => {
  assert.equal((await book(0)).error, undefined);
  const before = list(); // the copy made before the migration
  assert.equal(before.length, 1);
  await Promise.all([dailyCopy(), dailyCopy(), dailyCopy()]);
  assert.equal(await dailyCopy(), false);
  assert.deepEqual(list(), [...before, `jour-${today()}.db`].sort(), "ni brouillon ni fichier de travail");
  assert.deepEqual(guests(path.join(folder, `jour-${today()}.db`)), ["Zoé d’Été"]);
  const { last, kept, downloaded } = await backupState();
  assert.ok(Date.now() - Date.parse(last) < 60000);
  assert.deepEqual([kept, downloaded], [1, null]);
});

test("les plus anciennes s’en vont, jamais celles d’avant une migration", async () => {
  const migration = list().filter((f) => !f.startsWith("jour-"));
  const old = Array.from({ length: KEPT + 5 }, (_, i) => `jour-${addDays(today(), -i - 1)}.db`);
  for (const file of old) fs.writeFileSync(path.join(folder, file), "ancienne");
  fs.rmSync(path.join(folder, `jour-${today()}.db`));
  // One left by a stopped site, and one being written now
  for (const [file, hours] of [["vieux.tmp", 48], ["en-cours.tmp", 0]]) {
    fs.writeFileSync(path.join(folder, file), "x");
    fs.utimesSync(path.join(folder, file), new Date(), new Date(Date.now() - hours * 3600000));
  }
  assert.equal(await dailyCopy(), true);
  assert.deepEqual(daily(), [`jour-${today()}.db`, ...old.slice(0, KEPT - 1)].sort());
  assert.deepEqual(list().filter((f) => !f.startsWith("jour-")), [...migration, "en-cours.tmp"].sort());
  fs.rmSync(path.join(folder, "en-cours.tmp"));
});

test("une copie ratée ne remplace rien et ne laisse rien", async () => {
  const today_ = path.join(folder, `jour-${today()}.db`);
  fs.rmSync(today_);
  const before = list();
  const { prepare } = DatabaseSync.prototype;
  DatabaseSync.prototype.prepare = function (sql) {
    return sql === "PRAGMA integrity_check" ? { get: () => ({ integrity_check: "row missing" }) } : prepare.call(this, sql);
  };
  await assert.rejects(dailyCopy(), /damaged/).finally(() => (DatabaseSync.prototype.prepare = prepare));
  assert.deepEqual(list(), before);
  assert.equal(await dailyCopy(), true);
});

test("le fichier téléchargé contient tout, et le site redémarre avec", async () => {
  assert.equal((await book(1)).error, undefined, "réservée après la copie du jour");
  const before = list();
  let told = 0;
  const files = unzip(await download(() => told++));
  assert.equal(told, 1);
  assert.deepEqual([...files.keys()], ["LISEZ-MOI.txt", "hellorabat.db", ...photos.map((p) => `photos/${p}`)]);
  for (const file of photos) assert.deepEqual(files.get(`photos/${file}`), fs.readFileSync(path.join(dir, "photos", file)));
  assert.deepEqual(list(), before, "rien ne reste sur le serveur");
  assert.ok(Date.now() - Date.parse((await backupState()).downloaded) < 60000);

  fs.mkdirSync(path.join(elsewhere, "photos"), { recursive: true });
  for (const [name, body] of files) fs.writeFileSync(path.join(elsewhere, name), body);
  const code = `import("./lib/server/db.js").then(async ({ get, run }) => { await run("INSERT INTO messages (name, contact, body, lang, created_at) VALUES ('a', 'b', 'c', 'fr', 'd')"); const r = await get("SELECT (SELECT COUNT(*) FROM bookings) AS bookings, (SELECT COUNT(*) FROM nights) AS nights, (SELECT COUNT(*) FROM photos) AS photos"); console.log(JSON.stringify(r)); });`;
  const again = spawnSync(process.execPath, ["--no-warnings", "-e", code], { cwd: root, env: { ...process.env, DATA_DIR: elsewhere }, encoding: "utf8" });
  assert.equal(again.status, 0, again.stderr);
  assert.deepEqual(JSON.parse(again.stdout), { bookings: 2, nights: 4, photos: photos.length });
});

test("un téléchargement interrompu ne compte pas", async () => {
  await run("DELETE FROM settings WHERE key = 'backup_downloaded_at'");
  const reader = (await fullBackup(() => assert.fail("pas fini"))).getReader();
  await reader.read();
  await reader.cancel();
  assert.equal((await backupState()).downloaded, null);
  assert.equal(await get("SELECT 1 FROM settings WHERE key = 'backup_downloaded_at'"), undefined);
});

test("la page de confidentialité dit la vraie durée, et les quatre langues disent la même chose", () => {
  const shape = (value) => (typeof value === "string" ? value.includes("{days}") : Array.isArray(value) ? value.map(shape) : Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)])));
  for (const lang of ["fr", "en", "es", "ar"]) {
    const { privacy } = getDict(lang);
    assert.deepEqual(shape(privacy), shape(getDict("fr").privacy), lang);
    assert.match(privacy.sections.at(-1).items.at(-1)[1], new RegExp(`\\b${KEPT}\\b`), lang);
  }
});
