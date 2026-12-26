// Loaded before every test file: lets Node read the site's own code, on a throwaway database.
import fs from "node:fs";
import { registerHooks } from "node:module";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after } from "node:test";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Next accepts "@/lib/x" and "./x" without an extension, Node does not. Its own modules only work inside the site.
const inert = {
  "next/headers": "export const cookies = async () => globalThis.testCookies; export const headers = async () => new Headers();",
  "next/cache": "export const revalidatePath = () => {};",
  "next/server": "export const after = (work) => globalThis.testAfter?.(work);", // a test that sets it runs the work itself
  "next/navigation": "const stop = (name) => (to) => { throw new Error(name + ' ' + to); }; export const redirect = stop('redirect'); export const notFound = stop('notFound');",
};
// The cookies of the visitor under test
const jar = new Map();
export const cookieJar = (globalThis.testCookies = { get: (name) => jar.get(name), set: (name, value) => jar.set(name, { value }), delete: (name) => jar.delete(name) });

registerHooks({
  resolve(name, context, next) {
    if (inert[name]) return { url: `data:text/javascript,${encodeURIComponent(inert[name])}`, shortCircuit: true };
    const base = name.startsWith("@/") ? path.join(root, name.slice(2)) : /^\.{1,2}\//.test(name) && /^file:(?!.*\/node_modules\/)/.test(context.parentURL ?? "") ? fileURLToPath(new URL(name, context.parentURL)) : null;
    if (base && !path.extname(base)) {
      const file = [`${base}.js`, path.join(base, "index.js")].find((f) => fs.existsSync(f));
      if (file) return next(pathToFileURL(file).href, context);
    }
    return next(name.startsWith("@/") ? pathToFileURL(base).href : name, context);
  },
});

const { schema } = await import("../lib/server/schema.js");
const { hashPassword } = await import("../lib/server/password.js");

export const PASSWORD = "motdepasse-test";
export const people = { admin: 1, carim: 2, omar: 3, aya: 4 };
export const flats = { agdal: 1, ocean: 2, sale: 3, sansPrix: 4 };

// A database as the site had it before the affiliation: first schema, no migration
export async function oldDatabase(dir) {
  fs.mkdirSync(path.join(dir, "photos"), { recursive: true });
  const db = new DatabaseSync(path.join(dir, "hellorabat.db"));
  db.exec(`PRAGMA journal_mode = WAL; ${schema}`);
  db.prepare("INSERT INTO settings VALUES ('seeded', 'test')").run();
  const user = db.prepare("INSERT INTO users (id, name, email, role, code, rate_type, rate_value, password, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '2026-01-01')");
  const password = await hashPassword(PASSWORD);
  user.run(people.admin, "Admin Test", "admin@test.local", "admin", null, "percent", 0, password);
  user.run(people.carim, "Carim Commercial", "carim@test.local", "commercial", "CARIM222", "percent", 10, password);
  user.run(people.omar, "Omar Courtier", "omar@test.local", "courtier", "OMAR333", "fixed", 200, password);
  user.run(people.aya, "Aya Accueil", "aya@test.local", "accueil", null, "percent", 0, password);
  const flat = db.prepare(`INSERT INTO apartments (id, slug, status, name, city, capacity, price, price_weekend, price_month, cleaning, min_nights, ical_token, position, created_at)
    VALUES (?, ?, 'online', ?, 'Rabat', ?, ?, ?, ?, ?, ?, ?, ?, '2026-01-01')`);
  flat.run(flats.agdal, "test-agdal", "Test Agdal", 4, 600, 750, 12000, 150, 2, "jeton-1", 1);
  flat.run(flats.ocean, "test-ocean", "Test Océan", 6, 900, null, null, 200, 1, "jeton-2", 2);
  flat.run(flats.sale, "test-sale", "Test Salé", 2, 450, 500, null, 0, 3, "jeton-3", 3);
  flat.run(flats.sansPrix, "test-sans-prix", "Test Sans Prix", 2, null, null, null, 0, 1, "jeton-4", 4);
  const photo = db.prepare("INSERT INTO photos (apartment_id, file, width, height, blur, position) VALUES (?, ?, 1200, 800, 'data:image/webp;base64,', 0)");
  for (const id of Object.values(flats)) photo.run(id, `${String(id).repeat(24)}.webp`);
  return db;
}

// What still holds the database must stop before its folder can be deleted
const stops = [];
export const beforeCleanup = (stop) => stops.push(stop);

export const tempDir = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hellorabat-test-"));
  after(async () => {
    for (const stop of stops.splice(0)) await stop();
    await globalThis.hellorabatDb?.then((db) => db.close(), () => {});
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  return dir;
};

// Points the site's code to a fresh database. To call before importing anything from lib/server.
export async function useTestDatabase() {
  const dir = tempDir();
  process.env.DATA_DIR = dir;
  delete process.env.SMTP_URL;
  (await oldDatabase(dir)).close();
  return dir;
}

// The next given weekday (Monday = 0), at least `from` days ahead, so prices never depend on the day the tests run
export async function nextWeekday(day, from = 30) {
  const { addDays, today, weekday } = await import("../lib/dates.js");
  let date = addDays(today(), from);
  while (weekday(date) !== day) date = addDays(date, 1);
  return date;
}
