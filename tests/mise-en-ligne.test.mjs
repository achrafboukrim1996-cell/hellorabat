// Before a new version goes online the database is copied, and afterwards nothing may be missing.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { flats, oldDatabase, people, root, tempDir } from "./setup.mjs";

const { migrate } = await import("../lib/server/migrations.js");
const script = (...args) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, ["--no-warnings", "scripts/sauvegarde.mjs", ...args], { cwd: root, encoding: "utf8" });
  return [status, `${stdout}${stderr}`.trim()];
};
const copies = (dir) => fs.readdirSync(path.join(dir, "sauvegardes")).filter((name) => name.startsWith("avant-"));

async function site() {
  const dir = tempDir();
  const db = await oldDatabase(dir);
  db.exec(`INSERT INTO bookings (id, ref, access_key, apartment_id, source, check_in, check_out, nights, guests, guest_name, stay_amount, cleaning, total, payment, referrer_id, rate_type, rate_value, commission, created_at)
    VALUES (1, 'HR-UN', 'k', ${flats.agdal}, 'site', '2026-05-01', '2026-05-03', 2, 2, 'Client Discret', 1200, 150, 1350, 'cash', ${people.carim}, 'percent', 10, 120, '2026-04-01')`);
  for (const { file } of db.prepare("SELECT file FROM photos").all()) fs.writeFileSync(path.join(dir, "photos", file), "x");
  return { dir, db };
}

test("copie avant, mise à jour, puis tout est encore là", async () => {
  const { dir, db } = await site();
  assert.deepEqual(script("copier", dir), [0, "Database copied and checked"], "pendant que le site s’en sert");
  assert.equal(copies(dir).length, 1);
  migrate(db, dir);
  db.exec("UPDATE users SET active = 0 WHERE id = 4");
  const [status, said] = script("comparer", dir);
  assert.equal(status, 0, said);
  const copy = new DatabaseSync(path.join(dir, "sauvegardes", copies(dir)[0]), { readOnly: true });
  assert.equal(copy.prepare("SELECT guest_name FROM bookings").get().guest_name, "Client Discret");
  copy.close();
  db.close();
});

test("une réservation, un compte, une commission ou une photo en moins : c’est dit, sans aucune donnée", async () => {
  const { dir, db } = await site();
  migrate(db, dir);
  script("copier", dir);
  const [photo] = db.prepare("SELECT file FROM photos").all();
  db.exec("PRAGMA foreign_keys = OFF");
  for (const [sql, table] of [["UPDATE bookings SET total = 1 WHERE id = 1", "bookings"], ["DELETE FROM commissions", "commissions"], [`DELETE FROM users WHERE id = ${people.aya}`, "users"], ["DELETE FROM bookings", "bookings"], ["DROP TABLE messages", "messages"]]) {
    db.exec("SAVEPOINT essai");
    db.exec(sql);
    db.exec("RELEASE essai");
    const [status, said] = script("comparer", dir);
    assert.equal(status, 1);
    assert.ok(said.includes(table), said);
    assert.doesNotMatch(said, /HR-UN|Client|test\.local|\d/);
  }
  fs.rmSync(path.join(dir, "photos", photo.file));
  assert.match(script("comparer", dir)[1], /photos/);
  db.close();
});

test("première installation : rien à copier, rien à comparer. Mauvaise commande : refusée", () => {
  const dir = tempDir();
  assert.equal(script("copier", dir)[0], 0);
  assert.equal(script("comparer", dir)[0], 0);
  assert.equal(script("effacer", dir)[0], 1);
  assert.equal(script("copier")[0], 1);
});

test("les copies de plus de trente jours s’effacent, jamais les autres fichiers", async () => {
  const { dir, db } = await site();
  const folder = path.join(dir, "sauvegardes");
  fs.mkdirSync(folder);
  const old = new Date(Date.now() - 40 * 86400000);
  for (const name of ["avant-2026-01-01T10-00-00-000Z.db", "hellorabat-v4-2026.db", "jour-2026-01-01.db"]) {
    fs.writeFileSync(path.join(folder, name), "x");
    fs.utimesSync(path.join(folder, name), old, old);
  }
  script("copier", dir);
  const left = fs.readdirSync(folder);
  assert.deepEqual([left.length, left.includes("avant-2026-01-01T10-00-00-000Z.db")], [3, false]);
  db.close();
});

test("une seule adresse : www renvoie vers l’autre, avec la même page. Rien sans l’adresse du vrai site", async () => {
  const redirects = async (url) => {
    if (url) process.env.NEXT_PUBLIC_SITE_URL = url;
    else delete process.env.NEXT_PUBLIC_SITE_URL;
    const { default: config } = await import(`../next.config.mjs?${url}`);
    return (await config.redirects()).filter((r) => r.has?.some((h) => h.type === "host"));
  };
  const before = process.env.NEXT_PUBLIC_SITE_URL;
  assert.deepEqual(await redirects("https://hellorabat.ma"), [{ source: "/:path*", has: [{ type: "host", value: "www.hellorabat.ma" }], destination: "https://hellorabat.ma/:path*", permanent: true }]);
  assert.deepEqual(await redirects(""), []);
  if (before) process.env.NEXT_PUBLIC_SITE_URL = before;
});

test("un seul mot pour nous contacter, dans le menu, le bas de page et le titre", async () => {
  const { getDict } = await import("../lib/i18n/index.js");
  for (const lang of ["fr", "en", "es", "ar"]) {
    const t = getDict(lang);
    assert.deepEqual([t.contact.title, t.meta.contact.title], [t.nav.contact, t.nav.contact], lang);
    for (const errors of [t.checkout.errors, t.account.errors, t.contact]) assert.ok(errors.offline, lang);
  }
  assert.doesNotMatch(JSON.stringify(getDict("fr")), /écrivez-nous/i);
});
